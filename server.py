"""Local ESG Studio server, including the original document workspace."""
from __future__ import annotations

import argparse
import io
import json
import mimetypes
import os
import re
import threading
import time
import uuid
import webbrowser
import zipfile
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit
from urllib.request import urlopen

from analyzer import analyze_model, analyze_rules, compare_records, default_model_config, model_request, model_url
from demo import load_demo, sample_project
from documents import MAX_UPLOAD, parse_document
from workspace import Conflict, Workspace, initial_project, json_text


ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
REPORTS = ROOT / "dist"
MAX_JSON = 120 * 1024 * 1024


class App:
    def __init__(self, data_dir):
        self.workspace = Workspace(data_dir)
        self.config = default_model_config()
        saved = self.workspace.model_preferences()
        if not self.config["base"]:
            self.config.update(saved)
        self.lock = threading.RLock()
        self.pool = ThreadPoolExecutor(max_workers=2)
        self.jobs = {}
        if not self.workspace.list_projects():
            self.workspace.create_project(sample_project(self.workspace))

    def model_status(self):
        with self.lock:
            return {"configured": bool(self.config["base"] and self.config["model"]),
                    "base": self.config["base"], "model": self.config["model"],
                    "hasKey": bool(self.config["key"]), "jsonMode": self.config["jsonMode"]}

    def configure(self, data):
        base = str(data.get("base", "")).strip()
        model = str(data.get("model", "")).strip()
        if base:
            model_url(base)
        if len(base) > 2000 or len(model) > 200:
            raise ValueError("模型配置过长")
        with self.lock:
            changed_base = self.config["base"] != base
            self.config["base"] = base
            self.config["model"] = model
            self.config["jsonMode"] = bool(data.get("jsonMode", True))
            if data.get("clearKey") or changed_base and not data.get("key"):
                self.config["key"] = ""
            elif data.get("key"):
                self.config["key"] = str(data["key"])
            self.workspace.save_model_preferences(self.config)
        return self.model_status()

    def start_analysis(self, document_id, mode):
        document = self.workspace.get_document(document_id)
        if mode not in ("rules", "model"):
            raise ValueError("不支持的解析方式")
        with self.lock:
            config = self.config.copy()
            if mode == "model" and not (config["base"] and config["model"]):
                raise ValueError("请先在模型设置中配置 API")
            jobs = self.jobs
            for key, job in list(jobs.items()):
                if job["status"] in ("done", "error") and time.monotonic() - job["created"] > 3600:
                    del jobs[key]
            if sum(j["status"] in ("queued", "running") for j in jobs.values()) >= 4:
                raise Conflict("解析队列已满，请稍后再试")
            job_id = uuid.uuid4().hex
            jobs[job_id] = {"id": job_id, "status": "queued", "progress": 0,
                            "message": "等待解析", "created": time.monotonic(), "documentId": document_id}

        def update(progress, message):
            with self.lock:
                jobs[job_id].update(status="running", progress=progress, message=message)

        def run():
            update(0, "准备文稿")
            try:
                result = analyze_model(document, config, update) if mode == "model" else analyze_rules(document, update)
                with self.lock:
                    jobs[job_id].update(status="done", progress=100, message="解析完成", result=result)
            except Exception as error:
                with self.lock:
                    jobs[job_id].update(status="error", message=str(error)[:1000])

        self.pool.submit(run)
        return {"jobId": job_id}

    def job(self, job_id):
        with self.lock:
            job = self.jobs.get(job_id)
            if not job:
                raise KeyError("解析任务不存在")
            return dict(job)


class Handler(BaseHTTPRequestHandler):
    server_version = "ESGStudio/2"

    @property
    def app(self):
        return self.server.app

    def log_message(self, fmt, *args):
        # No original text, model key, or request body is logged.
        if os.environ.get("ESG_VERBOSE"):
            super().log_message(fmt, *args)

    def reply(self, status, content, content_type="application/json; charset=utf-8", filename=None):
        if not isinstance(content, bytes):
            content = json_text(content).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if filename:
            self.send_header("Content-Disposition", "attachment; filename*=UTF-8''" + quote(filename))
        self.end_headers()
        self.wfile.write(content)

    def security_check(self):
        host = self.headers.get("Host", "")
        allowed = ("127.0.0.1", "localhost", "[::1]")
        if not any(host == h or host.startswith(h + ":") for h in allowed):
            raise PermissionError("此工作台只接受本机访问")
        origin = self.headers.get("Origin")
        if origin and origin not in ("http://" + host, "https://" + host):
            raise PermissionError("请求来源与本机工作台不一致")

    def read_body(self, maximum=MAX_JSON):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            raise ValueError("请求长度无效")
        if length < 0 or length > maximum:
            raise ValueError("请求内容过大")
        return self.rfile.read(length)

    def read_json(self):
        try:
            result = json.loads(self.read_body().decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as error:
            raise ValueError("请求 JSON 格式无效") from error
        if not isinstance(result, dict):
            raise ValueError("请求必须是 JSON 对象")
        return result

    def route(self, method):
        self.security_check()
        path = urlsplit(self.path).path
        workspace = self.app.workspace
        if method == "GET":
            static = {"/legacy": "index.html", "/legacy/": "index.html",
                      "/legacy/index.html": "index.html", "/legacy/style.css": "style.css",
                      "/legacy/layout.js": "layout.js", "/legacy/app.js": "app.js",
                      "/style.css": "style.css", "/layout.js": "layout.js", "/app.js": "app.js"}
            if path in static:
                file = WEB / static[path]
                mime = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
                return self.reply(200, file.read_bytes(), mime + "; charset=utf-8")
            if path in ("/", "/index.html") and not (REPORTS / "index.html").is_file():
                self.send_response(302)
                self.send_header("Location", "/legacy/")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            if path in ("/", "/index.html", "/pdf-workspace.html", "/studio.js", "/pdf.js", "/profiles.js",
                        "/projects.js", "/studio.css", "/mark.svg", "/design.js", "/design-data.js",
                        "/report-layout.js", "/standard-ui.js", "/standard-data.js",
                        "/folio.js", "/folio.css", "/folio-print.css", "/folio-engine.js",
                        "/folio-sample.js", "/folio-plan.js", "/folio-source.js",
                        "/design.css", "/publication.css", "/highland.webp", "/river.webp", "/city.webp", "/solar.webp", "/book-scan.js") or path.startswith("/vendor/"):
                file = (REPORTS / (path.lstrip("/") or "index.html")).resolve()
                if not file.is_relative_to(REPORTS) or not file.is_file():
                    raise KeyError("工作台文件不存在")
                mime = "text/javascript" if file.suffix == ".mjs" else mimetypes.guess_type(file.name)[0]
                return self.reply(200, file.read_bytes(), mime or "application/octet-stream")
            if path == "/api/health":
                return self.reply(200, {"ok": True, "version": 2})
            if path == "/api/bootstrap":
                return self.reply(200, {"projects": workspace.list_projects(),
                                        "library": workspace.get_library(), "model": self.app.model_status()})
            if path == "/api/library":
                return self.reply(200, workspace.get_library())
            if path == "/api/model":
                return self.reply(200, self.app.model_status())
            if match := re.fullmatch(r"/api/projects/([a-f0-9]+)", path):
                return self.reply(200, workspace.get_project(match[1]))
            if match := re.fullmatch(r"/api/jobs/([a-f0-9]+)", path):
                return self.reply(200, self.app.job(match[1]))
            if match := re.fullmatch(r"/api/documents/([a-f0-9]+)/original", path):
                name, raw = workspace.get_original(match[1])
                return self.reply(200, raw, "application/octet-stream", name)
            if path in ("/api/demo/original", "/api/demo/revised"):
                document = load_demo(workspace, revised=path.endswith("revised"))
                name, raw = workspace.get_original(document["id"])
                return self.reply(200, raw, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", name)
            if path == "/api/figma-plugin":
                buffer = io.BytesIO()
                with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
                    for filename in ("manifest.json", "code.js", "code.ts", "ui.html", "README.md"):
                        archive.write(ROOT / "figma-plugin" / filename, filename)
                return self.reply(200, buffer.getvalue(), "application/zip", "ESG-Studio-Figma-Sync.zip")
        elif method == "POST":
            if path == "/api/import":
                filename = unquote(self.headers.get("X-Filename", "文稿.txt"))
                raw = self.read_body(MAX_UPLOAD)
                document = parse_document(filename, raw)
                workspace.put_document(document, raw)
                return self.reply(200, document)
            if path == "/api/demo/revised":
                return self.reply(200, load_demo(workspace, True))
            if path == "/api/projects":
                data = self.read_json()
                name = str(data.get("name", "")).strip()
                if not name or len(name) > 200:
                    raise ValueError("请输入项目名称")
                if data.get("demo"):
                    project = sample_project(workspace)
                    project["name"] = name
                else:
                    project = initial_project(name)
                if isinstance(data.get("copy"), dict):
                    new_state = data["copy"]
                    project = {**new_state, "id": project["id"], "name": name, "schema": 2}
                return self.reply(201, workspace.create_project(project))
            if path == "/api/analyze":
                data = self.read_json()
                return self.reply(202, self.app.start_analysis(data.get("documentId"), data.get("mode", "rules")))
            if path == "/api/compare":
                data = self.read_json()
                previous, current = data.get("previous"), data.get("current")
                if not isinstance(previous, list) or not isinstance(current, list):
                    raise ValueError("版本比较需要两个数据集")
                rows, changes = compare_records(previous, current)
                return self.reply(200, {"rows": rows, "changes": changes})
            if path == "/api/library/action":
                return self.reply(200, workspace.library_action(self.read_json()))
            if path == "/api/model/config":
                return self.reply(200, self.app.configure(self.read_json()))
            if path == "/api/model/test":
                self.read_json()
                with self.app.lock:
                    config = self.app.config.copy()
                if not config["base"] or not config["model"]:
                    raise ValueError("请先配置模型")
                result = model_request(config, [{"role": "user", "content": 'Return a JSON object: {"ok":true}'}])
                return self.reply(200, {"ok": isinstance(result, dict), "model": config["model"],
                                        "message": "模型返回了有效 JSON" if isinstance(result, dict) else "模型返回内容格式无效"})
            if path == "/api/export":
                data = self.read_json()
                files = data.get("files")
                if not isinstance(files, list) or not 1 <= len(files) <= 1200:
                    raise ValueError("批量导出最多 1200 个资产")
                buffer = io.BytesIO()
                saved = set()
                with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
                    for item in files:
                        name, content = str(item.get("name", "")), item.get("content")
                        if not name or len(name) > 250 or not isinstance(content, str) or "\\" in name:
                            raise ValueError("导出资产格式无效")
                        if name.startswith("/") or any(part in ("", ".", "..") for part in name.split("/")) or ":" in name:
                            raise ValueError("导出资产路径无效")
                        if name in saved:
                            raise ValueError("导出资产文件名重复")
                        saved.add(name)
                        archive.writestr(name, content)
                return self.reply(200, buffer.getvalue(), "application/zip", "ESG-Studio-V2-Assets.zip")
        elif method == "PUT":
            if match := re.fullmatch(r"/api/projects/([a-f0-9]+)", path):
                data = self.read_json()
                return self.reply(200, workspace.save_project(match[1], data.get("version"), data.get("state")))
        return self.reply(404, {"error": "请求路径不存在"})

    def dispatch(self, method):
        try:
            self.route(method)
        except Conflict as error:
            self.reply(409, {"error": str(error)})
        except PermissionError as error:
            self.reply(403, {"error": str(error)})
        except KeyError as error:
            self.reply(404, {"error": str(error)})
        except (ValueError, TypeError) as error:
            self.reply(400, {"error": str(error)[:1000]})
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as error:
            self.reply(500, {"error": "处理失败：" + str(error)[:500]})

    def do_GET(self):
        self.dispatch("GET")

    def do_POST(self):
        self.dispatch("POST")

    def do_PUT(self):
        self.dispatch("PUT")


def main():
    parser = argparse.ArgumentParser(description="ESG Studio local workflow")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--data-dir", type=Path, default=ROOT / "data")
    parser.add_argument("--open", action="store_true")
    args = parser.parse_args()
    try:
        server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    except OSError:
        if not args.open:
            raise
        try:
            existing_url=f"http://127.0.0.1:{args.port}"
            with urlopen(existing_url+"/api/health",timeout=2) as response:
                if json.load(response).get("version")==2:
                    webbrowser.open(existing_url + "/?local=1")
                    return
        except (OSError, ValueError):
            pass
        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.app = App(args.data_dir)
    url = f"http://127.0.0.1:{server.server_port}"
    print("ESG Studio: " + url, flush=True)
    if args.open:
        threading.Timer(0.3, lambda: webbrowser.open(url + "/?local=1")).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
