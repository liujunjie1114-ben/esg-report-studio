import {brandDefault, chapterDetails, colorContrast, components, createState, currentRelease, date, esc, fileName, formatDate, linkedTrend,
  nextVersion, openDraft, palette, photo, projectFor, projectIssues, publish, readState, templates, tokenFile,
  validateState, variables, working, writeState} from "./design-data.js";
import {cover, editions, editionFor, brandMark, chart, componentPreview, handbookBody, htmlDocument, metricBlock, reportBody} from "./report-layout.js";

const $ = name => document.getElementById(name);
const glyphs = {
  overview:'<rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><rect x="13.5" y="13.5" width="7" height="7" rx="1"/>',
  brand:'<circle cx="9" cy="10" r="5"/><path d="M14 7l5 3-4 6 3 3-3 2-5-4"/>',
  components:'<path d="m12 3.5 8.5 4.7L12 13 3.5 8.2 12 3.5ZM4 12l8 4.5 8-4.5M4 16l8 4.5 8-4.5"/>',
  templates:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9h16m-9 0v11"/>',
  folder:'<path d="M3.5 7h7l2 2h8l-1 10h-16V7Z"/>', versions:'<path d="M4.5 9a8 8 0 1 1 .8 8M4 4.5V10h5.5m3-3v5l3 2"/>',
  pdf:'<path d="M6 3.5h8l4 4v13H6V3.5ZM14 3.5v4h4m-9 5h6m-6 4h5"/>',
  upRight:'<path d="M7 17 17 7M8 7h9v9"/>', right:'<path d="M5 12h14m-5-5 5 5-5 5"/>',
  publish:'<path d="M12 15V4m-4 4 4-4 4 4M5 13v7h14v-7"/>', search:'<circle cx="10.7" cy="10.7" r="5.8"/><path d="m15 15 4.5 4.5"/>',
  code:'<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16"/>', close:'<path d="m6 6 12 12M18 6 6 18"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>', add:'<path d="M12 4v16M4 12h16"/>',
  download:'<path d="M12 4v12m-4-4 4 4 4-4M5 16v4h14v-4"/>', check:'<path d="m5 12 4 4 10-10"/>',
  text:'<path d="M4 5h16M4 10h16M4 15h11M4 20h13"/>', edit:'<path d="m5 15 11-11 4 4L9 19l-5 1 1-5Zm8-8 4 4"/>',
};
const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+glyphs[name]+'</svg>';
const routes = {overview:"总览", brand:"品牌基础", components:"组件库", templates:"报告模板", standardize:"文档标准化", projects:"报告项目", versions:"发布记录"};
const sampleMetrics = [
  {name:"可再生能源使用率",value:"48.6",unit:"%",note:"当期运营口径"},
  {name:"人均培训时长",value:"32.4",unit:"小时",note:"全员培训"},
];
let state, route, storageProblem, dialogContext;
let activeCategory="全部", componentQuery="", pendingLogo, projectMedia, previewObserver;
try { state=readState(); } catch (error) { state=createState(); storageProblem=error.message; }

for (const node of document.querySelectorAll("[data-icon]")) node.innerHTML=icon(node.dataset.icon);
$("v2-link").hidden=!["localhost","127.0.0.1"].includes(location.hostname) || !location.search.includes("local=1");

const linkButton = (href,label,variant="") => '<a class="button '+variant+'" href="'+href+'">'+label+'</a>';
const action = (key,label,variant="",value="") => '<button type="button" class="button '+variant+'" data-action="'+key+'"'+
  (value?' data-value="'+esc(value)+'"':"")+'>'+label+'</button>';
const pill = (text,tone="") => '<span class="pill '+tone+'"><i></i>'+esc(text)+'</span>';
const cssVars = theme => esc(Object.entries(variables(theme)).map(([k,v])=>k+":"+v).join(";"));
const isoStyle = snapshot => 'style="'+cssVars(snapshot.theme)+'"';
const empty = (title,message,actions="") => '<div class="empty"><h2>'+title+'</h2><p>'+message+'</p>'+actions+'</div>';
const field = (label,name,value,options="") => '<label class="field"><span>'+label+'</span><input name="'+name+'" value="'+esc(value)+'" '+options+'></label>';
const area = (label,name,value,limit,rows=3) => '<label class="field wide"><span>'+label+'</span><textarea name="'+name+
  '" maxlength="'+limit+'" rows="'+rows+'">'+esc(value)+'</textarea></label>';
function showToast(message,error=false) {
  const notice=document.createElement("div");
  notice.className="toast"+(error?" alert":""); notice.textContent=message;
  $("notifications").append(notice); setTimeout(()=>notice.remove(),error?6200:3500);
}

function persist() {
  try { writeState(state); return true; }
  catch { showToast("浏览器空间不足，请导出规范备份以保留本次修改。",true); return false; }
}

function top(title,description,actions="") {
  return '<div class="page-head"><div><h1>'+title+'</h1><p>'+description+'</p></div><div class="head-actions">'+actions+'</div></div>';
}

function artBook(template,edition,project,release=currentRelease(state)) {
  const p=project||projectFor(template,release,{sample:true});
  return '<div class="art-book report-stack" aria-hidden="true">'+cover({...p,edition,facsimile:false},release,template)+'</div>';
}
const scanButton=()=>action("scan-pdf","整本提取 PDF","small");
function shelf(p=null,release=currentRelease(state)) {
  return '<section class="edition-shelf"><header><div><h2>'+(p?"切换整本版式":"五套出版样张")+
    '</h2><p>'+(p?"沿用当前文字和指标，自选图片优先。":"点击封面预览。每套版式都可用于下方三种报告。")+'</p></div>'+scanButton()+'</header><div class="edition-grid">'+
    editions.map(e=>{
      const template=templates.find(t=>t.id===(p?.templateId||e.type));
      return '<button type="button" data-action="'+(p?"set-edition":"see-edition")+'" data-value="'+e.id+'" aria-pressed="'+
        Boolean(p&&editionFor(p)===e&&!p.facsimile)+'">'+artBook(template,e.id,p,release)+'<b>'+e.name+'</b><small>'+e.detail+'</small></button>';
    }).join("")+'</div></section>';
}

function overview() {
  const release=currentRelease(state);
  const colors=palette.map(([key])=>'<i style="background:'+release.theme.colors[key]+'"></i>').join("");
  const tiles=[
    ["brand","品牌基础","色彩、字体、标识与版式参数",'<div class="palette-art"><strong>Aa</strong><div>'+colors+'</div></div>'],
    ["components","组件库","图表、关键绩效表与报告内容模块",'<div>'+chart([{label:"2023",value:"35.8"},{label:"2024",value:"42.1"},{label:"2025",value:"48.6"}],release.specs,"bars")+'</div>'],
    ["templates","报告模板","年度 ESG、社会责任与关键绩效",artBook(templates[0])+artBook(templates[1])],
  ];
  return '<section class="hero" aria-labelledby="hero-title"><img src="'+photo+'" alt=""><div class="hero-body">'+
    '<span class="hero-kicker"><i></i> '+esc(release.theme.company)+' · 企业披露设计体系</span>'+
    '<h1 id="hero-title">企业设计规范</h1><p>集中维护品牌、组件和版式。报告项目引用发布版本。</p>'+
    '<div class="hero-actions">'+linkButton("#standardize","标准化现有文档 "+icon("right"),"hero-main")+
    linkButton("#brand","进入品牌规范","hero-light")+'</div></div><span class="hero-version">v'+esc(release.version)+' · 已发布</span></section>'+
    '<section class="view-section"><div class="section-head"><div><h2>规范目录</h2><p>从品牌基础到成品报告，按同一套标准交付。</p></div></div>'+
    '<div class="directory" '+isoStyle(release)+'>'+tiles.map(([key,title,copy,art],index)=>
      '<a class="directory-card" href="#'+key+'"><div class="directory-art '+["","chart-art","report-art"][index]+'">'+art+
      '</div><div class="directory-body"><h3>'+title+'</h3>'+icon("right")+'<p>'+copy+'</p></div></a>').join("")+'</div></section>'+
    '<section class="view-section"><div class="section-head"><div><h2>工作近况</h2></div>'+
    '<a class="link-button" href="#versions">发布记录 '+icon("right")+'</a></div><div class="home-bottom">'+
    '<div class="surface release-card"><div><b>'+esc(release.title)+'</b><p>'+esc(release.notes)+'</p></div>'+pill("v"+release.version+" 已发布")+'</div>'+
    '<div class="surface release-card"><div><b>报告项目</b><p>'+state.projects.length+' 个本地报告项目</p></div>'+
    '<a class="link-button" href="#projects" aria-label="查看报告项目">'+icon("right")+'</a></div></div></section>';
}

const fontLabel={editorial:"中文宋体 · 编辑出版",modern:"中文无衬线 · 报告正文",neutral:"界面无衬线 · 现代简洁"};
const fontSelect=(name,label,value)=>'<label class="field"><span>'+label+'</span><select name="'+name+'">'+
  Object.entries(fontLabel).map(([key,caption])=>'<option value="'+key+'"'+(key===value?' selected':'')+'>'+caption+'</option>').join("")+'</select></label>';

function brandPreview(theme, spec) {
  const contrast=colorContrast(theme.colors.ink,theme.colors.paper);
  return '<div class="report-stack" style="'+cssVars(theme)+'"><div class="brand-preview-main">'+brandMark(theme)+
    '<div><strong>可持续发展报告</strong><p style="color:#f1f6ee;margin-top:8px">报告主标题与品牌识别</p></div></div>'+
    '<div class="brand-preview-content"><h3>关键绩效</h3><p>'+esc(theme.principle)+'</p><div class="preview-rule">'+
    palette.map(([key])=>'<i style="background:'+theme.colors[key]+'"></i>').join("")+'</div>'+
    metricBlock(sampleMetrics,spec)+'<div class="audit-strip">'+pill(contrast>=4.5?"正文对比达标":"正文对比偏低",contrast>=4.5?"":"attention")+
    '<span>'+contrast.toFixed(2)+' : 1</span></div></div></div>';
}

function brandView() {
  const {theme,specs}=working(state);
  pendingLogo=theme.logo;
  return top("品牌基础","一次维护标识、色彩、文字与版式。发布后可供报告项目采用。",
    pill(state.draft?"规范草稿":"v"+currentRelease(state).version+" 已发布",state.draft?"draft":"")+
    action("handbook","品牌手册 "+icon("right"))+action("export-tokens",icon("download")+" 导出规范"))+
    '<div class="brand-grid"><form class="surface brand-editor" id="brand-form"><div class="form-title"><div><h2>品牌识别</h2>'+
    '<p>用于标准封面、报告页眉和规范手册。</p></div></div><div class="form-grid">'+field("企业名称","company",theme.company,"maxlength=80 required")+
    field("英文名称","roman",theme.roman,"maxlength=80")+'</div><div class="logo-control"><img id="logo-preview" alt="已上传品牌标识" '+
    (theme.logo?'src="'+esc(theme.logo)+'"':'hidden')+'><label class="button small" for="logo-input">上传品牌标识</label>'+
    '<input type="file" id="logo-input" accept="image/png,image/jpeg,image/webp" hidden>'+
    action("clear-logo","恢复文字标识","small")+'</div><div class="editor-section"><h3>色彩规范</h3><div class="color-list">'+
    palette.map(([key,label,help])=>'<label class="color-row" title="'+esc(help)+'"><input type="color" aria-label="'+label+
      '" name="'+key+'" value="'+theme.colors[key]+'"><span>'+label+'</span><code data-color="'+key+'">'+theme.colors[key].toUpperCase()+'</code></label>').join("")+
    '</div></div><div class="editor-section"><h3>字体与版式</h3><div class="form-grid">'+
    fontSelect("heading","标题字族",theme.heading)+fontSelect("body","正文字族",theme.body)+
    field("字号比例 (%)","scale",theme.scale,"type=number min=85 max=120 required")+
    field("间距基准 (px)","spacing",theme.spacing,"type=number min=4 max=16 required")+
    field("页面边距 (mm)","margin",theme.margin,"type=number min=10 max=24 required")+
    field("组件圆角 (px)","radius",theme.radius,"type=number min=0 max=18 required")+
    area("披露原则","principle",theme.principle,480)+'</div></div><div class="dialog-footer" style="margin-top:14px">'+
    '<button class="button primary" type="submit">保存规范草稿</button></div></form>'+
    '<aside class="surface brand-preview" id="brand-preview" aria-label="品牌规范应用预览">'+brandPreview(theme,specs)+'</aside></div>';
}

function colorValue(value,fallback) {return /^#[\da-f]{6}$/i.test(value)?value:fallback;}
function numberValue(value,low,high,fallback) {const n=Number(value); return value!==""&&Number.isFinite(n)?Math.max(low,Math.min(high,Math.round(n))):fallback;}
function readTheme(form) {
  const data=new FormData(form);
  return {
    company:String(data.get("company")).trim(),roman:String(data.get("roman")).trim(),logo:pendingLogo,
    colors:Object.fromEntries(palette.map(([key])=>[key,colorValue(data.get(key),brandDefault.colors[key])])),
    heading:data.get("heading"),body:data.get("body"),
    scale:numberValue(data.get("scale"),85,120,brandDefault.scale),
    spacing:numberValue(data.get("spacing"),4,16,brandDefault.spacing),
    margin:numberValue(data.get("margin"),10,24,brandDefault.margin),
    radius:numberValue(data.get("radius"),0,18,brandDefault.radius),
    principle:String(data.get("principle")).trim(),
  };
}
function refreshBrand() {
  const form=$("brand-form");
  if (!form) return;
  const theme=readTheme(form);
  $("brand-preview").innerHTML=brandPreview(theme,working(state).specs);
  document.querySelectorAll("[data-color]").forEach(node=>node.textContent=theme.colors[node.dataset.color].toUpperCase());
  $("logo-preview").hidden=!pendingLogo;
  if (pendingLogo) $("logo-preview").src=pendingLogo;
  else $("logo-preview").removeAttribute("src");
}
async function rasterAsset(file,maxSide,maxChars) {
  if (!/^image\/(?:png|jpeg|webp)$/.test(file.type) || file.size>6*1024*1024) throw new Error("请选择 6 MB 以内的 PNG、JPG 或 WebP。");
  const blob=await createImageBitmap(file);
  try {
    const ratio=Math.min(1,maxSide/Math.max(blob.width,blob.height));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(blob.width*ratio));
    canvas.height=Math.max(1,Math.round(blob.height*ratio));
    canvas.getContext("2d").drawImage(blob,0,0,canvas.width,canvas.height);
    for (const quality of [0.88,0.75,0.61,0.45]) {
      const data=canvas.toDataURL("image/webp",quality);
      if (data.length<=maxChars) return data;
    }
    throw new Error("图片内容过密，请先缩小图片尺寸。");
  } finally {blob.close();}
}
async function setLogo(file) {
  pendingLogo=await rasterAsset(file,480,350000);
  refreshBrand();
}

function componentCards() {
  const lib=working(state);
  const term=componentQuery.trim().toLowerCase();
  const hits=components.filter(item=>(activeCategory==="全部"||item.tag===activeCategory)&&
    [item.name,item.en,item.tag,item.description].join(" ").toLowerCase().includes(term));
  return hits.map(item=>'<button type="button" class="component-card" data-action="component" data-value="'+item.id+'">'+
    '<div class="component-preview report-stack" '+isoStyle(lib)+'>'+componentPreview(item,lib.specs)+'</div><div class="card-info">'+
    '<div class="card-meta"><span>'+item.tag+'</span>'+icon("upRight")+'</div><b>'+item.name+'</b><p>'+item.description+'</p></div></button>').join("")||
    empty("没有匹配的组件","可以按名称、分类或英文名称搜索。");
}

function componentsView() {
  return top("组件库","报告组件包含可执行的版式约束、使用规则和可预览的成品样式。",
    pill(state.draft?"正在查看草稿":"v"+currentRelease(state).version+" 已发布",state.draft?"draft":""))+
    '<div class="catalog-toolbar"><div class="filters">'+["全部","页面框架","数据披露","内容模块"].map(x=>
      '<button class="filter-btn '+(x===activeCategory?"active":"")+'" data-action="filter" data-value="'+x+'" type="button">'+x+'</button>').join("")+
    '</div><input id="component-query" class="filter-input" placeholder="搜索组件" aria-label="搜索组件" value="'+esc(componentQuery)+'"></div>'+
    '<div class="cards" id="component-cards">'+componentCards()+'</div>';
}
function templateCards() {
  return templates.map(t=>'<article class="template-card"><div class="template-art '+t.id+'">'+artBook(t)+'</div>'+
    '<div class="card-info"><div class="card-meta"><span>'+esc(t.en)+'</span><span>'+String(t.sections.length+1)+' 页</span></div>'+
    '<b>'+t.name+'</b><p>'+t.description+'</p></div><div class="template-actions">'+
    action("preview-template","预览出版样张","small",t.id)+action("create-project","使用模板","primary small",t.id)+'</div></article>').join("");
}
function templatesView() {
  return top("报告模板","按用途选择标准模板。封面、章节、数据图表与说明沿用同一发布版本。",
    pill("v"+currentRelease(state).version+" 已发布"))+shelf()+'<h2 class="purpose-heading">按报告用途新建</h2><div class="cards">'+templateCards()+'</div>'+
    '<section class="view-section surface surface-padded"><div class="form-title"><div><h2>报告模板的版本关系</h2>'+
    '<p>新建项目采用当前发布版。已有项目可以继续使用原版本，也能在核对后应用新版本。</p></div></div></section>';
}

function projectList() {
  if (!state.projects.length) return top("报告项目","从标准模板建立可编辑的实际报告，维护文字、数据和采用的规范版本。",
    linkButton("#templates",icon("add")+" 新建项目","primary"))+
    empty("还没有报告项目","选择模板创建一份完整报告，后续可从旧项目复制，新一期继续沿用原版式。",linkButton("#templates","选择报告模板","primary"));
  return top("报告项目","每份报告有独立内容，并记录使用的设计规范版本。",linkButton("#templates",icon("add")+" 新建项目","primary"))+
    '<div class="surface list-shell"><table class="flat-table"><thead><tr><th>报告项目</th><th>报告期</th><th>规范版本</th><th>最近修改</th><th></th></tr></thead><tbody>'+
    [...state.projects].sort((a,b)=>b.updated.localeCompare(a.updated)).map(p=>{
      const release=state.releases.find(r=>r.id===p.releaseId);
      return '<tr><td><a href="#projects/'+p.id+'"><b>'+esc(p.title)+'</b><small>'+esc(p.company)+(p.sample?" · 示例内容":"")+
        '</small></a></td><td>'+esc(p.period)+'</td><td>'+pill("v"+release.version,p.releaseId===currentRelease(state).id?"":"neutral")+
        '</td><td>'+formatDate(p.updated)+'</td><td><a class="link-button" href="#projects/'+p.id+'">编辑 '+icon("right")+'</a></td></tr>';
    }).join("")+'</tbody></table></div>';
}

function projectReview(p,release) {
  const issues=projectIssues(p,currentRelease(state));
  return '<div class="surface surface-padded"><h2>采用的规范版本</h2>'+pill("v"+release.version+" · "+release.title)+
    '<p style="margin-top:7px">项目里的文字和数据独立保存。应用新版本会更新样式和组件规则。</p>'+
    (p.releaseId!==currentRelease(state).id?'<div style="margin-top:9px">'+action("upgrade-project","应用最新 v"+currentRelease(state).version,"small",p.id)+'</div>':"")+
    '</div><div class="surface surface-padded"><h2>交付检查</h2>'+
    (issues.length?'<ul class="review-list">'+issues.map(([status,entry])=>'<li>'+esc(status)+' · '+esc(entry)+'</li>').join("")+'</ul>':
      '<p class="house-legend">'+icon("check")+' 披露期、来源和指标字段齐全</p>')+
    (p.sample?'<p style="margin-top:8px">当前包含模板示例内容。提交使用前，请核对并替换为实际数据。</p>':"")+'</div>';
}

function reportProjectView(p) {
  const release=state.releases.find(r=>r.id===p.releaseId);
  const template=templates.find(t=>t.id===p.templateId);
  projectMedia={edition:editionFor(p).id,facsimile:!!p.facsimile,coverImage:p.coverImage||"",caseImage:p.caseImage||""};
  const media=(key,label)=>'<div class="media-control" data-media-slot="'+key+'"><img src="'+esc(projectMedia[key]||(key==="coverImage"?editionFor(p).src:photo))+
    '" alt="'+label+'"><div><b>'+label+'</b><small data-media-source="'+key+'">'+(projectMedia[key]?"项目用图":"模板示例图")+
    '</small><label class="button small" for="media-'+key+'">更换图片</label>'+
    '<input hidden type="file" id="media-'+key+'" data-media-input="'+key+'" accept="image/jpeg,image/png,image/webp">'+
    action("clear-media","恢复示例图","small",key)+'</div></div>';
  return top(esc(p.title),esc(p.company)+" · "+esc(p.period)+" · "+esc(templates.find(t=>t.id===p.templateId).name),
    action("duplicate-project","复制为新一期","",p.id)+action("preview-project","预览与导出 "+icon("right"),"primary",p.id))+
    shelf(p,release)+'<div class="project-grid"><form class="surface project-form" id="project-form"><div class="form-title"><div><h2>报告内容</h2>'+
    '<p>更新此处的文字和数据，报告版面会按规范生成。</p></div></div><div class="form-grid">'+
    field("报告名称","title",p.title,"maxlength=100 required")+field("披露企业","company",p.company,"maxlength=100 required")+
    field("报告期","period",p.period,"maxlength=14 required")+area("报告摘要","summary",p.summary,360)+
    area("统计口径","scope",p.scope,320)+area("数据来源","source",p.source,240,2)+'</div>'+
    '<div class="editor-section"><h3>章节正文</h3><div class="project-block">'+p.sections.map((section,i)=>
      '<details><summary>'+String(i+1).padStart(2,"0")+' · '+esc(section.title)+'</summary><div class="form-grid">'+
      field("章节名称","sectionTitle"+i,section.title,"maxlength=80 required")+area("正文","sectionText"+i,section.text,500)+
      (section.details||chapterDetails(section.title)).map((detail,j)=>
        field("小节 "+(j+1)+" 标题","detailTitle"+i+"_"+j,detail.title,"maxlength=80")+
        area("小节 "+(j+1)+" 内容","detailText"+i+"_"+j,detail.text,240,2)).join("")+'</div></details>').join("")+
    '</div></div><div class="editor-section"><h3>关键绩效</h3><div class="project-block">'+p.metrics.map((m,i)=>
      '<details><summary>'+esc(m.name)+'</summary><div class="row-inputs">'+field("指标名称","metricName"+i,m.name,"maxlength=54 required")+
      field("单位","metricUnit"+i,m.unit,"maxlength=16 required")+field("本期数值","metricValue"+i,m.value,"maxlength=22 required")+
      field("上期数值","metricPrevious"+i,m.previous,"maxlength=22 required")+field("披露口径","metricNote"+i,m.note,"maxlength=120")+'</div></details>').join("")+
    '</div></div><div class="editor-section"><h3>主要指标趋势</h3><p class="form-note">报告期及上期数据引用第一项绩效指标，其他年份可单独填写。</p><div class="form-grid" style="margin-top:8px">'+
    linkedTrend(p).map((point,i)=>field("报告期","trendLabel"+i,point.label,"maxlength=22 required")+
      field("趋势数值","trendValue"+i,point.value,"maxlength=22 data-trend-index="+i+" required")).join("")+
    '</div></div>'+ '<div class="editor-section"><h3>报告用图</h3>'+
    media("coverImage","封面用图")+(template.id!=="performance"?media("caseImage","案例用图")+
    '<div class="form-grid">'+field("案例标题","caseTitle",p.caseTitle||"","maxlength=80")+
    area("案例说明","caseText",p.caseText||"",380,2)+'</div>':"")+'</div>'+
    '<div class="editor-section"><label class="house-legend"><input type="checkbox" name="real" '+(p.sample?"":"checked")+
    '> 已替换并核对模板示例内容</label><p class="form-note">勾选后，报告页脚将使用正式披露标识。</p></div>'+
    '<div class="dialog-footer" style="margin-top:13px"><button class="button primary" type="submit">保存报告</button></div></form>'+
    '<aside id="project-review" class="project-aside">'+projectReview(p,release)+'</aside></div>';
}

function versionsView() {
  const release=currentRelease(state);
  return top("发布记录","将草稿发布为独立版本。已有项目的规范引用可追溯。",
    action("import-library","打开规范备份")+action("export-library",icon("download")+" 导出规范备份"))+
    '<div class="surface release-card content-card"><div><b>'+(state.draft?"有待发布的规范草稿":"当前已发布版本")+
    '</b><p>'+(state.draft?"草稿源自 v"+esc(release.version)+"，发布后可供报告项目采用。":esc(release.notes))+
    '</p></div>'+(state.draft?action("publish","发布草稿","primary"):pill("v"+release.version))+'</div>'+
    '<div class="surface list-shell"><table class="flat-table"><thead><tr><th>版本</th><th>发布内容</th><th>日期</th><th></th></tr></thead><tbody>'+
    state.releases.map((r,i)=>'<tr><td>'+pill("v"+r.version,i?"neutral":"")+'</td><td><b>'+esc(r.title)+'</b><small>'+esc(r.notes)+
    '</small></td><td>'+formatDate(r.when)+'</td><td>'+action("view-release","查看规范","small",r.id)+'</td></tr>').join("")+'</tbody></table></div>';
}

function render(scroll=false) {
  const fragments=location.hash.replace(/^#/,"").split("/");
  const selected=Object.hasOwn(routes,fragments[0])?fragments[0]:"overview";
  const arg=fragments[1]||"";
  route={key:selected,arg};
  for (const nav of document.querySelectorAll("[data-nav]")) {
    const yes=nav.dataset.nav===selected;
    nav.classList.toggle("current",yes);
    if (yes) nav.setAttribute("aria-current","page");
    else nav.removeAttribute("aria-current");
  }
  const release=currentRelease(state);
  $("workspace-name").textContent=release.theme.company;
  $("workspace-mark").textContent=Array.from(release.theme.company)[0]||"企";
  $("route-title").textContent=routes[selected];
  $("global-publish").classList.toggle("has-draft",Boolean(state.draft));
  document.title=routes[selected]+" · ESG Studio";
  let content;
  if (selected==="overview") content=overview();
  if (selected==="brand") content='<div id="folio"></div><div id="brand-identity">'+brandView()+'</div>';
  if (selected==="components") content=componentsView();
  if (selected==="templates") content=templatesView();
  if (selected==="standardize") content='<div id="standard-workspace"></div>';
  if (selected==="versions") content=versionsView();
  if (selected==="projects") {
    const project=state.projects.find(p=>p.id===arg);
    content=project?reportProjectView(project):projectList();
  }
  $("main").innerHTML=content;
  if(selected==="brand"){
    const root=$("folio");
    void import("./folio.js").then(({mount})=>mount(root,()=>working(state).theme,showToast))
      .catch(error=>{root.textContent="排版工作区载入失败。"+error.message;});
  }
  if(selected==="standardize"){
    const root=$("standard-workspace");
    void import("./standard-ui.js").then(({mountStandard})=>mountStandard(root,release.theme)).catch(error=>{
      root.textContent="无法加载文档工作台。"+error.message;
    });
  }
  if (selected==="projects"&&arg) refreshTrend();
  if (scroll) window.scrollTo({top:0,behavior:"instant"});
  if (selected==="components"&&arg) {
    const component=components.find(c=>c.id===arg);
    if (component) editComponent(component);
  }
  if (selected==="templates"&&arg) {
    const template=templates.find(t=>t.id===arg);
    if (template) dispatch("preview-template",template.id);
    else if(editions.some(e=>e.id===arg))dispatch("see-edition",arg);
    else if(arg==="scan")dispatch("scan-pdf");
  }
}

function dialog(title, subtitle, body, options={}) {
  previewObserver?.disconnect();
  const node=$("dialog");
  node.classList.toggle("wide",Boolean(options.wide));
  $("dialog-content").innerHTML='<div class="dialog-head"><div><h2>'+title+'</h2>'+
    (subtitle?'<p>'+subtitle+'</p>':"")+'</div><div class="dialog-head-actions">'+(options.actions||"")+
    '<button class="icon-button" type="button" data-action="close" aria-label="关闭">'+icon("close")+'</button></div></div>'+body;
  if (!node.open) node.showModal();
}
function formError(message) {
  const output=$("form-feedback");
  if (output) output.textContent=message;
  else showToast(message,true);
}
const feedback = '<output id="form-feedback" class="form-feedback" aria-live="polite"></output>';
const putForm = (name,fields,submit) => '<div class="dialog-body"><form id="'+name+'">'+fields+feedback+
  '<div class="dialog-footer"><button type="button" class="button" data-action="close">取消</button><button class="button primary">'+submit+'</button></div></form></div>';

function editComponent(component) {
  const lib=working(state);
  const spec=lib.specs[component.id];
  dialogContext={component};
  dialog(component.name,component.tag+" · "+component.en,'<div class="dialog-body"><div id="component-live" class="component-preview report-stack" '+isoStyle(lib)+'>'+
    componentPreview(component,lib.specs)+'</div><form id="component-form"><label class="field"><span>版式样式</span><select name="style">'+
    [["standard","标准"],["tint","品牌浅色"],["outlined","描边强调"]].map(([key,label])=>'<option value="'+key+'"'+
        (spec.style===key?" selected":"")+'>'+label+'</option>').join("")+'</select></label>'+
    area("使用与披露规则","usage",spec.usage,420,4)+feedback+
    '<div class="dialog-footer"><button class="button primary">保存组件草稿</button></div></form></div>');
}

function showPublish() {
  const release=currentRelease(state);
  if (!state.draft) {
    dialog("发布规范","当前版本 v"+release.version,'<div class="dialog-body"><p class="form-note">在品牌基础或组件详情中保存草稿，随后可在这里发布新版本。</p>'+
      '<div class="dialog-footer"><a class="button primary" data-action="close" href="#brand">编辑品牌规范</a></div></div>');
    return;
  }
  dialog("发布新的企业规范","当前已发布 v"+release.version,putForm("publish-form",
    field("新版本","version",nextVersion(release.version),"maxlength=14 required")+field("发布标题","title","","maxlength=80 required")+
    area("变更说明","notes","",460,4)+"<p class='form-note'>新建报告将采用该版本，已有项目可在交付检查中升级。</p>","发布版本"));
}

function createProjectDialog(template, previous, edition) {
  dialogContext={template,previous,edition};
  const release=currentRelease(state);
  const year=previous&&/^\d{4}$/.test(previous.period)?String(Number(previous.period)+1):String(new Date().getFullYear()-1);
  dialog(previous?"复制为新一期":"使用报告模板",template.name+" · v"+esc(previous?state.releases.find(r=>r.id===previous.releaseId).version:release.version),
    putForm("create-project-form",field("报告项目名称","title",previous?previous.title:template.name,"maxlength=100 required")+
      field("披露企业","company",previous?previous.company:release.theme.company,"maxlength=100 required")+
      field("报告期","period",year,"maxlength=14 required"),previous?"复制项目":"创建报告"));
}

function readProject(form,p) {
  const d=new FormData(form);
  const v=key=>String(d.get(key)||"").trim();
  const next={...p,title:v("title"),company:v("company"),period:v("period"),summary:v("summary"),scope:v("scope"),source:v("source"),
    sample:!d.has("real"),updated:date(),
    sections:p.sections.map((_,i)=>({title:v("sectionTitle"+i),text:v("sectionText"+i),details:[0,1].map(j=>({
      title:v("detailTitle"+i+"_"+j),text:v("detailText"+i+"_"+j),
    }))})),
    metrics:p.metrics.map((_,i)=>({name:v("metricName"+i),unit:v("metricUnit"+i),value:v("metricValue"+i),
      previous:v("metricPrevious"+i),note:v("metricNote"+i)})),
    trend:p.trend.map((_,i)=>({label:v("trendLabel"+i),value:v("trendValue"+i)})),
  };
  Object.assign(next,projectMedia);
  if (d.has("caseTitle")) Object.assign(next,{caseTitle:v("caseTitle"),caseText:v("caseText")});
  next.trend=linkedTrend(next);
  return next;
}
function saveCurrent(p) {
  const form=$("project-form");
  if (!form) return p;
  const result=readProject(form,p);
  if (!result.title||!result.company||!result.period) throw new Error("请输入报告名称、披露企业和报告期。");
  state.projects=state.projects.map(item=>item.id===p.id?result:item);
  persist();
  return result;
}

function preview(kind,project,release) {
  const title=kind==="handbook"?"企业设计规范手册":project.title;
  const markup=kind==="handbook"?handbookBody(release):reportBody(project,release);
  const saved=project&&state.projects.some(item=>item.id===project.id);
  dialogContext={preview:{title,markup,project,release,saved}};
  const toolbar=project?'<div class="edition-tools">'+editions.map(e=>action("swap-preview",e.name,
    "small "+(editionFor(project)===e&&!project.facsimile?"primary":""),e.id)).join("")+
    action("adopt",saved?"应用到项目":"用此版式新建","small primary")+'</div>':"";
  dialog(esc(title),"成品预览 · 采用规范 v"+esc(release.version),toolbar+
    '<div class="preview-stage" id="preview-stage">'+markup+'</div>',
    {wide:true,actions:action("zoom-page","放大","small")+action("download-html","导出 HTML","small")+action("print",icon("download")+" 保存 PDF","primary small")});
  const stage=$("preview-stage"), stack=stage.querySelector(".report-stack");
  if(project){
    const pages=[...stack.querySelectorAll(".edition-page")];
    const over=el=>el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1;
    for(const el of pages)if(over(el))el.classList.add("compact-print");
    const issues=pages.flatMap((el,i)=>over(el)?[i+2]:[]);
    if(issues.length){
      const label=$("dialog").querySelector(".dialog-head p");
      label.textContent="第 "+issues.join("、")+" 页内容超出版心，请缩短正文或减小字号。";
      label.style.color="#a13a25";
    }
    dialogContext.preview.markup=stack.outerHTML;
  }
  let zoom=false;
  const fit=()=>{
    const room=window.innerHeight-stage.getBoundingClientRect().top-28;
    stage.style.height=Math.max(180,room)+"px";
    stack.style.zoom=Math.min(1,(stage.clientWidth-38)/(210*96/25.4),zoom?1:(stage.clientHeight-38)/(297*96/25.4));
  };
  $("dialog").scrollTop=0;
  const toggle=$("dialog").querySelector('[data-action="zoom-page"]');
  toggle.onclick=()=>{zoom=!zoom;toggle.textContent=zoom?"整页":"放大";fit();};
  previewObserver=new ResizeObserver(fit);
  previewObserver.observe(document.documentElement);previewObserver.observe(stage);fit();
}

async function getDocument() {
  const info=dialogContext?.preview;
  if (!info) throw new Error("请先打开报告预览。");
  const css=await fetch(new URL("./publication.css",import.meta.url)).then(r=>{
    if (!r.ok) throw new Error("无法读取出版样式。");return r.text();
  });
  let markup=info.markup;
  for(const url of new Set([photo,...editions.map(e=>e.src)])){
    if(!markup.includes(esc(url)))continue;
    const res=await fetch(url);
    if(!res.ok)throw new Error("无法读取报告图片。");
    const blob=await res.blob();
    const image=await new Promise((resolve,reject)=>{
      const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);
    });
    markup=markup.replaceAll(esc(url),esc(image));
  }
  return htmlDocument(info.title,markup,css);
}
function download(contents,name,type) {
  const blob=contents instanceof Blob ? contents : new Blob([contents],{type});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
async function printDocument() {
  const html=await getDocument();
  const frame=document.createElement("iframe");
  frame.title="报告打印";
  frame.style.cssText="position:fixed;inline-size:1px;block-size:1px;border:0;inset:auto 0 0 auto;opacity:0;pointer-events:none;";
  frame.addEventListener("load",async ()=>{
    await frame.contentDocument.fonts.ready;
    frame.contentWindow.addEventListener("afterprint",()=>frame.remove(),{once:true});
    frame.contentWindow.focus();frame.contentWindow.print();
  },{once:true});
  frame.srcdoc=html;document.body.append(frame);
}
function exportLibrary() {
  download(JSON.stringify(state,null,2),fileName(currentRelease(state).theme.company)+" 设计规范备份.json","application/json");
}
async function exportTokens() {
  const snapshot=working(state);
  const title=fileName(snapshot.theme.company);
  const {zipSync,strToU8}=await import("./vendor/fflate.mjs");
  const files={
    "design-tokens.json":strToU8(JSON.stringify(tokenFile(snapshot.theme),null,2)),
    "design-variables.css":strToU8(":root {\n"+Object.entries(variables(snapshot.theme)).map(([k,v])=>"  "+k+": "+v+";").join("\n")+"\n}\n"),
    "component-rules.json":strToU8(JSON.stringify(components.map(c=>({id:c.id,name:c.name,category:c.tag,...snapshot.specs[c.id]})),null,2)),
    "说明.txt":strToU8("包含设计令牌、CSS 变量和组件使用规则。设计规范手册可在工作台另存为 PDF 或 HTML。\n"),
  };
  download(new Blob([zipSync(files)],{type:"application/zip"}),title+" 设计规范.zip");
}

function search() {
  const entries=[
    ...Object.entries(routes).map(([key,title])=>[title,key,"工作区"]),
    ...components.map(c=>[c.name,"components/"+c.id,c.tag,c.en+" "+c.description]),
    ...templates.map(t=>[t.name,"templates/"+t.id,"报告模板",t.en+" "+t.description]),
    ...state.projects.map(p=>[p.title,"projects/"+p.id,"报告项目",p.company+" "+p.period]),
    ["色彩 字体 Logo 页面边距","brand","品牌基础","颜色 版式 标识"],
  ];
  const filter=$("search-query").value.trim().toLowerCase();
  const hits=entries.filter(entry=>entry.filter((_,i)=>i!==1).join(" ").toLowerCase().includes(filter)).slice(0,12);
  $("search-results").innerHTML=hits.map(([title,href,tag])=>'<a href="#'+href+'"><span>'+esc(title)+'</span><small>'+esc(tag)+
    '</small></a>').join("")||(empty("未找到规范","试试图表、色彩、模板或报告名称。"));
}
const showSearch=()=>{$("search-query").value="";search();$("search-dialog").showModal();$("search-query").focus();};

async function dispatch(key,value) {
  try {
    if (key==="close") {$("dialog").close();return;}
    if (key==="publish") {showPublish();return;}
    if (key==="filter") {activeCategory=value;render();return;}
    if (key==="component") {editComponent(components.find(c=>c.id===value));return;}
    if(key==="scan-pdf"){
      const {scanBook}=await import("./book-scan.js");
      const item=state.projects.find(p=>p.id===route.arg);
      scanBook(dialog,download,item,changes=>{
        Object.assign(projectMedia,changes);
        refreshMedia("coverImage");
        const p=saveCurrent(item);
        $("dialog").close();render();preview("report",p,state.releases.find(r=>r.id===p.releaseId));
      });return;
    }
    if(key==="see-edition"){
      const ed=editions.find(e=>e.id===value),release=currentRelease(state);
      const p=projectFor(templates.find(t=>t.id===ed.type),release,{sample:true});
      preview("report",{...p,edition:value},release);return;
    }
    if(key==="set-edition"){
      projectMedia.edition=value;projectMedia.facsimile=false;
      refreshMedia("coverImage");
      const p=saveCurrent(state.projects.find(p=>p.id===route.arg));
      render();preview("report",p,state.releases.find(r=>r.id===p.releaseId));return;
    }
    if(key==="swap-preview"){
      const {project,release}=dialogContext.preview;
      preview("report",{...project,edition:value,facsimile:false},release);return;
    }
    if(key==="adopt"){
      const {project,saved}=dialogContext.preview;
      if(!saved)createProjectDialog(templates.find(t=>t.id===project.templateId),null,editionFor(project).id);
      else{
        projectMedia.edition=editionFor(project).id;projectMedia.facsimile=!!project.facsimile;
        saveCurrent(project);$("dialog").close();render();showToast("已应用到当前报告。");
      }
      return;
    }
    if (key==="preview-template") {
      const release=currentRelease(state);
      preview("report",projectFor(templates.find(t=>t.id===value),release,{sample:true}),release);
      return;
    }
    if (key==="create-project") {createProjectDialog(templates.find(t=>t.id===value));return;}
    if (key==="duplicate-project"||key==="preview-project"||key==="upgrade-project") {
      const p=saveCurrent(state.projects.find(item=>item.id===value));
      const release=state.releases.find(r=>r.id===p.releaseId);
      if (key==="duplicate-project") createProjectDialog(templates.find(t=>t.id===p.templateId),p);
      if (key==="preview-project") preview("report",p,release);
      if (key==="upgrade-project") {
        p.releaseId=currentRelease(state).id;
        persist(); render();showToast("项目已采用 v"+currentRelease(state).version+"。");
      }
      return;
    }
    if (key==="handbook"||key==="view-release") {
      preview("handbook",null,key==="handbook"?{...currentRelease(state),...working(state)}:state.releases.find(r=>r.id===value));
      return;
    }
    if (key==="clear-logo") {pendingLogo="";refreshBrand();return;}
    if (key==="clear-media") {if(value==="coverImage") projectMedia.facsimile=false;projectMedia[value]="";refreshMedia(value);return;}
    if (key==="export-library") {exportLibrary();return;}
    if (key==="import-library") {$("library-input").click();return;}
    if (key==="use-library") {
      state=dialogContext.library;
      persist();$("dialog").close();render(true);showToast("已打开规范备份。");return;
    }
    if (key==="export-tokens") {await exportTokens();return;}
    if (key==="download-html") {
      download(await getDocument(),fileName(dialogContext.preview.title)+".html","text/html;charset=utf-8");return;
    }
    if (key==="print") await printDocument();
  } catch (error) { showToast(error.message,true); }
}

function refreshMedia(key) {
  const slot=document.querySelector('[data-media-slot="'+key+'"]');
  if (!slot) return;
  slot.querySelector("img").src=projectMedia[key]||(key==="coverImage"?editionFor(projectMedia).src:photo);
  slot.querySelector("small").textContent=projectMedia[key]?"项目用图":"模板示例图";
}
function refreshTrend() {
  const form=$("project-form");
  if (!form) return;
  const period=form.elements.period.value.trim();
  const previous=/^\d{4}$/.test(period)?String(Number(period)-1):"";
  for (const input of form.querySelectorAll("[data-trend-index]")) {
    const label=form.elements["trendLabel"+input.dataset.trendIndex].value.trim();
    const field=label===period&&label?"metricValue0":label===previous&&label?"metricPrevious0":null;
    input.readOnly=Boolean(field);
    if (field) input.value=form.elements[field].value;
  }
}

document.addEventListener("click",event=>{
  const button=event.target.closest("[data-action]");
  if (button) void dispatch(button.dataset.action,button.dataset.value);
});
document.addEventListener("input",event=>{
  if (event.target.closest("#brand-form")&&event.target.type!=="file") refreshBrand();
  if (event.target.id==="component-query") {componentQuery=event.target.value;$("component-cards").innerHTML=componentCards();}
  if (event.target.closest("#project-form")&&/^(period|metricValue0|metricPrevious0|trendLabel\d)$/.test(event.target.name)) refreshTrend();
  if (event.target.closest("#component-form")&&event.target.name==="style") {
    const c=dialogContext.component,lib=working(state);
    $("component-live").innerHTML=componentPreview(c,{...lib.specs,[c.id]:{...lib.specs[c.id],style:event.target.value}});
  }
});
document.addEventListener("change",event=>{
  if (event.target.id==="logo-input"&&event.target.files[0]) void setLogo(event.target.files[0]).catch(e=>showToast(e.message,true));
  const key=event.target.dataset.mediaInput;
  if (["coverImage","caseImage"].includes(key)&&event.target.files[0]) {
    const current=projectMedia;
    void rasterAsset(event.target.files[0],1350,510000).then(data=>{
      if (current!==projectMedia) return;
      if(key==="coverImage")projectMedia.facsimile=false;
      projectMedia[key]=data;refreshMedia(key);
    }).catch(e=>showToast(e.message,true));
    event.target.value="";
  }
});
document.addEventListener("submit",event=>{
  const form=event.target;
  if (!["brand-form","component-form","publish-form","create-project-form","project-form"].includes(form.id)) return;
  event.preventDefault();
  const d=new FormData(form);
  const v=key=>String(d.get(key)||"").trim();
  try {
    if (form.id==="brand-form") {
      const theme=readTheme(form);
      if (!theme.company) throw new Error("请填写企业名称。");
      openDraft(state).theme=theme;
      const saved=persist();render();if(saved)showToast("品牌草稿已保存。");
    } else if (form.id==="component-form") {
      if (!v("usage")) throw new Error("请填写该组件的使用规则。");
      const key=dialogContext.component.id;
      openDraft(state).specs[key]={style:v("style"),usage:v("usage")};
      const saved=persist();$("dialog").close();render();if(saved)showToast("组件规则已保存至草稿。");
    } else if (form.id==="publish-form") {
      const release=publish(state,{version:v("version"),title:v("title"),notes:v("notes")});
      const saved=persist();$("dialog").close();render();if(saved)showToast("规范 v"+release.version+" 已发布。");
    } else if (form.id==="create-project-form") {
      if (!v("title")||!v("company")||!v("period")) throw new Error("请填写名称、企业与报告期。");
      const {template,previous}=dialogContext;
      const info={title:v("title"),company:v("company"),period:v("period")};
      const project=previous?{...structuredClone(previous),...info,id:crypto.randomUUID(),updated:date(),sample:true}:
        projectFor(template,currentRelease(state),{...info,sample:true});
      if(dialogContext.edition) project.edition=dialogContext.edition;
      state.projects.push(project);persist();$("dialog").close();location.hash="#projects/"+project.id;
      showToast(previous?"已建立独立报告副本。":"报告项目已创建。");
    } else {
      const p=saveCurrent(state.projects.find(item=>item.id===route.arg));
      render();showToast("报告已保存。");
    }
  } catch (error) { formError(error.message); }
});
$("library-input").addEventListener("change",async event=>{
  const file=event.target.files[0]; event.target.value="";
  if (!file) return;
  try {
    if (file.size>4*1024*1024) throw new Error("规范备份最多 4 MB。");
    const library=validateState(JSON.parse(await file.text()));
    dialogContext={library};
    dialog("打开规范备份",esc(currentRelease(library).theme.company)+" · v"+esc(currentRelease(library).version),
      '<div class="dialog-body"><p class="form-note">打开后会切换当前浏览器中的规范、版本和报告项目。可以先导出当前工作区备份。</p>'+
      '<div class="dialog-footer">'+action("export-library","导出当前备份")+action("use-library","打开备份","primary")+'</div></div>');
  } catch (error) { showToast(error.message,true); }
});
$("global-publish").onclick=showPublish;
$("search-open").onclick=showSearch;
$("search-query").oninput=search;
$("search-close").onclick=()=>$("search-dialog").close();
$("search-results").onclick=event=>{if(event.target.closest("a")){$("search-dialog").close();if(event.target.closest("a").hash===location.hash) render();}};
$("search-query").onkeydown=event=>{if(event.key==="Enter") $("search-results").querySelector("a")?.click();};
$("nav-toggle").onclick=()=>{
  const open=$("sidebar").classList.toggle("open");
  $("nav-toggle").setAttribute("aria-expanded",String(open));
};
$("sidebar").addEventListener("click",event=>{
  if (event.target.closest("a")) { $("sidebar").classList.remove("open");$("nav-toggle").setAttribute("aria-expanded","false"); }
});
window.addEventListener("hashchange",()=>render(true));
document.addEventListener("keydown",event=>{
  if ((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k") {event.preventDefault();if(!$("search-dialog").open)showSearch();}
});
$("dialog").addEventListener("close",()=>{
  previewObserver?.disconnect();
  if ((route.key==="components"||route.key==="templates")&&route.arg) {
    history.replaceState(null,"","#"+route.key);route.arg="";
  }
});
render();
if (storageProblem) showToast("原工作区读取失败。可以从规范备份恢复。",true);
