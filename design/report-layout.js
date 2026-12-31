import {chapterDetails, components, esc, linkedTrend, palette, photo, templates, variables} from "./design-data.js";

const num = value => Number(String(value).replaceAll(",","")) || 0;
const cl = (spec,key) => esc(spec?.[key]?.style || "standard");
const style = theme => Object.entries(variables(theme)).map(([k,v])=>k+":"+v).join(";");

export function brandMark(theme) {
  return theme.logo ? '<img class="report-logo" src="'+esc(theme.logo)+'" alt="'+esc(theme.company)+'">' :
    '<span class="report-wordmark"><i></i><span><b>'+esc(theme.company)+'</b><small>'+esc(theme.roman)+'</small></span></span>';
}

export function metricBlock(metrics,spec) {
  return '<div class="r-metric-grid r-spec-'+cl(spec,"metric")+'">'+metrics.map(m=>
    '<div class="r-metric"><span>'+esc(m.name)+'</span><div class="r-value"><b>'+esc(m.value)+'</b><span>'+esc(m.unit)+
    '</span></div><small>'+esc(m.note)+'</small></div>').join("")+'</div>';
}

export function chart(points,spec,mode="trend") {
  const values=points.map(p=>num(p.value));
  const max=Math.max(1,...values), min=Math.min(0,...values);
  const high=max-min;
  const xy=points.map((point,i)=>[5+(points.length>1 ? i/(points.length-1)*90 : 45),88-(values[i]-min)/high*74]);
  const box=(x,y)=>"left:"+x.toFixed(2)+"%;top:"+y.toFixed(2)+"%";
  if (mode==="bars") {
    return '<div class="r-bars r-spec-'+cl(spec,"bars")+'">'+points.map((point,i)=>
      '<div><span>'+esc(point.label)+'</span><i style="width:'+Math.max(0,(values[i]-min)/high*100).toFixed(1)+
      '%"></i><b>'+esc(point.value)+'</b></div>').join("")+'</div>';
  }
  // The publication chart is built from searchable HTML text and CSS rules.
  const segments=xy.slice(1).map(([x,y],i)=>{
    const [prevX,prevY]=xy[i];
    return '<span class="r-segment" style="--x:'+prevX+';--y:'+prevY+';--dx:'+(x-prevX)+';--dy:'+(y-prevY)+'"></span>';
  }).join("");
  return '<div class="r-trend r-spec-'+cl(spec,"trend")+'"><div class="r-chart-lines"></div>'+segments+
    xy.map(([x,y],i)=>'<span class="r-point" style="'+box(x,y)+'"><small>'+esc(points[i].value)+'</small></span>'+
       '<span class="r-year" style="left:'+x+'%">'+esc(points[i].label)+'</span>').join("")+'</div>';
}

export function performanceTable(metrics,period,spec) {
  const last=/^\d{4}$/.test(period) ? Number(period)-1 : "上年";
  return '<table class="r-table r-spec-'+cl(spec,"table")+'"><thead><tr><th scope="col">绩效指标</th><th scope="col">单位</th>'+
    '<th scope="col">'+esc(last)+'</th><th scope="col">'+esc(period)+'</th></tr></thead><tbody>'+
    metrics.map(m=>'<tr><th scope="row">'+esc(m.name)+'</th><td>'+esc(m.unit)+'</td><td>'+esc(m.previous)+
      '</td><td>'+esc(m.value)+'</td></tr>').join("")+'</tbody></table>';
}

function note(project,spec) {
  return '<div class="r-note r-spec-'+cl(spec,"note")+'"><b>数据说明</b><p>'+esc(project.scope)+
    '</p><small>来源 / '+esc(project.source)+'</small></div>';
}
function caseBlock(image,spec,title="山地风电运营",text="环境与气候披露中的图文案例版式。") {
  return '<figure class="r-case r-spec-'+cl(spec,"case")+'"><img src="'+esc(image)+
    '" alt="'+esc(title)+'"><figcaption><b>'+esc(title)+'</b><p>'+esc(text)+'</p></figcaption></figure>';
}
export const editions = [
  ["river","青山长卷","青绿山水 · 居中题签","annual","#006555"],
  ["solar","蓝海光伏","航拍摄影 · 数字年标","performance","#075795"],
  ["city","城市共生","人文插画 · 暖色分章","social","#b7431d"],
  ["prism","光谱视窗","多图拼贴 · 分色导航","annual","#134b8c"],
  ["highland","风起云岭","全幅风电 · 反白标题","performance","#28545f"],
].map(([id,name,detail,type,color])=>({id,name,detail,type,color,
  src:new URL("./"+(id==="prism"?"solar":id)+".webp",import.meta.url).href}));
export const editionFor = p=>editions.find(e=>e.id===p.edition)||editions.find(e=>e.type===p.templateId)||editions[0];
export function cover(project, release, template, image=photo) {
  const {theme,specs}=release, ed=editionFor(project);
  const src=esc(project.coverImage||ed.src);
  if(project.coverImage&&project.facsimile)
    return '<article class="report-page r-cover"><img class="r-original" src="'+src+'" alt="原版封面"></article>';
  const art=ed.id==="prism" ? '<div class="r-prism">'+[src,esc(image),esc(editions[0].src)].map(x=>'<img src="'+x+'" alt="">').join("")+'</div>':
    '<img class="r-cover-image" src="'+src+'" alt="">';
  const titleSize=Math.min(8.2,78/Math.min(24,project.title.length));
  const mark=project.company===theme.company ? theme : {...theme,company:project.company,roman:"",logo:""};
  return '<article style="--ed:'+ed.color+'" class="report-page r-cover book-'+ed.id+' r-spec-'+cl(specs,"cover")+'">'+art+
    '<div class="r-cover-layout'+(project.coverImage?" custom-art":"")+'">'+brandMark(mark)+
    '<div class="r-cover-main"><strong style="font-size:'+(project.period.length>6?6:13)+'cqw">'+esc(project.period)+
    '</strong><h1 style="font-size:'+titleSize+'cqw">'+esc(project.title)+'</h1><p>'+esc(template.en.toUpperCase())+
    '</p></div><small class="r-proof">'+esc(project.sample?"模板示例":"企业公开披露")+'</small></div></article>';
}

function chapterNotes(section) {
  return '<div class="r-chapter-notes">'+(section.details||chapterDetails(section.title)).map(detail=>
    '<section><h3>'+esc(detail.title)+'</h3><p>'+esc(detail.text)+'</p></section>').join("")+'</div>';
}
function contents(project) {
  return '<div class="r-contents"><h3>报告索引</h3><ol>'+project.sections.map((section,i)=>
    '<li><span>'+esc(section.title)+'</span><b>'+String(i+2).padStart(2,"0")+'</b></li>').join("")+'</ol></div>';
}
function caseForProject(project,image,specs) {
  return caseBlock(project.caseImage||image,specs,project.caseTitle||"项目案例",project.caseText||"");
}

// Each pair shares its own scale. Never compare magnitudes across units.
function comparison(metrics,period){
  const previous=/^\d{4}$/.test(period)?Number(period)-1:"上期";
  const pairs=metrics.map(m=>{
    const values=[m.previous,m.value];
    if(values.some(v=>!/^\d[\d,]*(\.\d+)?%?$/.test(v)))return "";
    const numbers=values.map(v=>num(v.replace("%","")));
    const max=Math.max(...numbers,1e-9);
    return '<div class="r-pair"><b>'+esc(m.name)+'</b><small>'+esc(m.unit)+'</small>'+
      values.map((v,i)=>'<div><span>'+esc(i?period:previous)+'</span><i style="width:'+
        (100*numbers[i]/max).toFixed(2)+'%"></i><strong>'+esc(v)+'</strong></div>').join("")+'</div>';
  }).join("");
  return pairs?'<section class="r-comparison">'+pairs+'</section>':"";
}

function reportSection(project, release, template, section, i, image) {
  const {specs}=release;
  const final=i===project.sections.length-1;
  const trend=linkedTrend(project);
  const metric=project.metrics[0];
  const chartTitle=esc(metric.name);
  const unit=esc(metric.unit);
  let blocks="";
  if (i===0) blocks=metricBlock(project.metrics,specs)+
    '<div class="r-intro"><h3>报告摘要</h3><p>'+esc(project.summary)+'</p></div>'+contents(project);
  else if (final) blocks=performanceTable(project.metrics,project.period,specs)+comparison(project.metrics,project.period)+note(project,specs)+
    '<div class="r-indicator-notes"><h3>指标口径</h3><dl>'+project.metrics.map(m=>'<dt>'+esc(m.name)+'</dt><dd>'+esc(m.note||m.unit)+'</dd>').join("")+'</dl></div>';
  else if ((template.id==="annual"&&i===1)||(template.id==="social"&&i===3)||template.id==="performance") {
    blocks='<figure class="r-chart"><figcaption><b>'+chartTitle+'</b><span>单位 / '+unit+'</span></figcaption>'+
      chart(trend,specs)+'</figure>'+(template.id==="performance"?performanceTable(project.metrics,project.period,specs):caseForProject(project,image,specs));
  } else if ((template.id==="annual"&&i===2)||(template.id==="social"&&i===1)) {
    blocks='<div class="r-feature"><img src="'+esc(editions[2].src)+'" alt=""></div>'+
      comparison(project.metrics.slice(2),project.period)+metricBlock(project.metrics.slice(2),specs);
  } else if (template.id==="social") {
    blocks=caseForProject(project,editions[2].src,specs)+comparison(project.metrics.slice(2),project.period)+metricBlock([project.metrics[3]],specs)+note(project,specs);
  } else {
    blocks='<div class="r-feature"><img src="'+esc(image)+'" alt=""></div><div class="r-governance"><h3>披露编制职责</h3><div><section><b>业务单位</b><span>归集原始数据并核对运营边界</span></section>'+
      '<section><b>编制团队</b><span>统一指标定义与报告期说明</span></section><section><b>治理层</b><span>审阅重大议题及发布稿</span></section></div></div>'+note(project,specs);
  }
  const ed=editionFor(project);
  const colors=["#135aa2","#008578","#d66c21","#865381","#127999"];
  const tone=release.theme.colors.primary!=="#143e34"?release.theme.colors.primary:
    ["prism","city"].includes(ed.id)&&i?colors[i%5]:ed.color;
  const nav=project.sections.map((s,j)=>'<i style="background:'+((ed.id==="prism"||ed.id==="city")&&j?colors[j%5]:ed.color)+'" class="'+(j===i?"here":"")+'"></i>').join("");
  return '<article class="report-page r-body edition-page chapter-'+i+'" style="--ed:'+tone+'"><div class="r-running-head">'+brandMark(project.company===release.theme.company?release.theme:{...release.theme,company:project.company,roman:"",logo:""})+
    '<div class="r-tabs">'+nav+'</div>'+
    '<span>'+esc(project.title)+'</span></div><header class="r-chapter r-spec-'+cl(specs,"section")+
    '"><small>'+String(i+1).padStart(2,"0")+'</small><h2>'+esc(section.title)+'</h2><p>'+esc(section.text)+
    '</p></header>'+(i===0?'<div class="r-panorama"><img src="'+esc(project.coverImage&&!project.facsimile?project.coverImage:ed.src)+'" alt=""></div>':"")+blocks+chapterNotes(section)+'<footer class="r-footer"><span>'+esc(project.sample ? "模板示例 · "+project.period : project.period+" 年度披露")+
    '</span><span>规范 v'+esc(release.version)+'</span><b>'+String(i+2).padStart(2,"0")+'</b></footer></article>';
}

export function reportBody(project,release,image=photo) {
  const template=templates.find(t=>t.id===project.templateId);
  return '<div class="report-stack layout-'+editionFor(project).id+'" style="'+esc(style(release.theme))+'">'+
    cover(project,release,template,image)+project.sections.map((section,i)=>
      reportSection(project,release,template,section,i,image)).join("")+'</div>';
}

export function componentPreview(component,spec,image=photo) {
  const sample=[
    {name:"可再生能源使用率",value:"48.6",unit:"%",previous:"42.1",note:"报告期内运营范围"},
    {name:"员工绩效评估覆盖率",value:"96.8",unit:"%",previous:"91.2",note:"集团在职员工"},
  ];
  const sampleTrend=[{label:"2023",value:"35.8"},{label:"2024",value:"42.1"},{label:"2025",value:"48.6"}];
  const markup={
    cover:()=>'<div class="spec-cover"><img src="'+esc(image)+'" alt=""><div><small>ANNUAL ESG REPORT</small><b>年度 ESG<br>报告</b><span>2025</span></div></div>',
    section:()=>'<div class="spec-chapter"><span>02</span><div><small>ENVIRONMENT</small><b>环境与气候</b><i></i><i></i></div></div>',
    metric:()=>metricBlock(sample,spec),
    trend:()=>chart(sampleTrend,spec),
    bars:()=>chart(sampleTrend,spec,"bars"),
    table:()=>performanceTable(sample,"2025",spec),
    case:()=>caseBlock(image,spec),
    quote:()=>'<blockquote class="r-quote r-spec-'+cl(spec,"quote")+'"><p>让可持续议题进入日常经营决策。</p><span>年度责任报告</span></blockquote>',
    note:()=>note({scope:"统计范围覆盖运营控制内的业务单位。",source:"内部运营台账"},spec),
  };
  return markup[component.type]();
}

export function handbookBody(release) {
  const {theme,specs}=release;
  const colors=palette.map(([key,label,usage])=>'<div><i style="background:'+esc(theme.colors[key])+'"></i><b>'+
    esc(label)+'</b><small>'+esc(theme.colors[key].toUpperCase())+'</small><small>'+esc(usage)+'</small></div>').join("");
  const page=(title,body,n)=>'<article class="report-page r-body"><div class="r-running-head">'+brandMark(theme)+
    '<span>企业设计规范 · v'+esc(release.version)+'</span></div><header class="r-chapter"><small>'+
    String(n).padStart(2,"0")+'</small><h2>'+esc(title)+'</h2></header>'+body+
    '<footer class="r-footer"><span>'+esc(theme.company)+'</span><span>'+esc(release.title)+'</span><b>'+n+'</b></footer></article>';
  return '<div class="report-stack handbook-stack" style="'+esc(style(theme))+'">'+
    page("企业设计规范",'<p class="r-handbook-intro">'+esc(theme.principle)+'</p><h3>颜色与场景</h3><div class="r-swatch-grid">'+
      colors+'</div><h3>排版与版心</h3><dl class="r-rules"><dt>标题字体</dt><dd>'+
      esc({editorial:"中文宋体",modern:"中文无衬线",neutral:"界面无衬线"}[theme.heading])+
      '</dd><dt>正文字体</dt><dd>'+esc({editorial:"中文宋体",modern:"中文无衬线",neutral:"界面无衬线"}[theme.body])+
      '</dd><dt>页面边距</dt><dd>'+theme.margin+' mm</dd><dt>间距基准</dt><dd>'+theme.spacing+
      ' px</dd><dt>尺寸层级</dt><dd>封面标题 '+Math.round(52*theme.scale/100)+' px · 章节标题 '+
      Math.round(33*theme.scale/100)+' px · 报告正文 '+Math.round(13*theme.scale/100)+' px</dd></dl>',1)+
    [0,3,6].map((start,i)=>page(["页面与数据组件","绩效与案例组件","正文与注释规范"][i],components.slice(start,start+3).map(c=>
      '<section class="r-handbook-spec"><h3>'+esc(c.name)+'</h3><p>'+esc(specs[c.id].usage)+'</p><div>'+
      componentPreview(c,specs)+'</div></section>').join(""),i+2)).join("")+'</div>';
}

export function htmlDocument(title, body, css) {
  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
    '<title>'+esc(title)+'</title><style>'+css+'</style></head><body>'+body+'</body></html>';
}
