import {unzip, strFromU8} from "./vendor/fflate.mjs";
import {library,mapping} from "./standard-data.js";

export const kinds={title:"一级标题",sub:"二级标题",body:"正文",cards:"并列要点",case:"案例",steps:"逻辑图",metrics:"关键数据",bars:"条形图",table:"表格",photos:"照片与图注"};
export function block(kind,text="",title="",images=[],origin=""){
  return {kind,text,title,images,origin};
}
export function example(company){
  return {report:company+" 2025 年度可持续发展报告",chapter:"绿色运营与生态保护",start:36,blocks:[
    block("title","让清洁电力走进社区"),
    block("body","从山地风场到社区用电端，我们把发电、输送和使用三个环节放在一起考察。项目团队依据每月的现场记录调整巡检计划，并邀请社区代表参与评估。"),
    block("cards","风场巡检：运维人员沿山脊逐台核对设备状态，雨季增加对边坡和排水沟的检查频次。\n生态观察：在候鸟迁徙季记录鸟群活动范围，结合观测结果调整夜间照明。\n社区沟通：开放风场参观通道，安排工程师为周边居民讲解风力发电原理。"),
    block("case","春季检修期间，一支由社区志愿者和风场工程师组成的小队沿检修道路布设了观察点。他们每周记录坡面植被的生长变化，在同一位置拍摄照片，逐月比对修复效果。\n观察记录会随运维月报交给现场负责人。发现裸露地块后，团队先核对雨水冲刷情况，再决定补植时间。","山脊上的观察点",["sample"]),
    block("sub","把观察结果带回现场"),
    block("body","项目组将观察点纳入日常巡检路线，为每次异常记录保留位置、时间与现场影像。复核后，由专人跟踪后续养护。"),
    {...block("title","用数据跟踪改进成效"),break:true},
    block("metrics","绿色电力占比|48.6|%\n社区开放日|18|场\n自然观察点|32|处","年度绩效"),
    block("sub","从记录到复核"),
    block("body","对比各场站上报的运行台账，按相同统计口径汇总数据。无法确认的记录退回原填报人核实，确认后再纳入年度统计。"),
    block("steps","采集记录\n现场核对\n专业复审\n归档跟踪","数据复核流程"),
    block("table","指标|单位|2024 年|2025 年\n绿色电力占比|%|42.1|48.6\n社区开放日|场|12|18\n自然观察点|处|26|32","环境与社区关键指标"),
    block("case","当月的观察记录中，两份表单指向同一位置。小组比对现场照片，合并了重复记录，并为每个观察点设置唯一编号。","同一处山坡，只记录一次"),
    block("body","说明　以上文字与数据仅作排版示范。")
  ]};
}

const all=(n,name)=>[...n.getElementsByTagNameNS("*",name)];
const attr=(n,name)=>n&&[...n.attributes].find(a=>a.localName===name)?.value;
const val=(n,k)=>attr(all(n,k)[0],"val");
const text=n=>all(n,"t").map(t=>t.textContent).join("").trim();
const xml=data=>{
  const doc=new DOMParser().parseFromString(strFromU8(data),"application/xml");
  if(doc.querySelector("parsererror")) throw Error("无法解析 Word 文档结构");
  return doc;
};
export function readPhoto(file){
  if(file.size>15*1024*1024||!/^image\/(jpeg|png|webp)$/i.test(file.type))throw Error("请选择 15 MB 以内的 JPG、PNG 或 WebP");
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(Error("图片读取失败"));
    reader.readAsDataURL(file);
  });
}

async function word(file){
  let total=0;
  const files=await new Promise((resolve,reject)=>unzip(new Uint8Array(file),{filter:e=>{
    if(!/^word\/(document.xml|styles.xml|_rels\/document.xml.rels|media\/.+\.(png|jpe?g|webp))$/i.test(e.name))return false;
    total+=e.originalSize;
    return total<=96*1024*1024&&e.originalSize<=15*1024*1024;
  }},(error,result)=>error?reject(error):resolve(result)));
  if(!files["word/document.xml"]||total>96*1024*1024)throw Error("正文或图像过大，请按章另存 DOCX");
  const root=xml(files["word/document.xml"]), media=new Map(), levels=new Map();
  if(files["word/styles.xml"])for(const style of all(xml(files["word/styles.xml"]),"style")){
    const name=val(style,"name")||"";
    const level=val(style,"outlineLvl")??(name.match(/^(?:Heading|标题)\s*(\d)$/i)?.[1]-1);
    if(level>=0&&level<9)levels.set(attr(style,"styleId"),Number(level));
  }
  if(files["word/_rels/document.xml.rels"])for(const r of all(xml(files["word/_rels/document.xml.rels"]),"Relationship")){
    const path="word/"+attr(r,"Target"), bytes=files[path];
    if(!bytes||!path.startsWith("word/media/"))continue;
    const type=/png$/i.test(path)?"png":/webp$/i.test(path)?"webp":"jpeg";
    media.set(attr(r,"Id"),await readPhoto(new Blob([bytes],{type:"image/"+type})));
  }
  const elements=[],notes=[];
  let missing=0;
  const visit=parent=>{
    for(const el of parent.children){
      if(["sdt","sdtContent","customXml"].includes(el.localName)){visit(el);continue;}
      if(!["p","tbl"].includes(el.localName))continue;
      const images=all(el,"blip").map(n=>media.get(attr(n,"embed"))).filter(Boolean);
      missing+=Math.max(0,all(el,"drawing").length-images.length)+all(el,"pict").length;
      const raw=text(el);
      if(!raw&&!images.length)continue;
      if(el.localName==="tbl"){
        const rows=[...el.children].filter(n=>n.localName==="tr").map(r=>[...r.children].filter(n=>n.localName==="tc")
          .map(c=>all(c,"p").map(text).filter(Boolean).join(" ")));
        elements.push({rows,lines:all(el,"p").map(text).filter(Boolean),raw,images});
      }else{
        const style=val(el,"pStyle")||"";
        const level=val(el,"outlineLvl")??levels.get(style)??(style.match(/^(?:heading|标题)(\d)$/i)?.[1]-1);
        elements.push({raw,images,level:level>=0&&level<9?Number(level):undefined});
      }
    }
  };
  visit(all(root,"body")[0]);
  if(missing)notes.push(missing+" 处非标准绘图或图片未载入，请对照原稿。");
  return {elements,notes};
}
export async function manuscript(input){
  if(input.size>40*1024*1024)throw Error("单次最多 40 MB，请拆分章节");
  if(/\.docx$/i.test(input.name))return word(await input.arrayBuffer());
  const elements=(await input.text()).split(/\r?\n/).filter(t=>t.trim()).map(t=>{
    const h=t.match(/^(#{1,6})\s+/);
    return {raw:t.slice(h?.[0].length||0).trim(),level:h?h[1].length-1:undefined,images:[]};
  });
  return {elements,notes:[]};
}
export async function documents(){
  return (await library()).docs.map(doc=>({name:doc.name,notes:doc.notices,elements:mapping(doc).map(b=>b.rows?
    {rows:b.output,lines:b.output.flat().filter(Boolean),raw:b.output.flat().join(""),images:[]}:
    {raw:b.output,level:b.heading?0:undefined,images:[]})}));
}

const isCase=s=>/^案例\s*[：:]/.test(s);
export function numbers(text){
  const pattern=/([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(个百分点|万千瓦时|万吨|千瓦时|万笔|万人次|人次|亿元|万元|元|万家|万批次|批次|万|亿|家|项|件|吨|场|次|人|处|小时|%|％|MWh|GWh)/gu;
  return [...text.matchAll(pattern)].slice(0,40).map(m=>{
    const prefix=text.slice(Math.max(0,m.index-24),m.index);
    const label=prefix.split(/[，。；、：\n]/).at(-1).replace(/^\d{4}年/,"").slice(-12);
    return {label,value:m[1],unit:m[2],context:prefix+m[0]+text.slice(m.index+m[0].length,m.index+m[0].length+8)};
  });
}
const card=s=>/^[^：:。？！\n]{2,16}[：:].+/.test(s)&&!isCase(s);
export function compose(elements,first,last){
  const result=[],items=elements.slice(first,last+1);
  const base=items.some(e=>e.level===0)?1:Math.min(1,...items.filter(e=>e.level!=null).map(e=>e.level));
  const inline=[];
  for(let i=0;i<items.length;i++){
    const {raw,level,images,lines,rows}=items[i],origin="原稿 "+(first+i+1);
    const add=(kind,content,title="",pics=images)=>result.push(block(kind,content,title,pics,origin));
    if(lines){
      const ci=lines.findIndex(isCase);
      const before=ci<0?lines:lines.slice(0,ci);
      if(before.length>=4&&before.length<=6&&/流程|步骤|举措|路径|阶段/.test(before[0])){
        add(/举措/.test(before[0])?"cards":"steps",before.slice(1).join("\n"),before[0],ci<0?images:[]);
      }else if(ci>0)add("body",before.join("\n"),"",[]);
      else if(ci<0){
        if(images.length&&lines.length<=images.length+1)add("photos",lines.join("\n"));
        else add("table",rows.map(row=>row.join("|")).join("\n"));
      }
      if(ci>=0){
        for(let a=ci;a<lines.length;){
          let z=a+1;
          while(z<lines.length&&!isCase(lines[z]))z++;
          add("case",lines.slice(a+1,z).join("\n"),lines[a].replace(/^案例\s*[:：]\s*/,""),a===ci?images:[]);
          a=z;
        }
      }
    }else if(level!=null)add(level<=base?"title":"sub",raw);
    else if(isCase(raw)){
      const next=items[i+1];
      if(next&&!next.rows&&next.level==null&&!isCase(next.raw)){
        add("case",next.raw,raw.replace(/^案例\s*[:：]\s*/,""),images.concat(next.images));i++;
      }else add("case","",raw.replace(/^案例\s*[:：]\s*/,""));
    }else if(card(raw)&&!images.length){
      const lines=[raw];
      while(lines.length<5&&items[i+1]&&!items[i+1].rows&&items[i+1].level==null&&!items[i+1].images.length&&card(items[i+1].raw))lines.push(items[++i].raw);
      add(lines.length>1?"cards":"body",lines.join("\n"));
    }else if(images.length&&raw.length<46)add("photos",raw);
    else if(/^(?:[^→\n]+→){2,4}[^→\n]+$/.test(raw))add("steps",raw.split("→").map(t=>t.trim()).join("\n"));
    else add("body",raw);
    inline.push(...images);
  }
  if(!result.length||inline.length>150||result.length>220)throw Error("请选择 1–220 个内容块、最多 150 张图片的范围");
  return result;
}
