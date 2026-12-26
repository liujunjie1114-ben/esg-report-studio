"""Read Word/OOXML and tabular sources without altering the submitted file."""
from __future__ import annotations

import csv
import hashlib
import io
import posixpath
import re
import zipfile
from pathlib import PurePosixPath
from xml.etree import ElementTree as ET


MAX_UPLOAD = 60 * 1024 * 1024
MAX_XML = 32 * 1024 * 1024
MAX_BLOCKS = 20_000
W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
C = "http://schemas.openxmlformats.org/drawingml/2006/chart"
S = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"


def tag(namespace, name):
    return f"{{{namespace}}}{name}"


def local(element):
    return element.tag.rsplit("}", 1)[-1]


def get(element, namespace, name, default=""):
    return element.get(tag(namespace, name), default)


class Package:
    def __init__(self, raw):
        self.zip = zipfile.ZipFile(io.BytesIO(raw))
        self.names = set(self.zip.namelist())
        self.relationship_cache = {}
        if len(self.names) > 20_000 or sum(i.file_size for i in self.zip.infolist()) > 600 * 1024 * 1024:
            raise ValueError("压缩包解压规模过大，请拆分文件")

    def xml(self, path):
        if path not in self.names:
            return None
        info = self.zip.getinfo(path)
        if info.file_size > MAX_XML:
            raise ValueError(f"XML 部件过大：{path}")
        raw = self.zip.read(info)
        if b"<!DOCTYPE" in raw.upper() or b"<!ENTITY" in raw.upper():
            raise ValueError("XML 外部实体声明不受支持")
        return ET.fromstring(raw)

    def relationships(self, part):
        if part in self.relationship_cache:
            return self.relationship_cache[part]
        folder, filename = posixpath.split(part)
        root = self.xml(posixpath.join(folder, "_rels", filename + ".rels"))
        relationships = {}
        if root is not None:
            for item in root:
                if item.get("TargetMode") == "External":
                    continue
                target = item.get("Target", "")
                path = (target.lstrip("/") if target.startswith("/") else
                        posixpath.normpath(posixpath.join(folder, target)))
                if path in self.names:
                    relationships[item.get("Id")] = path
        self.relationship_cache[part] = relationships
        return relationships


class SourceBuilder:
    def __init__(self, name, raw, kind):
        self.document = {
            "id": hashlib.sha256(raw).hexdigest()[:24], "name": name,
            "kind": kind, "size": len(raw), "blocks": [], "warnings": [],
        }
        self.sections = []

    def add(self, kind, text, location, **extra):
        blocks = self.document["blocks"]
        if len(blocks) >= MAX_BLOCKS:
            raise ValueError(f"文稿超过 {MAX_BLOCKS} 个结构块，请按章节拆分")
        block = {
            "id": f"B{len(blocks)+1:05d}", "kind": kind,
            "text": str(text), "location": location,
            "section": " / ".join(self.sections), **extra,
        }
        blocks.append(block)
        return block


def word_text(element, include_deleted=False):
    pieces = []

    def walk(node, deleted=False):
        name = local(node)
        deleted = deleted or name in ("del", "moveFrom")
        if deleted and not include_deleted:
            return
        if name in ("t", "delText") and node.text:
            pieces.append(node.text)
        elif name == "tab":
            pieces.append("\t")
        elif name in ("br", "cr"):
            pieces.append("\n")
        else:
            for child in node:
                walk(child, deleted)

    walk(element)
    return "".join(pieces)


def revision_info(element):
    changes = []
    for child in element.iter():
        kind = local(child)
        if kind in ("ins", "del", "moveFrom", "moveTo"):
            changes.append({
                "kind": kind, "author": get(child, W, "author"),
                "date": get(child, W, "date"),
                "text": word_text(child, include_deleted=True),
            })
    return changes


def style_levels(package):
    root = package.xml("word/styles.xml")
    result = {}
    if root is None:
        return result
    for style in root.findall(tag(W, "style")):
        name = style.find(tag(W, "name"))
        outline = style.find(f"{tag(W,'pPr')}/{tag(W,'outlineLvl')}")
        identifier = get(style, W, "styleId")
        title = get(name, W, "val") if name is not None else identifier
        heading = re.search(r"(?:heading|标题)\s*(\d+)", title, re.I)
        if outline is not None and get(outline, W, "val").isdigit():
            level = int(get(outline, W, "val")) + 1
            if level <= 9:
                result[identifier] = level
        elif heading:
            result[identifier] = int(heading.group(1))
    return result


def chart_points(package, target):
    root = package.xml(target)
    if root is None:
        return []

    def point_map(parent):
        if parent is None:
            return {}
        points = {}
        for point in parent.iter(tag(C, "pt")):
            value = point.find(tag(C, "v"))
            if value is not None and value.text is not None:
                points[int(point.get("idx", "0"))] = value.text
        return points

    title = " ".join(node.text or "" for node in root.iter()
                     if local(node) == "t").strip()
    result = []
    for series_index, series in enumerate(root.iter(tag(C, "ser")), 1):
        tx = series.find(tag(C, "tx"))
        name = ""
        if tx is not None:
            name = next((v.text for v in tx.iter(tag(C, "v")) if v.text), "")
        name = name or f"数据系列 {series_index}"
        categories = point_map(series.find(tag(C, "cat")))
        if not categories:
            categories = point_map(series.find(tag(C, "xVal")))
        values = point_map(series.find(tag(C, "val")))
        if not values:
            values = point_map(series.find(tag(C, "yVal")))
        for index, value in sorted(values.items()):
            result.append({
                "series": name, "category": categories.get(index, str(index + 1)),
                "value": value, "title": title, "point": index + 1,
                "seriesIndex": series_index, "unit": "",
            })
    return result


def parse_word(name, raw):
    package = Package(raw)
    builder = SourceBuilder(name, raw, "docx")
    document = package.xml("word/document.xml")
    if document is None:
        raise ValueError("此文件缺少 Word 正文")
    levels = style_levels(package)
    chart_seen = set()

    def assets(paragraph, location, part):
        relationships = package.relationships(part)
        for node in paragraph.iter():
            if local(node) == "chart":
                target = relationships.get(get(node, R, "id"))
                if not target or target in chart_seen:
                    continue
                chart_seen.add(target)
                points = chart_points(package, target)
                if points:
                    for point in points:
                        builder.add("chart", " | ".join((point["series"], point["category"], point["value"])),
                                    f"{location} · 图表 {PurePosixPath(target).name} · 系列 {point['seriesIndex']} 点 {point['point']}",
                                    chart=point, part=target)
                else:
                    builder.add("object", "嵌入图表（未含可读取的缓存数据）", location, part=target)
                    builder.document["warnings"].append(f"{location} 的嵌入图表没有缓存数据")
            elif local(node) == "blip":
                target = relationships.get(get(node, R, "embed"))
                if target:
                    props = next((x for x in paragraph.iter() if local(x) == "docPr"), None)
                    description = "" if props is None else props.get("descr", "") or props.get("name", "")
                    builder.add("image", description or PurePosixPath(target).name,
                                location + " · 图片", part=target)

    def paragraph(node, location, part, allow_heading=True):
        text = word_text(node)
        changes = revision_info(node)
        style = node.find(f"{tag(W,'pPr')}/{tag(W,'pStyle')}")
        style_id = get(style, W, "val") if style is not None else ""
        level = levels.get(style_id, 0)
        if not level:
            match = re.search(r"(?:Heading|标题)\s*(\d+)", style_id, re.I)
            level = int(match.group(1)) if match else 0
        outline = node.find(f"{tag(W,'pPr')}/{tag(W,'outlineLvl')}")
        if outline is not None and get(outline, W, "val").isdigit():
            level = min(9, int(get(outline, W, "val")) + 1)
        if text.strip() or changes:
            if level and allow_heading and text.strip():
                builder.sections = builder.sections[:max(0, level - 1)] + [text]
                kind = "heading"
            else:
                kind = "paragraph"
            builder.add(kind, text, location, part=part, style=style_id, level=level,
                        revisions=changes, rawText=word_text(node, True),
                        comments=[get(ch, W, "id") for ch in node.iter(tag(W, "commentRangeStart"))])
        assets(node, location, part)

    def table(node, location, part):
        vertical = {}
        for row_number, row in enumerate(node.findall(tag(W, "tr")), 1):
            cells = []
            col = 1
            for cell in row.findall(tag(W, "tc")):
                props = cell.find(tag(W, "tcPr"))
                span = props.find(tag(W, "gridSpan")) if props is not None else None
                span = int(get(span, W, "val", "1")) if span is not None else 1
                span = max(1, span)
                merge = props.find(tag(W, "vMerge")) if props is not None else None
                merge = get(merge, W, "val", "continue") if merge is not None else ""
                text = "\n".join(word_text(p) for p in cell.findall(tag(W, "p")))
                effective = text
                if merge == "restart":
                    for c in range(col, col + span):
                        vertical[c] = text
                elif merge == "continue":
                    effective = text or vertical.get(col, "")
                else:
                    for c in range(col, col + span):
                        vertical.pop(c, None)
                cells.append({
                    "col": col, "span": span, "merge": merge,
                    "text": text, "effective": effective,
                    "revisions": revision_info(cell),
                })
                col += span
            text = " | ".join(c["text"] for c in cells)
            builder.add("table", text, f"{location} · 第 {row_number} 行",
                        part=part, tableId=location, row=row_number, cells=cells,
                        revisions=revision_info(row), header=row.find(f"{tag(W,'trPr')}/{tag(W,'tblHeader')}") is not None)
            for cell in row.findall(tag(W, "tc")):
                for para in cell.findall(tag(W, "p")):
                    assets(para, f"{location} · 第 {row_number} 行", part)
                for index, child in enumerate(cell.findall(tag(W, "tbl")), 1):
                    table(child, f"{location} · 第 {row_number} 行嵌套表 {index}", part)

    def walk(container, prefix, part, allow_heading=True):
        for index, child in enumerate(container, 1):
            location = f"{prefix} / {index:03d}"
            if local(child) == "p":
                paragraph(child, location, part, allow_heading)
            elif local(child) == "tbl":
                table(child, location + " 表格", part)
            elif local(child) in ("sdt", "sdtContent", "customXml", "ins", "moveTo"):
                walk(child, location, part, allow_heading)

    body = document.find(tag(W, "body"))
    if body is not None:
        walk(body, "正文", "word/document.xml")
    builder.sections = []
    for path in sorted(package.names):
        if re.fullmatch(r"word/(?:footnotes|endnotes|comments|header\d+|footer\d+)\.xml", path):
            root = package.xml(path)
            label = PurePosixPath(path).stem
            if label in ("footnotes", "endnotes", "comments"):
                for node in root:
                    identifier = get(node, W, "id")
                    if identifier.startswith("-") or get(node, W, "type") in ("separator", "continuationSeparator", "continuationNotice"):
                        continue
                    builder.add("note", word_text(node), f"{label} · {identifier}",
                                part=path, noteId=identifier, revisions=revision_info(node))
            else:
                for index, node in enumerate(root.iter(tag(W, "p")), 1):
                    text = word_text(node)
                    if text.strip():
                        builder.add("note", text, f"{label} · {index}", part=path)
    if any(b["kind"] == "image" for b in builder.document["blocks"]):
        builder.document["warnings"].append("图片及图内文字以资源引用保留，未做 OCR")
    if any(b.get("revisions") for b in builder.document["blocks"]):
        builder.document["warnings"].append("检测到 Word 修订：提取当前接受视图，删除内容保留于修订详情")
    return builder.document


def parse_sheet(name, raw):
    package = Package(raw)
    builder = SourceBuilder(name, raw, "xlsx")
    workbook = package.xml("xl/workbook.xml")
    if workbook is None:
        raise ValueError("缺少 Excel 工作簿")
    relationships = package.relationships("xl/workbook.xml")
    shared_root = package.xml("xl/sharedStrings.xml")
    shared = []
    if shared_root is not None:
        shared = ["".join(n.text or "" for n in si.iter(tag(S, "t"))) for si in shared_root]
    for sheet in workbook.iter(tag(S, "sheet")):
        title = sheet.get("name", "Sheet")
        root = package.xml(relationships.get(get(sheet, R, "id"), ""))
        if root is None:
            continue
        builder.sections = [title]
        for row in root.iter(tag(S, "row")):
            cells = []
            prior = 0
            for cell in row.findall(tag(S, "c")):
                address = cell.get("r", "")
                letters = re.match("[A-Z]+", address)
                col = 0
                if letters:
                    for letter in letters.group():
                        col = col * 26 + ord(letter) - 64
                else:
                    col = prior + 1
                if col > 512:
                    raise ValueError("Excel 超过 512 列，请拆分所需表格")
                while prior + 1 < col:
                    prior += 1
                    cells.append({"col": prior, "span": 1, "text": "", "effective": ""})
                prior = col
                node = cell.find(tag(S, "v"))
                value = node.text if node is not None and node.text is not None else ""
                if cell.get("t") == "s" and value.isdigit():
                    value = shared[int(value)]
                elif cell.get("t") == "inlineStr":
                    value = "".join(n.text or "" for n in cell.iter(tag(S, "t")))
                formula = cell.find(tag(S, "f"))
                cells.append({"col": col, "span": 1, "text": value, "effective": value,
                              "address": address, "formula": formula.text if formula is not None else ""})
            if cells:
                number = int(row.get("r", "0") or "0")
                builder.add("table", " | ".join(c["text"] for c in cells), f"{title} · 第 {number} 行",
                            tableId=title, row=number, cells=cells)
    builder.document["warnings"].append("Excel 读取存储值与公式缓存，不重算公式，也不应用自定义显示格式；请核对百分数、日期及小数格式")
    return builder.document


def decode_text(raw):
    encodings = ("utf-16", "utf-8-sig", "gb18030") if raw.startswith((b"\xff\xfe", b"\xfe\xff")) else ("utf-8-sig", "gb18030")
    for encoding in encodings:
        try:
            return raw.decode(encoding)
        except UnicodeError:
            continue
    raise ValueError("无法识别文稿文本编码")


def parse_delimited(name, raw, ext):
    builder = SourceBuilder(name, raw, ext)
    text = decode_text(raw)
    if ext in ("csv", "tsv"):
        reader = csv.reader(io.StringIO(text), delimiter="\t" if ext == "tsv" else ",")
        for index, values in enumerate(reader, 1):
            if any(values):
                cells = [{"col": i, "span": 1, "text": v, "effective": v} for i, v in enumerate(values, 1)]
                builder.add("table", " | ".join(values), f"第 {index} 行",
                            tableId="表格", row=index, cells=cells)
    else:
        for index, value in enumerate(text.splitlines(), 1):
            if not value.strip():
                continue
            clean = value.strip()
            if re.match(r"^#{1,6}\s+", clean):
                builder.sections = [re.sub(r"^#{1,6}\s+", "", clean)]
                builder.add("heading", builder.sections[0], f"第 {index} 行")
            else:
                builder.add("paragraph", value, f"第 {index} 行")
    return builder.document


def parse_document(name, raw):
    if not raw:
        raise ValueError("上传文件为空")
    if len(raw) > MAX_UPLOAD:
        raise ValueError("单份文件最大 60 MB，请按章节拆分")
    name = PurePosixPath(name.replace("\\", "/")).name
    ext = name.rsplit(".", 1)[-1].lower()
    try:
        if ext == "docx":
            return parse_word(name, raw)
        if ext == "xlsx":
            return parse_sheet(name, raw)
        if ext in ("csv", "tsv", "txt", "md"):
            return parse_delimited(name, raw, ext)
    except (ET.ParseError, zipfile.BadZipFile, KeyError, IndexError) as error:
        raise ValueError(f"文件结构无效：{error}") from error
    raise ValueError("支持 DOCX、XLSX、CSV、TSV、TXT、MD")
