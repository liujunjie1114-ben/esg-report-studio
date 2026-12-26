import * as pdfjs from "./vendor/pdf.mjs";
import {PDFDocument, StandardFonts, rgb, degrees} from "./vendor/pdf-lib.mjs";
import {profiles} from "./profiles.js";

const asset = (name) => new URL("./vendor/" + name, import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = asset("pdf.worker.mjs");
export const limit = 90 * 1024 * 1024;
const fonts = 'Arial, "Microsoft YaHei", "PingFang SC", sans-serif';
const number = /^[+\-−]?(?:\d{1,3}(?:[,，\u00a0 ]\d{3})+|\d+)(?:[.．]\d+)?(?:\s*[%％])?$/;
const dash = /^[-–—/]+$/;
export const numeric = (s) => number.test(s.trim());
const numberOnly = (s) => s.trim().match(/^[+\-−]?(?:\d{1,3}(?:[,，]\d{3})+|\d+)(?:\.\d+)?/)?.[0];
export const decimal = (s) => Number(s.replace(/[,，\s%％]/g, "").replace("−", "-").replace("．", "."));
const format = (n, sample) => n.toLocaleString("en-US", {
  useGrouping: sample.includes(","), minimumFractionDigits: sample.split(".")[1]?.length || 0,
  maximumFractionDigits: sample.split(".")[1]?.length || 0,
});
const within = (item, box) => item.x + item.w / 2 >= box[0] && item.y >= box[1] &&
  item.x + item.w / 2 <= box[0] + box[2] && item.y <= box[1] + box[3];
const short = (text, length = 88) => text.trim().slice(0, length);

export async function loadSource(blob, password) {
  if (blob.size > limit) throw new Error("单个 PDF 最多 90 MB。");
  const bytes = await blob.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("");
  const task = pdfjs.getDocument({data: new Uint8Array(bytes), password,
    isEvalSupported: false, cMapUrl: asset("cmaps/"), cMapPacked: true,
    standardFontDataUrl: asset("standard_fonts/"), wasmUrl: asset("wasm/"),
    iccUrl: asset("iccs/"), useSystemFonts: true,
  });
  task.onPassword = (update) => update(new Error("请先用已知密码打开 PDF 并另存无密码副本。"));
  let doc;
  try {
    doc = await task.promise;
  } catch (error) {
    await task.destroy().catch(() => {});
    throw error;
  }
  return {doc, hash, profile: profiles[hash], pages: new Map(),
    close: () => task.destroy().catch(() => {})};
}

export async function pageInfo(source, index) {
  if (!source.pages.has(index)) {
    const pending = (async () => {
      const page = await source.doc.getPage(index);
      const viewport = page.getViewport({scale: 1});
      const {items} = await page.getTextContent();
      const text = items.flatMap(item => {
        if (!item.str?.trim()) return [];
        const [a, b, c, d, x, y] = pdfjs.Util.transform(viewport.transform, item.transform);
        if (Math.abs(b) > Math.abs(a) * 0.18) return [];
        const size = Math.hypot(c, d) || item.height;
        return [{s: item.str.trim(), x, y, w: item.width, size}];
      });
      return {page, width: viewport.width, height: viewport.height, text};
    })();
    source.pages.set(index, pending);
    void pending.catch(() => source.pages.delete(index));
  }
  return source.pages.get(index);
}

function rowsOf(items, tolerance = 3.4) {
  const rows = [];
  for (const item of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.at(-1);
    if (row && Math.abs(row.y - item.y) <= tolerance) row.items.push(item);
    else rows.push({y: item.y, items: [item]});
  }
  for (const row of rows) {
    const merged = [];
    for (const item of row.items.sort((a, b) => a.x - b.x)) {
      const last = merged.at(-1);
      const gap = last ? item.x - last.x - last.w : 99;
      if (last && gap >= -0.7 && gap < 4 && Math.abs(last.size - item.size) < 0.7 &&
          !numeric(last.s) && !numeric(item.s)) {
        last.w = item.x + item.w - last.x;
        last.s += (gap > 1.5 && /[a-z]$/i.test(last.s) ? " " : "") + item.s;
      } else merged.push({...item});
    }
    row.items = merged;
  }
  return rows;
}

function fieldOf(item, label, settings = {}) {
  const s = settings.value ?? item.s;
  const ratio = Math.min(1, s.length / item.s.length);
  const width = Math.max(item.size / 3, settings.width ?? item.w * ratio);
  return {label: short(label || "字段"), original: s, unit: settings.unit || "",
    type: settings.type || (numeric(s) || dash.test(s) ? "number" : "text"),
    x: item.x, y: item.y, w: width, size: item.size, align: settings.align || "left",
    maxWidth: settings.maxWidth || width + 13, period: settings.period || "",
    ...(settings.color ? {color: settings.color} : {})};
}

function fieldsForTable(spec, items) {
  const result = [];
  const rows = rowsOf(items);
  for (const row of rows) {
    const [left, right] = spec.columns;
    const labels = row.items.filter(item => item.x < left - 2 && !numeric(item.s));
    if (!labels.length) continue;
    const label = labels.at(-1).s;
    const closeRows = rows.filter(other => Math.abs(row.y - other.y) <= 6);
    const candidates = closeRows.flatMap(other => other.items).filter(item => {
      if (item.x < left || item.x > right || (!numeric(item.s) && !dash.test(item.s))) return false;
      if (spec.years && String(spec.years[0]) === item.s && row.y < spec.box[1] + 28) return false;
      return true;
    });
    if (!candidates.some(item => numeric(item.s))) continue;
    for (const [index, item] of candidates.entries()) {
      const column = spec.centers?.map(x => Math.abs(x - item.x - item.w / 2))
        .reduce((best, distance, i, all) => distance < all[best] ? i : best, 0);
      const next = row.items.find(part => part.x > item.x + item.w + 3);
      const unit = label.match(/[（(]([^）)]+)[）)]\s*$/)?.[1] ||
        (next && !numeric(next.s) && next.s.length < 25 ? next.s : "");
      result.push(fieldOf(item, label, {unit, align: spec.centers ? "center" : "left",
        period: spec.years?.[column ?? index], maxWidth: spec.centers ? 52 :
          Math.max(item.w, Math.min(102, (next?.x ?? right + 12) - item.x - 3))}));
    }
  }
  return result.filter((item, index) => result.findIndex(other => item.x === other.x && item.y === other.y) === index);
}

function nearest(items, x, y, predicate) {
  return items.filter(predicate).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
}

function fieldsForPlot(spec, all, items) {
  if (spec.kind === "scatter") {
    const [x, y, w, h] = spec.axes;
    return items.filter(item => /^[1-9]\d?$/.test(item.s) &&
      spec.groupIds.some(ids => ids.includes(Number(item.s)))).sort((a, b) => Number(a.s) - Number(b.s))
      .flatMap(item => {
        const group = spec.groupIds.findIndex(ids => ids.includes(Number(item.s)));
        const point = [item.x + item.w / 2, item.y - item.size * 0.33];
        const coordinates = [(point[0] - x) / w * 100, (y + h - point[1]) / h * 100];
        return coordinates.map((value, index) => ({...fieldOf(item, "议题 " + item.s +
          (index === 0 ? " · 横轴" : " · 纵轴"), {
          value: value.toFixed(1), type: "number", unit: "相对坐标", color: spec.groups[group],
        }), point, pointLabel: item.s}));
      });
  }
  if (spec.kind === "trend") {
    return spec.xs.flatMap((x, index) => {
      const item = items.filter(i => numeric(i.s) && !/^20\d{2}$/.test(i.s) &&
        Math.abs(i.x + i.w / 2 - x) < 12 && i.y < spec.box[1] + 146)[0];
      const period = items.find(i => /^20\d{2}$/.test(i.s) && Math.abs(i.x + i.w / 2 - x) < 12)?.s;
      return item ? [fieldOf(item, period || String(index + 1), {period, unit: spec.unit})] : [];
    });
  }
  if (spec.kind === "bars") {
    return spec.ys.flatMap(y => {
      const value = nearest(items, spec.end, y, item => Math.abs(item.y - y) < 8 && item.x > spec.start && numeric(item.s));
      const label = items.filter(item => item.x + item.w <= spec.start && Math.abs(item.y - y) < 8).at(-1);
      return value ? [fieldOf(value, label?.s, {unit: "persons"})] : [];
    });
  }
  return spec.positions.flatMap(([x, y], index) => {
    const item = nearest(all, x, y, part => Math.abs(part.x - x) < 12 && Math.abs(part.y - y) < 14 && numberOnly(part.s));
    if (!item) return [];
    const value = numberOnly(item.s);
    const field = fieldOf(item, "Scope " + (index + 1), {value, unit: spec.unit, type: "number",
      maxWidth: item.w + 15, color: spec.colors[index]});
    const [px, py] = spec.percent[index];
    const share = nearest(all, px, py, part => Math.abs(part.x - px) < 12 && Math.abs(part.y - py) < 13 && /%$/.test(part.s));
    // Replace the complete source amount, including its unit, as a single run.
    field.w = item.w;
    field.maxWidth = item.w + 25;
    field.amountSuffix = " tCO₂";
    if (share) field.share = fieldOf(share, field.label, {color: field.color, maxWidth: share.w + 10});
    return [field];
  });
}

function fieldsForKpi(spec, items) {
  const values = items.filter(item => item.size >= spec.minimum && numberOnly(item.s));
  return values.map(item => {
    const before = items.filter(part => part.size < item.size && part.y < item.y - 4 &&
      part.y > item.y - 52 && Math.abs(part.x - item.x) < 45 && !numeric(part.s));
    const unitPart = items.find(part => part.x >= item.x + item.w - 1 &&
      part.x <= item.x + item.w + 3 && Math.abs(part.y - item.y) < 7 && part.size < item.size);
    const value = numberOnly(item.s);
    return fieldOf(item, before.at(-1)?.s || spec.title, {
      value, unit: item.s.slice(value.length).trim() || unitPart?.s,
      maxWidth: unitPart ? item.w + 1 : item.w + 16, type: "number",
    });
  });
}

function genericTables(text, info) {
  const lanes = info.width / info.height > 1.32 ? [0, info.width / 2] : [0];
  const specs = [];
  for (const left of lanes) {
    const right = left + info.width / lanes.length;
    const rows = rowsOf(text.filter(item => item.x >= left + 17 && item.x < right - 12))
      .filter(row => row.items.length >= 2);
    let chain = [];
    const flush = () => {
      if (chain.length >= 3) {
        const fields = chain.flatMap(({label, values}) => values.map((value, index) => fieldOf(value,
          values.length > 1 ? label.s + " · " + (index + 1) : label.s, {
            maxWidth: Math.max(value.w, Math.min(60, (values[index + 1]?.x ?? right) - value.x - 4)),
          })));
        const first = chain[0];
        const minX = Math.min(...chain.map(row => row.label.x));
        const maxX = Math.max(...fields.map(field => field.x + field.w));
        specs.push({title: "待核对数据 · " + short(first.label.s, 32), kind: "table", fields, review: true,
          box: [minX - 6, first.y - 15, maxX - minX + 12, chain.at(-1).y - first.y + 23]});
      }
      chain = [];
    };
    for (const row of rows) {
      const label = row.items.find(item => !numeric(item.s) && item.s.length > 1);
      const values = label ? row.items.filter(item => item.x > label.x + label.w && numeric(item.s)) : [];
      const previous = chain.at(-1);
      if (!values.length || (previous && (row.y - previous.y > 48 ||
        Math.abs(values[0].x - previous.values[0].x) > 28))) flush();
      if (values.length) chain.push({y: row.y, label, values});
    }
    flush();
  }
  return specs;
}

export async function analyzePage(source, index, generic = true) {
  const info = await pageInfo(source, index);
  const specs = source.profile?.pages[index];
  const regions = specs ? specs.map(spec => {
    const items = info.text.filter(item => within(item, spec.box));
    const fields = spec.kind === "table" ? fieldsForTable(spec, items) :
      spec.kind === "kpi" ? fieldsForKpi(spec, items) : fieldsForPlot(spec, info.text, items);
    return {...spec, fields, review: false};
  }) : generic ? genericTables(info.text, info) : [];
  return regions.filter(region => region.fields.length).map((region, position) => ({
    ...region, page: index, id: "p" + index + "r" + (position + 1),
    fields: region.fields.map((field, fieldIndex) => ({...field, id: "p" + index + "r" + (position + 1) + "f" + (fieldIndex + 1)})),
  }));
}

export async function manualRegion(source, index, box) {
  const info = await pageInfo(source, index);
  const items = info.text.filter(item => within(item, box));
  const code = "m" + crypto.randomUUID().replaceAll("-", "").slice(0, 14);
  const fields = items.map((item, i) => ({...fieldOf(item, item.s, {
    maxWidth: Math.max(item.w, box[0] + box[2] - item.x),
  }), id: code + "f" + (i + 1)}));
  if (!fields.length) {
    const size = Math.max(6, Math.min(28, box[3] * 0.55));
    fields.push({id: code + "f1", label: "替换区域文字", original: "", unit: "", type: "text",
      x: box[0] + 2, y: box[1] + size + 2, size, w: box[2] - 4, maxWidth: box[2] - 4,
      color: "#263e3a", manualBox: box});
  }
  return {page: index, id: code, kind: "field", title: "圈选字段", box, fields, review: false};
}

export function bindPlot(region, title, kind, color, raw) {
  if (!title.trim()) throw new Error("请输入图表名称。");
  if (region.box[2] < 55 || region.box[3] < 48) throw new Error("选区过小，请圈出图形及数据标注。");
  if (!["bars", "trend", "donut"].includes(kind) || !/^#[\da-f]{6}$/i.test(color)) throw new Error("请选择图形和颜色。");
  const rows = raw.trim().split(/\r?\n/).filter(line => line.trim());
  if (rows.length < 2 || rows.length > 16) throw new Error("请输入 2–16 组数据，每行两列。");
  const data = rows.map((line, index) => {
    const [label, ...valueParts] = line.includes("\t") ? line.split("\t") : line.split(/[,，]/);
    const value = valueParts.join(",").trim();
    if (!label.trim() || !numeric(value) || Math.abs(decimal(value)) > 1e15) {
      throw new Error("第 " + (index + 1) + " 行需要有效标签和数值。");
    }
    if (kind !== "trend" && decimal(value) < 0) throw new Error("柱形图和环形图接受非负值。");
    return [short(label, 48), value];
  });
  const [x, y] = region.box;
  const fields = data.map(([label, value], index) => ({id: region.id + "f" + (index + 1),
    ...fieldOf({s: value, x, y, w: 10, size: 9}, label, {type: "number"}),
  }));
  return {...region, title: title.trim(), kind, fields, bound: {color, enabled: true}};
}

export function getValue(field, values) { return values[field.id] ?? field.original; }

export function validateField(field, draft, kind) {
  const value = draft.trim();
  if (value === field.original) return value;
  if (!value || value.length > 180) throw new Error("请输入 1–180 个字符。");
  if (field.type === "number" && !numeric(value) && !(kind === "table" && dash.test(value))) {
    throw new Error("请填数字，可用小数、千位分隔符和百分号。");
  }
  if (["bars", "donut"].includes(kind) && (decimal(value) < 0 || /[%％]/.test(value))) {
    throw new Error("请输入非负原始数值，比例由图表自动计算。");
  }
  if (kind === "scatter" && (decimal(value) < 0 || decimal(value) > 100 || /[%％]/.test(value))) {
    throw new Error("相对坐标范围为 0–100。");
  }
  if (numeric(value) && Math.abs(decimal(value)) > 1e15) throw new Error("数值超出可绘制范围。");
  return value;
}

function pixel(ctx, x, y) {
  const sx = Math.min(ctx.canvas.width - 1, Math.max(0, Math.round(x)));
  const sy = Math.min(ctx.canvas.height - 1, Math.max(0, Math.round(y)));
  return "#" + [...ctx.getImageData(sx, sy, 1, 1).data].slice(0, 3).map(i => i.toString(16).padStart(2, "0")).join("");
}

function ink(ctx, field, scale, background) {
  const scores = new Map();
  const bg = background.match(/\w\w/g).map(v => parseInt(v, 16));
  for (let i = 1; i <= 12; i++) {
    for (let j = 1; j <= 7; j++) {
      const color = pixel(ctx, (field.x + field.w * i / 13) * scale,
        (field.y - field.size * j / 9) * scale);
      const parts = color.match(/\w\w/g).map(v => parseInt(v, 16));
      const distance = parts.reduce((sum, value, n) => sum + Math.abs(bg[n] - value), 0);
      scores.set(color, (scores.get(color) || 0) + (distance > 85 ? distance : 0));
    }
  }
  return [...scores.entries()].sort((a, b) => b[1] - a[1])[0]?.[1] > 0 ?
    [...scores.entries()].sort((a, b) => b[1] - a[1])[0][0] : "#3e3a39";
}

function textAt(ctx, value, x, y, size, color, align = "left", maxWidth) {
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.font = size + "px " + fonts;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y, maxWidth ?? 1000);
}

function replaceField(ctx, field, value, scale) {
  const box = field.manualBox || [field.x - 0.65, field.y - field.size * 0.83 - 1,
    field.w + (field.amountSuffix ? field.size * 0.48 : 1.3), field.size * 1.07 + 1.7];
  const bg = pixel(ctx, (box[0] - 1.2) * scale, (box[1] + box[3] * 0.5) * scale);
  const color = field.color || ink(ctx, field, scale, bg);
  if (!field.manualBox && !field.amountSuffix) {
    // Copy a clear strip beside the value to retain nearby tints and gradients.
    const strip = 1.1;
    ctx.drawImage(ctx.canvas, Math.max(0, box[0] - strip) * scale, box[1] * scale,
      strip * scale, box[3] * scale, ...box);
  } else {
    ctx.fillStyle = bg;
    ctx.fillRect(...box);
  }
  textAt(ctx, value + (field.amountSuffix || ""), field.x + (field.align === "center" ? field.w / 2 : 0),
    field.y, field.size, color, field.align, field.maxWidth);
}

function drawTrend(ctx, region, values, scale) {
  const pairs = region.fields.map(field => [field, getValue(field, values)]);
  const [x, y, w] = region.box;
  const floor = y + 152;
  const data = pairs.map(([, v]) => decimal(v));
  const original = region.fields.map(field => decimal(field.original));
  const low = Math.min(...original), high = Math.max(...original);
  const originalTop = Math.min(...region.fields.map(field => field.y)) + 15;
  const originalBottom = Math.max(...region.fields.map(field => field.y)) + 15;
  const lower = Math.min(low, ...data), upper = Math.max(high, ...data);
  const fit = (value) => lower === upper ? y + 78 : originalTop +
    (upper - value) / (upper - lower) * (originalBottom - originalTop);
  const points = pairs.map(([field], i) => [region.xs[i], fit(data[i])]);
  ctx.fillStyle = pixel(ctx, (x + 3) * scale, (y + 9) * scale);
  ctx.fillRect(x, y + 3, w, 148);
  const wash = ctx.createLinearGradient(0, y + 30, 0, floor);
  wash.addColorStop(0, "#fff7f6"); wash.addColorStop(1, "#fff5f500");
  ctx.beginPath();
  points.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
  ctx.lineTo(points.at(-1)[0], floor); ctx.lineTo(points[0][0], floor); ctx.closePath();
  ctx.fillStyle = wash; ctx.fill();
  ctx.beginPath();
  points.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
  ctx.strokeStyle = "#efbcaf"; ctx.lineWidth = 1; ctx.stroke();
  points.forEach(([px, py], i) => {
    ctx.beginPath(); ctx.arc(px, py, 4.6, 0, 2 * Math.PI);
    ctx.fillStyle = "#fff"; ctx.fill();
    ctx.beginPath(); ctx.arc(px, py, 3.35, 0, 2 * Math.PI);
    ctx.fillStyle = "#d94747"; ctx.fill();
    textAt(ctx, pairs[i][1], px, py - 15, 10, i === points.length - 1 ? "#da4747" : "#3e3a39", "center", 61);
  });
}

function drawBars(ctx, region, values, scale) {
  const {start, end, axisY} = region;
  const data = region.fields.map(field => decimal(getValue(field, values)));
  const max = Math.max(1500, Math.ceil(Math.max(...data) / 500) * 500);
  const chartWidth = 265;
  region.fields.forEach((field, index) => {
    if (max === 1500 && getValue(field, values) === field.original) return;
    const clearEnd = Math.min(region.box[0] + region.box[2], field.x + field.w + 2);
    healStrip(ctx, [start + 0.5, field.y - 9.5, clearEnd - start, 13.5], scale);
    const length = Math.max(0, chartWidth * data[index] / max);
    ctx.fillStyle = "#48c5bf"; ctx.fillRect(start, field.y - 7.6, length, 9);
    textAt(ctx, getValue(field, values), start + length + 6, field.y, 9, "#5bd0ca", "left", 38);
  });
  if (max !== 1500) {
    const left = start - 11;
    healStrip(ctx, [left, axisY - 7.5, end - left, 10.5], scale);
    for (let i = 0; i <= 5; i++) textAt(ctx, format(max * i / 5, "0"),
      start + chartWidth * i / 5, axisY, 9, "#fff", "center");
  }
}

function healStrip(ctx, box, scale) {
  const [x, y, w, h] = box.map(value => Math.round(value * scale));
  if (w < 1 || h < 2) return;
  const top = ctx.getImageData(x, y - 1, w, 1).data;
  const bottom = ctx.getImageData(x, y + h, w, 1).data;
  const repair = ctx.createImageData(w, h);
  for (let row = 0; row < h; row++) {
    const t = (row + 1) / (h + 1);
    for (let i = 0; i < top.length; i++) repair.data[row * top.length + i] = top[i] * (1 - t) + bottom[i] * t;
  }
  ctx.putImageData(repair, x, y);
}

function drawDonut(ctx, region, values, scale) {
  const quantities = region.fields.map(field => decimal(getValue(field, values)));
  const total = quantities.reduce((sum, n) => sum + n, 0);
  const [x, y, r, width] = region.ring;
  ctx.beginPath(); ctx.arc(x, y, r + 1.1, 0, Math.PI * 2);
  ctx.fillStyle = pixel(ctx, (x - r - 3) * scale, (y + 15) * scale); ctx.fill();
  let angle = -Math.PI / 2;
  region.fields.forEach((field, index) => {
    const ratio = total ? quantities[index] / total : 0;
    if (ratio) {
      ctx.beginPath(); ctx.lineWidth = width;
      ctx.strokeStyle = field.color;
      const gap = Math.min(0.015, ratio * Math.PI / 3);
      ctx.arc(x, y, r - width / 2, angle + gap, angle + ratio * 2 * Math.PI - gap);
      ctx.stroke();
      angle += ratio * 2 * Math.PI;
    }
    if (field.share) replaceField(ctx, field.share, (ratio * 100).toFixed(2) + "%", scale);
    if (getValue(field, values) !== field.original) replaceField(ctx, field, getValue(field, values), scale);
  });
}

function drawScatter(ctx, region, values, scale) {
  const [x, y, w, h] = region.axes;
  const {radius} = region;
  const pairs = [];
  for (let index = 0; index < region.fields.length; index += 2) {
    const [horizontal, vertical] = region.fields.slice(index, index + 2);
    if (!vertical || (getValue(horizontal, values) === horizontal.original &&
        getValue(vertical, values) === vertical.original)) continue;
    pairs.push([horizontal, vertical]);
  }
  for (const [field] of pairs) {
    const [px, py] = field.point;
    const sample = radius + 2.1;
    ctx.beginPath(); ctx.arc(px, py, radius + 1.1, 0, 2 * Math.PI);
    const colors = [[px, py - sample], [px - sample, py], [px + sample, py], [px, py + sample]]
      .map(([sx, sy]) => pixel(ctx, sx * scale, sy * scale));
    const fill = colors.find(color => !region.groups.includes(color)) || "#f8fcfa";
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  for (const [horizontal, vertical] of pairs) {
    const [px, py] = [x + radius + (w - radius * 2) * decimal(getValue(horizontal, values)) / 100,
      y + h - radius - (h - radius * 2) * decimal(getValue(vertical, values)) / 100];
    ctx.beginPath(); ctx.arc(px, py, radius, 0, 2 * Math.PI);
    ctx.fillStyle = horizontal.color; ctx.fill();
    textAt(ctx, horizontal.pointLabel, px, py + 3, 9, "#fff", "center");
  }
  ctx.restore();
}

function drawBoundPlot(ctx, region, values, scale) {
  const [x, y, w, h] = region.box;
  const accent = region.bound.color;
  const data = region.fields.map(field => [field.label, getValue(field, values)]);
  const numbers = data.map(([, value]) => decimal(value));
  const bg = pixel(ctx, (x + 2) * scale, (y + 2) * scale);
  const channels = bg.match(/\w\w/g).map(value => parseInt(value, 16));
  const dark = (channels[0] * 0.21 + channels[1] * 0.72 + channels[2] * 0.07) < 110;
  const ink = dark ? "#f1f4ed" : "#263d34";
  const rule = dark ? "#cdd9d38c" : "#4660554f";
  const gap = Math.min(18, h * 0.13, w * 0.07);
  const font = Math.max(5, Math.min(12, h / (data.length * 1.7 + 3), w / 23));
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = bg; ctx.fillRect(x, y, w, h);
  if (region.kind === "bars") {
    const left = x + w * 0.32, right = x + w * 0.21;
    const span = w * 0.68 - right - gap;
    const height = (h - gap * 2) / data.length;
    const max = Math.max(1, ...numbers);
    data.forEach(([label, value], i) => {
      const top = y + gap + height * (i + 0.5);
      const length = numbers[i] / max * span;
      textAt(ctx, label, left - 5, top + font * 0.34, font, ink, "right", left - x - gap);
      ctx.fillStyle = accent; ctx.fillRect(left, top - height * 0.25, length, height * 0.5);
      textAt(ctx, value, left + length + 5, top + font * 0.34, font, ink, "left", right - 6);
    });
  } else if (region.kind === "trend") {
    const min = Math.min(...numbers), max = Math.max(...numbers);
    const axis = y + h - gap - font * 1.45;
    const usable = Math.max(10, h - gap * 2 - font * 3.1);
    const points = data.map((_, i) => [x + gap * 1.8 + (w - gap * 3.6) * i / (data.length - 1),
      axis - 7 - (max === min ? 0.5 : (numbers[i] - min) / (max - min)) * usable]);
    ctx.beginPath(); ctx.moveTo(x + gap, axis); ctx.lineTo(x + w - gap, axis);
    ctx.strokeStyle = rule; ctx.lineWidth = 0.65; ctx.stroke();
    ctx.beginPath();
    points.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
    ctx.strokeStyle = accent; ctx.lineWidth = 1.4; ctx.stroke();
    points.forEach(([px, py], i) => {
      ctx.beginPath(); ctx.arc(px, py, Math.min(3.8, font * 0.29), 0, Math.PI * 2);
      ctx.fillStyle = accent; ctx.fill();
      const slot = (w - gap * 2) / data.length;
      textAt(ctx, data[i][0], px, axis + font * 1.2, font, ink, "center", slot);
      textAt(ctx, data[i][1], px, py - 6, font, ink, "center", slot);
    });
  } else {
    const colors = [accent, "#ad8845", "#5c78a1", "#9f7587", "#81955d", "#ab7354"];
    const sum = numbers.reduce((total, n) => total + n, 0);
    const radius = Math.min(w * 0.2, (h - gap * 2) * 0.43);
    const cx = x + w * 0.27, cy = y + h * 0.5;
    const row = (h - gap * 2) / data.length;
    let angle = -Math.PI / 2;
    data.forEach(([label], i) => {
      const portion = sum > 0 ? numbers[i] / sum : 0;
      const color = colors[i % colors.length];
      ctx.strokeStyle = color; ctx.lineWidth = radius * 0.32;
      if (portion > 0) {
        ctx.beginPath(); ctx.arc(cx, cy, radius, angle, angle + 2 * Math.PI * portion); ctx.stroke();
        angle += 2 * Math.PI * portion;
      }
      const middle = y + gap + row * (i + 0.5);
      ctx.fillStyle = color; ctx.fillRect(x + w * 0.52, middle - font * 0.42, font * 0.55, font * 0.55);
      textAt(ctx, label, x + w * 0.52 + font, middle + font * 0.22, font, ink, "left", w * 0.28 - font);
      textAt(ctx, (portion * 100).toFixed(1) + "%", x + w - gap * 0.75, middle + font * 0.22, font, ink, "right", w * 0.17);
    });
  }
  ctx.restore();
}

function regionChanged(region, values) {
  return region.bound?.enabled || region.fields.some(field => getValue(field, values) !== field.original);
}

export async function renderPage(source, index, canvas, maxWidth, regions = [], values = {}, original = false) {
  const {page, width, height} = await pageInfo(source, index);
  const scale = Math.min(maxWidth / width, 4700 / height);
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext("2d", {alpha: false, willReadFrequently: true});
  await page.render({canvas, canvasContext: ctx, viewport: page.getViewport({scale}),
    annotationMode: pdfjs.AnnotationMode.ENABLE}).promise;
  if (original) return;
  ctx.save(); ctx.scale(scale, scale);
  for (const region of regions) {
    if (!regionChanged(region, values)) continue;
    if (region.bound) drawBoundPlot(ctx, region, values, scale);
    else if (region.kind === "trend" && region.fields.length === 3) drawTrend(ctx, region, values, scale);
    else if (region.kind === "bars") drawBars(ctx, region, values, scale);
    else if (region.kind === "donut" && region.fields.length === 3) drawDonut(ctx, region, values, scale);
    else if (region.kind === "scatter") drawScatter(ctx, region, values, scale);
    else for (const field of region.fields) {
      const value = getValue(field, values);
      if (value !== field.original) replaceField(ctx, field, value, scale);
    }
  }
  ctx.restore();
}

export async function exportPdf(project, source, order, progress) {
  const changed = new Set(project.regions.flatMap(region =>
    regionChanged(region, project.values) ? [region.page] : []));
  const all = Array.from({length: source.doc.numPages}, (_, i) => i + 1);
  if (!changed.size && JSON.stringify(order) === JSON.stringify(all)) return project.blob;
  const raw = await project.blob.arrayBuffer();
  const original = await PDFDocument.load(raw, {updateMetadata: false});
  const pdf = JSON.stringify(order) === JSON.stringify(all) ? original : await PDFDocument.create();
  if (pdf !== original) pdf.setTitle(project.title);
  const surface = document.createElement("canvas");
  try {
    for (const [i, index] of order.entries()) {
      progress(i + 1, order.length);
      if (!changed.has(index)) {
        if (pdf !== original) pdf.addPage((await pdf.copyPages(original, [index - 1]))[0]);
        continue;
      }
      const info = await pageInfo(source, index);
      await renderPage(source, index, surface, Math.min(4200, info.width * 3),
        project.regions.filter(region => region.page === index), project.values);
      const blob = await new Promise((resolve, reject) => surface.toBlob(
        value => value ? resolve(value) : reject(new Error("页面栅格化失败")), "image/jpeg", 0.98));
      const image = await pdf.embedJpg(await blob.arrayBuffer());
      let page;
      if (pdf === original) {
        page = pdf.getPage(i);
        const angle = page.getRotation().angle;
        const crop = page.getCropBox();
        // Remove old page commands so an updated value cannot be found by
        // selecting invisible source text under the preview.
        const {PDFName} = await import("./vendor/pdf-lib.mjs");
        page.node.delete(PDFName.of("Contents"));
        page.node.delete(PDFName.of("Annots"));
        const rotations = {
          0: [crop.x, crop.y], 90: [crop.x + crop.width, crop.y],
          180: [crop.x + crop.width, crop.y + crop.height], 270: [crop.x, crop.y + crop.height],
        };
        const [x, y] = rotations[((angle % 360) + 360) % 360] || rotations[0];
        page.drawImage(image, {x, y, width: info.width, height: info.height, rotate: degrees(angle)});
      } else {
        page = pdf.addPage([info.width, info.height]);
        page.drawImage(image, {x: 0, y: 0, width: info.width, height: info.height});
      }
      surface.width = 1; surface.height = 1;
    }
    return new Blob([await pdf.save()], {type: "application/pdf"});
  } finally {
    surface.width = 1; surface.height = 1;
  }
}

export async function demoPdf() {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const C = {paper: rgb(0.97, 0.96, 0.93), ink: rgb(0.09, 0.19, 0.17),
    sage: rgb(0.25, 0.4, 0.35), light: rgb(0.87, 0.9, 0.83), rule: rgb(0.77, 0.81, 0.74)};
  const W = 920, H = 650;
  const rect = (p, x, y, w, h, color) => p.drawRectangle({x, y: H-y-h, width:w, height:h, color});
  const t = (p, msg, x, y, size, font = regular, color = C.ink) =>
    p.drawText(msg, {x, y:H-y, size, font, color});
  const line = (p, x, y, end) => p.drawLine({start:{x,y:H-y}, end:{x:end,y:H-y}, thickness:0.7, color:C.rule});
  const add = (n) => {
    const p = pdf.addPage([W,H]); rect(p,0,0,W,H,C.paper);
    t(p, "FIELDWORK  /  SUSTAINABILITY REPORT", 49, 43, 10, bold, C.sage);
    t(p, "FISCAL YEAR 2025", 758, 43, 9, regular, C.sage); line(p,49,57,871);
    line(p,49,604,871); t(p,"FIELDWORK MATERIALS",49,622,9,bold,C.sage);
    t(p,"0" + n,851,622,10,bold,C.sage); return p;
  };
  const p1 = add(1);
  t(p1,"A lighter",48,175,72,serif); t(p1,"footprint.",48,253,72,serif);
  t(p1,"A report on materials, energy and the people",52,301,13,regular,C.sage);
  t(p1,"building a more resourceful industry.",52,320,13,regular,C.sage);
  for (let i = 0; i < 12; i++) p1.drawEllipse({x:680,y:330,xScale:60+i*11,yScale:39+i*10,
    rotate:degrees(-24+i*3),borderWidth:0.8,borderColor:C.sage});
  rect(p1,49,406,385,109,C.light);
  t(p1,"2025  /  REPORTING BOUNDARY",65,434,9,bold,C.sage);
  t(p1,"Manufacturing and distribution operations",65,470,13);
  t(p1,"under operational control.",65,490,13);
  const p2 = add(2);
  t(p2,"Operations & climate",48,119,47,serif);
  t(p2,"Resource use and greenhouse gas emissions across our operating sites.",51,149,12,regular,C.sage);
  const rows = [["Electricity purchased","18,426","20,308","23,154"],
    ["Renewable electricity","42.6%","35.4%","28.9%"],["Scope 1 emissions","2,148","2,311","2,490"],
    ["Scope 2 emissions","7,581","8,263","9,158"],["Water withdrawal","52,412","53,791","55,286"],
    ["Materials recovered","3,218","2,862","2,461"]];
  rect(p2,49,206,821,38,C.ink);
  ["Metric", "2025", "2024", "2023"].forEach((s,i) => t(p2,s,[65,459,614,761][i],229,11,bold,C.paper));
  rows.forEach((row,i) => {
    const y=244+i*41;
    if (i%2===0) rect(p2,49,y,821,41,C.light);
    line(p2,49,y+41,870);
    row.forEach((s,n) => t(p2,s,[65,459,614,761][n],y+25,12,n ? regular : bold));
  });
  t(p2,"BOUNDARY NOTES",51,539,9,bold,C.sage);
  t(p2,"Electricity in MWh. Emissions in tCO2e. Water in m3. Recovered materials in tonnes.",51,562,11,regular,C.sage);
  const p3 = add(3);
  t(p3,"People & capability",48,119,47,serif);
  t(p3,"Workforce and learning benchmarks for the reporting year.",51,149,12,regular,C.sage);
  const people = [["Employees","1,372","1,249","1,164"],["Training hours","24,720","21,184","18,618"],
    ["Training hours per employee","18.0","17.0","16.0"],["Internal promotions","96","81","73"]];
  rect(p3,49,206,821,38,C.ink);
  ["Metric", "2025", "2024", "2023"].forEach((s,i) => t(p3,s,[65,459,614,761][i],229,11,bold,C.paper));
  people.forEach((row,i) => {
    const y=244+i*30;
    if (i%2===0) rect(p3,49,y,821,30,C.light);
    line(p3,49,y+30,870);
    row.forEach((s,n) => t(p3,s,[65,459,614,761][n],y+20,12,n ? regular : bold));
  });
  return new Blob([await pdf.save()], {type:"application/pdf"});
}
