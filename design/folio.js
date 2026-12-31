import {esc as e,photo,fileName} from "./design-data.js";
import {block,kinds,compose,manuscript,readPhoto,example,documents,numbers} from "./folio-source.js";
import {scheme,styles,bounds,defaults,paginate,signature,nearest} from "./folio-engine.js";
import {brief,proposal} from "./folio-plan.js";

const sheets = /* BUILD_FOLIO_CSS */ null;
function ensureLayoutStyles(){
  if(!sheets)throw Error("请先运行 npm run build 再打开工作台。");
  if(!document.getElementById("folio-styles")){
    const style=document.createElement("style");
    style.id="folio-styles";
    style.textContent=sheets.print+"\n"+sheets.editor;
    document.head.append(style);
  }
}

const btn=(key,label,cls="")=>`<button type="button" class="${cls}" data-f="${key}">${label}</button>`;
const options=(pairs,value)=>Object.entries(pairs).map(([k,v])=>`<option value="${e(k)}" ${k===String(value)?"selected":""}>${e(v)}</option>`).join("");
const choose=(name,label,pairs,value)=>`<label>${label}<select name="${name}">${options(pairs,value)}</select></label>`;
const input=(name,label,v,extra="")=>`<label>${label}<input name="${name}" value="${e(v)}" ${extra}></label>`;
const numeric=(key,label,v,min,max,step=1)=>input(key,label,v,`type="number" min="${min}" max="${max}" step="${step}"`);
const bankKey="esg.folio.styles.v1";
let session;
const dataURL=/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i;
function checkedProject(file){
  const {report,chapter,start,blocks}=file.doc;
  if(file.format!=="folio-1"||typeof report!=="string"||typeof chapter!=="string"||!Number.isInteger(start)||start<1||start>9999||
    !Array.isArray(blocks)||!blocks.length||blocks.length>220||blocks.some(b=>!Object.hasOwn(kinds,b.kind)||typeof b.title!=="string"||typeof b.text!=="string"||
    b.text.length>100000||!Array.isArray(b.images)||b.images.some(u=>typeof u!=="string"||(u!=="sample"&&!dataURL.test(u)))))throw Error("排版工程格式不正确");
  return {doc:{report,chapter,start,blocks:blocks.map(b=>({...block(b.kind,b.text,b.title,b.images,String(b.origin||"")),break:!!b.break}))},spec:scheme(file.spec)};
}
function checkedRule(v){
  if(typeof v.name!=="string"||!v.name.trim()||v.name.length>60||!Array.isArray(v.features)||v.features.length!==signature([]).length||v.features.some(x=>!Number.isFinite(x)||x<0||x>1))throw Error("样式库格式不正确");
  return {name:v.name,spec:scheme(v.spec),features:v.features};
}
function saveFile(name,value,type="application/json"){
  const link=document.createElement("a");
  link.download=name;
  link.href=URL.createObjectURL(new Blob([typeof value==="string"?value:JSON.stringify(value)],{type}));
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
function imageData(){
  return fetch(photo).then(r=>r.blob()).then(readPhoto);
}
export function mount(root,theme,toast){
  if(!root.isConnected)return;
  ensureLayoutStyles();
  session??={doc:example(theme().company),spec:{...defaults}};
  let {doc:d,spec:s}=session,bank=[],tab="content",index=0,active=0,editing=false,grid=false,layout,zoom="fit",samplePDF,source,reading=false,undo=[],spread=window.innerWidth>=1320,notices=session.notices||[],recommendation="";
  try{bank=JSON.parse(localStorage.getItem(bankKey)||"[]").map(checkedRule);}catch{toast("无法读取本地样式库，请重新导入备份。",true);}
  const $=q=>root.querySelector(q),all=q=>[...root.querySelectorAll(q)];
  let candidate;
  const error=err=>{
    const message=err.message||String(err);
    if(!modal.open)return toast(message,true);
    $("#fl-error")?.remove();
    const note=document.createElement("p");
    note.id="fl-error";note.setAttribute("role","alert");note.textContent=message;
    $("#fl-form").prepend(note);modal.scrollTop=0;
  };
  root.innerHTML=`<div class="fl-line fl-head"><div><h1>内页设计</h1><span>本机排版 · 文件不上传</span></div>
    <div class="fl-actions">${btn("identity","品牌基础 ↘")}${btn("sample","成品取样")}${btn("load","导入稿件","fl-dark")}${btn("export","导出 ↗")}</div></div>
    <div class="fl-themes">${Object.entries(styles).map(([key,[label,color,desc]])=>btn("theme-"+key,`<i class="fl-thumb ft-${key}" style="--tone:${color}"><i></i><i></i><i></i></i><span>${label}</span>`,"fl-choice")).join("")}${btn("bank","我的样式","fl-choice")}</div>
    <div class="fl-desk"><div class="fl-canvas"><div class="fl-line fl-tools"><div>${btn("prev","‹")}<select aria-label="预览页码" name="leaf"></select>${btn("next","›")}</div><div>${btn("spread","跨页")}${btn("grid","网格")}${btn("zoom","放大")}</div></div><div id="fl-scene"></div>
    <div class="fl-line fl-foot"><span id="fl-size"></span>${btn("check","检查")}</div></div>
    <aside class="fl-inspector"><div class="fl-tabs">${btn("content","内容")}${btn("spec","规范")}${btn("check","检查")}</div><div id="fl-panel"></div><div class="fl-actions fl-bottom">${btn("undo","撤销")}${btn("learn","存为样式")}${btn("smart","智能试排","fl-dark")}</div></aside></div>
    <dialog id="fl-modal"><div class="fl-line"><h2></h2>${btn("close","关闭")}</div><div id="fl-form"></div></dialog>
    <input type="file" id="fl-image" accept="image/jpeg,image/png,image/webp" hidden><div id="fl-measure" aria-hidden="true"></div>`;
  const modal=$("#fl-modal"),panel=$("#fl-panel"),stage=$("#fl-scene");
  function show(title,html){
    $("dialog h2").textContent=title;$("#fl-form").innerHTML=html;
    if(!modal.open)modal.showModal();
  }
  const get=name=>$('[name="'+name+'"]')?.value;
  const pages=()=>layout.pages;
  const locate=()=>{const found=pages().findIndex(p=>p.ids.includes(active));if(found>=0)index=found;};
  function remember(){
    undo.push({d:{...d,blocks:d.blocks.map(b=>({...b,images:[...b.images]}))},s:{...s},active,notices});
    if(undo.length>10)undo.shift();
  }
  function draw(){
    const width=stage.clientWidth-36;
    if(width<20)return;
    const num=spread&&pages().length>1?2:1;
    const first=num===2?index-index%2:index;
    const factor=zoom==="fit"?Math.min((width-2)/num/(210*96/25.4),Math.max(505,window.innerHeight-327)/(285*96/25.4)):1;
    const list=pages().slice(first,first+num);
    stage.innerHTML=`<div class="fl-scaled" style="width:${list.length*210*factor}mm;height:${285*factor}mm"><div class="fl-paper" style="transform:scale(${factor})"></div></div>`;
    for(const {el} of list){
      const leaf=el.cloneNode(true);$(".fl-paper").append(leaf);
      if(grid)leaf.classList.add("fl-grid");
      if(editing)leaf.querySelectorAll('[data-block="'+active+'"]').forEach(n=>n.classList.add("fl-picked"));
    }
    $('[name="leaf"]').innerHTML=pages().map((p,i)=>`<option value="${i}" ${i===index?"selected":""}>页码 ${p.number}　(${i+1}/${pages().length})</option>`).join("");
    $('[data-f="spread"]').disabled=pages().length<2;
    for(const [key,v]of Object.entries({grid,spread,zoom:zoom!=="fit"}))$('[data-f="'+key+'"]').setAttribute("aria-pressed",v);
    $('[data-f="zoom"]').textContent=zoom==="fit"?"放大":"适应";
    $('[data-f="prev"]').disabled=first===0;
    $('[data-f="next"]').disabled=first+num>=pages().length;
    $("#fl-size").textContent=`210 × 285 mm　·　${Math.round(factor*100)}%　·　${d.blocks.length} 个版块`;
    $(".fl-foot button").textContent=issues().length?issues().length+" 项待核对 ↗":"✓ 版面检查通过";
  }
  function issues(){return [...layout.warnings,...notices.map(msg=>({msg,id:0}))];}
  function render(follow=false,redraw=true){
    session={doc:d,spec:s,notices};
    layout=paginate($("#fl-measure"),d,s);
    index=Math.min(index,pages().length-1);
    if(follow)locate();
    all(".fl-choice").forEach(n=>n.setAttribute("aria-pressed",n.dataset.f==="theme-"+s.style));
    $('[data-f="undo"]').disabled=!undo.length;
    $('[data-f="bank"]').textContent="我的样式"+(bank.length?" · "+bank.length:"");
    draw();if(redraw)inspect();
  }
  function inspect(){
    all(".fl-tabs button").forEach(n=>n.setAttribute("aria-pressed",n.dataset.f===tab));
    const b=d.blocks[active],v=b.kind,why=styles[s.style][2];
    const field=(key,label)=>numeric(key,label,s[key],...bounds[key],["size","leading","gap"].includes(key)?.5:1);
    if(tab==="spec"){
      panel.innerHTML=`<div class="fl-line"><strong>${styles[s.style][0]}</strong>${btn("use","套用品牌色与字体")}</div><p>${why}</p>
      <div class="fl-fields">${input("color","章节主题色",s.color,'type="color"')}${input("ink","正文色",s.ink,'type="color"')}</div>
      ${choose("face","排版字体",{han:"思源黑体 CN",mi:"MiSans",modern:"微软雅黑",editorial:"宋体",neutral:"Segoe UI"},s.face)}
      <p>优先使用本机字体，缺失时自动回退。</p>
      <div class="fl-fields">${field("h1","一级标题 / pt")}${field("h2","二级标题 / pt")}${field("big","大数字 / pt")}${field("size","正文 / pt")}${field("leading","行距 / pt")}${field("tracking","字距 / 千分 em")}</div>
      <h3>版心与分栏 · mm</h3><div class="fl-fields">${field("top","上")}${field("bottom","下")}${field("inner","内侧")}${field("outer","外侧")}${field("gutter","栏距")}${field("gap","版块间距")}
      ${choose("columns","正文分栏",{one:"通栏",two:"双栏"},s.columns)}${choose("icon","图标家族",{line:"线条",solid:"填充"},s.icon)}</div>
      ${choose("flow","逻辑图结构",{row:"水平串联",grid:"并列矩阵",list:"纵向排列"},s.flow)}
      ${choose("table","表格样式",{auto:"跟随章节",stripe:"隔行浅底",solid:"实色表头",rules:"细线分隔"},s.table)}`;
    }else if(tab==="check"){
      panel.innerHTML=`<h3>版面预检</h3><p>版心 ${210-s.inner-s.outer} × ${285-s.top-s.bottom} mm · 栏距 ${s.gutter} mm<br>正文 ${s.size} / ${s.leading} pt · ${s.tracking} 字距</p>
      ${issues().length?issues().map(x=>btn("edit-"+x.id,e(x.msg),"fl-alert")).join(""):"<p>未发现溢出、缺图或孤立标题。请人工核对数字、图注和分页衔接。</p>"}
      <h3>各页版心占用</h3>${pages().map(({number,fill},i)=>btn("page-"+i,`${number} 页 <meter min="0" max="1" value="${fill}"></meter> ${Math.round(fill*100)}%`,"fl-meter")).join("")}`;
    }else if(editing){
      const hint={steps:"一行一步，可切换 3 至 5 步。",metrics:"每行填名称|数值|单位",bars:"每行填名称|非负数值|单位，整张图使用同一单位。",cards:"一行一项，标题与说明用中文冒号隔开。",table:"首行为表头，每行用 | 分列。",photos:"图注按照片顺序逐行填写。"}[v]||"";
      panel.innerHTML=`<div class="fl-line">${btn("back","‹ 章节目录")}<small>${e(b.origin||"版块 "+(active+1))}</small></div>
      ${choose("kind","内容类型",kinds,v)}
      ${(["title","sub","body"].includes(v)&&!b.title)?"":input("title","版块标题",b.title)}
      ${v==="steps"?'<div class="fl-actions">'+[3,4,5].map(n=>btn("steps-"+n,n+" 步",b.text.split("\n").length===n?"fl-dark":"")).join("")+'</div>':""}
      <label>${v==="photos"?"图注":"内容"}<textarea name="text" rows="7">${e(b.text)}</textarea></label><p>${hint}</p>
      ${["steps","cards"].includes(v)?choose("icon","图标风格",{line:"线条",solid:"填充"},s.icon):""}
      ${v==="steps"?choose("flow","布局",{row:"水平串联",grid:"并列矩阵",list:"纵向排列"},s.flow):""}
      <div class="fl-images">${b.images.map((x,i)=>`<button data-f="removeimg-${i}" title="移除图片"><img src="${e(x==="sample"?photo:x)}" alt="图片 ${i+1}">×</button>`).join("")}${btn("image","＋ 配图")}${["case","body"].includes(v)&&numbers(b.text).length?btn("extract","从正文提取指标"):""}</div>
      <label class="fl-break"><input type="checkbox" name="break" ${b.break?"checked":""}>从新页开始</label>
      <div class="fl-actions">${btn("up","上移")}${btn("down","下移")}${btn("split","拆段")}${btn("remove","移除")}${btn("add","在此后插入")}</div>`;
    }else{
      panel.innerHTML=`<div class="fl-line"><strong>章节目录</strong>${btn("meta","编辑页眉")}</div><p>${e(d.chapter)} · 从第 ${d.start} 页起</p>
      <div class="fl-line">${btn("add","＋ 添加版块")}${btn("flow","＋ 逻辑图")}</div>
      <div class="fl-outline">${d.blocks.map((x,i)=>btn("edit-"+i,`<small>${kinds[x.kind]}</small><span>${e((x.title||x.text||"未填写").slice(0,48))}</span>`,pages()[index].ids.includes(i)?"fl-current":"")).join("")}</div>`;
    }
    panel.scrollTop=0;
  }
  function edit(i){active=i;tab="content";editing=true;locate();inspect();draw();}
  function go(i){index=Math.max(0,Math.min(i,pages().length-1));active=pages()[index].ids[0];editing=false;draw();inspect();}
  function replace(doc,spec,notes=[]){
    remember();d=doc;s=spec;notices=notes;active=index=0;editing=false;tab="content";modal.close();render();
    if(notes.length)toast("导入后有 "+notes.length+" 条提醒，请查看检查页。");
  }
  function add(kind){
    if(d.blocks.length>=220)throw Error("单次最多 220 个版块");
    remember();
    const values={steps:"需求收集\n现场核实\n跟踪反馈",table:"指标|单位|数值\n项目|项|0",metrics:"项目|0|项",cards:"要点一：说明\n要点二：说明\n要点三：说明"};
    active=editing?active+1:pages()[index].ids.at(-1)+1;
    d.blocks.splice(active,0,block(kind,kind==="bars"?"上年|42.1|%\n本年|48.6|%":values[kind]||""));
    modal.close();render(true);edit(active);
  }
  function swapStyle(key){
    s={...s,style:key,color:styles[key][1]};
    render(true);
  }
  function saveBank(list){
    localStorage.setItem(bankKey,JSON.stringify(list));bank=list;
    render();
  }
  function openBank(){
    show("本机样式库",`<p>仅保存命名、排版参数和内容类型比例。原文和图片不会写入样式库。导出前请核对样式名称。</p>
    ${bank.map((item,i)=>`<div class="fl-line"><strong>${e(item.name)}</strong><div>${btn("apply-"+i,"应用")}${btn("forget-"+i,"移除")}</div></div>`).join("")||"<p>先将满意的版面存为样式，下次智能试排可按稿件结构推荐。</p>"}
    <div class="fl-actions">${btn("bankout","导出样式库")}${btn("bankin","导入样式库")}${btn("learn","存为样式","fl-dark")}</div>
    <input type="file" id="fl-bankfile" accept=".json" hidden>`);
  }
  function ranges(src){
    source=src;
    const els=source.elements;
    if(!els.length)throw Error("没有可用文字，请检查文档");
    const labels=els.map((x,i)=>[i,(i+1)+"　"+(x.raw.slice(0,26)||"图片")]);
    const heads=Object.fromEntries(labels.filter(([i])=>els[i].level!=null));
    show("截取稿件范围",`<p>${e(src.name)} · 共 ${els.length} 项。可按目录定位，也可以从任意一段开始。</p>
      ${choose("heading","跳到标题",{"-1":"选择章节",...heads},-1)}
      ${choose("first","起始内容",Object.fromEntries(labels),0)}
      ${choose("last","截止内容（含）",Object.fromEntries(labels),Math.min(els.length-1,19))}
      ${input("report","报告名",src.name.replace(/\.[^.]+$/,""))}${input("chapter","章节页眉",els[0].raw.slice(0,30))}
      ${numeric("start","起始页码",1,1,9999)}
      <p id="fl-summary"></p>${btn("compose","按当前规范试排","fl-dark")}`);
    summary();
  }
  function summary(){
    const items=source.elements.slice(Number(get("first")),Number(get("last"))+1);
    $("#fl-summary").textContent="已选 "+items.length+" 项 · "+items.reduce((n,t)=>n+t.images.length,0)+" 张图。请核对表格、图片与原稿位置。";
  }
  function metadata(){
    return {chapter:get("chapter").trim(),report:get("report").trim(),start:Math.max(1,Math.min(9999,Math.floor(Number(get("start"))||1)))};
  }
  function smart(){
    const best=nearest(d.blocks,bank);
    const test=(spec)=>{
      const result=paginate($("#fl-measure"),d,spec);
      return result.pages.length*2+result.warnings.length*20+result.pages.reduce((sum,p)=>sum+Math.abs(p.fill-.87),0);
    };
    const tries=[];
    for(const columns of ["one","two"])for(const flow of ["row","grid","list"]){
      const spec={...s,columns,flow};
      tries.push({spec,score:test(spec)+(columns!==s.columns?.08:0)+(flow!==s.flow?.08:0)});
    }
    recommendation=tries.sort((a,b)=>a.score-b.score)[0].spec;
    render();
    show("智能试排",`<p>本机测量了 6 种组合，优先避开越界与孤立标题，再比较页数和留白。保留字号、字距、颜色与版心，原文不改写。</p>
      <h3>${styles[s.style][0]} · ${recommendation.columns==="one"?"通栏":"双栏"}正文 · ${({row:"水平串联",grid:"矩阵",list:"纵排"})[recommendation.flow]}逻辑图</h3>
      ${btn("adopt","应用试排","fl-dark")} ${btn("plan","AI 排版约束")}
      <h3>从团队经验匹配</h3>${best?`<p>最相似样式为「${e(best.name)}」。按标题、案例、图表、配图占比与平均字数匹配。采用后会切换整套规范。</p>${btn("apply-"+bank.findIndex(x=>x.name===best.name),"采用匹配样式")}`:"<p>尚无已保存样式。先保存一次审定结果，再导入下一份稿件。</p>"}`);
  }
  async function pdfSample(){
    if(reading||!samplePDF)return;
    reading=true;
    const n=Math.max(1,Math.min(samplePDF.count,Math.floor(Number(get("pdfno"))||1)));
    $('[name="pdfno"]').value=n;
    $("#fl-result").textContent="正在分析所选页…";
    try{
      const r=await samplePDF.sample(n,get("side"),$("#fl-ref"));
      const {closest}=await import("./folio-sample.js");
      if(!$("#fl-result"))return;
      const color=r.swatches[0]||s.color;
      $("#fl-result").innerHTML=`<p>${r.mm} mm · ${r.spread&&get("side")==="full"?"检测到横版，可切换左右半页。":""}${r.freq.length?"常见字号 "+r.freq.slice(0,5).join(" / ")+" pt":"无文字层，字号需手动确认"}</p>
        <p>按高饱和像素估色，照片会影响结果。请确认色样与接近的版式。</p>
        <div class="fl-swatches">${r.swatches.map(c=>btn("swatch-"+c,`<i style="background:${c}"></i> ${c}`)).join("")}</div>
        <div class="fl-fields">${input("samplecolor","主题色",color,'type="color"')}${numeric("samplesize","正文 / pt",r.freq.find(x=>x>=8&&x<=13)||s.size,8,13,.5)}</div>
        ${choose("pattern","结构参考",Object.fromEntries(Object.entries(styles).map(([k,v])=>[k,v[0]])),closest(color))}
        ${btn("adoptsample","应用到当前稿件","fl-dark")}`;
    }finally{reading=false;}
  }
  async function portable(){
    const css=sheets.print,img=await imageData();
    const html=pages().map(p=>p.el.outerHTML).join("");
    const doc=new DOMParser().parseFromString(html,"text/html");
    doc.querySelectorAll("img").forEach(node=>{if(node.src===photo)node.src=img;});
    return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>${e(d.report)}</title><style>body{margin:0;background:#ddd}.fp-page{margin:12px auto}${css.replace("./highland.webp",img)}</style><body>${doc.body.innerHTML}</body></html>`;
  }
  async function act(key){
    const b=d.blocks[active],i=Number(key.split("-")[1]);
    if(key==="close")modal.close();
    else if(key==="identity")$("#fl-panel").closest("#main").querySelector("#brand-identity").scrollIntoView({behavior:"smooth"});
    else if(key==="use"){remember();s={...s,color:theme().colors.primary,ink:theme().colors.ink,face:theme().body};render();}
    else if(key.startsWith("theme-")){remember();swapStyle(key.slice(6));}
    else if(key==="grid"||key==="spread"||key==="zoom"){
      if(key==="grid")grid=!grid;
      if(key==="spread")spread=!spread;
      if(key==="zoom")zoom=zoom==="fit"?"full":"fit";
      draw();
    }else if(key==="prev"||key==="next"){
      const step=spread?2:1;go(index-index%step+(key==="next"?step:-step));
    }else if(key.startsWith("page-"))go(i);
    else if(key.startsWith("edit-"))edit(i);
    else if(["content","spec","check","back"].includes(key)){
      tab=key==="back"?"content":key;editing=false;inspect();draw();
    }else if(key==="add"){
      show("添加版块",`<div class="fl-fields">${Object.entries(kinds).map(([k,v])=>btn("new-"+k,v)).join("")}</div>`);
    }else if(key.startsWith("new-"))add(key.slice(4));
    else if(key==="flow")add("steps");
    else if(key==="extract"){
      const hits=numbers(b.text);
      show("从正文提取指标",'<p>请勾选需要展示的数据并确认名称、单位和口径。新增图表保留原文，后续修改原文时请复核图表。</p>'+
        choose("chartkind","呈现方式",{metrics:"关键数据",bars:"条形图 · 同单位"},"metrics")+
        input("charttitle","图表标题","")+
        hits.map((m,n)=>'<div class="fl-hit"><p>'+e(m.context)+'</p><div><input type="checkbox" name="pick" value="'+n+'" aria-label="选择第 '+(n+1)+' 项">'+
          '<input name="caption'+n+'" value="'+e(m.label)+'" aria-label="指标名称"><b>'+e(m.value+m.unit)+'</b></div></div>').join("")+
        btn("insertchart","插入可编辑图表","fl-dark"));
    }else if(key==="insertchart"){
      const hits=numbers(b.text),picked=all('input[name="pick"]:checked').map(box=>({...hits[box.value],label:get("caption"+box.value).trim()}));
      if(!picked.length||picked.length>8||picked.some(m=>!m.label||m.label.includes("|")))throw Error("请选择 1 至 8 项并确认名称");
      if(get("chartkind")==="bars"&&new Set(picked.map(m=>m.unit)).size>1)throw Error("条形图只能比较相同单位的数据");
      const next=block(get("chartkind"),picked.map(m=>[m.label,m.value,m.unit].join("|")).join("\n"),get("charttitle"),[],"取自 "+(b.origin||"正文"));
      remember();d.blocks.splice(++active,0,next);modal.close();render(true);
    }
    else if(key==="meta")show("页眉与页码",input("report","报告名",d.report)+input("chapter","章节页眉",d.chapter)+numeric("start","起始页码",d.start,1,9999)+btn("setmeta","更新","fl-dark"));
    else if(key==="setmeta"){remember();Object.assign(d,metadata());modal.close();render();}
    else if(key==="smart")smart();
    else if(key==="adopt"){remember();s=recommendation;modal.close();render(true);}
    else if(key==="plan"){
      show("AI 排版约束",`<p>可选流程。将以下结构交给团队批准的模型。只包含版式参数、版块类型、长度和页面占用，复制前请检查。本站不会调用外部模型。</p>
        <label>约束与稿件结构<textarea readonly name="brief" rows="5">${e(brief(d,s,layout))}</textarea></label>
        ${btn("copy","复制约束")}
        <label>粘贴模型返回的 JSON 方案<textarea name="plan" rows="4" placeholder='{"columns":"one","flow":"row","breaks":[]}'></textarea></label>
        ${btn("verifyplan","检查方案","fl-dark")}<div id="fl-status"></div>`);
    }else if(key==="copy"){
      await navigator.clipboard.writeText(get("brief"));$('[data-f="copy"]').textContent="已复制";
    }else if(key==="verifyplan"){
      $("#fl-error")?.remove();$("#fl-status").replaceChildren();
      candidate=proposal(get("plan"),d,s);
      const res=paginate($("#fl-measure"),candidate.doc,candidate.spec);
      const failed=res.warnings.some(x=>/越过|超过|未能排入|孤立/.test(x.msg));
      $("#fl-status").innerHTML='<p>当前 '+pages().length+' 页，方案 '+res.pages.length+' 页。'+
        (res.warnings.map(w=>e(w.msg)).join("。")||"版面检查通过。")+'</p>'+(failed?"请修改后重新检查":btn("acceptplan","应用已检查方案","fl-dark"));
      render();
    }else if(key==="acceptplan"){
      remember();d=candidate.doc;s=candidate.spec;modal.close();render(true);
    }
    else if(key==="up"||key==="down"){
      const j=active+(key==="up"?-1:1);
      if(!d.blocks[j])return;
      remember();[d.blocks[active],d.blocks[j]]=[d.blocks[j],b];active=j;render(true);
    }else if(key==="split"){
      const field=$('[name="text"]'),cut=field.selectionStart;
      if(!cut||cut>=b.text.length)throw Error("请先在文字中间点击想要分段的位置");
      remember();const tail=b.text.slice(cut);b.text=b.text.slice(0,cut);
      d.blocks.splice(active+1,0,block("body",tail,"",[],b.origin));active++;render(true);
    }else if(key==="remove"){
      if(d.blocks.length===1)throw Error("请至少保留一个版块");
      remember();d.blocks.splice(active,1);active=Math.min(active,d.blocks.length-1);editing=false;render(true);
    }else if(key==="image")$("#fl-image").click();
    else if(key.startsWith("removeimg-")){remember();b.images.splice(i,1);render(true);}
    else if(key.startsWith("steps-")){
      const lines=b.text.split("\n");
      remember();
      while(lines.length<i)lines.push("步骤 "+(lines.length+1));
      if(lines.length>i)lines.splice(i-1,lines.length-i+1,lines.slice(i-1).join("、"));
      b.text=lines.join("\n");render(true);
    }else if(key==="undo"&&undo.length){const prev=undo.pop();d=prev.d;s=prev.s;active=prev.active;notices=prev.notices;render(true);}
    else if(key==="bank")openBank();
    else if(key==="learn")show("保存团队样式",input("rule","样式名称",styles[s.style][0]+" "+(bank.length+1),'maxlength="60"')+'<p>按当前版块比例与排版参数保存到本浏览器，不含稿件文字与图片。</p>'+btn("store","保存","fl-dark"));
    else if(key==="store"){
      const item=checkedRule({name:get("rule").trim(),spec:s,features:signature(d.blocks)});
      if(bank.some(x=>x.name===item.name))throw Error("样式已存在，请换一个名称");
      saveBank([item,...bank]);openBank();
    }else if(key.startsWith("apply-")){remember();s={...bank[i].spec};modal.close();render(true);}
    else if(key.startsWith("forget-")){saveBank(bank.filter((_,j)=>j!==i));openBank();}
    else if(key==="bankout")saveFile("内页样式库.json",{format:"styles-1",bank});
    else if(key==="bankin")$("#fl-bankfile").click();
    else if(key==="load")show("导入稿件",`<p>选择 Word 章节、文本或已保存的排版工程。文件仅在本机解析，切换稿件前请导出需要保留的工程。</p>
      <label>DOCX / TXT / MD / JSON<input type="file" id="fl-file" accept=".docx,.txt,.md,.json"></label>
      <label>也可以粘贴内容，用 # 和 ## 标记标题，→ 分隔步骤<textarea name="paste" rows="5"></textarea></label>
      <div class="fl-actions">${btn("pasted","使用粘贴内容","fl-dark")}${btn("docs","从文档标准化调入")}${btn("demo","恢复示例")}</div>`);
    else if(key==="docs"){
      const docs=await documents();
      if(!docs.length)throw Error("请先在文档标准化中导入稿件");
      show("使用标准稿",docs.map((x,j)=>btn("doc-"+j,e(x.name))).join(""));
      source=docs;
    }else if(key.startsWith("doc-"))ranges(source[i]);
    else if(key==="demo")replace(example(theme().company),{...defaults});
    else if(key==="pasted")ranges({...await manuscript(new File([get("paste")],"粘贴稿件.txt")),name:d.report});
    else if(key==="compose")replace({...metadata(),blocks:compose(source.elements,+get("first"),+get("last"))},s,source.notes);
    else if(key==="sample")show("成品取样",`<p>从本机 PDF 选取一页，提取候选主题色与常见字号。支持 90 MB 以内的跨页文件。</p><input id="fl-pdf" type="file" accept=".pdf"><div id="fl-sample"></div>`);
    else if(key==="analyze")await pdfSample();
    else if(key.startsWith("swatch-")){
      const color=key.slice(7);
      $('[name="samplecolor"]').value=color;
      $('[name="pattern"]').value=(await import("./folio-sample.js")).closest(color);
    }else if(key==="adoptsample"){
      remember();s=scheme({...s,style:get("pattern"),color:get("samplecolor"),size:+get("samplesize")});
      modal.close();tab="spec";render();
    }else if(key==="export")show("导出内页",`<p>${pages().length} 页 · ${issues().length} 项待核对。工程包含稿件和图片，请仅在授权范围内传递。</p>
      <div class="fl-fields">${btn("project","可编辑工程 JSON")}${btn("html","独立网页 HTML")}${btn("print","打印 / 存为 PDF","fl-dark")}${btn("bank","仅分享样式")}</div><p>打印请使用原始尺寸、无边距，关闭浏览器页眉和页脚。印刷前请复核字体和图片裁切。</p>`);
    else if(key==="project")saveFile(fileName(d.chapter||"内页")+".json",{format:"folio-1",doc:d,spec:s});
    else if(key==="html")saveFile(fileName(d.chapter||"内页")+".html",await portable(),"text/html;charset=utf-8");
    else if(key==="print"){
      modal.close();
      const frame=document.createElement("iframe");
      frame.style="position:fixed;left:-3000px;width:900px;height:1200px;border:0";
      const ready=new Promise(resolve=>frame.onload=resolve);
      frame.srcdoc=await portable();root.append(frame);await ready;
      await frame.contentDocument.fonts.ready;
      frame.contentWindow.onafterprint=()=>frame.remove();
      frame.contentWindow.print();
    }
  }
  async function change(el){
    const {name,value,id}=el,file=el.files?.[0],b=d.blocks[active];
    if(name==="leaf")go(+value);
    else if(name==="heading"&&Number(value)>=0){
      const from=Number(value),nodes=source.elements;
      let end=from;
      while(end+1<nodes.length&&!(nodes[end+1].level<=nodes[from].level))end++;
      $('[name="first"]').value=from;$('[name="last"]').value=end;
      $('[name="chapter"]').value=nodes[from].raw;summary();
    }else if(["first","last"].includes(name))summary();
    else if(id==="fl-file"&&file){
      if(/\.json$/i.test(file.name)){
        if(file.size>120*1024*1024)throw Error("工程过大");
        const project=checkedProject(JSON.parse(await file.text()));replace(project.doc,project.spec);
      }else ranges({...await manuscript(file),name:file.name});
    }else if(id==="fl-bankfile"&&file){
      if(file.size>2*1024*1024)throw Error("样式文件过大");
      const data=JSON.parse(await file.text());
      if(data.format!=="styles-1")throw Error("请选择样式库文件");
      const seen=new Set(bank.map(item=>item.name));
      saveBank(bank.concat(data.bank.map(checkedRule).filter(item=>!seen.has(item.name)&&seen.add(item.name))));openBank();
    }else if(id==="fl-pdf"&&file){
      await samplePDF?.close();
      const {openSample}=await import("./folio-sample.js");
      $("#fl-sample").innerHTML='<div id="fl-pick"></div><canvas id="fl-ref"></canvas><div id="fl-result"></div>';
      samplePDF=await openSample(file,$("#fl-ref"));
      $("#fl-pick").innerHTML=numeric("pdfno","PDF 页码",1,1,samplePDF.count)+choose("side","取样范围",{full:"整页",left:"左半页",right:"右半页"},"full")+btn("analyze","分析此页");
      await pdfSample();
    }else if(id==="fl-image"&&file){
      const data=await readPhoto(file);remember();b.images.push(data);el.value="";render(true);
    }else if(panel.contains(el)){
      if(["text","title"].includes(name))return;
      if(!el.checkValidity()){el.reportValidity();return;}
      remember();
      if(name==="kind")b.kind=value;
      else if(name==="break")b.break=el.checked;
      else if(Object.hasOwn(s,name))s=scheme({...s,[name]:bounds[name]?Number(value):value});
      render(true,false);
      if(name==="kind")inspect();
    }
  }
  modal.addEventListener("close",()=>{samplePDF?.close();samplePDF=null;source=null;$("#fl-form").replaceChildren();});
  modal.addEventListener("input",event=>{if(event.target.name==="plan")$("#fl-status").replaceChildren();});
  root.addEventListener("change",event=>change(event.target).catch(error));
  panel.addEventListener("focusin",event=>{
    if(["title","text"].includes(event.target.name))remember();
  });
  panel.addEventListener("input",event=>{
    const {name,value}=event.target;if(!["title","text"].includes(name))return;
    d.blocks[active][name]=value;render(true,false);
  });
  root.addEventListener("click",event=>{
    const item=event.target.closest("[data-block]"),control=event.target.closest("[data-f]");
    if(item)edit(Number(item.dataset.block));
    if(control)act(control.dataset.f).catch(error);
  });
  render();
  const observer=new ResizeObserver(()=>root.isConnected?draw():observer.disconnect());
  observer.observe(stage);
}
