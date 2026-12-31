import {loadSource,analyzePage,pageInfo} from "./pdf.js";
import {projects,projectFor,makePackage} from "./projects.js";
import {esc} from "./design-data.js";
import {OPS} from "./vendor/pdf.mjs";

const imageOps=new Set([OPS.paintImageXObject,OPS.paintInlineImageXObject,OPS.paintImageXObjectRepeat]);
const render=async(info,width,side="full")=>{
  const canvas=document.createElement("canvas");
  const w=info.width/(side==="full"?1:2),scale=Math.min(width/w,width*1.6/info.height);
  canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(info.height*scale);
  const viewport=info.page.getViewport({scale,offsetX:side==="right"?-w*scale:0});
  await info.page.render({canvasContext:canvas.getContext("2d"),viewport}).promise;
  return canvas;
};
function colors(canvas){
  const bins=new Map(),data=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data;
  for(let i=0;i<data.length;i+=16){
    const rgb=[data[i],data[i+1],data[i+2]];
    if(Math.max(...rgb)-Math.min(...rgb)<33)continue;
    const key=rgb.map(x=>x>>5).join();
    const bin=bins.get(key)||[0,0,0,0];
    rgb.forEach((x,j)=>bin[j]+=x);bin[3]++;bins.set(key,bin);
  }
  return [...bins.values()].sort((a,b)=>b[3]-a[3]).slice(0,5).map(b=>"#"+b.slice(0,3).map(v=>Math.round(v/b[3]).toString(16).padStart(2,"0")).join(""));
}
async function inspect(source,n){
  const info=await pageInfo(source,n);
  const regions=await analyzePage(source,n);
  const canvas=await render(info,300);
  const {items,styles}=await info.page.getTextContent();
  const ops=await info.page.getOperatorList();
  const text=items.filter(t=>t.str?.trim()).map(t=>({text:t.str,font:t.fontName,
    size:Math.hypot(t.transform[2],t.transform[3]),transform:t.transform,width:t.width,height:t.height}));
  const record={page:n,width:info.width,height:info.height,spread:info.width>info.height*1.2,
    text,styles,images:ops.fnArray.filter(x=>imageOps.has(x)).length,
    swatches:colors(canvas),regions,fields:regions.reduce((sum,r)=>sum+r.fields.length,0)};
  const thumb=canvas.toDataURL("image/webp",.78);
  info.page.cleanup();source.pages.delete(n);
  return {record,thumb};
}
export function scanBook(dialog,download,project,apply){
  dialog("整本提取","仅在本机解析，支持 90 MB 以内的 PDF",
    '<div class="dialog-body scan-panel"><div class="scan-bar"><label class="button primary">选择 PDF<input hidden id="scan-file" type="file" accept=".pdf,application/pdf"></label>'+
    '<button class="button" id="scan-index" disabled>导出逐页索引</button><button class="button" id="scan-package" disabled>下载可复用工程</button>'+
    '<button class="button" id="scan-edit" disabled>保存到本机并编辑原版</button></div>'+
    '<p id="scan-status" role="status">逐页提取文字、字号、色彩和候选数据区。图片与转曲文字保留原貌，未做 OCR。识别结果请人工核对。</p>'+
    '<div class="scan-work"><div id="scan-list"></div><section id="scan-detail"></section></div></div>',{wide:true});
  const $=id=>document.getElementById(id);
  const input=$("scan-file"),list=$("scan-list"),detail=$("scan-detail"),status=$("scan-status");
  const buttons=["scan-index","scan-package","scan-edit"].map($);
  const enabled=flag=>buttons.forEach(b=>b.disabled=!flag);
  let source,book,closed=false,selected=1,revision=0;
  const pages=[];
  $("dialog").addEventListener("close",()=>{closed=true;revision++;source?.close();},{once:true});
  async function show(n){
    const record=pages[n-1],seq=++revision;
    if(!record||record.error)return;
    selected=n;
    list.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(+b.value===n)));
    detail.textContent="正在读取第 "+n+" 页…";
    try{
      const info=await pageInfo(source,n),canvas=await render(info,980);
      if(seq!==revision)return;
      detail.innerHTML='<div class="scan-bar"><b>第 '+n+' 页 · '+record.text.length+' 个文字片段 · '+record.images+' 次图片绘制 · '+record.fields+' 个候选字段</b>'+
        record.swatches.map(color=>'<i title="'+color+'" style="background:'+color+'"></i>').join("")+'</div><div class="scan-image"></div>'+
        (project?'<div class="scan-bar"><select id="scan-side" aria-label="封面取用区域"><option value="full">整页</option><option value="right">右半页</option><option value="left">左半页</option></select>'+
        '<button class="button small" id="scan-cover">用作原版封面</button>保留原图文字，静态置入</div>':'<p>从「报告项目」打开整本提取，可将整页或半页设为封面。</p>')+
        '<div class="scan-fields">'+record.regions.map(r=>'<details><summary>'+esc(r.title)+' · '+r.fields.length+' 个字段</summary>'+
          r.fields.map(f=>esc(f.label||f.metric||"")+" "+esc(f.original)).join("　")+'</details>').join("")+'</div>'+
        '<textarea readonly aria-label="当前页文字"></textarea>';
      detail.querySelector(".scan-image").append(canvas);
      detail.querySelector("textarea").value=record.text.map(t=>t.text).join("\n")||"未读到文字层，请对照原页。";
      if(project){
        if(record.spread)$("scan-side").value="right";
        $("scan-cover").onclick=async()=>{
          const side=$("scan-side").value;
          try{
            const image=await render(info,1230,side);
            for(const quality of [.9,.8,.68,.52,.36]){
              const coverImage=image.toDataURL("image/webp",quality);
              if(seq!==revision)return;
              if(coverImage.length<510000){apply({coverImage,facsimile:true});return;}
            }
            throw Error("封面超出本机保存容量，请选用较简单的页面。");
          }catch(e){status.textContent=e.message;}
        };
      }
    }catch(e){if(seq===revision)detail.textContent=e.message;}
  }
  list.onclick=e=>{const btn=e.target.closest("button");if(btn)void show(+btn.value);};
  input.onchange=async()=>{
    const file=input.files[0];if(!file)return;
    revision++;input.disabled=true;enabled(false);pages.length=0;selected=1;
    list.replaceChildren();detail.replaceChildren();status.textContent="正在读取 PDF…";
    try{
      await source?.close();
      source=await loadSource(file);
      if(closed){await source.close();return;}
      book=projectFor(file,file.name,source);
      let count=0,failed=0,empty=0;
      for(let n=1;n<=book.pages;n++){
        if(closed)return;
        status.textContent="正在提取 "+n+" / "+book.pages+" 页 · 已识别 "+count+" 个候选字段";
        const btn=document.createElement("button");btn.value=n;
        try{
          const {record,thumb}=await inspect(source,n);
          if(closed)return;
          pages.push(record);book.regions.push(...record.regions);book.scanned.push(n);
          count+=record.fields;if(!record.text.length)empty++;
          btn.innerHTML='<img src="'+thumb+'" alt=""><b>'+n+' / '+book.pages+'</b><small>'+(record.text.length?record.fields+" 字段":"无文字层")+'</small>';
          list.append(btn);
          if(book.scanned.length===1)await show(n);
        }catch(e){
          failed++;pages.push({page:n,error:String(e.message)});btn.disabled=true;
          btn.textContent="第 "+n+" 页未读出";list.append(btn);
        }
      }
      status.textContent="完成 "+book.scanned.length+" / "+book.pages+" 页 · "+failed+" 页失败 · "+empty+" 页无文字层 · "+book.regions.length+" 个数据区 · "+count+" 个候选字段，需核对";
      enabled(true);
    }catch(e){status.textContent=e.message;}
    finally{input.disabled=false;}
  };
  buttons[0].onclick=()=>download(JSON.stringify({name:book.filename,digest:book.digest,pages}),book.title+"-逐页索引.json","application/json");
  for(const button of buttons.slice(1))button.onclick=async()=>{
    input.disabled=true;enabled(false);
    try{
      book.page=selected;
      if(button===buttons[1])download(await makePackage(book),book.title+".esgstudio","application/zip");
      else{
        book.updated=new Date().toISOString();
        await projects.put({...book,id:crypto.randomUUID()});
        if(!closed)location.assign("./pdf-workspace.html");
      }
    }catch(e){status.textContent=e.message;}
    finally{input.disabled=false;enabled(true);}
  };
}
