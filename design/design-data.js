export const palette = [
  ["primary", "品牌主色", "封面标题区、章节标题、图表主系列"],
  ["accent", "品牌强调色", "指标同比、焦点数据与图表辅系列"],
  ["ink", "正文色", "正文、数据标签及报告页脚"],
  ["muted", "次级文字", "注释、辅助标签和披露口径"],
  ["paper", "报告底色", "页面画布与大面积留白"],
  ["tint", "浅色容器", "指标卡、表格交替行和图文分组"],
];

export const fonts = {
  modern: '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", Arial, sans-serif',
  editorial: '"Noto Serif CJK SC", "Songti SC", "SimSun", Georgia, serif',
  neutral: '"Segoe UI", "Microsoft YaHei", "PingFang SC", Arial, sans-serif',
};

export const components = [
  {id:"cover", name:"标准封面", en:"Report cover", tag:"页面框架", type:"cover",
    description:"企业标识、报告名称和披露期在一套固定层级中组合。",
    usage:"报告名称最多三行。封面图使用能代表报告期业务现场的纪实图片。Logo 保留原比例，放在左上识别区。"},
  {id:"section", name:"章节起始页", en:"Chapter introduction", tag:"页面框架", type:"section",
    description:"为环境、社会和治理章节建立清晰的起点与导航锚点。",
    usage:"使用两位章节编号及一级标题。章节导语建议 40–100 字，避免在同一页设置多个主标题。"},
  {id:"metric", name:"核心指标卡", en:"Performance metric", tag:"数据披露", type:"metric",
    description:"并置指标名称、数值、单位及对比说明，适合管理层摘要。",
    usage:"数值、单位、口径三者成组，同一行采用统一单位。同一页推荐最多四个并列指标。"},
  {id:"trend", name:"年度趋势图", en:"Annual trend", tag:"数据披露", type:"trend",
    description:"在同一统计口径下展示连续报告期的变化。",
    usage:"横轴按报告期正序排列。纵轴必须标明单位与范围。报告期或口径变化应在图下说明。"},
  {id:"bars", name:"对比柱形图", en:"Comparison chart", tag:"数据披露", type:"bars",
    description:"比较不同报告期、区域或运营单位的同量纲指标。",
    usage:"柱形从零基线开始。分类过多时按规则排序并将次要项并入附表。避免使用颜色作为唯一编码。"},
  {id:"table", name:"关键绩效表", en:"Performance disclosure", tag:"数据披露", type:"table",
    description:"以可搜索、可核对的表格披露数值、单位与报告期。",
    usage:"每列采用同类单位，数值右对齐。没有统计的数据用明确缺失标识，并注明来源与口径。"},
  {id:"case", name:"项目案例", en:"Project case study", tag:"内容模块", type:"case",
    description:"用实景图和可核实的项目成果展示具体行动。",
    usage:"标题用项目名或行动名，首段交代地点、时间和责任方。图片下附简要说明，避免用图片嵌字。"},
  {id:"quote", name:"管理层引述", en:"Management statement", tag:"内容模块", type:"quote",
    description:"突出管理层对重要议题、行动目标和承诺的表述。",
    usage:"正文中保留上下文，单条引述以 40–90 字为宜。签名、职务和署名须与本刊披露身份一致。"},
  {id:"note", name:"数据口径说明", en:"Reporting note", tag:"内容模块", type:"note",
    description:"独立承载统计边界、数据来源、变化说明和脚注。",
    usage:"紧贴相关图表。明确说明统计边界、取数日期和重述原因，说明可以复制和搜索。"},
];

export const templates = [
  {id:"annual", name:"年度 ESG 报告", en:"Annual ESG Report", style:"photo",
    description:"面向年度公开披露，串联治理、环境、社会与绩效数据。",
    sections:["报告概况", "环境与气候", "员工与社区", "治理与合规", "关键绩效"]},
  {id:"social", name:"企业社会责任报告", en:"Social Responsibility Report", style:"editorial",
    description:"围绕责任治理、员工发展与社区影响组织企业案例。",
    sections:["责任治理", "人才与发展", "社区与伙伴", "绿色运营", "责任绩效"]},
  {id:"performance", name:"关键绩效披露", en:"Performance Disclosure", style:"data",
    description:"将指标、年度趋势、统计边界整理成可核对的数据册。",
    sections:["绩效概览", "指标与趋势", "统计口径"]},
];

export const brandDefault = {
  company:"衡序能源", roman:"HENGXU ENERGY", logo:"",
  colors:{primary:"#143e34", accent:"#c9e58f", ink:"#1a2c27", muted:"#536760", paper:"#fbfcf8", tint:"#edf2e7"},
  heading:"editorial", body:"modern", scale:100, spacing:8, margin:16, radius:8,
  principle:"公开披露以准确、清楚和可追溯为首要原则。正文与注释分层排列，图表引用年度、单位及统计口径，色彩与版式保持一致。",
};

const preset = Object.fromEntries(components.map(item => [item.id, {usage:item.usage, style:"standard"}]));
export const photo = new URL("./highland.webp", import.meta.url).href;
export const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;",
})[ch]);

export const id = () => crypto.randomUUID();
export const date = () => new Date().toISOString();
export const formatDate = stamp => new Intl.DateTimeFormat("zh-CN", {
  year:"numeric", month:"2-digit", day:"2-digit",
}).format(new Date(stamp));
export const fileName = value => String(value).replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").trim().slice(0, 90) || "ESG Studio";

export function createState() {
  return {
    format:"esg-design-library/1",
    releases:[{id:id(), version:"1.0.0", when:date(), title:"企业披露规范初版",
      notes:"建立色彩、字体、网格、报告组件及三套标准模板。",
      theme:structuredClone(brandDefault), specs:structuredClone(preset)}],
    draft:null, projects:[],
  };
}

export const storageKey = "esg-design-library:1";
export const currentRelease = state => state.releases[0];
export const working = state => state.draft || currentRelease(state);
export function openDraft(state) {
  if (!state.draft) {
    const {theme,specs,id:basedOn} = currentRelease(state);
    state.draft = {theme:structuredClone(theme), specs:structuredClone(specs), basedOn};
  }
  return state.draft;
}

export function nextVersion(version) {
  const parts = version.split(".").map(Number);
  return [parts[0], parts[1], parts[2] + 1].join(".");
}

export function compareVersions(a, b) {
  const current = b.split(".").map(Number);
  const requested = a.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (requested[i] !== current[i]) return requested[i] - current[i];
  return 0;
}

export function publish(state, data) {
  if (!state.draft) throw new Error("先在品牌基础或组件详情中保存规范草稿。");
  if (!/^(?:0|[1-9]\d{0,3})\.(?:0|[1-9]\d{0,3})\.(?:0|[1-9]\d{0,3})$/.test(data.version) ||
      compareVersions(data.version, currentRelease(state).version) <= 0) {
    throw new Error("版本号应高于当前发布版本，格式如 1.1.0。");
  }
  if (!data.title.trim() || !data.notes.trim()) throw new Error("请输入发布标题和修改说明。");
  const revision = {id:id(), when:date(), version:data.version, title:data.title.trim(),
    notes:data.notes.trim(), theme:structuredClone(state.draft.theme), specs:structuredClone(state.draft.specs)};
  state.releases.unshift(revision);
  state.draft = null;
  return revision;
}

const metrics = [
  {name:"可再生能源使用率", value:"48.6", unit:"%", note:"统计范围内购入及自发用电", previous:"42.1"},
  {name:"温室气体排放量", value:"18,426", unit:"tCO₂e", note:"范围一及范围二市场法", previous:"20,138"},
  {name:"人均培训时长", value:"32.4", unit:"小时", note:"按全年平均在职人数", previous:"28.6"},
  {name:"重点供应商评估率", value:"96.8", unit:"%", note:"纳入重点管理名录的供应商", previous:"91.2"},
];

export function projectFor(template, release, data = {}) {
  const year = /^\d{4}$/.test(data.period) ? data.period : String(new Date().getFullYear() - 1);
  return {id:id(), templateId:template.id, releaseId:release.id, company:release.theme.company,
    title:template.name, period:year, updated:date(), metrics:structuredClone(metrics),
    trend:[{label:String(Number(year)-2),value:"35.8"},{label:String(Number(year)-1),value:"42.1"},
      {label:year,value:"48.6"}],
    summary:"将高质量发展、清洁运营与负责任的业务实践融入管理体系。本报告呈现能源使用、员工发展和治理实践的进展与成效。",
    scope:"统计范围包括由集团实施运营控制的业务单位。除特别注明外，定量数据覆盖当年 1 月 1 日至 12 月 31 日。",
    source:"内部运营台账、能源统计、员工培训平台与供应商管理记录。",
    coverImage:"", caseImage:"", caseTitle:template.id==="social"?"与社区共建低碳生活圈":"山地风电运营",
    caseText:template.id==="social"?"项目团队走访沿线社区，收集居民对步道照明与公共空间的意见。工程人员和居民代表共同踏勘，调整灯具朝向，在保障通行的同时减少对住宅的干扰。":
      "风电场把巡检路线与山地水土保持监测合并。雨季前，班组逐段核对排水沟、边坡和植被恢复情况，发现冲刷后，按机位记录范围并安排修复。",
    sections:template.sections.map(title=>({title, text:sectionText[title] ||
      "本章按统一披露口径列出当期关键绩效。相关统计范围、数据来源和变化说明见图表及附注。",
      details:chapterDetails(title)})),
    ...data,
  };
}

const sectionText = {
  "报告概况":"本报告覆盖集团重点运营单位。围绕核心环境与社会议题，我们持续完善数据采集、内部核验和跨部门审阅制度。",
  "环境与气候":"降低运营活动对环境的影响是年度管理重点。我们持续优化能源组合，推进重点设施的节能改造并跟踪可再生电力比例。",
  "员工与社区":"为员工提供安全、健康与有发展空间的工作环境。通过培训平台、员工沟通及社区共建活动，推进持续的人才发展。",
  "治理与合规":"可持续发展议题由治理层统筹。业务单元定期报告重点风险、内部控制和供应链尽责管理进展。",
  "责任治理":"在各业务单元建立责任管理和沟通机制，对重点议题形成清单并纳入年度审阅。",
  "人才与发展":"围绕岗位能力和职业发展建立学习体系，年度统计覆盖正式员工与相应培训活动。",
  "社区与伙伴":"结合项目所在地需求开展合作与沟通，以持续运营、社区联动和供应商协作为重点。",
  "绿色运营":"依托运营数据监测推动节能减排，并将能源管理纳入重点项目年度工作。",
  "统计口径":"统计边界与上一报告期保持一致。因归集范围变化确需调整的指标应在表下逐项说明。",
};

const detailByChapter = {
  "报告概况":[["报告对象","本报告面向投资者、员工、客户、供应商及项目所在社区。各议题负责人通过年度访谈和内部资料收集确认披露重点。"],
    ["数据核验","原始记录由业务部门提交，编制团队复核统计边界与报告期。报告中的口径变更随对应指标披露。"]],
  "环境与气候":[["用电管理","在主要运营单位建立用电台账，区分自发自用、市场购入和其他来源。通过月度记录核对年度可再生电力使用比例。"],
    ["排放核算","范围一覆盖直接燃料使用，范围二覆盖购入电力及热力。指标采用与年度排放台账一致的边界。"]],
  "员工与社区":[["员工发展","按岗位建立培训计划，跟踪员工参与、培训时长和实际应用情况。数据以年度平均在职人数为核算基础。"],
    ["社区沟通","项目团队定期收集社区反馈，记录事项、责任人和跟进日期。涉及运营影响的共性问题纳入年度改进计划。"]],
  "治理与合规":[["责任分工","治理层审阅重大议题与行动进度，职能部门统一制定指标口径，业务单位负责基础数据和例外事项的说明。"],
    ["内部控制","记录议题识别、数据审核、业务复核与管理审批过程。报告发布前校验关键披露与支撑材料的一致性。"]],
  "责任治理":[["管理范围","责任管理覆盖运营、安全、员工权益、环境与采购。业务团队按统一周期汇报并记录利益相关方沟通。"],
    ["议题评估","结合重要性、影响范围与行动可行性确定年度重点，对新增议题保留选择和处理依据。"]],
  "人才与发展":[["岗位学习","培训项目按专业职责和管理范围组织。优先覆盖安全操作、带教、项目管理与职业发展方向。"],
    ["参与及反馈","培训项目保留签到、完成情况及员工评价，供年度复核、改进和下一年度资源安排使用。"]],
  "社区与伙伴":[["社区共建","在项目建设与运营阶段持续沟通，识别居民和公共机构关注的问题，建立反馈渠道并跟进改进。"],
    ["合作伙伴","采购团队定期确认重点供应商名录，跟踪评估与整改，采购和项目部门共同记录高关注事项。"]],
  "绿色运营":[["能效改善","跟踪重点设施负荷、用电与设备运行情况，并按运营变化对节能措施进行例行复核。"],
    ["统计说明","采购或自发可再生电力按披露期归集。计量范围或凭证来源变化在披露说明中单独标注。"]],
  "关键绩效":[["数据追溯","关键绩效由各指标责任部门留存原始凭证，并通过披露范围和数据来源定位到内部记录。"],
    ["跨期可比性","年度对比时采用可比统计口径。发生边界调整或历史数据重述时，按指标记录调整的范围与原因。"]],
  "责任绩效":[["统计归集","按业务单位收集当期数据，确认计量单位、采集频率及组织边界，并合并为集团口径。"],
    ["变化说明","重点说明绩效同比变化、范围调整及统计方法更新，以便读者理解实际变化的原因。"]],
};

export function chapterDetails(title) {
  const rows=detailByChapter[title]||[
    ["编制依据","使用经复核的内部披露数据编制。关联指标在表格中注明报告期、单位和统计口径。"],
    ["复核说明","对报告期、指标单位和披露范围进行交叉核对。需要解释的变化随指标一并说明。"],
  ];
  return rows.map(([label,text])=>({title:label,text}));
}

export const validNumber = value => /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(String(value).trim()) &&
  Math.abs(Number(String(value).replaceAll(",",""))) < 1e12;

export function linkedTrend(project) {
  const earlier = /^\d{4}$/.test(project.period) ? String(Number(project.period) - 1) : "";
  return project.trend.map(point => ({
    ...point,
    value: point.label === project.period ? project.metrics[0].value :
      point.label === earlier ? project.metrics[0].previous : point.value,
  }));
}

export function projectIssues(project, activeRelease) {
  const list=[];
  if (project.releaseId !== activeRelease.id) list.push(["可更新", "项目由较早规范版本锁定，可在项目内应用最新版本。"]);
  if (!/^\d{4}(?:[–-]\d{4})?$/.test(project.period)) list.push(["需核对", "报告期建议使用四位年份，如 2025。"]);
  if (!project.summary.trim()) list.push(["需补充", "报告摘要为空。"]);
  if (!project.scope.trim() || !project.source.trim()) list.push(["需补充", "披露口径和数据来源需要完整填写。"]);
  if (project.sections.some(section => !section.title.trim() || !section.text.trim())) list.push(["需补充", "部分章节尚缺标题或正文。"]);
  if (project.metrics.some(metric => !metric.name.trim() || !validNumber(metric.value) ||
      !validNumber(metric.previous) || !metric.unit.trim())) list.push(["需补充", "指标缺少名称、有效本期数值、往期数值或单位。"]);
  if (project.trend.length < 2 || linkedTrend(project).some(point => !point.label.trim() || !validNumber(point.value))) {
    list.push(["需补充", "趋势图至少需要两期完整数据。"]);
  }
  if (new Set(project.trend.map(p=>p.label)).size!==project.trend.length) list.push(["需核对","趋势图报告期重复。"]);
  if (/^\d{4}$/.test(project.period) && project.trend.at(-1)?.label!==project.period) {
    list.push(["需核对","主要指标趋势图的末期与报告期不同。"]);
  }
  return list;
}

export function variables(theme) {
  return {
    "--report-primary":theme.colors.primary, "--report-accent":theme.colors.accent, "--report-ink":theme.colors.ink,
    "--report-muted":theme.colors.muted, "--report-paper":theme.colors.paper, "--report-tint":theme.colors.tint,
    "--report-heading":fonts[theme.heading], "--report-body":fonts[theme.body],
    "--report-scale":String(theme.scale / 100), "--report-gap":theme.spacing+"px",
    "--report-margin":theme.margin+"mm", "--report-radius":theme.radius+"px",
  };
}

export function colorContrast(a,b) {
  const luminance = hex => hex.slice(1).match(/\w{2}/g).map(i=>parseInt(i,16)/255)
    .map(n=>n<=0.04045 ? n/12.92 : ((n+0.055)/1.055)**2.4)
    .reduce((sum,n,i)=>sum+n*[0.2126,0.7152,0.0722][i],0);
  const pair=[luminance(a),luminance(b)].sort((x,y)=>y-x);
  return (pair[0]+0.05)/(pair[1]+0.05);
}

export function tokenFile(theme) {
  return {
    color:Object.fromEntries(palette.map(([key,label,usage])=>[key,{$type:"color",$value:theme.colors[key],$description:label+" · "+usage}])),
    typography:{heading:{$type:"fontFamily",$value:fonts[theme.heading].split(",").map(s=>s.trim().replaceAll('"',""))},
      body:{$type:"fontFamily",$value:fonts[theme.body].split(",").map(s=>s.trim().replaceAll('"',""))},
      scale:{$type:"number",$value:theme.scale/100}},
    spacing:{step:{$type:"dimension",$value:{value:theme.spacing,unit:"px"}},
      radius:{$type:"dimension",$value:{value:theme.radius,unit:"px"}},
      printMargin:{$type:"string",$value:theme.margin+" mm"}},
  };
}

const isText = (value, length=2000) => typeof value === "string" && value.length<=length;
const isRef = value => /^[\da-f-]{36}$/.test(value);
const validLogo = logo => !logo || (isText(logo,350000) && /^data:image\/(?:png|jpeg|webp);base64,[a-z\d+/=]+$/i.test(logo));
const validPhoto = image => !image || (isText(image,510000) && /^data:image\/(?:png|jpeg|webp);base64,[a-z\d+/=]+$/i.test(image));
const range = (value,low,high) => Number.isInteger(value) && value>=low && value<=high;
function checkTheme(theme) {
  return theme && isText(theme.company,80) && isText(theme.roman,80) && isText(theme.principle,480) &&
    validLogo(theme.logo) && Object.hasOwn(fonts,theme.heading) && Object.hasOwn(fonts,theme.body) &&
    palette.every(([key])=>/^#[a-f\d]{6}$/i.test(theme.colors?.[key])) &&
    range(theme.scale,85,120) && range(theme.spacing,4,16) && range(theme.margin,10,24) && range(theme.radius,0,18);
}
function checkSpecs(specs) {
  return specs && components.every(({id:key})=>isText(specs[key]?.usage,420) &&
    ["standard","tint","outlined"].includes(specs[key]?.style));
}
function checkProject(project, releases) {
  const template=templates.find(t=>t.id===project.templateId);
  return template && isRef(project.id) && releases.has(project.releaseId) && Number.isFinite(Date.parse(project.updated)) &&
    ["title","company","period"].every(key=>isText(project[key],100)) &&
    ["summary","scope","source"].every(key=>isText(project[key],1300)) &&
    validPhoto(project.coverImage) && validPhoto(project.caseImage) &&
    (project.facsimile===undefined||typeof project.facsimile==="boolean") &&
    (project.edition===undefined||["river","city","solar","prism","highland"].includes(project.edition)) &&
    isText(project.caseTitle ?? "",80) && isText(project.caseText ?? "",480) &&
    Array.isArray(project.sections) && project.sections.length===template.sections.length &&
    project.sections.every(s=>isText(s.title,80) && isText(s.text,1300) &&
      (!s.details || (Array.isArray(s.details) && s.details.length===2 &&
        s.details.every(d=>isText(d.title,80)&&isText(d.text,400))))) &&
    Array.isArray(project.metrics) && project.metrics.length===4 && project.metrics.every(m=>
      ["name","value","unit","note","previous"].every(key=>isText(m[key],120))) &&
    Array.isArray(project.trend) && project.trend.length>=2 && project.trend.length<=8 &&
    project.trend.every(p=>isText(p.label,22) && isText(p.value,32));
}
export function validateState(s) {
  if (s?.format!=="esg-design-library/1" || !Array.isArray(s.releases) || !s.releases.length || s.releases.length>60 ||
      !Array.isArray(s.projects) || s.projects.length>150 ||
      s.releases.some(r=>!isRef(r.id) || !/^\d+\.\d+\.\d+$/.test(r.version) || !isText(r.title,80) ||
        !isText(r.notes,460) || !Number.isFinite(Date.parse(r.when)) || !checkTheme(r.theme) || !checkSpecs(r.specs))) {
    throw new Error("文件不是受支持的设计规范库，或发布记录格式无效。");
  }
  const ids=new Set(s.releases.map(r=>r.id));
  if (ids.size!==s.releases.length || s.projects.some(p=>!checkProject(p,ids)) ||
      new Set(s.projects.map(p=>p.id)).size!==s.projects.length ||
      (s.draft && (!checkTheme(s.draft.theme) || !checkSpecs(s.draft.specs) || !ids.has(s.draft.basedOn)))) {
    throw new Error("规范草稿或报告引用的版本有误。");
  }
  return s;
}

export function readState() {
  const raw=localStorage.getItem(storageKey);
  return raw ? validateState(JSON.parse(raw)) : createState();
}
export const writeState = state => localStorage.setItem(storageKey,JSON.stringify(state));
