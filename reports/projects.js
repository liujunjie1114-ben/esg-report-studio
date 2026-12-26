import {strFromU8, strToU8, unzip, zip} from "./vendor/fflate.mjs";
import {getValue, limit, validateField} from "./pdf.js";

const database = new Promise((resolve, reject) => {
  const request = indexedDB.open("esg-report-studio", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("projects", {keyPath: "id"});
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

async function transact(mode, operation) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const tx = db.transaction("projects", mode);
    const request = operation(tx.objectStore("projects"));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error || new Error("浏览器存储不可用"));
    tx.onerror = () => reject(tx.error || request.error);
  });
}

export const projects = {
  list: () => transact("readonly", store => store.getAll()),
  put: (project) => transact("readwrite", store => store.put(project)),
  drop: (id) => transact("readwrite", store => store.delete(id)),
};

export function projectFor(blob, filename, source, extra = {}) {
  return {id: crypto.randomUUID(), format: 1, title: source.profile?.title || filename.replace(/\.pdf$/i, ""),
    filename, blob, digest: source.hash, pages: source.doc.numPages, page: 1, regions: [], scanned: [],
    values: {}, updated: new Date().toISOString(), ...extra};
}

const quote = (cell) => '"' + String(cell ?? "").replaceAll('"', '""') + '"';
export function makeCsv(project) {
  const rows = [["field_id", "page", "region", "metric", "period", "unit", "source_value", "value"]];
  for (const region of project.regions) {
    for (const field of region.fields) {
      rows.push([field.id, region.page, region.title, field.label, field.period, field.unit,
        field.original, getValue(field, project.values)]);
    }
  }
  return new Blob(["\ufeff", rows.map(row => row.map(quote).join(",")).join("\r\n") + "\r\n"],
    {type: "text/csv;charset=utf-8"});
}

function parseCsv(text) {
  const rows = [];
  let row = [], value = "", quoting = false, closed = false;
  const source = text.replace(/^\ufeff/, "");
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoting) {
      if (ch !== '"') value += ch;
      else if (source[i + 1] === '"') { value += '"'; i++; }
      else { quoting = false; closed = true; }
    } else if (ch === "," || ch === "\n" || ch === "\r") {
      row.push(value); value = ""; closed = false;
      if (ch !== ",") {
        if (ch === "\r" && source[i + 1] === "\n") i++;
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else if (ch === '"' && !value && !closed) {
      quoting = true;
    } else if (closed || ch === '"') throw new Error("CSV 引号格式不正确。");
    else value += ch;
  }
  if (quoting) throw new Error("CSV 引号未关闭。");
  if (row.length || value) rows.push([...row, value]);
  return rows;
}

export function readCsv(project, text) {
  const [headers, ...rows] = parseCsv(text);
  if (!headers?.includes("field_id") || !headers.includes("value")) {
    throw new Error("CSV 需要有 field_id 和 value 两列。请先导出当前报告的数据表。");
  }
  const idColumn = headers.indexOf("field_id"), valueColumn = headers.indexOf("value");
  const fields = new Map(project.regions.flatMap(region =>
    region.fields.map(field => [field.id, {field, kind: region.kind}])));
  const seen = new Set();
  const values = {...project.values};
  let count = 0;
  for (const [index, row] of rows.entries()) {
    const id = row[idColumn]?.trim();
    if (!id) continue;
    const match = fields.get(id);
    const value = row[valueColumn];
    if (!match || seen.has(id) || value == null) throw new Error("第 " + (index + 2) + " 行字段不存在、重复或缺少值。");
    seen.add(id);
    const normalized = validateField(match.field, value, match.kind);
    if (normalized !== getValue(match.field, values)) count++;
    if (normalized === match.field.original) delete values[id];
    else values[id] = normalized;
  }
  return {values, count};
}

export async function makePackage(project) {
  const {blob, ...metadata} = project;
  const files = {"project.json": [strToU8(JSON.stringify(metadata, null, 2)), {level: 6}],
    "source.pdf": [new Uint8Array(await blob.arrayBuffer()), {level: 0}]};
  return new Promise((resolve, reject) => zip(files, (error, bytes) =>
    error ? reject(error) : resolve(new Blob([bytes], {type: "application/zip"}))));
}

export async function readPackage(file) {
  if (file.size > limit + 6 * 1024 * 1024) throw new Error("模板文件超过大小限制。");
  const raw = new Uint8Array(await file.arrayBuffer());
  const files = await new Promise((resolve, reject) => unzip(raw, {filter: info =>
    (info.name === "project.json" && info.originalSize < 6 * 1024 * 1024) ||
    (info.name === "source.pdf" && info.originalSize <= limit),
  }, (error, result) => error ? reject(error) : resolve(result)));
  if (!files["project.json"] || !files["source.pdf"]) throw new Error("文件缺少源 PDF 或模板数据。");
  const data = JSON.parse(strFromU8(files["project.json"]));
  if (data.format !== 1 || typeof data.title !== "string" || typeof data.filename !== "string" ||
      !/^[a-f\d]{64}$/.test(data.digest) || !Number.isInteger(data.pages) || data.pages < 1 ||
      !Array.isArray(data.regions) || data.regions.length > 2500 || !Array.isArray(data.scanned) ||
      !data.values || typeof data.values !== "object" || Array.isArray(data.values)) {
    throw new Error("此文件不是受支持的 ESG Studio 模板格式。");
  }
  const validIds = new Set();
  for (const region of data.regions) {
    if (!Number.isInteger(region.page) || region.page < 1 || region.page > data.pages ||
        !Array.isArray(region.box) || region.box.length !== 4 || !region.box.every(Number.isFinite) ||
        !["table", "field", "kpi", "bars", "trend", "donut", "scatter"].includes(region.kind) ||
        !Array.isArray(region.fields) || region.fields.length > 3000 || typeof region.title !== "string" ||
        (region.bound && (!["bars", "trend", "donut"].includes(region.kind) ||
          !/^#[\da-f]{6}$/i.test(region.bound.color) || typeof region.bound.enabled !== "boolean"))) {
      throw new Error("模板含有无法还原的数据区域。");
    }
    for (const field of region.fields) {
      if (!/^[a-z0-9]{3,28}$/.test(field.id) || validIds.has(field.id) ||
          ![field.x, field.y, field.w, field.size, field.maxWidth].every(Number.isFinite) ||
          typeof field.original !== "string" || typeof field.label !== "string" ||
          !["number", "text"].includes(field.type)) throw new Error("模板字段格式无效。");
      validIds.add(field.id);
      if (Object.hasOwn(data.values, field.id)) validateField(field, data.values[field.id], region.kind);
    }
  }
  if (Object.keys(data.values).some(id => !validIds.has(id))) throw new Error("模板中存在未绑定的字段。");
  return {...data, id: crypto.randomUUID(), updated: new Date().toISOString(),
    blob: new Blob([files["source.pdf"]], {type: "application/pdf"})};
}
