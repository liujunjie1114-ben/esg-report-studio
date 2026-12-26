import {analyzePage, bindPlot, demoPdf, exportPdf, getValue, loadSource, manualRegion, pageInfo, renderPage, validateField} from "./pdf.js";
import {demoProfile, kinds} from "./profiles.js";
import {makeCsv, makePackage, projectFor, projects, readCsv, readPackage} from "./projects.js";

const $ = (name) => document.getElementById(name);
const paths = {
  chevron: '<path d="m6 9 6 6 6-6"/>', left: '<path d="m15 6-6 6 6 6"/>', right: '<path d="m9 6 6 6-6 6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
  upload: '<path d="M12 16V4m-4 4 4-4 4 4M5 14v5h14v-5"/>',
  export: '<path d="M12 4v12m-4-4 4 4 4-4M5 15v5h14v-5"/>',
  filter: '<path d="M4 6h16M7 12h10m-7 6h4"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>',
  layers: '<path d="m12 4 8 5-8 5-8-5 8-5Zm-8 9 8 5 8-5M4 17l8 5 8-5"/>',
  compare: '<path d="M4 6h16v12H4zM12 4v16m-5-9 2 1-2 1m10-2-2 1 2 1"/>',
  select: '<path d="M8 5H5v3m11-3h3v3m0 8v3h-3m-8 0H5v-3m3-4h8m-4-4v8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
  lock: '<rect x="6" y="10" width="12" height="10" rx="2"/><path d="M9 10V7a3 3 0 0 1 6 0v3m-3 4v2"/>',
  link: '<path d="m10 8 2-2a4 4 0 0 1 6 6l-2 2m-2 2-2 2a4 4 0 0 1-6-6l2-2m1 5 6-6"/>',
  scan: '<path d="M5 9V5h4m6 0h4v4m0 6v4h-4m-6 0H5v-4m3-3h8"/>',
  folder: '<path d="M3 7h7l2 2h9l-2 10H3z"/>',
  table: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16M4 14h16m-9-4v9"/>',
  kpi: '<path d="M4 6h7v5H4zM13 6h7v5h-7zM4 13h7v5H4zM13 13h7v5h-7z"/>',
  bars: '<path d="M4 4v16h16M7 8h9m-9 4h12m-12 4h5"/>',
  trend: '<path d="M4 5v14h16M7 15l4-5 3 2 5-6"/>',
  donut: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 4v4m4 4h4"/>',
  scatter: '<path d="M4 5v15h16"/><circle cx="9" cy="14" r="1.2"/><circle cx="13" cy="11" r="1.2"/><circle cx="17" cy="7" r="1.2"/>',
  field: '<path d="M5 6h14M5 11h10M5 16h14"/>',
  reset: '<path d="M4 10a8 8 0 1 1 1 7M4 5v5h5"/>',
};
const icon = (name) => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">' + paths[name] + "</svg>";
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad = (n) => String(n).padStart(2, "0");
const state = {project: null, source: null, catalog: [], active: null, original: false,
  marking: false, focus: false, zoom: null, filter: "", busy: false, task: 0, epoch: 0, info: null};
let thumbObserver, thumbQueue = [], thumbRunning = false, saveTimer, saveTail = Promise.resolve(), nameAction, plotDraft;
let fieldFilter = "", fieldOffset = 0, resizeId;

for (const node of document.querySelectorAll("[data-icon]")) node.innerHTML = icon(node.dataset.icon);
$("legacy-link").hidden = !["127.0.0.1", "localhost"].includes(location.hostname) || !location.search.includes("local=1");

function toast(text, error = false) {
  const node = document.createElement("div");
  node.className = "toast" + (error ? " error" : "");
  node.textContent = text;
  $("notifications").append(node);
  window.setTimeout(() => node.remove(), error ? 6200 : 3500);
}

function status(text, error = false) {
  $("save-status").replaceChildren(document.createElement("i"), document.createTextNode(text));
  $("save-status").classList.toggle("warning", error);
}

function updateCatalog(project) {
  const i = state.catalog.findIndex(p => p.id === project.id);
  if (i >= 0) state.catalog[i] = project;
  else state.catalog.unshift(project);
}

function record() {
  if (!state.project) return;
  clearTimeout(saveTimer);
  state.project.updated = new Date().toISOString();
  status("保存中");
  saveTimer = setTimeout(save, 360);
}

function save() {
  clearTimeout(saveTimer); saveTimer = undefined;
  const project = state.project;
  if (!project) return saveTail;
  const snapshot = structuredClone(project);
  updateCatalog(project);
  saveTail = saveTail.then(() => projects.put(snapshot)).then(() => {
    if (state.project?.id === snapshot.id && state.project.updated === snapshot.updated) status("本地已保存");
  }).catch(error => {
    if (state.project?.id === snapshot.id) status("本地保存失败", true);
    toast("浏览器存储不可用。可在「导出与复用」保存模板。" + (error?.name === "QuotaExceededError" ? " 本地空间已满。" : ""), true);
  });
  return saveTail;
}

function listProjects() {
  $("project-list").innerHTML = [...state.catalog].sort((a, b) => b.updated.localeCompare(a.updated)).map(p =>
    '<button class="project-row ' + (p.id === state.project?.id ? "current" : "") + '" data-project="' + esc(p.id) + '">' +
    icon("file") + "<span>" + esc(p.title) + "</span><small>" + p.pages + " 页</small></button>").join("");
}

function currentRegions() {
  return state.project?.regions.filter(region => region.page === state.project.page) || [];
}

function regionCount() {
  return state.project?.regions.reduce((sum, region) => sum + region.fields.length, 0) || 0;
}

function updateFooter() {
  if (!state.project) return;
  const changes = Object.keys(state.project.values).length;
  $("field-count").textContent = regionCount() + " 个绑定字段" + (changes ? " · " + changes + " 已修改" : "");
  $("page-position").textContent = pad(state.project.page) + " / " + pad(state.project.pages);
  $("prev-page").disabled = state.project.page === 1;
  $("next-page").disabled = state.project.page === state.project.pages;
}

function updateHeader() {
  if (!state.project) return;
  const {project} = state;
  $("report-title").textContent = project.title;
  $("report-title").title = project.title;
  $("source-label").textContent = project.filename;
  $("source-label").title = project.filename;
  $("page-total").textContent = project.pages + " 页";
  listProjects();
  updateFooter();
}

async function work(label, fn) {
  if (state.busy) return;
  state.busy = true;
  status(label);
  for (const id of ["import-button", "export-button", "scan-report"]) $(id).disabled = true;
  try { return await fn(); }
  catch (error) { toast(error?.message || String(error), true); $("export-status").textContent = error?.message || "操作失败"; }
  finally {
    state.busy = false;
    for (const id of ["import-button", "export-button", "scan-report"]) $(id).disabled = false;
    if (!saveTimer) status(state.project ? "文件仅存本地" : "等待导入");
  }
}

async function openProject(project, newSource, {scan = true} = {}) {
  if (saveTimer) await save();
  const source = newSource || await loadSource(project.blob);
  if (project.digest !== source.hash || project.pages !== source.doc.numPages) {
    await source.close();
    throw new Error("模板内的 PDF 与版面绑定不符。");
  }
  if (project.demo && !source.profile) source.profile = demoProfile;
  const old = state.source;
  state.epoch++; state.task++;
  thumbObserver?.disconnect(); thumbQueue = [];
  Object.assign(state, {project, source, active: null, info: null, original: false, marking: false,
    focus: false, filter: "", zoom: null});
  if (old && old !== source) void old.close();
  $("page-search").value = "";
  $("focus-pages").setAttribute("aria-pressed", "false");
  $("original-view").setAttribute("aria-pressed", "false");
  $("original-view").classList.remove("active");
  $("edit-view").setAttribute("aria-pressed", "true");
  $("edit-view").classList.add("active");
  $("mark-region").setAttribute("aria-pressed", "false");
  $("paper").classList.remove("drawing");
  $("empty-state").hidden = true;
  $("sheet").hidden = false;
  $("export-status").textContent = "";
  updateCatalog(project);
  updateHeader();
  if (scan && source.profile) {
    for (const value of Object.keys(source.profile.pages).map(Number)) await scanPage(value, false);
  }
  await selectPage(Math.min(project.pages, Math.max(1, project.page || 1)), {reload: true});
  await save();
}

async function importPdf(file) {
  await work("读取 PDF", async () => {
    const source = await loadSource(file);
    const existing = state.catalog.find(project => project.digest === source.hash && !project.copyOf);
    if (existing) {
      await openProject(existing, source);
      toast("已打开同一原稿的现有项目。");
      return;
    }
    const project = projectFor(file, file.name, source);
    if (source.profile) project.page = Number(Object.keys(source.profile.pages)[0]);
    await openProject(project, source);
    toast(source.profile ? "已定位核对过的数据版块。" : "PDF 已导入。可扫全书，也可在画布圈选字段。");
  });
}

async function openDemo() {
  const existing = state.catalog.find(p => p.demo && !p.copyOf);
  if (existing) return openProject(existing);
  const blob = await demoPdf(), source = await loadSource(blob);
  const project = projectFor(blob, "Fieldwork Sustainability Report.pdf", source, {
    demo: true, title: "Fieldwork · 2025 可持续发展报告", page: 2,
  });
  await openProject(project, source, {scan: false});
  await scanPage(3);
  await save();
  renderPageList();
}

async function scanPage(index, generic = true) {
  const {project, source} = state;
  if (project.scanned.includes(index)) return;
  const regions = await analyzePage(source, index, generic);
  if (state.project !== project || project.scanned.includes(index)) return;
  project.scanned.push(index);
  project.regions.push(...regions);
}

const sectionName = (index) => {
  const region = state.project.regions.find(r => r.page === index);
  if (state.project.demo) return ["封面", "运营与气候", "员工与培训"][index - 1] || "报告正文";
  if (index === 1) return "封面";
  if (index === 2 && !region) return "目录";
  return region?.title.replace(/^待核对数据 · /, "") || "报告正文";
};

function renderPageList() {
  if (!state.project) return;
  const list = $("page-list"), scroll = list.scrollTop;
  thumbObserver?.disconnect(); thumbQueue = [];
  const {project} = state;
  const hits = new Set(project.regions.map(region => region.page));
  const edited = new Set(project.regions.filter(region => region.bound?.enabled ||
    region.fields.some(field => Object.hasOwn(project.values, field.id))).map(r => r.page));
  const pages = [];
  for (let i = 1; i <= project.pages; i++) {
    const title = sectionName(i);
    const keyword = state.filter.trim().toLowerCase();
    const search = [String(i), pad(i), title, ...project.regions.filter(r => r.page === i).map(r => r.title)].join(" ").toLowerCase();
    if ((state.focus && !hits.has(i)) || (keyword && !search.includes(keyword))) continue;
    pages.push('<button class="page-card ' + (i === project.page ? "selected" : "") + '" data-page="' + i +
      '" aria-current="' + (i === project.page ? "page" : "false") + '" title="' + esc(title) + '">' +
      '<span class="thumb">' + icon("file") + '</span><span class="card-caption"><span class="page-number">' +
      pad(i) + '</span><span class="card-name">' + esc(title) + "</span>" +
      (hits.has(i) ? '<span class="card-dot" title="' + (edited.has(i) ? "有修改" : "有数据版块") + '"></span>' : "") +
      "</span></button>");
  }
  list.innerHTML = pages.join("") || '<p class="editor-empty">没有匹配的页面</p>';
  list.scrollTop = scroll;
  const source = state.source, epoch = state.epoch;
  thumbObserver = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      thumbObserver.unobserve(entry.target);
      thumbQueue.push({node: entry.target, source, epoch});
    }
    void pumpThumbs();
  }, {root: list, rootMargin: "75px"});
  list.querySelectorAll("[data-page]").forEach(node => thumbObserver.observe(node));
}

async function pumpThumbs() {
  if (thumbRunning) return;
  thumbRunning = true;
  try {
    while (thumbQueue.length) {
      const {node, source, epoch} = thumbQueue.shift();
      if (!node.isConnected || epoch !== state.epoch) continue;
      const canvas = document.createElement("canvas");
      try {
        await renderPage(source, Number(node.dataset.page), canvas, 224);
        if (node.isConnected && epoch === state.epoch) node.querySelector(".thumb").replaceChildren(canvas);
      } catch { /* An unreadable thumbnail has a file icon as a fallback. */ }
    }
  } finally { thumbRunning = false; }
}

async function selectPage(index, {reload = false, scroll = true} = {}) {
  if (!state.project || index < 1 || index > state.project.pages) return;
  const {project, source} = state;
  const changed = project.page !== index;
  project.page = index;
  const sequence = ++state.task;
  if (changed || reload) {
    state.active = null; state.info = null; fieldFilter = ""; fieldOffset = 0;
    $("data-editor").hidden = true;
    $("markers").replaceChildren();
    $("canvas-scroll").scrollTo(0, 0);
  }
  try {
    await scanPage(index);
    const info = await pageInfo(source, index);
    if (sequence !== state.task || project !== state.project) return;
    state.info = info;
    state.active = state.active || currentRegions()[0]?.id || null;
    $("sheet-label").textContent = "PDF " + pad(index) + "  /  " + sectionName(index);
    $("sheet-size").textContent = Math.round(info.width) + " × " + Math.round(info.height) + " pt";
    if (reload || !$("page-list").querySelector('[data-page="' + index + '"]')) renderPageList();
    else {
      $("page-list").querySelector(".selected")?.classList.remove("selected");
      $("page-list").querySelector('[aria-current="page"]')?.setAttribute("aria-current", "false");
      const card = $("page-list").querySelector('[data-page="' + index + '"]');
      card?.classList.add("selected"); card?.setAttribute("aria-current", "page");
    }
    if (scroll) $("page-list").querySelector(".selected")?.scrollIntoView({block: "nearest", behavior: "instant"});
    renderInspector();
    updateFooter();
    await draw();
    record();
  } catch (error) {
    if (sequence === state.task) toast("此页读取失败。" + error.message, true);
  }
}

let drawTicket = 0;
async function draw() {
  if (!state.info || !state.project) return;
  const ticket = ++drawTicket;
  const {project, source, info, original} = state;
  const index = project.page;
  const scale = state.zoom || Math.max(0.13, ($("canvas-scroll").clientWidth - (innerWidth < 680 ? 31 : 61)) / info.width);
  const windowHeight = $("canvas-scroll").clientHeight - 61;
  const fit = state.zoom ? scale : Math.min(scale, Math.max(0.18, windowHeight / info.height), 1.12);
  $("sheet").style.setProperty("--sheet-width", Math.round(info.width * fit) + "px");
  $("sheet").style.setProperty("--sheet-height", Math.round(info.height * fit) + "px");
  $("zoom-fit").textContent = state.zoom ? Math.round(fit * 100) + "%" : "适应";
  renderMarkers();
  const canvas = document.createElement("canvas");
  try {
    await renderPage(source, index, canvas, Math.min(2900, Math.max(info.width, info.width * fit * Math.min(2, devicePixelRatio || 1))),
      currentRegions(), project.values, original);
    if (ticket !== drawTicket || info !== state.info || project !== state.project || index !== project.page) return;
    const target = $("preview");
    target.width = canvas.width; target.height = canvas.height;
    target.getContext("2d", {alpha: false}).drawImage(canvas, 0, 0);
  } catch (error) { if (ticket === drawTicket && source === state.source) toast(error.message, true); }
  finally { canvas.width = 1; canvas.height = 1; }
}

function place(node, box) {
  if (!state.info) return;
  const [x, y, width, height] = box;
  node.style.left = x / state.info.width * 100 + "%";
  node.style.top = y / state.info.height * 100 + "%";
  node.style.width = width / state.info.width * 100 + "%";
  node.style.height = height / state.info.height * 100 + "%";
}

function renderMarkers() {
  const container = $("markers");
  container.replaceChildren();
  if (!state.info || state.original || state.marking) return;
  for (const region of currentRegions()) {
    const node = document.createElement("button");
    const label = document.createElement("span");
    label.textContent = region.title;
    node.className = "region-marker" + (region.id === state.active ? " active" : "");
    node.title = region.title;
    node.setAttribute("aria-label", "编辑 " + region.title);
    node.dataset.region = region.id;
    node.append(label); place(node, region.box); container.append(node);
  }
}

function renderInspector() {
  const regions = currentRegions();
  $("active-page-label").textContent = "当前页  /  " + pad(state.project.page);
  $("inspector-title").textContent = sectionName(state.project.page);
  $("inspector-description").textContent = regions.length ?
    regions.length + " 个数据区域 · 点击画布或列表定位" : "保留源页排版，可按需圈选文字或数据。";
  $("active-regions").innerHTML = regions.map(region => {
    const modified = region.fields.filter(field => Object.hasOwn(state.project.values, field.id)).length;
    return '<button class="region-item ' + (region.id === state.active ? "active" : "") + '" data-region="' + esc(region.id) +
      '" aria-pressed="' + (region.id === state.active) + '"><span class="type-icon">' + icon(region.kind) +
      '</span><strong>' + esc(region.title) + '</strong><small>' +
      (modified ? modified + " 已改" : region.bound?.enabled ? "已绑定图表" : kinds[region.kind]) + '</small></button>';
  }).join("") || '<p class="editor-empty">用「圈选」在原稿拖出字段范围。扫描件没有文字层时，可在圈选区域放入新值。</p>';
  renderEditor();
}

function renderEditor() {
  const region = currentRegions().find(r => r.id === state.active);
  const editor = $("data-editor");
  editor.hidden = !region;
  if (!region) return;
  const help = region.review ? "由 PDF 文本自动匹配。替换前请核对原稿和字段含义。" :
    region.kind === "scatter" ? "0–100 为图面相对坐标。从原稿位置读取，可按需调整议题位置。" :
      ["trend", "donut", "bars"].includes(region.kind) ? "改数值时，图形与数据标注会同步更新。" :
      "修改数值后按 Enter 或离开输入框，页面会立即更新。";
  editor.innerHTML = '<div class="data-title"><h2>' + esc(region.title) + '</h2><div class="data-actions">' +
    '<button class="icon-button" id="reset-region" title="恢复该区域原值" aria-label="恢复该区域原值">' + icon("reset") + '</button>' +
    (region.id.startsWith("m") ? '<button class="quiet" id="bind-plot">' + icon("bars") + "绑定图表" +
      '</button><button class="icon-button" id="delete-region" title="移除圈选区域" aria-label="移除圈选区域">' + icon("close") + '</button>' : "") +
    '</div></div><p class="data-subtitle">' + help + "</p>" +
    (region.fields.length > 10 ? '<input id="field-search" class="field-search" placeholder="查找指标或报告期" aria-label="查找绑定字段" value="' + esc(fieldFilter) + '">' : "") +
    '<div id="field-rows"></div>';
  renderRows(region);
  $("field-search")?.addEventListener("input", event => {
    fieldFilter = event.target.value; fieldOffset = 0; renderRows(region);
  });
  $("reset-region").addEventListener("click", () => {
    for (const field of region.fields) delete state.project.values[field.id];
    if (region.bound) region.bound.enabled = false;
    record(); updateFooter(); renderInspector(); void draw(); toast("已恢复这一版块的源数据。");
  });
  $("bind-plot")?.addEventListener("click", () => openPlotDialog(region));
  $("delete-region")?.addEventListener("click", () => {
    for (const field of region.fields) delete state.project.values[field.id];
    state.project.regions = state.project.regions.filter(r => r !== region);
    state.active = currentRegions()[0]?.id || null;
    record(); updateFooter(); renderInspector(); void draw(); renderPageList();
  });
}

function openPlotDialog(region) {
  plotDraft = region;
  const form = $("plot-form");
  form.reset();
  try {
    const published = JSON.parse(localStorage.getItem("esg-design-library:1"))?.releases?.[0];
    const color = published?.theme?.colors?.primary;
    if (/^#[\da-f]{6}$/i.test(color)) $("plot-color").value = color;
  } catch { /* The PDF workspace also supports independent use. */ }
  $("plot-help").textContent = "";
  if (region.bound) {
    $("plot-title").value = region.title;
    $("plot-kind").value = region.kind;
    $("plot-color").value = region.bound.color;
    $("plot-data").value = region.fields.map(f => f.label + "\t" + getValue(f, state.project.values)).join("\n");
  } else {
    const fields = region.fields;
    $("plot-data").value = fields.filter(f => f.type === "number").slice(0, 16).flatMap(f => {
      const label = fields.filter(text => text.type === "text" && text.x < f.x &&
        Math.abs(text.y - f.y) <= 5).at(-1);
      return label ? [label.original + "\t" + f.original] : [];
    }).join("\n");
  }
  $("plot-dialog").showModal();
}

$("plot-close").onclick = () => $("plot-dialog").close();
$("plot-form").onsubmit = event => {
  event.preventDefault();
  if (!state.project?.regions.includes(plotDraft)) return;
  try {
    const bound = bindPlot(plotDraft, $("plot-title").value,
      $("plot-kind").value, $("plot-color").value, $("plot-data").value);
    state.project.regions = state.project.regions.map(region => region === plotDraft ? bound : region);
    for (const field of plotDraft.fields) delete state.project.values[field.id];
    $("plot-dialog").close();
    activate(bound.id); updateFooter(); record(); renderPageList(); void draw();
    toast("图表已绑定。更新后可随模板继续使用。");
  } catch (error) { $("plot-help").textContent = error.message; }
};

function renderRows(region) {
  const query = fieldFilter.toLowerCase().trim();
  const fields = region.fields.filter(field =>
    [field.label, field.unit, field.period, field.original].join(" ").toLowerCase().includes(query));
  const body = $("field-rows");
  body.innerHTML = fields.length ? '<table class="field-table"><thead><tr><th scope="col">指标 / 源值</th><th scope="col">当前值</th></tr></thead><tbody>' +
    fields.slice(fieldOffset, fieldOffset + 24).map(field => {
      const details = [field.period && String(field.period) !== field.label ? field.period : "", field.original || "无文字层", field.unit].filter(Boolean).join(" · ");
      const value = getValue(field, state.project.values);
      return '<tr><td><strong title="' + esc(field.label) + '">' + esc(field.label) + '</strong><small>' + esc(details) +
        '</small></td><td><input class="field-input ' + (value !== field.original ? "changed" : "") + '" data-field="' + esc(field.id) +
        '" aria-label="' + esc(field.label + (field.period && String(field.period) !== field.label ? " " + field.period : "") + " 当前值") +
        '" maxlength="180" spellcheck="false" inputmode="' + (field.type === "number" ? "decimal" : "text") + '" value="' + esc(value) + '"></td></tr>';
    }).join("") + "</tbody></table>" + (fields.length > 24 ? '<div class="editor-actions"><button class="quiet" id="fields-prev" ' +
      (fieldOffset ? "" : "disabled") + '>上一组</button><span class="eyebrow">' + (fieldOffset + 1) + "–" +
      Math.min(fieldOffset + 24, fields.length) + " / " + fields.length + '</span><button class="quiet" id="fields-next" ' +
      (fieldOffset + 24 < fields.length ? "" : "disabled") + '>下一组</button></div>' : "") :
    '<p class="editor-empty">没有匹配的字段</p>';
  $("fields-prev")?.addEventListener("click", () => { fieldOffset -= 24; renderRows(region); });
  $("fields-next")?.addEventListener("click", () => { fieldOffset += 24; renderRows(region); });
  const map = new Map(fields.map(f => [f.id, f]));
  for (const input of body.querySelectorAll("[data-field]")) {
    const field = map.get(input.dataset.field);
    const apply = () => {
      try {
        const value = validateField(field, input.value, region.kind);
        input.removeAttribute("aria-invalid");
        input.value = value;
        if (getValue(field, state.project.values) === value) return;
        if (value === field.original) delete state.project.values[field.id];
        else state.project.values[field.id] = value;
        input.classList.toggle("changed", value !== field.original);
        const summary = $("active-regions").querySelector('[data-region="' + region.id + '"] small');
        const changes = region.fields.filter(f => Object.hasOwn(state.project.values, f.id)).length;
        if (summary) summary.textContent = changes ? changes + " 已改" : kinds[region.kind];
        if (state.original) setOriginal(false);
        else void draw();
        updateFooter(); record();
      } catch (error) {
        input.setAttribute("aria-invalid", "true");
        toast(error.message, true);
      }
    };
    input.addEventListener("change", apply);
    input.addEventListener("keydown", event => {
      if (event.key === "Enter") { event.preventDefault(); input.blur(); }
      if (event.key === "Escape") { event.preventDefault(); input.value = getValue(field, state.project.values); input.removeAttribute("aria-invalid"); input.blur(); }
    });
  }
}

function activate(id) {
  if (!currentRegions().some(region => region.id === id)) return;
  state.active = id; fieldFilter = ""; fieldOffset = 0;
  renderMarkers(); renderInspector();
}

function setOriginal(original) {
  state.original = original;
  if (original) setMarkMode(false);
  $("edit-view").classList.toggle("active", !original);
  $("original-view").classList.toggle("active", original);
  $("edit-view").setAttribute("aria-pressed", String(!original));
  $("original-view").setAttribute("aria-pressed", String(original));
  void draw();
}

function setMarkMode(value) {
  if (value && state.original) setOriginal(false);
  state.marking = value;
  $("mark-region").setAttribute("aria-pressed", String(value));
  $("paper").classList.toggle("drawing", value);
  $("view-status").innerHTML = value ? icon("select") + " 在页面上拖动圈选区域" : icon("lock") + " 文件留在此浏览器";
  renderMarkers();
}

function wireFile(id, handler) {
  $(id).addEventListener("change", event => {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = "";
    if (file) void handler(file);
  });
}
wireFile("file-input", importPdf);
wireFile("package-input", file => work("打开模板", async () => {
  await openProject(await readPackage(file));
  toast("模板已恢复，可以继续更新数据。");
}));
wireFile("csv-input", file => work("更新数据", async () => {
  if (file.size > 8 * 1024 * 1024) throw new Error("CSV 文件最多 8 MB。");
  const {values, count} = readCsv(state.project, await file.text());
  state.project.values = values;
  $("export-dialog").close();
  renderInspector(); updateFooter(); await draw(); await save();
  toast(count ? "已更新 " + count + " 个字段。" : "CSV 与当前数据一致。");
}));
$("import-button").onclick = $("empty-import").onclick = () => $("file-input").click();
$("open-package").onclick = () => { $("projects-switcher").open = false; $("package-input").click(); };
$("new-demo").onclick = () => { $("projects-switcher").open = false; void work("加载示例", openDemo); };
$("project-list").onclick = event => {
  const id = event.target.closest("[data-project]")?.dataset.project;
  if (!id) return;
  $("projects-switcher").open = false;
  if (id !== state.project?.id) void work("打开项目", () => openProject(state.catalog.find(p => p.id === id)));
};
$("page-list").onclick = event => {
  const index = Number(event.target.closest("[data-page]")?.dataset.page);
  if (index && !state.busy) void selectPage(index);
};
$("page-search").oninput = event => { state.filter = event.target.value; renderPageList(); };
$("focus-pages").onclick = () => {
  state.focus = !state.focus;
  $("focus-pages").setAttribute("aria-pressed", String(state.focus)); renderPageList();
};
$("prev-page").onclick = () => { if (!state.busy && state.project) void selectPage(state.project.page - 1); };
$("next-page").onclick = () => { if (!state.busy && state.project) void selectPage(state.project.page + 1); };
$("edit-view").onclick = () => setOriginal(false);
$("original-view").onclick = () => setOriginal(true);
$("mark-region").onclick = () => setMarkMode(!state.marking);
$("zoom-fit").onclick = () => { state.zoom = null; void draw(); };
function zoom(by) {
  if (!state.info) return;
  state.zoom = Math.min(3, Math.max(0.15, ($("paper").clientWidth / state.info.width) * by));
  void draw();
}
$("zoom-in").onclick = () => zoom(1.2);
$("zoom-out").onclick = () => zoom(1 / 1.2);
$("markers").onclick = $("active-regions").onclick = event => {
  const id = event.target.closest("[data-region]")?.dataset.region;
  if (id) activate(id);
};
$("scan-report").onclick = () => void work("扫描报告", async () => {
  if (!state.project) return;
  const {project} = state;
  for (let p = 1; p <= project.pages; p++) {
    if (p % 4 === 1) status("扫描 PDF " + p + " / " + project.pages);
    await scanPage(p);
  }
  state.active = state.active || currentRegions()[0]?.id || null;
  renderPageList(); renderInspector(); renderMarkers(); updateFooter(); await save();
  toast("已扫描 " + project.pages + " 页，找到 " + project.regions.length + " 个数据区域。");
});

let pointerStart, draft;
function pointerPoint(event) {
  const box = $("paper").getBoundingClientRect();
  return [Math.max(0, Math.min(state.info.width, (event.clientX - box.left) / box.width * state.info.width)),
    Math.max(0, Math.min(state.info.height, (event.clientY - box.top) / box.height * state.info.height))];
}
function pointerBox(event) {
  const [x, y] = pointerPoint(event), [a, b] = pointerStart;
  return [Math.min(x, a), Math.min(y, b), Math.abs(x - a), Math.abs(y - b)];
}
$("paper").onpointerdown = event => {
  if (!state.marking || !state.info || event.button !== 0) return;
  event.preventDefault();
  pointerStart = pointerPoint(event);
  draft = document.createElement("div"); draft.className = "draft-marker"; $("markers").append(draft);
  $("paper").setPointerCapture(event.pointerId);
};
$("paper").onpointermove = event => { if (pointerStart && state.info) place(draft, pointerBox(event)); };
$("paper").onpointercancel = () => { pointerStart = null; draft?.remove(); };
$("paper").onpointerup = async event => {
  if (!pointerStart || !state.info) return;
  const box = pointerBox(event);
  pointerStart = null; draft?.remove();
  if (box[2] < 7 || box[3] < 7) return;
  const {source, project} = state;
  const page = project.page;
  try {
    const region = await manualRegion(source, page, box);
    if (source !== state.source || page !== project.page) return;
    project.regions.push(region);
    setMarkMode(false); activate(region.id); updateFooter(); renderPageList(); record();
    toast("已建立圈选区域。可在右侧修改字段。");
  } catch (error) { toast(error.message, true); }
};

function filename(title) {
  return title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").trim().slice(0, 95) || "ESG report";
}
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = name; document.body.append(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
function exportOrder(range, count) {
  if (!range.trim()) return Array.from({length: count}, (_, i) => i + 1);
  const order = new Set();
  for (const token of range.trim().split(/[,，、\s]+/)) {
    const pair = /^(\d+)(?:[-–—](\d+))?$/.exec(token);
    if (!pair) throw new Error("输入页码或范围，例如 1-5,10,12。");
    const a = Number(pair[1]), b = Number(pair[2] || a);
    if (a < 1 || b > count || a > b) throw new Error("页码范围超出报告页数。");
    for (let n = a; n <= b; n++) order.add(n);
  }
  return [...order];
}
$("export-button").onclick = () => {
  if (!state.project) return;
  $("export-status").textContent = ""; $("export-dialog").showModal();
};
$("download-pdf").onclick = () => void work("生成 PDF", async () => {
  const project = structuredClone(state.project);
  const order = exportOrder($("export-range").value, project.pages);
  const blob = await exportPdf(project, state.source, order, (n, count) => {
    $("export-status").textContent = "处理 PDF " + n + " / " + count;
  });
  download(blob, filename(project.title) + ".pdf");
  $("export-status").textContent = "已生成 " + order.length + " 页 PDF。";
});
$("download-package").onclick = () => void work("打包模板", async () => {
  const project = structuredClone(state.project);
  download(await makePackage(project), filename(project.title) + ".esgstudio");
  $("export-status").textContent = "已保存可编辑模板。";
});
$("download-csv").onclick = () => {
  download(makeCsv(state.project), filename(state.project.title) + " 数据.csv");
  $("export-status").textContent = "已导出数据表。编辑 value 列后可导回。";
};
$("upload-csv").onclick = () => $("csv-input").click();
function openName(action) {
  nameAction = action; $("export-dialog").close();
  $("name-title").textContent = action === "copy" ? "复制为新一期报告" : "重命名报告";
  $("new-name").value = state.project.title + (action === "copy" ? " · 新一期" : "");
  $("name-dialog").showModal();
  $("new-name").select();
}
$("clone-project").onclick = () => openName("copy");
$("rename-project").onclick = () => openName("rename");
$("name-close").onclick = () => $("name-dialog").close();
$("name-form").onsubmit = event => {
  event.preventDefault();
  const title = $("new-name").value.trim();
  if (!title) return;
  $("name-dialog").close();
  if (nameAction === "rename") { state.project.title = title; updateHeader(); record(); return; }
  void work("复制项目", async () => {
    const original = state.project;
    const clone = {...structuredClone(original), id: crypto.randomUUID(), copyOf: original.id, title,
      updated: new Date().toISOString()};
    await openProject(clone, state.source, {scan: false});
    toast("新一期项目已创建。");
  });
};
window.addEventListener("resize", () => { clearTimeout(resizeId); resizeId = setTimeout(() => void draw(), 125); });
document.addEventListener("visibilitychange", () => { if (document.hidden && saveTimer) void save(); });
document.addEventListener("pointerdown", event => {
  if (!$("projects-switcher").contains(event.target)) $("projects-switcher").open = false;
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && state.marking) setMarkMode(false);
  if (event.target.matches("input, button, textarea, summary, a") || $("export-dialog").open ||
      $("name-dialog").open || $("plot-dialog").open || state.busy || !state.project) return;
  if (event.key === "PageUp" || event.key === "PageDown") {
    event.preventDefault();
    void selectPage(state.project.page + (event.key === "PageUp" ? -1 : 1));
  }
});

void work("打开工作台", async () => {
  try { state.catalog = await projects.list(); }
  catch { status("浏览器存储不可用", true); }
  const latest = [...state.catalog].sort((a, b) => b.updated.localeCompare(a.updated))[0];
  if (latest) await openProject(latest);
  else await openDemo();
});
