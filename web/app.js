"use strict";

const $ = id => document.getElementById(id);
const uid = () => globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)+Date.now();
const clone = value => structuredClone(value);
const timeLabel = value => value ? new Date(value).toLocaleString("zh-CN",{hour12:false}) : "—";
const stamp = () => new Date().toISOString();
const statusNames = {pending:"待核对",confirmed:"已核对",excluded:"已排除",approved:"已批准",draft:"草稿",review:"待审批",archived:"已归档"};
const kindNames = {metric:"关键绩效",chart:"图表数据",flow:"流程节点",heading:"标题",paragraph:"正文",table:"表格行","table-header":"表头",note:"附注",image:"图像",object:"嵌入对象"};
const changeNames = {changed:"字段变更",added:"新增",removed:"移除",evidence:"原文变更",unchanged:"未变更"};
const fieldNames = {value:"数值",unit:"单位",delta:"同比",description:"说明",group:"分类",label:"指标",period:"报告期",scope:"口径"};
const viewMeta = {
 source:["文稿工作台","从咨询文稿提取结构化数据，保留每一条指标的原文出处。","报告生产"],
 review:["数据审核","核对原始数值、单位、报告期和统计口径，保留每一次修改记录。","报告生产"],
 design:["组件设计","用同一份经过组织的数据比较版式，套用企业品牌规范。","报告生产"],
 revisions:["修订管理","定位新旧文稿的数据变化，对新增、变更和来源变化重新核对。","报告生产"],
 library:["组件知识库","沉淀可复用的设计规范、版本、审批记录与品牌令牌。","团队规范"],
 delivery:["交付中心","整理设计方案、检查数据并批量输出可编辑资产。","团队规范"],
};

let state=null, serverVersion=0, library={version:0,components:[],brands:[]}, projects=[], model={};
let activeView="source", selectedBlock="", selectedRecord="", reviewPage=0, sourcePage=0, reviewIds=new Set(), revisionIndex=-1;
let stage=null, job=null, saveTimer=null, saveBusy=false, dirty=false, saveConflict=false, toastTimer;
let designPages=[], designPage=0, zoom=1, guides=false, libTab="components", editingRow=null, editingSpec=null;
let duplicateIndex=new Map(), blockCache=new WeakMap();

async function api(path, options={}) {
 const request={method:options.method||"GET",headers:{...(options.headers||{})}};
 if(options.raw!==undefined)request.body=options.raw;
 else if(options.body!==undefined){request.headers["Content-Type"]="application/json";request.body=JSON.stringify(options.body);}
 const response=await fetch(path,request);
 if(!response.ok){let info;try{info=await response.json();}catch{}const error=new Error(info?.error||"请求失败 "+response.status);error.status=response.status;throw error;}
 return options.blob?response.blob():response.json();
}
function toast(message){$("toast").textContent=message;$("toast").style.display="block";clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").style.display="none",4200);}
function showError(error){toast(error?.message||String(error));}
function button(text,id,style="subtle"){return '<button class="btn '+style+'" id="'+id+'">'+text+'</button>';}
function pill(status){return '<span class="pill '+esc(status)+'">'+esc(statusNames[status]||status)+'</span>';}
function stat(label,value,note,icon="◈",className=""){return '<div class="stat '+className+'"><div class="stat-top"><span>'+esc(label)+'</span><span class="stat-icon">'+icon+'</span></div><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></div>';}
function empty(title,note){return '<div class="empty"><strong>'+esc(title)+'</strong>'+esc(note)+'</div>';}
function shortText(text,n=75){text=String(text||"");return text.length>n?text.slice(0,n)+"…":text;}
function download(name,content,mime="application/json"){const blob=content instanceof Blob?content:new Blob([content],{type:mime});const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2500);}
function safeName(name){return (String(name||"asset").replace(/[<>:"/\\|?*\u0000-\u001f]/g,"_").replace(/^\.+|\.+$/g,"").trim()||"asset").slice(0,90);}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

function updateStatus(text,warning=false){$("saveIndicator").innerHTML='<i style="background:'+(warning?"#c19053":"#59946d")+'"></i>'+esc(text);}
function markDirty(){dirty=true;updateStatus("待保存");clearTimeout(saveTimer);saveTimer=setTimeout(()=>flushSave(),450);}
async function flushSave(){
 clearTimeout(saveTimer);
 if(saveBusy){while(saveBusy)await sleep(70);return dirty&&!saveConflict?flushSave():!saveConflict;}
 if(!dirty)return true;if(saveConflict)return false;
 saveBusy=true;const snapshot=clone(state),version=serverVersion;dirty=false;updateStatus("保存中");
 try{const result=await api("/api/projects/"+state.id,{method:"PUT",body:{version,state:snapshot}});serverVersion=result.version;updateStatus("已保存至本地工作区");const item=projects.find(p=>p.id===state.id);if(item){item.name=state.name;item.version=serverVersion;}}
 catch(error){dirty=true;saveConflict=error.status===409;updateStatus(saveConflict?"版本冲突 · 请另存":"保存失败",true);showError(error);}
 finally{saveBusy=false;}
 if(dirty&&!saveConflict){clearTimeout(saveTimer);saveTimer=setTimeout(()=>flushSave(),1200);}
 return !dirty;
}
function refreshTop(){
 if(!state)return;
 $("projectTitle").textContent=state.name;
 $("projectSelect").innerHTML=projects.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("");
 $("projectSelect").value=state.id;
 $("sourceCount").textContent=state.document?.blocks?.length||"0";
 $("reviewCount").textContent=state.records.filter(r=>r.status==="pending").length;
 $("revisionCount").textContent="V"+state.revisionNumber;
 $("actorName").textContent=state.designer||"设计师";$("actorInitial").textContent=(state.designer||"设").slice(0,1);
 $("modelBadge").textContent=model.configured?"AI · "+model.model:"本地规则 · 模型未配置";
}
async function openProject(id){
 if(state&&id===state.id)return;
 if(job){toast("请等待当前解析任务完成");$("projectSelect").value=state.id;return;}
 if(stage&&!confirm("当前有尚未应用的文稿修订。切换项目并放弃此次暂存结果？")){$("projectSelect").value=state.id;return;}
 if(state&&!await flushSave()){if(!confirm("当前项目无法保存。确认切换并放弃未保存的改动？")){$("projectSelect").value=state.id;return;}}
 const result=await api("/api/projects/"+id);state=result.state;serverVersion=result.version;dirty=false;saveConflict=false;stage=null;reviewIds.clear();reviewPage=0;sourcePage=0;revisionIndex=-1;designPage=0;
 selectedBlock=state.document?.blocks?.find(b=>b.kind==="table"&&b.row===2)?.id||state.document?.blocks?.[0]?.id||"";
 selectedRecord=state.records.find(r=>r.blockId===selectedBlock)?.id||state.records[0]?.id||"";
 refreshTop();updateStatus("已保存至本地工作区");navigate("source");
}
async function bootstrap(){
 try{const data=await api("/api/bootstrap");projects=data.projects;library=data.library;model=data.model;
 const remembered=localStorage.getItem("esg-v2-project");await openProject(projects.some(p=>p.id===remembered)?remembered:projects[0].id);}
 catch(e){updateStatus("服务连接失败",true);$("sourceView").innerHTML=empty("无法连接 ESG Studio 服务",e.message+"。请使用启动脚本运行本地服务。");}
}
function navigate(view){
 if(!state||!viewMeta[view])return;activeView=view;
 document.querySelectorAll(".navigation button").forEach(b=>b.classList.toggle("active",b.dataset.view===view));
 Object.keys(viewMeta).forEach(v=>$(v+"View").classList.toggle("hidden",v!==view));
 const meta=viewMeta[view];$("pageTitle").textContent=meta[0];$("pageSubtitle").textContent=meta[1];$("breadcrumb").textContent=meta[2]+" / "+meta[0];
 const actions={
  source:button("＋ 导入文稿","headImport")+button("规则解析","headRules","outline")+button("✳ AI 智能分析","headAI","primary"),
  review:button("原文工作台","headSource")+button("生成版式 →","headDesign","primary"),
  design:button("查看数据","headReview")+button("进入交付 →","headDelivery","primary"),
  revisions:button("下载示例修订稿","headDemoDownload")+button("＋ 导入新版","headImport","primary"),
  library:button("刷新团队库","headRefreshLibrary")+button("导入规范 JSON","headLibraryImport")+button("导出规范 JSON","headLibraryExport","primary"),
  delivery:button("项目 JSON","headProjectExport")+button("批量导出 ZIP ↓","headBatchExport","primary"),
 };
 $("pageActions").innerHTML=actions[view];if(view==="source")renderSource();if(view==="review")renderReview();if(view==="design")renderDesign();if(view==="revisions")renderRevisions();if(view==="library")renderLibrary();if(view==="delivery")renderDelivery();
 try{localStorage.setItem("esg-v2-project",state.id);}catch{}
}
function refresh(){refreshTop();if(activeView==="source")renderSource();if(activeView==="review")renderReview();if(activeView==="design")renderDesign();if(activeView==="revisions")renderRevisions();if(activeView==="library")renderLibrary();if(activeView==="delivery")renderDelivery();}
const visibleDocument=()=>stage?.document||state.document;
const visibleRows=()=>stage?(stage.comparison?.rows||stage.analysis?.rows||[]):state.records;
const visibleAnalysis=()=>stage?(stage.analysis||{}):state.analysis;

function documentBlock(id,doc=visibleDocument()){if(!doc)return undefined;if(!blockCache.has(doc))blockCache.set(doc,new Map((doc.blocks||[]).map(b=>[b.id,b])));return blockCache.get(doc).get(id);}
function selectedData(){return visibleRows().find(r=>r.id===selectedRecord);}
function sourceStats(){
 const doc=visibleDocument(),rows=visibleRows(),analysis=visibleAnalysis();
 return stat("文稿结构块",doc?.blocks?.length||0,"正文、表格、嵌入对象","▤")+
 stat("识别指标与节点",rows.length,rows.filter(r=>r.kind==="metric").length+" 项绩效 · "+rows.filter(r=>r.kind==="chart").length+" 项图表","◈")+
 stat("已人工核对",rows.filter(r=>r.status==="confirmed").length,"修改数值后自动恢复待核对","✓",rows.some(r=>r.status==="confirmed")?"highlight":"")+
 stat("组件推荐",analysis?.recommendations?.length||0,"按数据内容与版式条件匹配","▥","highlight");
}
function sourceBlockHtml(block,classification){
 const cells=block.cells?.map(c=>'<span title="'+esc("列 "+c.col+(c.merge?" · 合并 "+c.merge:""))+'">'+esc(c.text||((c.effective&&c.merge==="continue")?"↳ "+c.effective:""))+'</span>').join("");
 return '<button class="source-block '+esc(block.kind)+(selectedBlock===block.id?" active":"")+'" data-block="'+esc(block.id)+'"><div class="block-top"><span class="block-id">'+esc(block.id)+'</span><span class="pill">'+esc(kindNames[classification?.kind]||kindNames[block.kind]||block.kind)+'</span>'+(block.revisions?.length?'<span class="pill warn">修订</span>':"")+'<span class="block-location">'+esc(block.location)+'</span></div>'+(cells?'<div class="cell-line">'+cells+'</div>':'<div class="block-text">'+esc(block.text||"结构对象")+'</div>')+'</button>';
}
function renderSource(){
 $("sourceSummary").innerHTML=sourceStats();const doc=visibleDocument(),rows=visibleRows(),analysis=visibleAnalysis();
 $("documentFile").innerHTML=doc?'<div class="doc-icon">'+esc(doc.kind.toUpperCase())+'</div><div><strong>'+esc(doc.name)+'</strong><small>'+doc.blocks.length+' 个结构块 · '+Math.max(1,Math.round(doc.size/1024))+' KB · '+(doc.warnings?.length||0)+' 项文稿提示</small></div><span class="pill doc-version '+(stage?"warn":"")+'">'+(stage?"待应用新版":"V"+state.revisionNumber+" 当前文稿")+'</span>':empty("尚未导入文稿","支持 DOCX、XLSX、CSV、TSV、TXT 和 MD。");
 $("downloadOriginal").disabled=!doc;$("demoRevision").disabled=!!job||!!stage;
 $("goReview").disabled=!!stage;$("headRules").disabled=!doc||!!job;$("headAI").disabled=!doc||!!job;$("headImport").disabled=!!job;
 renderSourceBlocks();renderCandidates();
 $("stageBanner").classList.toggle("hidden",!stage);
 if(stage){
  const counts=changeCounts(stage.changes||[]);
  $("stageBanner").innerHTML='<b>'+(stage.reanalysis?"重新分析结果":"已导入新版文稿")+'</b><span>'+esc(stage.document.name)+(stage.analysis?" · 新增 "+counts.added+" · 修改 "+counts.changed+" · 移除 "+counts.removed+" · 原文变化 "+counts.evidence:" · 正在准备解析")+'</span><button class="btn small subtle" id="discardStage" '+(job?"disabled":"")+'>放弃暂存</button><button class="btn small primary" id="applyStage" '+(!stage.analysis||job?"disabled":"")+'>'+(stage.reanalysis?"应用提取结果":"应用新版本")+'</button>';
 }
 renderJob();
}
function sourceFilteredBlocks(){
 const doc=visibleDocument(),query=$("sourceSearch").value.trim().toLowerCase(),kind=$("sourceKind").value;
 return doc?.blocks?.filter(b=>(kind==="all"||b.kind===kind)&&(!query||(b.id+" "+b.text+" "+b.section+" "+b.location).toLowerCase().includes(query)))||[];
}
function renderSourceBlocks(){
 const classifications=new Map((visibleAnalysis()?.classifications||[]).map(c=>[c.blockId,c]));
 const blocks=sourceFilteredBlocks(),total=Math.max(1,Math.ceil(blocks.length/120));sourcePage=Math.max(0,Math.min(total-1,sourcePage));
 const scroll=$("sourceBlocks").scrollTop;
 $("sourceBlocks").innerHTML=blocks.length?blocks.slice(sourcePage*120,(sourcePage+1)*120).map(b=>sourceBlockHtml(b,classifications.get(b.id))).join(""):empty("没有匹配的原文","导入文稿或调整搜索条件。");$("sourceBlocks").scrollTop=scroll;
 $("sourcePager").innerHTML='<span>'+blocks.length+' 个结构块</span><div><button id="sourcePrev" '+(sourcePage===0?"disabled":"")+'>‹</button> '+(sourcePage+1)+' / '+total+' <button id="sourceNext" '+(sourcePage>=total-1?"disabled":"")+'>›</button></div>';
}
function locateBlock(id){
 selectedBlock=id;let list=sourceFilteredBlocks(),index=list.findIndex(b=>b.id===id);
 if(index<0){$("sourceSearch").value="";$("sourceKind").value="all";list=sourceFilteredBlocks();index=list.findIndex(b=>b.id===id);}
 sourcePage=Math.max(0,Math.floor(index/120));renderSourceBlocks();renderCandidates();$("sourceBlocks").querySelector(".active")?.scrollIntoView({block:"nearest"});
}
function renderCandidates(){
 const rows=visibleRows(),analysis=visibleAnalysis(),linked=rows.filter(r=>r.blockId===selectedBlock);
 $("analysisMeta").innerHTML='<span>'+esc(analysis?.mode==="model"?"AI + 本地规则":analysis?.mode==="rules"?"本地规则提取":"待分析")+'</span><span>'+rows.length+' 条 · '+(analysis?.warnings?.length||0)+' 项提示</span>';
 const order=linked.length?[...linked,...rows.filter(r=>r.blockId!==selectedBlock)]:rows;
 const scroll=$("sourceCandidates").scrollTop;
 $("sourceCandidates").innerHTML=order.length?order.slice(0,400).map(r=>'<button class="candidate-row '+(r.id===selectedRecord?"active":"")+'" data-candidate="'+esc(r.id)+'"><span class="candidate-marker"></span><span class="candidate-title"><strong>'+esc(r.label)+'</strong><small>'+esc(r.group)+' · '+esc(r.blockId||"手动")+(r.period?" · "+esc(r.period):"")+'</small></span><span class="candidate-value">'+esc(r.value||"流程")+'<small>'+esc(r.unit)+'</small></span>'+pill(r.status)+'</button>').join(""):empty("尚无识别结果","使用规则解析或 AI 智能分析。");$("sourceCandidates").scrollTop=scroll;
 const b=documentBlock(selectedBlock),r=selectedData();
 const warnings=(analysis?.warnings||[]).slice(0,4);
 $("selectedEvidence").innerHTML=b?'<h4>原文定位 · '+esc(b.id)+' / '+esc(b.location)+'</h4><p>'+esc(shortText(r?.blockId===b.id?r.quote:b.text,300))+'</p>'+(b.revisions?.length?'<p>Word 修订：'+esc(b.revisions.map(x=>x.kind+" "+x.text).join("；"))+'</p>':"")+(warnings.length?'<details><summary class="muted">解析提示 '+(analysis.warnings.length)+'</summary><p>'+esc(warnings.join("\n"))+'</p></details>':""):empty("选择原文结构块","可查看对应数据与定位信息。");
}
function renderJob(){
 $("jobBanner").classList.toggle("hidden",!job);
 if(job)$("jobBanner").innerHTML='<b>'+esc(job.mode==="model"?"AI 结构化分析":"本地结构解析")+'</b><progress max="100" value="'+(job.progress||0)+'"></progress><span>'+esc(job.message||"正在准备")+'</span><b>'+(job.progress||0)+'%</b>';
}
async function importFile(file){
 if(!file)return;if(job){toast("当前已有解析任务");return;}
 if(stage&&!confirm("替换当前尚未应用的暂存文稿？"))return;
 try{toast("正在读取 "+file.name);const document=await api("/api/import",{method:"POST",raw:file,headers:{"X-Filename":encodeURIComponent(file.name),"Content-Type":"application/octet-stream"}});
 if(document.id===state.document?.id){toast("文稿内容与当前版本一致");return;}
 stage={document,analysis:null,changes:[]};sourcePage=0;selectedBlock=document.blocks[0]?.id||"";selectedRecord="";navigate("source");await runAnalysis("rules");}
 catch(e){showError(e);}
}
async function runAnalysis(mode){
 const doc=visibleDocument();if(!doc||job)return;
 if(mode==="model"&&!model.configured){openModel();toast("配置模型后即可进行 AI 分析");return;}
 const targetId=doc.id,projectId=state.id;job={mode,progress:0,message:"提交解析任务"};renderSource();
 try{
  const start=await api("/api/analyze",{method:"POST",body:{documentId:targetId,mode}});
  for(;;){
   await sleep(320);const result=await api("/api/jobs/"+start.jobId);job={...result,mode};renderJob();
   if(result.status==="error")throw Error(result.message);
   if(result.status!=="done")continue;
   if(state.id!==projectId||visibleDocument()?.id!==targetId)break;
   if(stage){
    const comparison=await api("/api/compare",{method:"POST",body:{previous:state.records,current:result.result.rows}});
    stage.analysis=result.result;stage.comparison=comparison;stage.changes=comparison.changes;
    if(!state.document){applyStage();}else toast("新版解析完成，请核对差异后应用。");
   }else{
    const comparison=await api("/api/compare",{method:"POST",body:{previous:state.records,current:result.result.rows}});
    const manual=state.records.filter(r=>r.origin==="manual"&&!r.blockId&&!comparison.rows.some(x=>x.id===r.id));
    comparison.rows.push(...manual);comparison.changes=comparison.changes.filter(c=>c.kind!=="removed"||!manual.some(r=>r.id===c.before?.id));
    stage={document:doc,analysis:result.result,comparison,changes:comparison.changes,reanalysis:true};
    toast(mode==="model"?"AI 分析完成，请检查并应用结果":"规则解析完成，请检查并应用结果");
   }
   break;
  }
 }catch(e){showError(e);}finally{job=null;refresh();}
}
function withoutRows(result){const {rows,...rest}=result;return rest;}
function changeCounts(changes){const counts={added:0,changed:0,removed:0,evidence:0};for(const c of changes)if(c.kind in counts)counts[c.kind]++;return counts;}
function applyStage(){
 if(!stage?.analysis)return;
 const old=state.document;
 if(old&&!stage.reanalysis){state.revisions.push({number:state.revisionNumber,document:old,records:clone(state.records),analysis:clone(state.analysis),changes:clone(state.changes),at:stamp(),actor:state.designer});state.revisionNumber++;}
 else if(old){state.analysisHistory=[...(state.analysisHistory||[]),{at:stamp(),actor:state.designer,records:clone(state.records),analysis:clone(state.analysis),changes:clone(state.changes)}];}
 state.document=stage.document;state.records=stage.comparison?.rows||stage.analysis.rows;state.analysis=withoutRows(stage.analysis);state.changes=old?stage.changes:[];state.lastRevisionAt=stamp();state.lastRevisionBy=state.designer;
 stage=null;selectedBlock=state.document.blocks.find(b=>b.kind==="table"&&b.row===2)?.id||state.document.blocks[0]?.id||"";selectedRecord=state.records.find(r=>r.blockId===selectedBlock)?.id||state.records[0]?.id||"";revisionIndex=-1;designPage=0;reviewIds.clear();markDirty();refresh();toast("文稿 V"+state.revisionNumber+" 已应用，变更指标待核对。");
}
async function loadDemoRevision(){if(job||stage)return;try{const document=await api("/api/demo/revised",{method:"POST",body:{}});if(document.id===state.document?.id){toast("当前已是教学修订稿");return;}stage={document,analysis:null,changes:[]};selectedBlock=document.blocks[0].id;navigate("source");await runAnalysis("rules");}catch(e){showError(e);}}

function duplicateKey(r){return [r.kind,r.group,r.label,r.period,r.scope].join("\u0000");}
function rebuildDuplicateIndex(){duplicateIndex=new Map();for(const row of state.records)if(row.status!=="excluded"){const key=duplicateKey(row);if(!duplicateIndex.has(key))duplicateIndex.set(key,[]);duplicateIndex.get(key).push(row);}}
function rowIssues(row){
 const issues=[];
 if(!row.label.trim())issues.push("缺少指标或节点名称");
 if(!row.group.trim()||row.group==="待分类")issues.push("分类待确定");
 if(row.kind!=="flow"){
  if(!row.value.trim())issues.push("缺少原始数值");
  if(!row.unit.trim())issues.push("缺少单位");
  if(!row.period.trim())issues.push("报告期待确认");
  if(!row.scope.trim())issues.push("统计口径待确认");
 }
 const matches=(duplicateIndex.get(duplicateKey(row))||[]).filter(x=>x.id!==row.id);
 if(matches.length)issues.push(matches.some(x=>x.value!==row.value||x.unit!==row.unit)?"同指标同报告期存在不同数据":"重复披露，需确认是否重复使用");
 const b=documentBlock(row.blockId,state.document);
 if(row.blockId&&(!b||!row.quote||!b.text.includes(row.quote)))issues.push("原文引文定位需复核");
 if(row.kind!=="flow"&&row.quote&&row.value&&!row.quote.includes(row.value))issues.push("编辑值与原始引文存在差异");
 return issues;
}
function reviewRecords(){
 const query=$("reviewSearch").value.trim().toLowerCase(),kind=$("recordKind").value,status=$("recordStatus").value;
 return state.records.filter(r=>(kind==="all"||r.kind===kind)&&(status==="all"||status==="issue"?status!=="issue"||rowIssues(r).length>0:r.status===status)&&(!query||[r.label,r.group,r.value,r.unit,r.period,r.scope,r.source].join(" ").toLowerCase().includes(query)));
}
function renderReview(){
 rebuildDuplicateIndex();
 const records=state.records;const pending=records.filter(r=>r.status==="pending").length,confirmed=records.filter(r=>r.status==="confirmed").length,issues=records.filter(r=>r.status!=="excluded"&&rowIssues(r).length).length;
 $("reviewSummary").innerHTML=stat("全部记录",records.length,"保留原始值与来源","▤")+stat("待核对",pending,"设计师须对照原文","!","warning")+stat("已核对",confirmed,"包括原稿未变化的继承状态","✓","highlight")+stat("有字段提示",issues,"缺字段、口径、重复或原文差异","◈");
 const filtered=reviewRecords(),total=Math.max(1,Math.ceil(filtered.length/65));reviewPage=Math.min(reviewPage,total-1);const visible=filtered.slice(reviewPage*65,(reviewPage+1)*65);
 $("reviewRows").innerHTML=visible.map(row=>'<tr data-row="'+esc(row.id)+'" class="'+(row.id===selectedRecord?"selected":"")+'"><td><input type="checkbox" data-pickrow="'+esc(row.id)+'" '+(reviewIds.has(row.id)?"checked":"")+' aria-label="选择指标"></td><td class="name-cell"><b title="'+esc(row.label)+'">'+esc(row.label||"待填写")+'</b><small>'+esc(row.group)+' · '+esc(row.blockId||"手工")+'</small></td><td class="value-cell">'+esc(row.value||"—")+'</td><td>'+esc(row.unit||"—")+'</td><td>'+esc(row.period||"—")+'</td><td class="scope-cell" title="'+esc(row.scope)+'">'+esc(row.scope||"待确认")+'</td><td>'+pill(row.status)+(rowIssues(row).length&&row.status!=="excluded"?'<span title="有字段提示" style="color:#ba8b42"> ●</span>':"")+'</td><td class="row-tools"><button data-rowedit="'+esc(row.id)+'">编辑</button><button data-rowconfirm="'+esc(row.id)+'">'+(row.status==="confirmed"?"撤回":row.status==="excluded"?"恢复":"确认")+'</button><button data-rowexclude="'+esc(row.id)+'" '+(row.status==="excluded"?"disabled":"")+'>排除</button></td></tr>').join("")||'<tr><td colspan="8">'+empty("没有匹配的数据","导入文稿或修改筛选条件。")+'</td></tr>';
 $("selectAll").checked=visible.length>0&&visible.every(r=>reviewIds.has(r.id));$("confirmSelected").disabled=!reviewIds.size;
 $("reviewPager").innerHTML='<span>'+filtered.length+' 条 · 已选 '+reviewIds.size+'</span><div><button id="reviewPrev" '+(reviewPage===0?"disabled":"")+'>‹</button> '+(reviewPage+1)+' / '+total+' <button id="reviewNext" '+(reviewPage>=total-1?"disabled":"")+'>›</button></div>';
 renderReviewEvidence();
}
function renderReviewEvidence(){
 const row=state.records.find(r=>r.id===selectedRecord),b=row&&documentBlock(row.blockId,state.document);
 if(!row){$("reviewEvidence").innerHTML=empty("选择一条指标","右侧显示原文、定位及审核信息。");return;}
 const issues=rowIssues(row);
 $("reviewEvidence").innerHTML='<div class="evidence-section"><h3>'+esc(row.label)+'</h3>'+pill(row.status)+'<p class="evidence-detail">'+esc(row.confidence||"人工录入")+'</p><p class="evidence-detail">'+esc(row.source||"手动录入")+'</p><h4>原文引文</h4><div class="evidence-quote">'+esc(row.quote||"未关联原文")+'</div>'+(b?'<h4>完整结构块 · '+esc(b.id)+'</h4><div class="evidence-quote">'+esc(b.text)+'</div><button class="text-btn" id="locateOriginal">在文稿中定位 →</button>':"")+'</div><div class="evidence-section"><h3>审核信息</h3><p class="evidence-detail">报告期 '+esc(row.period||"待确认")+'<br>统计口径 '+esc(row.scope||"待确认")+'<br>确认人 '+esc(row.confirmedBy||"—")+'</p>'+(issues.length?'<ul class="issue-list">'+issues.map(x=>'<li>'+esc(x)+'</li>').join("")+'</ul>':'<p class="evidence-detail">当前字段检查通过。</p>')+(b?.revisions?.length?'<h4>Word 修订记录</h4><ul class="issue-list">'+b.revisions.map(x=>'<li>'+esc(x.kind+" · "+x.author+" · "+x.text)+'</li>').join("")+'</ul>':"")+'</div><div><h3 style="font-size:12px">操作记录</h3>'+((row.audit||[]).slice(-8).reverse().map(a=>'<p class="evidence-detail">'+esc(a.actor+" · "+a.action+" · "+timeLabel(a.at))+'</p>').join("")||'<p class="evidence-detail">尚无人工操作记录</p>')+'</div>';
}
function audit(row,action,details){row.audit=[...(row.audit||[]),{action,actor:state.designer,at:stamp(),...(details?{details}: {})}];}
function confirmable(row){return row.label.trim()&&row.group.trim()&&row.group!=="待分类"&&(row.kind==="flow"||row.value.trim()&&row.unit.trim());}
function setRecordStatus(row,next){
 if(next==="confirmed"&&!confirmable(row)){toast("请先补充分类、指标、数值和单位");return false;}
 row.status=next;if(next==="confirmed"){row.confirmedBy=state.designer;row.confirmedAt=stamp();}else{delete row.confirmedBy;delete row.confirmedAt;}
 audit(row,statusNames[next]);markDirty();return true;
}
function openRow(id){
 editingRow=id?state.records.find(r=>r.id===id):null;
 const row=editingRow||{kind:"metric",group:"待分类",label:"",value:"",unit:"",delta:"",period:"",scope:"",description:"",quote:""};
 $("rowDialogTitle").textContent=id?"编辑结构化指标":"手工新增记录";
 for(const key of ["kind","group","label","value","unit","delta","period","scope","description","quote"])$("row"+key[0].toUpperCase()+key.slice(1)).value=row[key]||"";
 $("rowOrigin").textContent=editingRow?editingRow.source:"当前选中的原文块 "+(selectedBlock||"未选择");$("rowDialog").showModal();
}
function saveRow(){
 const fields={};for(const key of ["kind","group","label","value","unit","delta","period","scope","description","quote"])fields[key]=$("row"+key[0].toUpperCase()+key.slice(1)).value.trim();
 if(!fields.label){toast("请填写指标或节点名称");return;}
 if(editingRow){const before={};for(const key of Object.keys(fields))if(editingRow[key]!==fields[key])before[key]=editingRow[key];Object.assign(editingRow,fields);if(Object.keys(before).length){editingRow.status="pending";delete editingRow.confirmedBy;delete editingRow.confirmedAt;audit(editingRow,"编辑字段",before);}selectedRecord=editingRow.id;}
 else{const b=documentBlock(selectedBlock,state.document);const associate=b&&fields.quote&&b.text.includes(fields.quote);const row={...fields,id:uid(),status:"pending",origin:"manual",confidence:"人工录入",source:associate?b.id+" · "+b.location:"手动录入",blockId:associate?b.id:"",location:associate?b.location:"",section:associate?b.section:"",issues:[]};audit(row,"新增指标");state.records.push(row);selectedRecord=row.id;}
 $("rowDialog").close();markDirty();refresh();toast("已保存，待人工核对");
}

function activeRecords(renderer,filter=state.designFilter){
 let rows=state.records.filter(r=>r.status!=="excluded"&&(!filter.confirmedOnly||r.status==="confirmed")&&(!filter.group||r.group===filter.group)&&(!filter.period||r.period===filter.period));
 if(renderer==="flow")return rows.filter(r=>r.kind==="flow");
 if(renderer==="table")return rows.filter(r=>r.kind!=="flow");
 if(renderer==="donut")return rows.filter(r=>r.kind==="metric");
 if(renderer==="bar"||renderer==="trend"){
  const metrics=rows.filter(r=>r.kind==="metric"&&r.period);const repeated=new Map();for(const r of metrics){const key=[r.group,r.label,r.unit,r.scope].join("|");if(!repeated.has(key))repeated.set(key,new Set());repeated.get(key).add(r.period);}
  return rows.filter(r=>r.kind==="chart"||r.kind==="metric"&&(repeated.get([r.group,r.label,r.unit,r.scope].join("|"))?.size>1));
 }
 const metrics=rows.filter(r=>r.kind==="metric"),keys=new Map();
 for(const r of metrics){const key=r.group+"|"+r.label;if(!keys.has(key))keys.set(key,new Set());keys.get(key).add(r.period+"|"+r.scope);}
 return metrics.map(r=>keys.get(r.group+"|"+r.label).size>1?{...r,displayLabel:[r.label,r.period,r.scope].filter(Boolean).join(" · ")}:r);
}
function currentSpec(){return library.components.find(c=>c.key===state.componentKey)||library.components.find(c=>c.renderer===state.component&&c.status==="approved");}
function currentSettings(){return {...state.settings,sourceName:state.document?.name||"项目文稿",compositionConfirmed:!!state.settings.compositionConfirmed};}
function checkCapacity(pages,spec,renderer){if(!spec?.capacity)return;for(const p of pages){const count=p.shapes.filter(a=>a.role===(renderer==="flow"?"step":"value")&&a.source).length;if(count>spec.capacity)p.warnings.push("当前页 "+count+" 项超过组件规范建议容量 "+spec.capacity+" 项");}}
function buildCurrent(){const settings=currentSettings(),rows=activeRecords(state.component);const pages=buildPages(rows,settings,state.component);checkCapacity(pages,currentSpec(),state.component);if(!rows.length)pages[0].warnings.push("当前筛选没有适用记录");return {settings,rows,pages};}
function renderTemplates(){
 const cat=$("templateCategory").value,recs=new Map((state.analysis.recommendations||[]).map(r=>[r.id,r]));
 const approved=library.components.filter(c=>c.status==="approved"&&(cat==="all"||c.category===cat));
 approved.sort((a,b)=>Number(recs.has(b.renderer))-Number(recs.has(a.renderer))||a.version-b.version);
 $("templateList").innerHTML=approved.map(c=>'<button class="template-card '+(c.key===state.componentKey?"active":"")+'" data-template="'+esc(c.key)+'"><div class="mini">'+miniSVG(c.renderer)+'</div><div><strong>'+esc(c.name)+'</strong><small>'+(recs.has(c.renderer)?'<span style="color:#2a7b54">推荐</span> · ':"")+'V'+c.version+' · '+esc(c.capacity)+'项</small></div></button>').join("")||empty("没有已批准的组件","在规范库中创建并审批组件。");
}
function syncInspector(){
 const s=state.settings;
 $("brandSelect").innerHTML='<option value="">项目自定义</option>'+library.brands.map(b=>'<option value="'+esc(b.id)+'">'+esc(b.name)+' · V'+b.version+'</option>').join("");$("brandSelect").value=state.brandId||"";
 for(const [id,key] of [["brandColor","color"],["secondaryColor","secondary"],["inkColor","ink"],["paperColor","paper"],["reportTitle","title"],["companyName","company"],["width","width"],["height","height"],["margin","margin"],["bleed","bleed"],["density","density"],["font","font"],["metricScale","metricScale"]])$(id).value=s[key];
 $("metricScaleText").textContent=Number(s.metricScale||1).toFixed(2)+"×";
 const key=s.width+"x"+s.height;$("paperSize").value=[...$("paperSize").options].some(o=>o.value===key)?key:"custom";
 $("showDelta").checked=s.showDelta;$("showSource").checked=s.showSource;$("confirmedOnly").checked=state.designFilter.confirmedOnly;$("compositionConfirmed").checked=!!s.compositionConfirmed;$("compositionLabel").classList.toggle("hidden",state.component!=="donut");
 const periods=[...new Set(state.records.map(r=>r.period).filter(Boolean))].sort().reverse(),groupsList=[...new Set(state.records.map(r=>r.group).filter(Boolean))];
 $("periodFilter").innerHTML='<option value="">全部报告期</option>'+periods.map(p=>'<option>'+esc(p)+'</option>').join("");$("periodFilter").value=state.designFilter.period||"";
 $("groupFilter").innerHTML='<option value="">全部分类</option>'+groupsList.map(g=>'<option>'+esc(g)+'</option>').join("");$("groupFilter").value=state.designFilter.group||"";
}
function renderDesign(){renderTemplates();syncInspector();renderPreview();}
function renderPreview(){
 const {settings,rows,pages}=buildCurrent();designPages=pages;designPage=Math.max(0,Math.min(designPage,pages.length-1));const page=pages[designPage];$("preview").innerHTML=svgPage(page,settings,guides);
 const spec=currentSpec();$("designName").textContent=spec?.name||state.component;$("canvasInfo").textContent=(spec?"规范 V"+spec.version:"项目组件")+" · "+rows.length+" 条记录 · "+pages.length+" 页";
 $("paperLabel").textContent=String(designPage+1).padStart(2,"0")+" · "+settings.title;$("paperDim").textContent=settings.width+" × "+settings.height+" mm";
 $("pageCounter").textContent=(designPage+1)+" / "+pages.length;$("prevPage").disabled=designPage===0;$("nextPage").disabled=designPage===pages.length-1;
 const warnings=pages.flatMap(p=>p.warnings);const specState=spec?.status!=="approved";
 $("designWarnings").textContent=warnings.length?warnings.length+" 项版面提示":specState?"规范状态待确认":"版面估算通过";$("designWarnings").title=warnings.join("\n");$("designWarnings").style.color=warnings.length?"#a67531":"#648270";
 requestAnimationFrame(fitPreview);
}
function fitPreview(){if(activeView!=="design"||!state)return;const canvas=$("canvas"),s=state.settings;const fit=Math.max(100,Math.min(canvas.clientWidth-40,(canvas.clientHeight-58)*s.width/s.height,1200));$("artboardWrap").style.width=fit*zoom+"px";$("zoomLabel").textContent=zoom===1?"适合":Math.round(zoom*100)+"%";}
function applyComponent(key){
 const spec=library.components.find(c=>c.key===key);if(!spec||spec.status!=="approved"){toast("请选择已批准的组件规范");return;}
 const old=state.component;state.component=spec.renderer;state.componentKey=key;Object.assign(state.settings,spec.settings||{});
 if(old!==spec.renderer){state.settings.compositionConfirmed=false;if(["bar","trend"].includes(spec.renderer)){state.settings.title="年度数据表现";state.designFilter.period="";}else if(spec.renderer==="flow"){state.settings.title="ESG 治理流程";state.designFilter.period="";}else if(spec.renderer==="donut"){state.settings.title="关键绩效构成";}else state.settings.title="2024 关键绩效";}
 designPage=0;markDirty();if(activeView!=="design")navigate("design");else renderDesign();
}
function setSize(key,value){if(!Number.isFinite(value))return false;const s={...state.settings,[key]:value};if(s.width<100||s.height<100||s.width>1000||s.height>1000||s.margin<5||s.margin>60||s.bleed<0||s.bleed>15||Math.min(s.width,s.height)-2*s.margin<80){toast("尺寸不在允许范围或可用版面不足");syncInspector();return false;}state.settings=s;return true;}
function changeDesign(){designPage=0;markDirty();renderPreview();}
function addVariant(){
 const current=buildCurrent();if(!current.rows.length){toast("没有可用于当前组件的数据");return;}
 if(current.pages.some(p=>p.warnings.length))toast("方案含版面提示，将保存用于设计复核");
 const spec=currentSpec();const v={id:uid(),name:current.settings.title+" · "+(spec?.name||state.component),renderer:state.component,componentKey:state.componentKey,settings:clone(state.settings),filter:clone(state.designFilter),created:stamp(),revision:state.revisionNumber};
 state.variants.push(v);markDirty();toast("已加入设计方案 · "+current.pages.length+" 页");
}
function variantDesign(v){
 const settings={...v.settings,sourceName:state.document?.name||"项目文稿"},rows=activeRecords(v.renderer,v.filter);
 const pages=buildPages(rows,settings,v.renderer);checkCapacity(pages,library.components.find(c=>c.key===v.componentKey),v.renderer);if(!rows.length)pages[0].warnings.push("没有适用数据");return {settings,rows,pages};
}
function currentVariant(){return {id:"current-"+state.componentKey,name:state.settings.title+" · "+(currentSpec()?.name||state.component),renderer:state.component,componentKey:state.componentKey,settings:clone(state.settings),filter:clone(state.designFilter),revision:state.revisionNumber};}

function renderRevisions(){
 const history=[...state.revisions,{number:state.revisionNumber,document:state.document,records:state.records,changes:state.changes,at:state.lastRevisionAt,actor:state.lastRevisionBy}];
 if(stage?.analysis)history.push({number:stage.reanalysis?state.revisionNumber:state.revisionNumber+1,document:stage.document,records:stage.comparison?.rows||stage.analysis.rows,changes:stage.changes,at:stamp(),actor:state.designer,staged:true});
 const selected=revisionIndex<0?history.length-1:Math.min(revisionIndex,history.length-1);
 $("revisionList").innerHTML=history.map((v,i)=>'<button class="revision-card '+(i===selected?"active":"")+'" data-revision="'+i+'"><div class="revision-top"><strong>V'+v.number+'</strong><span class="pill '+(v.staged?"warn":i===state.revisions.length?"approved":"")+'">'+(v.staged?"待应用":i===state.revisions.length?"当前版本":"历史版本")+'</span></div><p>'+esc(v.document?.name||"未导入文稿")+'<br>'+v.records.length+' 条记录 · '+esc(v.actor||"初始版本")+'<br>'+esc(timeLabel(v.at))+'</p></button>').reverse().join("")+(stage?.analysis?'<button class="btn primary" id="revisionApplyStage">确认应用暂存版本</button>':'');
 const changes=history[selected]?.changes||[],counts=changeCounts(changes),filter=$("changeType").value;
 $("changeSummary").innerHTML=Object.entries(counts).map(([kind,count])=>'<span class="pill '+(kind==="changed"?"warn":"")+'">'+changeNames[kind]+' '+count+'</span>').join("");
 $("changeList").innerHTML=changes.filter(c=>filter==="all"||c.kind===filter).map(c=>{
  const row=c.after||c.before,fields=Object.entries(c.fields||{});
  return '<div class="change-card '+esc(c.kind)+'"><span class="change-badge">'+esc(changeNames[c.kind]||c.kind)+'</span><div class="change-body"><h3>'+esc(row.label)+' · '+esc(row.group)+'</h3><p>'+esc(row.period||"报告期未填")+' · '+esc(row.scope||"口径待核对")+'</p>'+
    (fields.length?fields.map(([k,f])=>'<div class="change-values"><span class="muted">'+esc(fieldNames[k]||k)+'</span><span class="diff-before">'+esc(f.before||"—")+'</span><span>→</span><span class="diff-after">'+esc(f.after||"—")+'</span></div>').join(""):'<p>'+esc(c.kind==="evidence"?"原文引文发生改变，需重新确认":row.value+" "+row.unit)+'</p>')+
    '<p>'+esc((c.before?.blockId||"—")+" → "+(c.after?.blockId||"—"))+'</p></div></div>';
 }).join("")||empty("该版本没有记录差异","导入修订文稿后可显示新增、修改、移除与原文变化。");
}
function renderLibrary(){
 $("libraryTabs").querySelectorAll("button").forEach(b=>b.classList.toggle("active",b.dataset.lib===libTab));$("libraryStatus").classList.toggle("hidden",libTab==="brands");$("newComponent").textContent=libTab==="brands"?"＋ 保存当前品牌":"＋ 创建规范";
 if(libTab==="brands"){
  $("libraryCards").innerHTML=library.brands.map(b=>'<article class="library-card"><div class="brand-strip"><div style="background:'+esc(b.tokens.color||"#176c53")+'">'+esc(b.tokens.color||"")+'</div><div style="background:'+esc(b.tokens.secondary||"#8ab9a0")+'">'+esc(b.tokens.secondary||"")+'</div><div style="background:'+esc(b.tokens.ink||"#253a32")+'">'+esc(b.tokens.ink||"")+'</div></div><div class="card-body"><div class="card-title"><h3>'+esc(b.name)+'</h3><span class="pill">V'+b.version+'</span></div><p>'+esc(b.tokens.font||"项目字体")+' · '+esc(b.tokens.width||"—")+' × '+esc(b.tokens.height||"—")+' mm<br>出血 '+esc(b.tokens.bleed??"—")+' mm · '+esc(b.author)+'</p><div class="card-actions"><button class="btn small primary" data-brandapply="'+esc(b.id)+'">套用品牌</button><button class="btn small subtle" data-brandexport="'+esc(b.id)+'">令牌 JSON</button></div></div></article>').join("");return;
 }
 const filter=$("libraryStatus").value,items=library.components.filter(c=>filter==="all"||c.status===filter);
 $("libraryCards").innerHTML=items.map(c=>'<article class="library-card"><div class="card-preview">'+miniSVG(c.renderer)+'</div><div class="card-body"><div class="card-title"><h3>'+esc(c.name)+'</h3>'+pill(c.status)+'</div><div class="spec-key">'+esc(c.key)+'</div><p>'+esc(c.conditions)+'</p><div class="card-meta"><span>容量 '+c.capacity+' 项 · V'+c.version+'</span><span>'+esc(c.reviewer||c.author)+'</span></div><div class="card-actions">'+
 (c.status==="approved"?'<button class="btn small primary" data-usecomponent="'+esc(c.key)+'">使用组件</button><button class="btn small subtle" data-clonecomponent="'+esc(c.key)+'">衍生版本</button><button class="btn small subtle" data-libaction="archive" data-key="'+esc(c.key)+'">归档</button>':c.status==="draft"?'<button class="btn small primary" data-libaction="submit" data-key="'+esc(c.key)+'">提交审批</button><button class="btn small subtle" data-editcomponent="'+esc(c.key)+'">编辑草稿</button>':c.status==="review"?'<button class="btn small primary" data-libaction="approve" data-key="'+esc(c.key)+'">批准</button><button class="btn small danger" data-libaction="reject" data-key="'+esc(c.key)+'">退回</button>':'<button class="btn small subtle" data-clonecomponent="'+esc(c.key)+'">创建新版本</button>')+
 '</div><details class="muted" style="margin-top:9px"><summary>规范详情与操作记录</summary><p>'+esc(c.description||"")+'</p>'+c.history.map(h=>'<div style="margin-top:5px">'+esc(h.event+" · "+h.actor+" · "+timeLabel(h.at)+(h.note?" · "+h.note:""))+'</div>').join("")+'</details></div></article>').join("")||empty("没有符合筛选条件的规范","可创建新规范或切换状态筛选。");
}
async function libraryAction(action,data={}){
 try{library=await api("/api/library/action",{method:"POST",body:{action,version:library.version,actor:state.designer,...data}});refresh();return true;}
 catch(e){showError(e);if(e.status===409){library=await api("/api/library");refresh();}return false;}
}
function openSpec(key,edit=false){
 editingSpec=edit?key:null;const base=library.components.find(c=>c.key===key)||currentSpec()||library.components[0];
 $("baseComponent").innerHTML=library.components.map(c=>'<option value="'+esc(c.key)+'">'+esc(c.name)+' · V'+c.version+'</option>').join("");$("baseComponent").value=base.key;$("baseComponent").disabled=edit;
 $("componentDialogTitle").textContent=edit?"修改草稿":"创建组件规范";$("specName").value=edit?base.name:base.name+" · 团队版";$("specConditions").value=base.conditions;$("specDescription").value=base.description;$("specCapacity").value=base.capacity;$("specDensity").value=base.settings?.density||"";$("sameFamily").checked=!!key&&!edit;$("sameFamily").disabled=edit;
 $("componentDialog").showModal();
}
async function saveSpec(){
 const spec={name:$("specName").value.trim(),conditions:$("specConditions").value,description:$("specDescription").value,capacity:Number($("specCapacity").value),settings:$("specDensity").value?{density:$("specDensity").value}:{},sameFamily:$("sameFamily").checked};
 if(!spec.name){toast("请填写规范名称");return;}
 if(await libraryAction(editingSpec?"edit":"create",{key:editingSpec||$("baseComponent").value,spec})){$("componentDialog").close();toast("组件草稿已保存");}
}
function applyBrand(id){const brand=library.brands.find(b=>b.id===id);if(!brand)return;const {title,company,sourceName,...tokens}=brand.tokens;Object.assign(state.settings,tokens);state.brandId=id;designPage=0;markDirty();navigate("design");toast("已应用 "+brand.name+" V"+brand.version);}
function openBrand(){$("brandName").value=library.brands.find(b=>b.id===state.brandId)?.name||"";$("brandNewVersion").checked=false;$("brandNewVersion").disabled=!state.brandId;$("brandDialog").showModal();}
async function saveBrand(){if(await libraryAction("save_brand",{name:$("brandName").value.trim(),tokens:state.settings,brandId:$("brandNewVersion").checked?state.brandId:""})){$("brandDialog").close();toast("品牌令牌版本已保存");}}

function deliveryChecks(variants){
 rebuildDuplicateIndex();
 const records=state.records.filter(r=>r.status!=="excluded"),unconfirmed=records.filter(r=>r.status!=="confirmed"),issues=records.filter(r=>rowIssues(r).length),warnings=variants.flatMap(v=>variantDesign(v).pages.flatMap(p=>p.warnings)),unapproved=variants.filter(v=>library.components.find(c=>c.key===v.componentKey)?.status!=="approved");
 return [{ok:records.length>0,title:"有效数据",detail:records.length+" 条有效记录 · 已排除 "+(state.records.length-records.length)+" 条"},
 {ok:!unconfirmed.length&&records.length>0,title:"原稿确认状态",detail:unconfirmed.length?unconfirmed.length+" 条记录尚待设计师审核":"全部有效记录已标记核对"},
 {ok:!issues.length,title:"单位、口径及原文",detail:issues.length?issues.length+" 条记录有字段提示或来源差异":"当前字段检查通过"},
 {ok:!warnings.length,title:"组件排版估算",detail:warnings.length?shortText(warnings.join("；"),200):"当前方案没有估算版面提示"},
 {ok:!unapproved.length,title:"组件版本批准",detail:unapproved.length?unapproved.length+" 个方案的规范未批准或已归档":"使用已批准的组件规范"},
 {ok:false,title:"InDesign 印前预检",detail:"字体与缺字、溢流、链接、色彩、有效分辨率、印厂 PDF 预设需在 Adobe 中核验"}];
}
function renderDelivery(){
 const variants=state.variants.length?state.variants:[currentVariant()],counts=variants.reduce((n,v)=>n+variantDesign(v).pages.length,0),records=state.records.filter(r=>r.status!=="excluded");
 $("deliverySummary").innerHTML=stat("设计方案",variants.length,state.variants.length?"已保存方案":"当前活动方案","▥")+stat("组件资产页",counts,"按当前数据版本实时渲染","▤")+stat("已核对记录",records.filter(r=>r.status==="confirmed").length,"共 "+records.length+" 条有效数据","✓","highlight")+stat("当前文稿版本","V"+state.revisionNumber,"项目版本及来源可追溯","↻");
 $("variantList").innerHTML=variants.map(v=>{const design=variantDesign(v);return '<div class="variant-row"><div class="variant-preview">'+miniSVG(v.renderer)+'</div><div><b>'+esc(v.name)+'</b><small>'+esc(v.componentKey)+' · '+design.rows.length+' 条 · '+design.pages.length+' 页 · '+(v.revision===state.revisionNumber?'当前版本':'数据已更新至 V'+state.revisionNumber)+'</small></div><button data-variantopen="'+esc(v.id)+'">编辑</button>'+(state.variants.length?'<button data-variantremove="'+esc(v.id)+'">移除</button>':"")+'</div>';}).join("");
 $("deliveryChecks").innerHTML=deliveryChecks(variants).map(c=>'<div class="check-row '+(c.ok?"":"warn")+'"><span class="check-icon">'+(c.ok?"✓":"!")+'</span><div><h4>'+esc(c.title)+'</h4><p>'+esc(c.detail)+'</p></div></div>').join("");
}
function csvText(){const quoteCell=v=>'"'+String(v??"").replaceAll('"','""')+'"';const header=["类型","分类","指标","数值","单位","同比","报告期","统计口径","说明","原文ID","位置","原文引文","状态","确认人","来源方式"];return "\uFEFF"+[header,...state.records.map(r=>[kindNames[r.kind],r.group,r.label,r.value,r.unit,r.delta,r.period,r.scope,r.description,r.blockId,r.location,r.quote,statusNames[r.status],r.confirmedBy,r.origin])].map(r=>r.map(quoteCell).join(",")).join("\r\n");}
function packageAssets(variants){
 const sync={schema:"esg-studio-figma-v2",projectId:state.id,projectName:state.name,revision:state.revisionNumber,generated:stamp(),components:[]},files=[],reports=[];
 for(const v of variants){
  const design=variantDesign(v),dirname=safeName(v.name)+"_"+v.id.slice(-8),spec=library.components.find(c=>c.key===v.componentKey);
  for(const p of design.pages){const index=p.number+1,name=dirname+"/page-"+String(index).padStart(2,"0")+".svg";files.push({name,content:svgPage(p,design.settings)});
   sync.components.push({key:state.id+":"+v.id+":p"+index,name:"ESG / "+v.name+" / "+String(index).padStart(2,"0"),componentVersion:v.componentKey,revision:state.revisionNumber,width:p.width,height:p.height,font:design.settings.font,tokens:{color:design.settings.color,secondary:design.settings.secondary,ink:design.settings.ink,paper:design.settings.paper},shapes:p.shapes,warnings:p.warnings});
   reports.push({name,records:design.rows.length,warnings:p.warnings,componentStatus:spec?.status||"unknown"});
  }
  files.push({name:dirname+"/editable-indesign.jsx",content:jsxExport(design.pages,design.settings,state.name)});
 }
 files.push({name:"figma-sync.json",content:JSON.stringify(sync,null,2)},{name:"data.csv",content:csvText()},{name:"project.json",content:JSON.stringify(state,null,2)},{name:"component-library.json",content:JSON.stringify(library,null,2)},{name:"review-report.json",content:JSON.stringify({project:state.name,revision:state.revisionNumber,checks:deliveryChecks(variants),assets:reports},null,2)});
 return {sync,files};
}
async function batchExport(){
 if(stage){toast("请先应用或放弃暂存文稿");return;}
 const variants=state.variants.length?state.variants:[currentVariant()];const {files}=packageAssets(variants);
 try{toast("正在生成 "+files.length+" 项资产…");const blob=await api("/api/export",{method:"POST",body:{files},blob:true});download(safeName(state.name)+"_V"+state.revisionNumber+"_设计资产.zip",blob);state.exportHistory.push({at:stamp(),revision:state.revisionNumber,files:files.length,actor:state.designer});markDirty();toast("已生成批量资产 ZIP");}catch(e){showError(e);}
}
function figmaExport(){const variants=state.variants.length?state.variants:[currentVariant()];const {sync}=packageAssets(variants);download(safeName(state.name)+"_Figma同步包.json",JSON.stringify(sync,null,2));toast("Figma 同步包已生成");}
function projectExport(){download(safeName(state.name)+"_V"+state.revisionNumber+".json",JSON.stringify(state,null,2));}
function openModel(){$("modelBase").value=model.base||"";$("modelName").value=model.model||"";$("modelKey").value="";$("jsonMode").checked=model.jsonMode!==false;$("modelResult").textContent=model.hasKey?"已配置密钥（隐藏）":"当前未配置密钥";$("modelDialog").showModal();}
async function saveModel(test=false,clear=false){
 $("modelResult").textContent=test?"正在连接模型服务…":"正在保存配置…";
 try{model=await api("/api/model/config",{method:"POST",body:{base:$("modelBase").value,model:$("modelName").value,key:$("modelKey").value,jsonMode:$("jsonMode").checked,clearKey:clear}});$("modelKey").value="";refreshTop();
 if(test){const result=await api("/api/model/test",{method:"POST",body:{}});$("modelResult").textContent=result.message;}else{$("modelResult").textContent="配置已保存至当前服务进程";if(!clear){$("modelDialog").close();toast("模型设置已保存");}}
 }catch(e){$("modelResult").textContent=e.message;showError(e);}
}

// Navigation, project and source handling.
document.addEventListener("click",e=>{const nav=e.target.closest("[data-view],[data-nav]");if(nav){navigate(nav.dataset.view||nav.dataset.nav);return;}const id=e.target.closest("button")?.id;if(!id)return;
 const actions={headImport:()=> $("fileInput").click(),headRules:()=>runAnalysis("rules"),headAI:()=>runAnalysis("model"),headSource:()=>navigate("source"),headDesign:()=>navigate("design"),headReview:()=>navigate("review"),headDelivery:()=>navigate("delivery"),headDemoDownload:()=>location.href="/api/demo/revised",headRefreshLibrary:async()=>{library=await api("/api/library");renderLibrary();toast("组件规范已刷新");},headLibraryImport:()=>$("libraryInput").click(),headLibraryExport:()=>download("ESG_组件规范库.json",JSON.stringify(library,null,2)),headProjectExport:projectExport,headBatchExport:batchExport,discardStage:()=>{if(job)return;stage=null;selectedBlock=state.document?.blocks[0]?.id||"";refresh();},applyStage:applyStage,revisionApplyStage:applyStage,locateOriginal:()=>{const r=state.records.find(x=>x.id===selectedRecord);navigate("source");locateBlock(r?.blockId||"");},sourcePrev:()=>{sourcePage--;renderSourceBlocks();},sourceNext:()=>{sourcePage++;renderSourceBlocks();},reviewPrev:()=>{reviewPage--;renderReview();},reviewNext:()=>{reviewPage++;renderReview();}};
 if(actions[id])Promise.resolve().then(actions[id]).catch(showError);
});
$("topExport").addEventListener("click",()=>navigate("delivery"));
$("projectSelect").addEventListener("change",e=>openProject(e.target.value).catch(showError));
$("newProject").addEventListener("click",()=>{$("newProjectName").value="";$("newDemo").checked=false;$("projectDialog").showModal();});
$("createProject").addEventListener("click",async()=>{try{const result=await api("/api/projects",{method:"POST",body:{name:$("newProjectName").value.trim(),demo:$("newDemo").checked}});projects=(await api("/api/bootstrap")).projects;$("projectDialog").close();await openProject(result.state.id);}catch(e){showError(e);}});
$("importProject").addEventListener("click",()=>$("projectInput").click());
$("projectInput").addEventListener("change",async e=>{try{const file=e.target.files[0];if(!file)return;const project=JSON.parse(await file.text());if(project.schema!==2||!Array.isArray(project.records)||!project.settings||!Array.isArray(project.variants)||!Array.isArray(project.revisions))throw Error("请导入 ESG Studio V2 项目 JSON");const result=await api("/api/projects",{method:"POST",body:{name:project.name+"（导入）",copy:project}});projects=(await api("/api/bootstrap")).projects;$("projectDialog").close();await openProject(result.state.id);toast("已导入项目。若原稿不在本机服务中，可重新上传以恢复下载与 AI 解析。");}catch(err){showError(err);}finally{e.target.value="";}});
$("actorOpen").addEventListener("click",()=>{$("renameProject").value=state.name;$("actorInput").value=state.designer;$("actorDialog").showModal();});
$("saveActor").addEventListener("click",()=>{if(!$("renameProject").value.trim()||!$("actorInput").value.trim()){toast("请填写项目名称和操作人");return;}state.name=$("renameProject").value.trim();state.designer=$("actorInput").value.trim();const p=projects.find(x=>x.id===state.id);if(p)p.name=state.name;$("actorDialog").close();markDirty();refreshTop();});
$("fileInput").addEventListener("change",async e=>{const file=e.target.files[0];e.target.value="";await importFile(file);});
$("downloadOriginal").addEventListener("click",()=>{if(visibleDocument())location.href="/api/documents/"+visibleDocument().id+"/original";});
$("sourceSearch").addEventListener("input",()=>{sourcePage=0;renderSourceBlocks();});$("sourceKind").addEventListener("change",()=>{sourcePage=0;renderSourceBlocks();});
$("sourceBlocks").addEventListener("click",e=>{const b=e.target.closest("[data-block]");if(!b)return;selectedBlock=b.dataset.block;selectedRecord=visibleRows().find(r=>r.blockId===selectedBlock)?.id||"";renderSourceBlocks();renderCandidates();});
$("sourceCandidates").addEventListener("click",e=>{const b=e.target.closest("[data-candidate]");if(!b)return;selectedRecord=b.dataset.candidate;locateBlock(selectedData()?.blockId||"");});
$("goReview").addEventListener("click",()=>navigate("review"));$("demoRevision").addEventListener("click",loadDemoRevision);$("revisionUpload").addEventListener("click",()=>$("fileInput").click());

// Human review.
for(const id of ["reviewSearch","recordKind","recordStatus"])$(id).addEventListener(id==="reviewSearch"?"input":"change",()=>{reviewPage=0;renderReview();});
$("reviewRows").addEventListener("click",e=>{
 const row=e.target.closest("[data-row]");if(row)selectedRecord=row.dataset.row;
 const b=e.target.closest("button");
 if(b){const id=b.dataset.rowedit||b.dataset.rowconfirm||b.dataset.rowexclude,r=state.records.find(x=>x.id===id);
  if(b.dataset.rowedit){openRow(id);return;}
  if(b.dataset.rowconfirm&&r)setRecordStatus(r,r.status==="confirmed"||r.status==="excluded"?"pending":"confirmed");
  if(b.dataset.rowexclude&&r){if(confirm("将此记录排除出设计方案？原文与审核记录仍会保留。"))setRecordStatus(r,"excluded");}
 }
 if(e.target.matches("[data-pickrow]")){if(e.target.checked)reviewIds.add(e.target.dataset.pickrow);else reviewIds.delete(e.target.dataset.pickrow);}
 renderReview();refreshTop();
});
$("selectAll").addEventListener("change",e=>{for(const r of reviewRecords().slice(reviewPage*65,(reviewPage+1)*65)){if(e.target.checked)reviewIds.add(r.id);else reviewIds.delete(r.id);}renderReview();});
$("confirmSelected").addEventListener("click",()=>{const selected=state.records.filter(r=>reviewIds.has(r.id)&&r.status!=="excluded");if(!selected.length)return;if(!confirm("确认已逐条与咨询原稿核对这 "+selected.length+" 条记录？"))return;let success=0;for(const r of selected){if(confirmable(r)&&setRecordStatus(r,"confirmed"))success++;}reviewIds.clear();refresh();toast(success+" 条已核对，"+(selected.length-success)+" 条字段不完整");});
$("addRecord").addEventListener("click",()=>openRow());$("saveRow").addEventListener("click",saveRow);

// Component canvas and token controls.
$("templateCategory").addEventListener("change",renderTemplates);
$("templateList").addEventListener("click",e=>{const b=e.target.closest("[data-template]");if(b)applyComponent(b.dataset.template);});
$("brandSelect").addEventListener("change",e=>{if(e.target.value)applyBrand(e.target.value);else{state.brandId="";markDirty();}});
for(const [id,key] of [["brandColor","color"],["secondaryColor","secondary"],["inkColor","ink"],["paperColor","paper"],["reportTitle","title"],["companyName","company"],["density","density"],["font","font"]])$(id).addEventListener("change",e=>{state.settings[key]=e.target.value;changeDesign();});
for(const id of ["width","height","margin","bleed"])$(id).addEventListener("change",e=>{if(setSize(id,e.target.valueAsNumber)){syncInspector();changeDesign();}});
$("paperSize").addEventListener("change",e=>{if(e.target.value==="custom"){$("width").focus();return;}const [width,height]=e.target.value.split("x").map(Number);Object.assign(state.settings,{width,height,margin:Math.min(state.settings.margin,(Math.min(width,height)-80)/2)});syncInspector();changeDesign();});
$("metricScale").addEventListener("input",e=>{state.settings.metricScale=Number(e.target.value);$("metricScaleText").textContent=state.settings.metricScale.toFixed(2)+"×";changeDesign();});
for(const id of ["showDelta","showSource","compositionConfirmed"])$(id).addEventListener("change",e=>{state.settings[id]=e.target.checked;changeDesign();});
for(const [id,key] of [["periodFilter","period"],["groupFilter","group"],["confirmedOnly","confirmedOnly"]])$(id).addEventListener("change",e=>{state.designFilter[key]=id==="confirmedOnly"?e.target.checked:e.target.value;state.settings.compositionConfirmed=false;$("compositionConfirmed").checked=false;changeDesign();});
$("guideToggle").addEventListener("click",()=>{guides=!guides;$("guideToggle").classList.toggle("outline",guides);renderPreview();});
$("zoomOut").addEventListener("click",()=>{zoom=Math.max(.5,zoom-.25);fitPreview();});$("zoomIn").addEventListener("click",()=>{zoom=Math.min(3,zoom+.25);fitPreview();});
$("prevPage").addEventListener("click",()=>{designPage--;renderPreview();});$("nextPage").addEventListener("click",()=>{designPage++;renderPreview();});window.addEventListener("resize",fitPreview);
$("singleSvg").addEventListener("click",()=>download(safeName(state.settings.title)+"_"+(designPage+1)+".svg",svgPage(designPages[designPage],currentSettings()),"image/svg+xml"));
$("addVariant").addEventListener("click",addVariant);$("saveBrand").addEventListener("click",openBrand);

// Revision and shared governance.
$("revisionList").addEventListener("click",e=>{const b=e.target.closest("[data-revision]");if(b){revisionIndex=Number(b.dataset.revision);renderRevisions();}});$("changeType").addEventListener("change",renderRevisions);
$("libraryTabs").addEventListener("click",e=>{const b=e.target.closest("[data-lib]");if(b){libTab=b.dataset.lib;renderLibrary();}});$("libraryStatus").addEventListener("change",renderLibrary);
$("newComponent").addEventListener("click",()=>libTab==="brands"?openBrand():openSpec());
$("libraryCards").addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;
 if(b.dataset.usecomponent)applyComponent(b.dataset.usecomponent);
 if(b.dataset.clonecomponent)openSpec(b.dataset.clonecomponent);
 if(b.dataset.editcomponent)openSpec(b.dataset.editcomponent,true);
 if(b.dataset.brandapply)applyBrand(b.dataset.brandapply);
 if(b.dataset.brandexport){const brand=library.brands.find(x=>x.id===b.dataset.brandexport);download(safeName(brand.name)+"_令牌.json",JSON.stringify(brand,null,2));}
 if(b.dataset.libaction){const action=b.dataset.libaction;let note="";if(action==="archive"&&!confirm("归档这个组件版本？现有项目方案仍保留该版本信息。"))return;if(action==="approve"||action==="reject"){note=prompt(action==="approve"?"填写审批说明（可选）":"填写退回原因（可选）","");if(note===null)return;}if(await libraryAction(action,{key:b.dataset.key,note}))toast("组件规范状态已更新");}
});
$("baseComponent").addEventListener("change",e=>{const base=library.components.find(c=>c.key===e.target.value);if(base){$("specName").value=base.name+" · 团队版";$("specConditions").value=base.conditions;$("specDescription").value=base.description;$("specCapacity").value=base.capacity;}});
$("saveSpec").addEventListener("click",saveSpec);$("createBrand").addEventListener("click",saveBrand);
$("libraryInput").addEventListener("change",async e=>{try{const file=e.target.files[0];if(!file)return;const incoming=JSON.parse(await file.text());if(!confirm("导入团队规范并保留文件中的审批记录？同编号冲突的本地规范将保留。"))return;if(await libraryAction("import_library",{library:incoming})){const info=library.lastImport;toast("导入 "+info.imported+" 项 · 跳过 "+info.skipped+" 项 · 冲突 "+info.conflicts.length+" 项");}}catch(err){showError(err);}finally{e.target.value="";}});

// Delivery and provider settings.
$("variantList").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;const v=state.variants.find(x=>x.id===(b.dataset.variantopen||b.dataset.variantremove))||currentVariant();if(b.dataset.variantremove){if(confirm("移除此设计方案？")){state.variants=state.variants.filter(x=>x.id!==v.id);markDirty();renderDelivery();}}else if(b.dataset.variantopen){state.component=v.renderer;state.componentKey=v.componentKey;state.settings=clone(v.settings);state.designFilter=clone(v.filter);markDirty();navigate("design");}});
$("batchExport").addEventListener("click",batchExport);$("figmaExport").addEventListener("click",figmaExport);
$("pluginDownload").addEventListener("click",()=>location.href="/api/figma-plugin");
$("jsxExport").addEventListener("click",()=>{const d=buildCurrent();download(safeName(state.settings.title)+".jsx",jsxExport(d.pages,d.settings,state.name),"text/plain;charset=utf-8");});
$("csvExport").addEventListener("click",()=>download(safeName(state.name)+"_审核数据.csv",csvText(),"text/csv;charset=utf-8"));$("projectExport").addEventListener("click",projectExport);
$("modelOpen").addEventListener("click",openModel);$("testModel").addEventListener("click",()=>saveModel(true));$("saveModel").addEventListener("click",()=>saveModel());$("clearModelKey").addEventListener("click",()=>saveModel(false,true));
window.addEventListener("beforeunload",e=>{if(dirty||saveBusy||stage||job){e.preventDefault();e.returnValue="";}});
bootstrap();
