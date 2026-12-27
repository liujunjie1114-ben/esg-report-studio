import {esc,fileName,formatDate} from "./design-data.js";
import {addRules,chapters,checklist,deleteRule,grouped,importDoc,label,library,mapping,ruleFor,save,word} from "./standard-data.js";

const opt=(value,text,current)=>'<option value="'+esc(value)+'"'+(current===value?" selected":"")+'>'+esc(text)+'</option>';
const button=(action,text,value,primary=false)=>'<button type="button" class="button '+(primary?"primary":"")+
  '" data-standard="'+action+'"'+(value==null?"":' data-value="'+esc(value)+'"')+'>'+text+'</button>';
const input=(name,text,value,max)=>'<label class="field"><span>'+text+'</span><input name="'+name+'" maxlength="'+max+'" value="'+esc(value)+'"></label>';
const table=rows=>'<div class="std-table"><table><tbody>'+rows.map((row,i)=>'<tr>'+row.map(c=>
  "<"+(i?"td":"th")+">"+esc(c)+"</"+(i?"td":"th")+">").join("")+"</tr>").join("")+"</tbody></table></div>";
function download(data,name,type) {
  const url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));
  const a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function documentPreview(doc,items,standalone=false) {
  return '<article class="std-paper"><header><span>'+esc(doc.company||"披露主体待补充")+' · '+esc(doc.period||"报告期间待补充")+
    '</span><h1>'+esc(doc.title)+'</h1><p>'+esc(doc.scope||"统计范围待补充")+'</p></header>'+
    grouped(items).map(group=>'<section><h2>'+esc(group.title)+'</h2>'+group.items.map(item=>{
      const main=item.kind==="table"?table(item.output):'<'+(item.heading?"h3":"p")+'>'+esc(item.output)+'</'+(item.heading?"h3":"p")+'>';
      return main+(standalone?'<small>原文定位 / '+esc(item.where)+'</small>':"");
    }).join("")+'</section>').join("")+'</article>';
}
function exportHTML(doc,items,brand) {
  const primary=brand?.colors?.primary||"#143e34";
  const status=checklist(doc,items).every(([,ok])=>ok)?"标准稿":"待核对稿";
  const body=documentPreview(doc,items,true);
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+
    esc(doc.title)+'</title><style>body{font:15px/1.7 "Microsoft YaHei",sans-serif;color:#22352c;margin:32px auto;padding:0 20px;max-width:780px}'+
    'h1,h2,h3{color:'+primary+';line-height:1.32}header{border-bottom:2px solid '+primary+';padding:20px 0;margin-bottom:22px}'+
    'h2{border-bottom:1px solid #d7e4d8;padding-bottom:8px;margin-top:32px}p{white-space:pre-wrap;margin:8px 0}small{color:#617466;font-size:11px;display:block}'+
    'table{border-collapse:collapse;width:100%;margin:16px 0}th,td{border:1px solid #c8d9ca;padding:7px;text-align:left;white-space:pre-wrap}th{background:#edf4ec}'+
    'h2,h3{break-after:avoid}tbody tr{break-inside:avoid}@page{size:A4;margin:18mm}@media print{body{margin:0;padding:0}}</style>'+
    '<small>'+status+' · 原始文档 / '+esc(doc.name)+'</small>'+doc.notices.map(note=>'<small>'+esc(note)+'</small>').join("")+body+'</html>';
}

export async function mountStandard(root,brand) {
  let store,selected=localStorage.getItem("esg-standard-selected"),tab="review",filter="all",page=0,busy=false,stamp="";
  let doc,items=[],draftBlock=null;
  root.innerHTML='<div class="surface surface-padded" role="status">正在打开文档规则数据库…</div>';
  try {store=await library();} catch (error) {
    root.innerHTML='<div class="surface surface-padded">文档数据库暂不可用。'+esc(error?.message||"")+'</div>';return;
  }
  if(!root.isConnected) return;
  const active=()=>store.docs.find(d=>d.id===selected)||store.docs[0];
  const refresh=async()=>{store=await library();draw();};
  function mark(message) {stamp=message;root.querySelector("#std-message")?.replaceChildren(document.createTextNode(message));}
  function queue(callback) {
    if(busy)return;
    busy=true;
    void callback().catch(error=>mark(error?.message||"操作失败")).finally(()=>{busy=false;});
  }
  function dashboard() {
    const count=items.filter(i=>!i.section).length;
    const checks=checklist(doc,items);
    const passed=checks.filter(([,ok])=>ok).length;
    return '<section class="surface std-summary"><div><b>'+esc(doc.title)+'</b><small>'+esc(doc.name)+'</small></div>'+
      '<div><strong>'+items.length+'</strong><span>正文块</span></div><div><strong>'+count+'</strong><span>待归类</span></div>'+
      '<div><strong>'+passed+' / '+checks.length+'</strong><span>结构检查</span></div></section>';
  }
  function reviewer() {
    const list=items.filter(i=>filter==="all"||filter==="pending"&&!i.section||filter===i.section);
    const size=18;
    page=Math.min(page,Math.max(0,Math.ceil(list.length/size)-1));
    const checks=checklist(doc,items);
    return dashboard()+'<div class="std-work"><section><div class="surface std-toolbar"><label class="field"><span>文档范围</span>'+
      '<select id="std-filter">'+opt("all","全文",filter)+opt("pending","只看待归类",filter)+chapters.map(([k,name])=>opt(k,name,filter)).join("")+
      '</select></label><span>'+list.length+' 个内容块</span></div><div class="std-blocks">'+list.slice(size*page,size*(page+1)).map(item=>
        '<article class="surface std-block"><div class="std-block-head"><small>'+esc(item.where)+' · '+esc(item.match)+'</small>'+
        '<span class="pill '+(item.section?"":"attention")+'">'+esc(label(item.section))+'</span></div>'+
        (item.kind==="table"?table(item.rows):'<p class="'+(item.heading?"std-heading":"")+'">'+esc(item.text)+'</p>')+
        (item.kind!=="table"&&item.output!==item.text?'<p class="std-revised"><small>规范用语</small>'+esc(item.output)+'</p>':"")+
        '<footer>'+button("assign","校对归类",item.id)+'</footer></article>').join("")+
      (!list.length?'<div class="empty"><h2>这个范围没有内容</h2><p>可切回全文，或选择其他章节继续核对。</p></div>':"")+'</div>'+
      (list.length>size?'<div class="std-pagination">'+button("previous","上一组")+'<span>第 '+(page+1)+' / '+Math.ceil(list.length/size)+' 组</span>'+button("next","下一组")+'</div>':"")+
      '</section><aside class="std-inspect"><section class="surface surface-padded"><h2>文档基础信息</h2><form id="std-metadata">'+
      input("title","报告名称",doc.title,180)+input("company","披露主体",doc.company,120)+
      input("period","报告期间",doc.period,60)+input("scope","统计范围",doc.scope,340)+
      '<button class="button" type="submit">保存基础信息</button></form></section>'+
      '<section class="surface surface-padded"><h2>结构检查</h2><ul class="std-checks">'+checks.map(([text,ok])=>
        '<li><span>'+esc(text)+'</span><b class="'+(ok?"":"missing")+'">'+(ok?"已填写":"待核对")+'</b></li>').join("")+
      '</ul><p>检查章节与字段是否齐全，披露事实和统计口径由你确认。</p></section>'+
      (doc.notices.length?'<section class="surface surface-padded"><h2>源文件提示</h2>'+doc.notices.map(note=>'<p>'+esc(note)+'</p>').join("")+'</section>':"")+
      '</aside></div>';
  }
  function rulesView() {
    return '<div class="std-work"><section class="surface surface-padded std-rules"><h2>企业规则数据库</h2>'+
      '<p>已归类的标题和确认的标准用语应用于下次导入。现有文档可主动重新匹配。</p>'+
      '<div class="std-toolbar">'+button("backup","导出规则备份")+button("restore","导入规则备份")+'</div>'+
      (store.rules.length?store.rules.map(rule=>'<div class="std-rule"><div><small>'+ (rule.kind==="heading"?"章节映射":"标准用语")+
        '</small><b>'+esc(rule.source)+' → '+esc(rule.kind==="heading"?label(rule.target):rule.target)+'</b></div>'+
        button("delete-rule","移除",rule.id)+'</div>').join(""):'<div class="empty"><h2>还没有企业规则</h2>'+
        '<p>在正文校对中保存一个标题映射，或在右侧新增术语规则。</p></div>')+'</section>'+
      '<aside class="std-inspect"><section class="surface surface-padded"><h2>添加标准用语</h2><form id="std-term">'+
      input("source","原有写法","",95)+input("target","规范写法","",95)+
      '<p>规则按原词匹配，适用于正文与表格。请输入经过确认的同义用语。</p><button class="button primary">保存术语规则</button></form></section>'+
      '<section class="surface surface-padded"><h2>已保存的文档</h2><div class="std-library">'+
      (store.docs.map(d=>'<div><div><b>'+esc(d.title)+'</b><small>'+formatDate(d.updated)+'</small></div>'+
        button("open","打开",d.id)+'</div>').join("")||"<p>导入后会在这里保留校对进度。</p>")+'</div></section></aside></div>';
  }
  function draw() {
    if(!root.isConnected)return;
    doc=active();
    if(doc) selected=doc.id;
    items=doc?mapping(doc):[];
    root.innerHTML='<div class="page-head"><div><h1>文档标准化</h1><p>把散落在正文、标题和表格里的披露内容归入企业标准，校对一次，后续文件继续应用。</p></div>'+
      '<div class="head-actions">'+button("sample","打开训练示例")+button("import","导入文档",null,true)+'</div></div>'+
      '<div class="std-tabs"><div>'+[["review","文档校对"],["preview","标准稿预览"],["rules","规则与文档库"]].map(([id,name])=>
        '<button class="filter-btn '+(id===tab?"active":"")+'" data-standard="tab" data-value="'+id+'">'+name+'</button>').join("")+'</div>'+
      (doc?'<label class="field std-current"><span>当前文档</span><select id="std-current">'+store.docs.map(d=>opt(d.id,d.title,selected)).join("")+'</select></label>':"")+'</div>'+
      '<p id="std-message" class="std-message" role="status">'+esc(stamp)+'</p>'+
      (tab==="rules"?rulesView():!doc?'<div class="std-start surface"><div><h2>从一份现成文档开始</h2>'+
        '<p>导入 Word、文字型 PDF、Markdown 或 TXT。核对原文归属与用语后，网站按企业章节顺序输出标准 Word 文档。</p>'+
        '<div class="head-actions">'+button("import","选择文档",null,true)+button("sample","用真实流程演练")+'</div></div>'+
        '<ol><li>导入正文、表格与原文位置</li><li>校对章节并把确认结果写入规则库</li><li>下载标准 Word 或 HTML</li></ol></div>':
        tab==="review"?reviewer():dashboard()+'<div class="std-preview-tools">'+button("export-word","下载 Word",null,true)+
        button("export-html","下载 HTML")+button("export-json","下载结构化数据")+'</div>'+documentPreview(doc,items))+
      '<input type="file" id="std-file" accept=".docx,.pdf,.md,.txt" hidden>'+
      '<input type="file" id="std-rule-file" accept=".json" hidden><dialog class="dialog" id="std-dialog"></dialog>'+
      (doc&&tab==="review"?'<div class="std-bottom">'+button("remap","对当前文档重新应用规则")+'</div>':"");
  }
  function select(id) {
    selected=id;localStorage.setItem("esg-standard-selected",id);tab="review";filter="all";page=0;
  }
  function assign(id) {
    draftBlock=items.find(b=>b.id===Number(id));
    const item=draftBlock;
    const dialog=root.querySelector("#std-dialog");
    const teach=item.kind!=="table"&&item.text.length<=95;
    dialog.innerHTML='<div class="dialog-head"><h2>校对归类</h2>'+button("close","关闭")+'</div>'+
      '<div class="dialog-body"><p class="std-quote">'+esc(item.kind==="table"?item.where:item.text)+'</p><form id="std-assignment">'+
      '<label class="field"><span>归入企业章节</span><select name="section">'+opt("","待归类",item.section||"")+
      chapters.map(([id,name])=>opt(id,name,item.section)).join("")+'</select></label>'+
      (item.kind!=="table"?'<label class="house-legend"><input type="checkbox" name="heading" '+(item.heading?"checked":"")+
        '> 这是章节标题，后续正文继承该归类</label>'+
        '<label class="field"><span>标准稿表述</span><textarea name="content" rows="4" maxlength="'+Math.max(16000,item.output.length)+'">'+esc(item.output)+'</textarea></label>'+
        (typeof doc.decisions[item.id]?.content==="string"?'<label class="house-legend"><input type="checkbox" name="reset"> 恢复由术语规则生成表述</label>':""):"")+
      (teach?'<label class="house-legend"><input type="checkbox" name="learn"> 保存为标题规则，下次自动识别</label>':"")+
      '<output class="form-feedback" id="std-error"></output><div class="dialog-footer"><button class="button primary">确认归类</button></div></form></div>';
    dialog.showModal();
  }
  async function openFile(file) {
    mark(file?"正在读取 "+file.name:"正在建立训练文档");
    const imported=await importDoc(file,store.rules,mark);
    await save(imported);select(imported.id);stamp="已导入。先核对待归类正文，再打开标准稿预览。";await refresh();
  }
  root.onclick=event=>{
    const control=event.target.closest("[data-standard]");
    if(!control||busy)return;
    const {standard:key,value}=control.dataset;
    if(key==="import"){root.querySelector("#std-file").click();return;}
    if(key==="restore"){root.querySelector("#std-rule-file").click();return;}
    if(key==="sample"){queue(()=>openFile());return;}
    if(key==="assign"){assign(value);return;}
    if(key==="close"){root.querySelector("#std-dialog").close();return;}
    if(key==="tab"){tab=value;draw();return;}
    if(key==="open"){select(value);draw();return;}
    if(key==="previous"||key==="next"){page=Math.max(0,page+(key==="next"?1:-1));draw();return;}
    if(key==="backup"){
      download(JSON.stringify({format:"esg-document-rules/1",rules:store.rules},null,2),"ESG 企业文档规则.json","application/json");return;
    }
    if(key==="export-word"){download(word(doc,items,brand),fileName(doc.title)+" · 规范文档.docx");return;}
    if(key==="export-html"){download(exportHTML(doc,items,brand),fileName(doc.title)+" · 规范文档.html","text/html;charset=utf-8");return;}
    if(key==="export-json"){
      const {title,company,period,scope,name,notices}=doc;
      const data={format:"esg-standard-document/1",title,company,period,scope,source:name,notices,
        checks:checklist(doc,items).map(([name,passed])=>({name,passed})),
        chapters:grouped(items).map(group=>({title:group.title,blocks:group.items.map(i=>
          ({type:i.kind,heading:i.heading,source:i.where,original:i.kind==="table"?i.rows:i.text,standard:i.output}))}))};
      download(JSON.stringify(data,null,2),fileName(title)+" · 结构化文档.json","application/json");return;
    }
    if(key==="remap")queue(async()=>{await save({...doc,rules:store.rules});stamp="已应用当前规则，人工确认的归类继续有效。";await refresh();});
    if(key==="delete-rule")queue(async()=>{await deleteRule(value);stamp="规则已移除。已有文档可在校对页重新应用规则。";await refresh();});
  };
  root.onchange=event=>{
    const field=event.target;
    if(field.id==="std-current"){select(field.value);draw();}
    if(field.id==="std-filter"){filter=field.value;page=0;draw();}
    if(field.id==="std-file"&&field.files[0]){const file=field.files[0];field.value="";queue(()=>openFile(file));}
    if(field.id==="std-rule-file"&&field.files[0]){
      const file=field.files[0];field.value="";
      queue(async()=>{
        if(file.size>1024*1024)throw new Error("规则备份最多 1 MB。");
        const imported=JSON.parse(await file.text());
        if(imported.format!=="esg-document-rules/1"||!Array.isArray(imported.rules)||imported.rules.length>2500)throw new Error("规则备份格式不正确。");
        const rules=imported.rules.map(r=>ruleFor(r.kind,r.source,r.target));
        await addRules(rules);stamp="已合并 "+rules.length+" 条规则。同名规则采用导入版本。";await refresh();
      });
    }
  };
  root.onsubmit=event=>{
    event.preventDefault();
    const form=event.target,d=new FormData(form);
    if(form.id==="std-metadata")queue(async()=>{
      const metadata=Object.fromEntries(["title","company","period","scope"].map(k=>[k,String(d.get(k)).trim()]));
      if(!metadata.title)throw new Error("请填写报告名称。");
      await save({...doc,...metadata});stamp="基础信息已保存。";await refresh();
    });
    if(form.id==="std-term")queue(async()=>{
      const rule=ruleFor("term",d.get("source"),d.get("target"));
      await addRules([rule]);stamp="术语已保存。下次导入自动应用，已有文档可重新应用规则。";await refresh();
    });
    if(form.id==="std-assignment"){
      const section=d.get("section")||null,learn=d.has("learn");
      if(learn&&!section){root.querySelector("#std-error").textContent="请选择要记住的目标章节。";return;}
      queue(async()=>{
        const rule=learn?ruleFor("heading",draftBlock.text,section):null;
        const decision={section,heading:d.has("heading")||learn};
        if(d.has("content")&&!d.has("reset")){
          const edited=String(d.get("content")).trim();
          if(!edited)throw new Error("标准稿表述不能为空。");
          if(edited!==draftBlock.output||typeof doc.decisions[draftBlock.id]?.content==="string")decision.content=edited;
        }
        const decisions={...doc.decisions,[draftBlock.id]:decision};
        const rules=rule?[...doc.rules.filter(r=>r.id!==rule.id),rule]:doc.rules;
        await save({...doc,decisions,rules},rule);
        root.querySelector("#std-dialog").close();
        stamp=rule?"已确认章节并写入企业规则库。下次导入会自动识别。":"已保存本次归类。";
        await refresh();
      });
    }
  };
  draw();
}
