"""Persistent projects and reusable component/brand governance."""
from __future__ import annotations

import copy
import datetime as dt
import json
import re
import sqlite3
import uuid
from contextlib import contextmanager
from pathlib import Path


TYPE_INFO = [
    ("grid", "分组绩效概览", "kpi", "4–30 项分类绩效，标题和数值分层", 16),
    ("cards", "轻卡片式绩效", "kpi", "模块化展示不同绩效领域", 16),
    ("list", "连续条目绩效", "kpi", "长标签或内容密集的绩效披露", 16),
    ("accent", "色块标题绩效", "kpi", "品牌导向的分类指标展示", 16),
    ("hero", "重点数字矩阵", "kpi", "少量重点指标、大数字优先", 12),
    ("columns", "分栏绩效摘要", "kpi", "分栏阅读、标签长度不一", 12),
    ("bar", "同口径对比柱图", "chart", "同指标、单位及范围的并列比较", 12),
    ("trend", "年度趋势折线", "chart", "同指标、单位及范围的时间序列", 12),
    ("donut", "组成比例环图", "chart", "非负、同单位的构成数据，须确认构成关系", 6),
    ("flow", "治理流程图", "other", "明确的顺序步骤与说明", 6),
    ("table", "关键披露数据表", "other", "多指标、报告期及口径逐行核对", 20),
]
DEFAULT_SETTINGS = {
    "color": "#176C53", "secondary": "#8AB9A0", "ink": "#253A32",
    "muted": "#677B70", "paper": "#FFFFFF", "font": "Microsoft YaHei",
    "width": 420, "height": 297, "margin": 16, "bleed": 3,
    "density": "normal", "showDelta": True, "showSource": True,
    "title": "2024 关键绩效", "company": "远景科技 · 教学示例",
    "sourceName": "", "metricScale": 1,
}


def now():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


def ident():
    return uuid.uuid4().hex


def json_text(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def default_library():
    components = []
    for renderer, name, category, conditions, capacity in TYPE_INFO:
        family = "ESG." + category.upper() + "." + renderer.upper()
        components.append({
            "key": family + "@1", "family": family, "version": 1,
            "renderer": renderer, "name": name, "category": category,
            "conditions": conditions, "capacity": capacity,
            "status": "approved", "author": "ESG Studio", "reviewer": "系统内置",
            "description": conditions, "settings": {}, "created": now(),
            "history": [{"event": "approved", "actor": "系统内置", "at": now(), "note": "V2 内置规范"}],
        })
    brands = []
    for name, color, secondary in [
        ("森系可持续", "#176C53", "#8AB9A0"), ("海洋蓝", "#246E91", "#9BC7D5"),
        ("企业赤红", "#A22D43", "#D8A8AF"), ("暖金人文", "#A47136", "#DDC49E"),
    ]:
        brands.append({"id": ident(), "name": name, "version": 1, "author": "ESG Studio",
                       "tokens": {**DEFAULT_SETTINGS, "color": color, "secondary": secondary,
                                  "title": "", "company": "", "sourceName": ""}, "updated": now()})
    return {"components": components, "brands": brands}


def initial_project(name, document=None, analysis=None):
    return {
        "schema": 2, "id": ident(), "name": name, "designer": "设计师",
        "document": document, "records": analysis["rows"] if analysis else [],
        "analysis": {k: v for k, v in (analysis or {}).items() if k != "rows"},
        "revisions": [], "changes": [], "revisionNumber": 1,
        "settings": copy.deepcopy(DEFAULT_SETTINGS), "component": "grid",
        "componentKey": "ESG.KPI.GRID@1", "brandId": "",
        "designFilter": {"period": "", "confirmedOnly": False, "group": ""},
        "variants": [], "exportHistory": [],
    }


def validate_tokens(data):
    if not isinstance(data, dict):
        raise ValueError("品牌令牌格式无效")
    result = {}
    for key in ("color", "secondary", "ink", "muted", "paper"):
        if key in data:
            if not isinstance(data[key], str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", data[key]):
                raise ValueError(f"{key} 颜色无效")
            result[key] = data[key]
    for key, minimum, maximum in (("width", 100, 1000), ("height", 100, 1000), ("margin", 5, 60),
                                  ("bleed", 0, 15), ("metricScale", 0.7, 1.35)):
        if key in data:
            if not isinstance(data[key], (int, float)) or not minimum <= data[key] <= maximum:
                raise ValueError(f"{key} 超出设置范围")
            result[key] = data[key]
    if "density" in data:
        if data["density"] not in ("normal", "compact", "airy"):
            raise ValueError("信息密度无效")
        result["density"] = data["density"]
    if "font" in data:
        if not isinstance(data["font"], str) or not 1 <= len(data["font"]) <= 100:
            raise ValueError("字体名称无效")
        result["font"] = data["font"]
    for key in ("showDelta", "showSource"):
        if key in data:
            if not isinstance(data[key], bool):
                raise ValueError(f"{key} 无效")
            result[key] = data[key]
    return result


class Conflict(ValueError):
    pass


class Workspace:
    def __init__(self, folder):
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)
        self.path = self.folder / "workspace.sqlite3"
        with self.connect() as connection:
            connection.executescript("""
                CREATE TABLE IF NOT EXISTS projects (
                  id TEXT PRIMARY KEY, name TEXT NOT NULL, version INTEGER NOT NULL,
                  updated TEXT NOT NULL, state TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS documents (
                  id TEXT PRIMARY KEY, name TEXT NOT NULL, metadata TEXT NOT NULL, original BLOB NOT NULL
                );
                CREATE TABLE IF NOT EXISTS library (
                  id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, data TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS preferences (
                  key TEXT PRIMARY KEY, value TEXT NOT NULL
                );
            """)
            connection.execute("INSERT OR IGNORE INTO library VALUES (1,1,?)", (json_text(default_library()),))

    @contextmanager
    def connect(self):
        connection = sqlite3.connect(self.path, timeout=10)
        connection.row_factory = sqlite3.Row
        try:
            with connection:
                yield connection
        finally:
            connection.close()

    def list_projects(self):
        with self.connect() as connection:
            return [dict(row) for row in connection.execute("SELECT id, name, version, updated FROM projects ORDER BY updated DESC")]

    def create_project(self, project):
        with self.connect() as connection:
            connection.execute("INSERT INTO projects VALUES (?,?,?,?,?)",
                               (project["id"], project["name"], 1, now(), json_text(project)))
        return {"version": 1, "state": project}

    def get_project(self, project_id):
        with self.connect() as connection:
            row = connection.execute("SELECT version,state FROM projects WHERE id=?", (project_id,)).fetchone()
        if not row:
            raise KeyError("项目不存在")
        return {"version": row["version"], "state": json.loads(row["state"])}

    def save_project(self, project_id, version, state):
        if not isinstance(state, dict) or state.get("schema") != 2 or state.get("id") != project_id:
            raise ValueError("项目版本或标识无效")
        if not isinstance(state.get("name"), str) or not state["name"].strip() or len(state["name"]) > 200:
            raise ValueError("项目名称无效")
        if not isinstance(state.get("records"), list) or len(state["records"]) > 30_000:
            raise ValueError("项目指标数量无效")
        if not isinstance(state.get("settings"), dict):
            raise ValueError("项目品牌设置无效")
        tokens = {**DEFAULT_SETTINGS, **validate_tokens(state["settings"])}
        if min(tokens["width"], tokens["height"]) - tokens["margin"] * 2 < 80:
            raise ValueError("页边距后可用空间不足")
        if not isinstance(state.get("variants"), list) or len(state["variants"]) > 100:
            raise ValueError("方案数量无效")
        with self.connect() as connection:
            cursor = connection.execute(
                "UPDATE projects SET name=?,version=version+1,updated=?,state=? WHERE id=? AND version=?",
                (state["name"], now(), json_text(state), project_id, version),
            )
            if cursor.rowcount != 1:
                raise Conflict("项目已在其他会话修改，请重新载入或另存副本")
        return {"version": version + 1}

    def put_document(self, document, original):
        with self.connect() as connection:
            connection.execute("INSERT OR IGNORE INTO documents VALUES (?,?,?,?)",
                               (document["id"], document["name"], json_text(document), original))

    def get_document(self, document_id):
        with self.connect() as connection:
            row = connection.execute("SELECT metadata FROM documents WHERE id=?", (document_id,)).fetchone()
        if not row:
            raise KeyError("文稿不存在")
        return json.loads(row["metadata"])

    def get_original(self, document_id):
        with self.connect() as connection:
            row = connection.execute("SELECT name,original FROM documents WHERE id=?", (document_id,)).fetchone()
        if not row:
            raise KeyError("文稿不存在")
        return row["name"], row["original"]

    def get_library(self):
        with self.connect() as connection:
            row = connection.execute("SELECT version,data FROM library WHERE id=1").fetchone()
        return {"version": row["version"], **json.loads(row["data"])}

    def model_preferences(self):
        with self.connect() as connection:
            row = connection.execute("SELECT value FROM preferences WHERE key='model'").fetchone()
        return json.loads(row["value"]) if row else {}

    def save_model_preferences(self, preferences):
        safe = {key: preferences[key] for key in ("base", "model", "jsonMode")}
        with self.connect() as connection:
            connection.execute("INSERT OR REPLACE INTO preferences VALUES ('model',?)", (json_text(safe),))

    def library_action(self, data):
        expected = data.get("version")
        actor = str(data.get("actor", "")).strip()
        if not actor or len(actor) > 80:
            raise ValueError("请填写操作人名称")
        with self.connect() as connection:
            connection.execute("BEGIN IMMEDIATE")
            row = connection.execute("SELECT version,data FROM library WHERE id=1").fetchone()
            if row["version"] != expected:
                raise Conflict("组件库已更新，请重新加载")
            library = json.loads(row["data"])
            components = library["components"]
            action = data.get("action")
            target = next((c for c in components if c["key"] == data.get("key")), None)
            if action == "create":
                if not target:
                    raise KeyError("基础组件不存在")
                spec = data.get("spec", {})
                name = str(spec.get("name", "")).strip()
                if not name:
                    raise ValueError("请填写组件名称")
                same_family = bool(spec.get("sameFamily"))
                family = target["family"] if same_family else "ESG." + target["category"].upper() + "." + ident()[:8].upper()
                version = max((c["version"] for c in components if c["family"] == family), default=0) + 1
                capacity = int(spec.get("capacity", target["capacity"]))
                if not 1 <= capacity <= 500:
                    raise ValueError("组件建议容量应为 1–500")
                item = {**target, "key": family + "@" + str(version), "family": family, "version": version,
                        "name": name[:100], "status": "draft", "author": actor, "reviewer": "",
                        "conditions": str(spec.get("conditions", target["conditions"]))[:1000],
                        "description": str(spec.get("description", ""))[:2000],
                        "capacity": capacity, "settings": validate_tokens(spec.get("settings", {})),
                        "created": now(), "history": [{"event": "created", "actor": actor, "at": now(), "note": target["key"]}]}
                components.append(item)
            elif action == "edit":
                if not target or target["status"] != "draft":
                    raise ValueError("仅可修改草稿版本")
                spec = data.get("spec", {})
                if not str(spec.get("name", "")).strip():
                    raise ValueError("组件名称不能为空")
                capacity = int(spec.get("capacity", target["capacity"]))
                if not 1 <= capacity <= 500:
                    raise ValueError("组件建议容量应为 1–500")
                target.update(name=str(spec["name"])[:100], conditions=str(spec.get("conditions", ""))[:1000],
                              description=str(spec.get("description", ""))[:2000], capacity=capacity,
                              settings=validate_tokens(spec.get("settings", {})))
                target["history"].append({"event": "edited", "actor": actor, "at": now(), "note": ""})
            elif action in ("submit", "approve", "reject", "archive"):
                if not target:
                    raise KeyError("组件不存在")
                transitions = {"submit": ("draft", "review"), "approve": ("review", "approved"),
                               "reject": ("review", "draft"), "archive": ("approved", "archived")}
                old, new = transitions[action]
                if target["status"] != old:
                    raise ValueError(f"当前状态不支持 {action}")
                target["status"] = new
                if action == "approve":
                    target["reviewer"] = actor
                target["history"].append({"event": action, "actor": actor, "at": now(),
                                          "note": str(data.get("note", ""))[:1000]})
            elif action == "save_brand":
                name = str(data.get("name", "")).strip()
                if not name:
                    raise ValueError("请输入品牌方案名称")
                tokens = validate_tokens(data.get("tokens"))
                prior = next((b for b in library["brands"] if b["id"] == data.get("brandId")), None)
                version = prior["version"] + 1 if prior else 1
                library["brands"].append({"id": ident(), "name": name[:100], "version": version,
                                          "parentId": prior["id"] if prior else "", "author": actor,
                                          "tokens": tokens, "updated": now()})
            elif action == "import_library":
                incoming = data.get("library")
                if not isinstance(incoming, dict) or not isinstance(incoming.get("components"), list) or not isinstance(incoming.get("brands"), list):
                    raise ValueError("规范库文件格式无效")
                if len(incoming["components"]) > 500 or len(incoming["brands"]) > 500:
                    raise ValueError("导入规范或品牌数量超过 500")
                known = {c["key"]: c for c in components}
                renderers = {entry[0] for entry in TYPE_INFO}
                imported, skipped, conflicts = 0, 0, []
                for item in incoming["components"]:
                    if not isinstance(item, dict) or item.get("renderer") not in renderers or item.get("status") not in ("draft","review","approved","archived"):
                        raise ValueError("导入组件渲染器或状态无效")
                    required = ("key", "family", "name", "category", "conditions", "description", "author", "reviewer", "created")
                    if any(not isinstance(item.get(k), str) for k in required) or not isinstance(item.get("version"), int) or not isinstance(item.get("history"), list):
                        raise ValueError("导入组件字段无效")
                    if item["key"] != item["family"] + "@" + str(item["version"]) or not 1 <= int(item.get("capacity", 0)) <= 500:
                        raise ValueError("导入组件编号或容量无效")
                    validate_tokens(item.get("settings", {}))
                    local = known.get(item["key"])
                    if local:
                        comparable = ("renderer","name","version","conditions","description","capacity","settings","status")
                        if all(local.get(k)==item.get(k) for k in comparable):
                            skipped += 1
                        else:
                            conflicts.append(item["key"])
                        continue
                    imported_item = copy.deepcopy(item)
                    imported_item["history"].append({"event":"imported","actor":actor,"at":now(),"note":"由共享规范库导入"})
                    components.append(imported_item);known[item["key"]]=imported_item;imported+=1
                brands = {b["id"]: b for b in library["brands"]}
                for brand in incoming["brands"]:
                    if not isinstance(brand,dict) or not isinstance(brand.get("id"),str) or not isinstance(brand.get("name"),str) or not isinstance(brand.get("version"),int):
                        raise ValueError("导入品牌令牌格式无效")
                    validate_tokens(brand.get("tokens"))
                    if brand["id"] in brands:
                        skipped+=1
                        continue
                    library["brands"].append(copy.deepcopy(brand));brands[brand["id"]]=brand;imported+=1
                library["lastImport"]={"imported":imported,"skipped":skipped,"conflicts":conflicts,"actor":actor,"at":now()}
            else:
                raise ValueError("不支持的规范操作")
            connection.execute("UPDATE library SET version=version+1,data=? WHERE id=1", (json_text(library),))
        return {"version": expected + 1, **library}
