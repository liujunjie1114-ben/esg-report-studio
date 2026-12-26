"""A fictional report source and revised edition for first-run exploration."""
import io
import zipfile
from xml.sax.saxutils import escape

from documents import parse_document
from analyzer import analyze_rules
from workspace import initial_project


def demo_word(revised=False):
    def paragraph(text, heading=False):
        style = '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>' if heading else ""
        return f'<w:p>{style}<w:r><w:t xml:space="preserve">{escape(text)}</w:t></w:r></w:p>'

    def table(values):
        return '<w:tbl>' + ''.join('<w:tr>' + ''.join('<w:tc>' + paragraph(value) + '</w:tc>' for value in row) + '</w:tr>'
                                  for row in values) + '</w:tbl>'

    groups = [
        ("经济绩效", [["营业收入", "401,550.00" if revised else "391,161.84", "万元", "12.5%"],
                     ["归母净利润", "19,820.50", "万元", "8.6%"], ["研发投入", "20,451.53", "万元", ""],
                     ["研发人员", "547", "人", ""]]),
        ("环境绩效", [["环保投入", "756.88" if revised else "725.88", "万元", ""],
                     ["绿电使用量", "680.37", "万kWh", ""], ["温室气体排放强度", "17.81", "吨CO₂e/百万元", ""],
                     ["光伏发电量", "298.77", "万kWh", ""]]),
        ("社会绩效", [["员工人数", "5,054", "人", ""], ["女性员工占比", "54.87", "%", ""],
                     ["员工培训总时长", "470,149", "小时", ""], ["劳动合同签订率", "100", "%", ""]]),
        ("治理绩效", [["独立董事占比", "42.86", "%", ""], ["女性董事占比", "42.86", "%", ""],
                     ["反商业贿赂培训覆盖率", "100", "%", ""], ["董事会会议", "8", "次", ""]]),
    ]
    if revised:
        groups[2][1].append(["员工志愿服务时长", "2,410", "小时", ""])
        groups[3][1].pop(3)
    body = [paragraph("远景科技｜2024 年度 ESG 报告（教学示例）", True),
            paragraph("本文件为虚构企业的教学示例，用于展示文稿解析、组件排版和修订核对流程。"),
            paragraph("2024 关键绩效", True)]
    for group, items in groups:
        body.append(paragraph(group, True))
        body.append(table([["分类", "指标", "数值", "单位", "同比", "报告期", "统计范围"]] +
                          [[group, *item, "2024", "集团合并范围"] for item in items]))
    body.extend([paragraph("年度趋势", True),
                 table([["分类", "指标", "单位", "统计范围", "2021", "2022", "2023", "2024"],
                        ["环境绩效", "环保投入", "万元", "集团合并范围", "410.32", "486.20", "612.45", "756.88" if revised else "725.88"],
                        ["社会绩效", "员工培训总时长", "小时", "集团合并范围", "260,500", "328,790", "398,420", "470,149"]]),
                 paragraph("治理流程", True),
                 table([["分类", "节点", "描述"], ["治理流程", "识别议题", "开展利益相关方沟通"],
                        ["治理流程", "评估风险", "识别重要性及潜在影响"],
                        ["治理流程", "制定目标", "明确责任部门及指标"],
                        ["治理流程", "监控执行", "定期汇总运营与绩效数据"],
                        ["治理流程", "复核披露", "管理层审议并确认披露内容"]]),
                 paragraph("附注：指标口径需以咨询团队最终确认的报告期与组织边界为准。")])
    document = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + (
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
        "".join(body) + '<w:sectPr/></w:body></w:document>')
    contents = '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'
    rels = '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
    docrels = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'
    styles = '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="Heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style></w:styles>'
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, content in {"[Content_Types].xml": contents, "_rels/.rels": rels,
                              "word/_rels/document.xml.rels": docrels, "word/document.xml": document,
                              "word/styles.xml": styles}.items():
            archive.writestr(name, content)
    return stream.getvalue()


def load_demo(workspace, revised=False):
    raw = demo_word(revised)
    name = "远景科技_2024_ESG_咨询文稿" + ("_修订稿" if revised else "_初稿") + ".docx"
    document = parse_document(name, raw)
    workspace.put_document(document, raw)
    return document


def sample_project(workspace):
    document = load_demo(workspace)
    analysis = analyze_rules(document)
    project = initial_project("远景科技 · 2024 ESG 报告", document, analysis)
    return project
