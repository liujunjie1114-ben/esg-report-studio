import {unzip, strFromU8, strToU8, zipSync} from "./vendor/fflate.mjs";

export const chapters = [
  ["overview","报告说明"],["environment","环境与气候"],["social","员工与社会"],
  ["governance","治理与合规"],["performance","关键绩效与统计口径"],
];
export const label = key => chapters.find(([id])=>id===key)?.[1] || "待归类内容";
const keys = new Set(chapters.map(([id])=>id));
export const normalize = text => text.normalize("NFKC").toLowerCase().trim()
  .replace(/^(?:第[一二三四五六七八九十百\d]+[章节篇部]|[一二三四五六七八九十]+[、.]|\d{1,2}(?:\.\d{1,2})*[、.)]\s*|\d{1,2}\s+)\s*/u,"")
  .replace(/[\s：:。；;]+$/u,"");
const aliases = [
  ["报告概况","关于本报告","编制说明","报告简介","about this report","report overview"],
  ["环境管理","气候变化","绿色运营","环境绩效","environment","climate action","environmental management"],
  ["员工发展","社会责任","人才与发展","员工权益","社会绩效","social performance","our people"],
  ["公司治理","治理架构","合规管理","商业道德","corporate governance","governance and compliance"],
  ["关键绩效","关键绩效披露","esg绩效","责任绩效","关键绩效指标","performance data","key esg performance"],
];
const builtin=chapters.flatMap(([target,title],i)=>[title,...aliases[i]].map(source=>({kind:"heading",source,target})));
const database=new Promise((resolve,reject)=>{
  const request=indexedDB.open("esg-document-standards",1);
  request.onupgradeneeded=()=>["documents","rules"].forEach(name=>request.result.createObjectStore(name,{keyPath:"id"}));
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
});
void database.catch(()=>{});

async function transaction(names,mode,run) {
  const db=await database;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(names,mode);
    const result=run(tx);
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(tx.error||new Error("无法保存到文档数据库。"));
  });
}
export async function library() {
  const [docs,rules]=await transaction(["documents","rules"],"readonly",tx=>[
    tx.objectStore("documents").getAll(),tx.objectStore("rules").getAll(),
  ]);
  return {docs:docs.result.sort((a,b)=>b.updated.localeCompare(a.updated)),rules:rules.result};
}
export function save(doc,rule) {
  const item={...doc,updated:new Date().toISOString()};
  return transaction(["documents","rules"],"readwrite",tx=>{
    tx.objectStore("documents").put(item);
    if(rule) tx.objectStore("rules").put(rule);
  });
}
export function addRules(rules) {
  return transaction("rules","readwrite",tx=>rules.forEach(rule=>tx.objectStore("rules").put(rule)));
}
export function deleteRule(id) {return transaction("rules","readwrite",tx=>tx.objectStore("rules").delete(id));}
export function ruleFor(kind,source,target) {
  source=source.trim();target=target.trim();
  const key=kind==="heading"?normalize(source):source;
  if(!["heading","term"].includes(kind)||!key||source.length>95||!target||target.length>95||
      kind==="heading"&&!keys.has(target)||kind==="term"&&(/[0-9０-９]/u.test(source+target)||source===target)){
    throw new Error("请填写有效标题或用语。术语规则不能改写数值。");
  }
  return {id:kind+":"+key,kind,source,target};
}
export function mapping(doc) {
  const heads=new Map([...builtin,...doc.rules].filter(r=>r.kind==="heading").map(r=>[normalize(r.source),r.target]));
  const terms=new Map(doc.rules.filter(r=>r.kind==="term").map(r=>[r.source,r.target]));
  const escaped=[...terms.keys()].sort((a,b)=>b.length-a.length).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));
  const pattern=escaped.length?new RegExp(escaped.join("|"),"gu"):null;
  const revise=text=>pattern?text.replace(pattern,m=>terms.get(m)):text;
  let active=null;
  return doc.blocks.map(block=>{
    const edit=doc.decisions[block.id];
    const hit=block.kind==="table"?null:heads.get(normalize(block.text));
    const heading=edit?.heading??(block.kind==="heading"||Boolean(hit));
    if(heading) active=edit?edit.section:hit??null;
    const section=edit?edit.section:hit??active;
    return {...block,heading,section,match:edit?"人工确认":hit?"标题规则":section?"继承章节":"待归类",
      output:block.kind==="table"?block.rows.map(row=>row.map(revise)):edit?.content??revise(block.text)};
  });
}
export function checklist(doc,items) {
  return [
    ["披露主体",Boolean(doc.company.trim())],["报告期间",Boolean(doc.period.trim())],["统计范围",Boolean(doc.scope.trim())],
    ...chapters.slice(1,4).map(([key,name])=>[name,items.some(b=>b.section===key&&!b.heading)]),
    ["待归类内容已处理",items.every(b=>b.section)],
  ];
}
export function grouped(items) {
  return [...chapters,["pending","待归类内容"]].map(([id,title])=>({title,items:items.filter(i=>(i.section||"pending")===id)}))
    .filter(g=>g.items.length);
}

const W="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const parts=(node,tag)=>[...node.children].filter(e=>e.namespaceURI===W&&e.localName===tag);
const sourceText=node=>[...node.getElementsByTagNameNS(W,"t")].map(n=>n.textContent).join("");
const b=(kind,text,where,rows)=>({kind,text,where,...(rows?{rows}:{})});
function parseXML(bytes) {
  const dom=new DOMParser().parseFromString(strFromU8(bytes),"application/xml");
  if(dom.querySelector("parsererror")) throw new Error("Word XML 无法读取。");
  return dom;
}
async function fromWord(file) {
  const bytes=new Uint8Array(await file.arrayBuffer());
  const files=await new Promise((resolve,reject)=>unzip(bytes,{filter:e=>
    ["word/document.xml","word/styles.xml"].includes(e.name)&&e.originalSize<=12*1024*1024,
  },(error,items)=>error?reject(error):resolve(items)));
  if(!files["word/document.xml"]) throw new Error("无法读取 Word 正文，正文 XML 上限为 12 MB。");
  const styles=new Set();
  if(files["word/styles.xml"]) for(const s of parseXML(files["word/styles.xml"]).getElementsByTagNameNS(W,"style")){
    if(/heading|标题/i.test(parts(s,"name")[0]?.getAttributeNS(W,"val")||"")||s.getElementsByTagNameNS(W,"outlineLvl").length){
      styles.add(s.getAttributeNS(W,"styleId"));
    }
  }
  const body=parseXML(files["word/document.xml"]).getElementsByTagNameNS(W,"body")[0];
  if(!body) throw new Error("Word 文件没有正文。");
  let pn=0,tn=0;
  const result=[];
  function walk(children) {
    for(const el of children){
      if(el.localName==="p"){
        pn++;
        const raw=sourceText(el).trim();
        const props=parts(el,"pPr")[0];
        const style=props&&parts(props,"pStyle")[0]?.getAttributeNS(W,"val");
        const heading=props&&parts(props,"outlineLvl").length||style&&(/^(heading|title|标题)/i.test(style)||styles.has(style));
        if(raw) result.push(b(heading?"heading":"paragraph",raw,"段落 "+pn));
      } else if(el.localName==="tbl"){
        const rows=parts(el,"tr").map(row=>parts(row,"tc").map(cell=>parts(cell,"p").map(sourceText).join("\n")));
        tn++;
        if(rows.length) result.push(b("table","","表格 "+tn,rows));
      } else if(["sdt","sdtContent","customXml"].includes(el.localName)) walk(el.children);
    }
  }
  walk(body.children);
  const graphics=body.getElementsByTagNameNS(W,"drawing").length;
  return {blocks:result,notices:graphics?["原文包含 "+graphics+" 处内嵌图像。标准稿提取文字和表格，图像需参照原件另行编排。"]:[]};
}
async function fromPdf(file,progress) {
  const {loadSource,pageInfo}=await import("./pdf.js");
  const source=await loadSource(file);
  try {
    const count=source.doc.numPages;
    if(count>120) throw new Error("请将超过 120 页的 PDF 按章节拆分导入。");
    const result=[];
    let empty=0;
    for(let n=1;n<=count;n++){
      progress("读取 PDF 第 "+n+" / "+count+" 页");
      const info=await pageInfo(source,n),rows=[];
      for(const item of [...info.text].sort((a,b)=>a.y-b.y||a.x-b.x)){
        const last=rows.at(-1);
        if(last&&Math.abs(last.y-item.y)<3) last.items.push(item);
        else rows.push({y:item.y,items:[item]});
      }
      rows.forEach((row,i)=>result.push(b("paragraph",row.items.sort((a,b)=>a.x-b.x).map(part=>part.s).join(" "),"PDF 第 "+n+" 页 · 行 "+(i+1))));
      if(!rows.length) {empty++;result.push(b("paragraph","[此页无可读取文字，请对照原件]","PDF 第 "+n+" 页"));}
    }
    if(empty===count) throw new Error("这份 PDF 没有文字层，请先 OCR，或导入 Word / TXT。");
    return {blocks:result,notices:["PDF 按文字行提取。多栏、表格和图中文字需对照原页核对。",...(empty?[empty+" 页没有文字层，已标记页码。"]:[])]};
  } finally {await source.close();}
}
const sample="# 资料说明\n本报告披露衡序能源 2025 年度可持续发展实践，统计范围包括运营控制内的业务单位。\n# 低碳运行实践\n将清洁电力使用纳入月度运营台账，2025 年可再生能源使用率为 48.6%。\n对主要设施依次核对外购电力及自发自用电力的归集记录。\n# 员工发展\n开展安全与专业技能培训，人均培训时长为 32.4 小时。\n# 公司治理\n业务部门提供原始记录，编制团队负责复核，治理层审阅重大披露事项。\n# 关键绩效\n统计口径与上期一致。来源包括能源台账和学习平台。";
export async function importDoc(file,rules,progress=()=>{}) {
  const name=file?.name||"衡序能源 · 训练示例.md";
  if(file?.size>25*1024*1024) throw new Error("文档最多 25 MB。");
  const ext=name.split(".").at(-1).toLowerCase();
  let data;
  if(ext==="docx") data=await fromWord(file);
  else if(ext==="pdf") data=await fromPdf(file,progress);
  else if(["txt","md"].includes(ext)){
    const value=file?await file.text():sample;
    data={blocks:value.split(/\r?\n/).flatMap((line,i)=>{
      const text=line.trim();
      return text?[b(/^#{1,6}\s/.test(text)?"heading":"paragraph",text.replace(/^#{1,6}\s+/,""),"第 "+(i+1)+" 行")]:[];
    }),notices:[]};
  } else throw new Error("请选择 DOCX、PDF、Markdown 或 TXT。");
  if(!data.blocks.length) throw new Error("文档没有可提取的正文。");
  if(data.blocks.length>8500) throw new Error("正文块超过 8500 个，请按章节拆分导入。");
  return {id:crypto.randomUUID(),name,title:name.replace(/\.[^.]+$/,""),
    company:file?"":"衡序能源",period:file?"":"2025",scope:file?"":"运营控制内的业务单位",
    blocks:data.blocks.map((block,id)=>({...block,id})),notices:data.notices,rules:structuredClone(rules),
    decisions:{},updated:new Date().toISOString()};
}

const x = val=>String(val??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"")
  .replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"})[c]);
const para=(text,style="Normal")=>'<w:p><w:pPr><w:pStyle w:val="'+style+'"/></w:pPr>'+
  String(text??"").split(/\r?\n/).map((part,i)=>(i?"<w:r><w:br/></w:r>":"")+
    '<w:r><w:t xml:space="preserve">'+x(part)+'</w:t></w:r>').join("")+'</w:p>';
const table=rows=>'<w:tbl><w:tblPr><w:tblBorders><w:insideH w:val="single" w:sz="4" w:color="D8E4D8"/></w:tblBorders></w:tblPr>'+
  '<w:tblGrid>'+'<w:gridCol/>'.repeat(Math.max(1,...rows.map(r=>r.length)))+'</w:tblGrid>'+
  rows.map((row,i)=>'<w:tr>'+row.map(cell=>'<w:tc>'+(i===0?'<w:tcPr><w:shd w:fill="E9F1E7"/></w:tcPr>':"")+para(cell)+'</w:tc>').join("")+'</w:tr>').join("")+'</w:tbl>';
export function word(doc,mapped,theme) {
  const primary=theme?.colors?.primary?.slice(1)||"143E34";
  const ready=checklist(doc,mapped).every(([,ok])=>ok);
  const body=para(doc.title,"Title")+para((ready?"标准稿":"待核对稿")+" · "+(doc.company||"主体未填写")+" · "+(doc.period||"期间未填写"),"Evidence")+
    (doc.scope?para("统计范围 / "+doc.scope):"")+para("原始文档 / "+doc.name,"Evidence")+
    doc.notices.map(note=>para(note,"Evidence")).join("")+grouped(mapped).map(group=>para(group.title,"Heading1")+
      group.items.map(i=>(i.kind==="table"?table(i.output):para(i.output,i.heading?"Heading2":"Normal"))+para("原文定位 / "+i.where,"Evidence")).join("")).join("");
  const styles=[["Normal",22,"23392D"],["Title",45,primary],["Heading1",33,primary],["Heading2",26,primary],["Evidence",17,"536760"]];
  const packageNS="http://schemas.openxmlformats.org/package/2006/relationships";
  const relNS="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const rel=(type,path)=>'<Relationships xmlns="'+packageNS+'"><Relationship Id="rId1" Type="'+relNS+'/'+type+'" Target="'+path+'"/></Relationships>';
  const mime="application/vnd.openxmlformats-officedocument.wordprocessingml.";
  const files={
    "[Content_Types].xml":'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="'+mime+'document.main+xml"/><Override PartName="/word/styles.xml" ContentType="'+mime+'styles+xml"/></Types>',
    "_rels/.rels":rel("officeDocument","word/document.xml"),
    "word/_rels/document.xml.rels":rel("styles","styles.xml"),
    "word/document.xml":'<w:document xmlns:w="'+W+'"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11907" w:h="16839"/><w:pgMar w:top="1200" w:right="1120" w:bottom="1200" w:left="1120"/></w:sectPr></w:body></w:document>',
    "word/styles.xml":'<w:styles xmlns:w="'+W+'">'+styles.map(([id,size,color])=>'<w:style w:type="paragraph" w:styleId="'+id+
      '"><w:name w:val="'+id+'"/><w:pPr><w:spacing w:after="115"/>'+
      (id.startsWith("Heading")?'<w:keepNext/><w:outlineLvl w:val="'+(id==="Heading1"?0:1)+'"/>':"")+
      '</w:pPr><w:rPr><w:rFonts w:eastAsia="Microsoft YaHei" w:ascii="Aptos"/><w:sz w:val="'+size+
      '"/><w:color w:val="'+color+'"/></w:rPr></w:style>').join("")+'</w:styles>',
  };
  return new Blob([zipSync(Object.fromEntries(Object.entries(files).map(([key,val])=>[key,strToU8(val)])))],{type:mime+"document"});
}
