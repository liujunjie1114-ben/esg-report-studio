"use strict";
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const types = [
  {id:"grid",name:"分组绩效概览",short:"分组概览",category:"kpi",tag:"多指标 · 4组",note:"按分类组织指标，数字与单位独立，长分组自动拆页。"},
  {id:"cards",name:"轻卡片式绩效",short:"轻卡片",category:"kpi",tag:"模块化 · 4组",note:"适合品牌色鲜明、需要分类边界的报告。"},
  {id:"list",name:"连续条目绩效",short:"连续条目",category:"kpi",tag:"高密度 · 列表",note:"适合指标较多或标签较长的披露场景。"},
  {id:"accent",name:"色块标题绩效",short:"色块标题",category:"kpi",tag:"品牌 · 强调",note:"用品牌实色建立分组层级，适用于简洁企业风。"},
  {id:"hero",name:"重点数字矩阵",short:"数字矩阵",category:"kpi",tag:"大数字 · 重点",note:"单个指标独立排列，适合年度核心数字展示。"},
  {id:"columns",name:"分栏绩效摘要",short:"分栏摘要",category:"kpi",tag:"纵向 · 摘要",note:"按分类纵向阅读，适合信息量均衡的版式。"},
  {id:"bar",name:"同口径对比柱图",short:"对比柱图",category:"chart",tag:"同单位 · 比较",note:"按分类及单位分组绘制，负数、非数值和混合口径须人工处理。"},
  {id:"trend",name:"年度趋势折线",short:"趋势折线",category:"chart",tag:"时间序列",note:"按录入顺序连接同分类、同单位的数据，确认时间顺序与口径。"},
  {id:"donut",name:"组成比例环图",short:"组成环图",category:"chart",tag:"同口径 · 构成",note:"仅在确认同一总体的非负构成项后绘制，数值保留原文。"},
  {id:"flow",name:"治理流程图",short:"治理流程",category:"other",tag:"步骤 · 关系",note:"按记录顺序生成流程，每个节点保留描述；需确认业务关系。"},
  {id:"table",name:"关键披露数据表",short:"披露表格",category:"other",tag:"披露 · 密集",note:"适合指标及单位逐行核对，并按页重复列头。"}
];
const categories = {kpi:"关键绩效",chart:"数据可视化",other:"逻辑图与表格"};
const palettes = [{name:"森林",hex:"#16765C",secondary:"#92B79D"},{name:"海洋",hex:"#246E91",secondary:"#9BC7D5"},{name:"赤红",hex:"#A22D43",secondary:"#D8A8AF"},{name:"暖金",hex:"#A47136",secondary:"#DDC49E"}];

function hexMix(a,b,weight=.15){const parts=x=>x.match(/\w\w/g).map(v=>parseInt(v,16));const A=parts(a),B=parts(b);return "#"+A.map((x,i)=>Math.round(x*(1-weight)+B[i]*weight).toString(16).padStart(2,"0")).join("")}
let ink="#23372E",muted="#687A70",paper="#FFFFFF";
function textWidth(t,size){return Array.from(String(t)).reduce((n,c)=>n+(/[\u0020-\u007E]/.test(c)?(/[ilI.,'|]/.test(c)?.30:.61):1),0)*size}
function wrap(t,width,size){const result=[];let line="";for(const ch of Array.from(String(t))){if(ch==="\n"){result.push(line);line="";continue;}if(line&&textWidth(line+ch,size)>width){result.push(line);line=ch;}else line+=ch;}if(line||!result.length)result.push(line);return result;}
function chunk(arr,n){const out=[];for(let i=0;i<arr.length;i+=n)out.push(arr.slice(i,i+n));return out;}
function groups(rows,key){const map=new Map();for(const row of rows){const k=key(row);if(!map.has(k))map.set(k,[]);map.get(k).push(row);}return [...map.entries()];}
function createPage(settings,number){return {width:settings.width,height:settings.height,number,shapes:[],warnings:[]};}
function rect(p,x,y,w,h,fill,stroke="none",sw=.2){p.shapes.push({kind:"rect",x,y,w,h,fill,stroke,sw});}
function line(p,x1,y1,x2,y2,color,sw=.3){p.shapes.push({kind:"line",x1,y1,x2,y2,color,sw});}
function circle(p,x,y,r,fill){p.shapes.push({kind:"circle",x,y,r,fill});}
function txt(p,x,y,w,h,value,size,color=ink,bold=false,role="body",source="",opts={}){
 const s=String(value??"");if(!s)return;
 let used=size, lines=wrap(s,w,used);const min=opts.min??Math.min(size,2.5);
 while((lines.length*used*1.25>h || (opts.single&&lines.length>1))&&used>min){used=Math.max(min,used-.25);lines=wrap(s,w,used);}
 if(lines.length*used*1.25>h || (opts.single&&lines.length>1))p.warnings.push("文字空间不足："+(source||s.slice(0,30)));
 p.shapes.push({kind:"text",x,y,w,h,text:s,lines,size:used,color,bold,role,source,align:opts.align||"left"});
}
function basePage(p,s,total){const m=s.margin,W=p.width,H=p.height,c=s.color;
 rect(p,0,0,W,H,paper);
 txt(p,m,m-4,W-2*m,6,s.company,3.2,muted,false,"header","企业名称");
 line(p,m,m+4,W-m,m+4,hexMix(c,paper,.65),.25);
 rect(p,m,m+10,2,14,c);
 txt(p,m+5,m+9,W-2*m-5,16,s.title,Math.min(9,W/37),c,true,"title","组件标题");
 line(p,m,H-m+1,W-m,H-m+1,hexMix(c,paper,.67),.25);
 if(s.showSource)txt(p,m,H-m+3,W-2*m-20,6,"数据来源："+(s.sourceName||"项目文稿"),2.6,muted,false,"source");
 txt(p,W-m-17,H-m+3,17,6,String(p.number+1).padStart(2,"0")+" / "+String(total).padStart(2,"0"),2.6,muted,false,"page","",{align:"right"});
}
function metric(p,r,x,y,w,h,mode,s){const c=s.color,pad=mode==="hero"?3:0;
 const numsize=(mode==="list"?Math.min(6.3,w/10):Math.min(mode==="hero"?12:10.7,w/9.8,h*.28))*(s.metricScale||1);
 if(mode==="list"){
  const labelW=w*.55;txt(p,x,y+1,labelW-2,h-2,r.displayLabel||r.label,3.4,muted,false,"label",r.source);
  txt(p,x+labelW,y,w-labelW,h*.49,r.value,numsize,c,true,"value",r.source);
  txt(p,x+labelW,y+h*.49,w-labelW,h*.43,[r.unit,s.showDelta&&r.delta?"同比 "+r.delta:""].filter(Boolean).join("  "),2.6,muted,false,"unit",r.source);
  line(p,x,y+h-1,x+w,y+h-1,hexMix(c,paper,.83),.18);return;
 }
 if(mode==="hero"){line(p,x,y,x+w,y,hexMix(c,paper,.6),.38);circle(p,x+4,y+5,1.2,c);}
 const dy=mode==="hero"?8:1, labelH=Math.min(h*.27,13), valH=Math.max(7,h*.38), valY=y+dy+labelH, unitY=valY+valH;
 txt(p,x+pad,y+dy,w-pad*2,labelH,r.displayLabel||r.label,Math.min(3.8,h/8.5),ink,false,"label",r.source);
 const valWidth=textWidth(r.value,numsize)+4,unitWidth=textWidth(r.unit,3.2)+2,inline=valWidth+unitWidth<=w-pad*2;
 txt(p,x+pad,valY,inline?valWidth:w-pad*2,valH,r.value,numsize,c,true,"value",r.source,{single:true,min:3});
 if(inline)txt(p,x+pad+valWidth,valY+Math.max(0,numsize-3.4),w-pad*2-valWidth,Math.max(5,valH-numsize+3.4),r.unit,3.2,muted,false,"unit",r.source);
 txt(p,x+pad,unitY,w-pad*2,Math.max(4,h-(unitY-y)-1),[inline?"":r.unit,s.showDelta&&r.delta?"同比 "+r.delta:""].filter(Boolean).join("  ·  "),3.1,muted,false,"unit",r.source);
}
function kpiPages(rows,s,type){
 const m=s.margin,W=s.width,H=s.height,availableW=W-2*m,top=m+33,availableH=H-2*m-39;
 const wide=availableW>=225, gcols=wide?2:1, grows=availableH>=105?2:1,gap=6;
 const gw=(availableW-(gcols-1)*gap)/gcols,gh=(availableH-(grows-1)*gap)/grows;
 const list=type==="list"||type==="columns", hero=type==="hero";
 const cellCols=list?1:(gw>=100?2:1);
 const wanted=s.density==="compact"?3:s.density==="airy"?1:2;
 const maxRows=Math.max(1,Math.floor((gh-14)/(list?17:29)));
 if(hero){
  const cols=wide?4:2,rr=Math.max(1,Math.min(s.density==="compact"?4:3,Math.floor(availableH/36))),capacity=cols*rr;
  const blocks=chunk(rows,capacity);if(!blocks.length)blocks.push([]);
  return blocks.map((items,i)=>{const p=createPage(s,i);basePage(p,s,blocks.length);const cw=(availableW-(cols-1)*gap)/cols,ch=(availableH-(rr-1)*gap)/rr;
   items.forEach((r,j)=>{const x=m+(j%cols)*(cw+gap),y=top+Math.floor(j/cols)*(ch+gap);metric(p,{...r,label:r.group+" · "+r.label},x,y,cw,ch,"hero",s)});return p;});
 }
 const parts=groups(rows,r=>r.group||"待分类").flatMap(([name,items])=>{
  // Let a dense section use available space before consuming an entire new section slot.
  const desired=s.density==="airy"?wanted:Math.max(wanted,Math.ceil(items.length/cellCols));
  const groupRows=Math.max(1,Math.min(maxRows,desired));
  return chunk(items,cellCols*groupRows).map((arr,i)=>({name:name+(i?"（续 "+(i+1)+"）":""),items:arr,rows:Math.max(1,Math.min(groupRows,Math.max(wanted,Math.ceil(arr.length/cellCols))))}));
 });
 const blocks=chunk(parts,gcols*grows);if(!blocks.length)blocks.push([]);
 return blocks.map((sections,i)=>{const p=createPage(s,i);basePage(p,s,blocks.length);sections.forEach((g,j)=>{
  const x=m+(j%gcols)*(gw+gap),y=top+Math.floor(j/gcols)*(gh+gap),c=s.color,light=hexMix(c,paper,.93),pad=type==="cards"||type==="accent"?5:1;
  if(type==="cards")rect(p,x,y,gw,gh,light,hexMix(c,paper,.62),.3);
  if(type==="accent"){rect(p,x,y,gw,10,c);txt(p,x+4,y+1,gw-8,8,g.name,4,paper,true,"group");}
  else{if(type==="columns")rect(p,x,y,3,gh,hexMix(c,paper,.55));if(type==="cards")rect(p,x,y,gw,1.2,c);else line(p,x,y+8,x+gw,y+8,hexMix(c,paper,.53),.45);txt(p,x+pad+(type==="columns"?4:0),y+1,gw-pad*2-4,7,g.name,4.3,c,true,"group");}
  const xx=x+pad+(type==="columns"?4:0), yy=y+13,cgap=6,cw=(gw-(xx-x)-pad-(cellCols-1)*cgap)/cellCols,ch=(gh-15)/g.rows;
  g.items.forEach((r,k)=>{const cx=xx+(k%cellCols)*(cw+cgap),cy=yy+Math.floor(k/cellCols)*ch;if(!list&&k>=cellCols&&type==="grid")line(p,cx,cy-1,cx+cw,cy-1,hexMix(c,paper,.87),.2);metric(p,r,cx,cy,cw,ch,list?"list":"grid",s);});
 });return p;});
}
function numeric(value){const t=String(value).trim().replaceAll("，",",").replace("−","-");if(!/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(t))return NaN;return Number(t.replaceAll(",",""));}
function chartPages(rows,s,type){
 const {margin:m,width:W,height:H,color:c}=s,top=m+35,aw=W-2*m,ah=H-2*m-42,cols=aw>=225?2:1;
 const all=groups(rows,r=>(r.group||"待分类")+" · "+r.label+"｜"+(r.unit||"单位未填")+"｜"+(r.scope||"口径待确认")).flatMap(([name,items])=>{
  const sorted=type==="trend"&&items.every(r=>/^20\d{2}$/.test(r.period))?[...items].sort((a,b)=>a.period.localeCompare(b.period)):items;
  return chunk(sorted,6).map((a,i)=>({name:name+(i?"（续）":""),items:a}));
 });
 const blocks=chunk(all,cols);if(!blocks.length)blocks.push([]);
 return blocks.map((items,i)=>{const p=createPage(s,i);basePage(p,s,blocks.length);const gap=12,w=(aw-(cols-1)*gap)/cols;
 items.forEach((g,j)=>{const x=m+j*(w+gap),y=top;txt(p,x,y,w,10,g.name,4.5,c,true,"group");
  const vals=g.items.map(r=>numeric(r.value));const invalid=g.items.filter((r,k)=>!Number.isFinite(vals[k])||!r.unit);
  if(invalid.length){txt(p,x,y+16,w,25,"存在非数值或缺少单位的记录，请核对后再绘制。",4,muted);p.warnings.push("图表数据不满足规则："+g.name);return;}
  if(g.items.some(r=>!r.scope))p.warnings.push("图表统计口径待确认："+g.name);
  if(type==="trend"&&!g.items.every(r=>/^20\d{2}$/.test(r.period)))p.warnings.push("非年度标签的折线顺序需人工确认："+g.name);
  const rawMax=Math.max(0,...vals),min=Math.min(0,...vals),max=rawMax===min?rawMax+1:rawMax,range=max-min,gx=x+17,gy=y+15,gh=ah-36,gw=w-22,step=gw/g.items.length;
  const zero=gy+gh-(0-min)/range*gh;
  for(let k=0;k<=4;k++){const horizontal=gy+gh-gh*k/4,value=min+range*k/4;line(p,gx,horizontal,gx+gw,horizontal,hexMix(c,paper,.86),.23);txt(p,x,horizontal-2,15,5,Number(value.toPrecision(3)).toString(),2.6,muted,false,"axis");}
  line(p,gx,zero,gx+gw,zero,muted,.35);
  let last=null;
  g.items.forEach((r,k)=>{const xx=gx+step*(k+.5), yy=gy+gh-(vals[k]-min)/range*gh;
   if(type==="bar"){rect(p,xx-step*.27,Math.min(yy,zero),step*.54,Math.max(.15,Math.abs(zero-yy)),k===g.items.length-1?c:s.secondary||hexMix(c,paper,.45));}
   else{if(last)line(p,last[0],last[1],xx,yy,c,.85);circle(p,xx,yy,1.5,c);last=[xx,yy];}
   txt(p,xx-step*.48,Math.max(gy-1,yy-8),step*.96,7,r.value,Math.min(3.8,step/5),c,true,"value",r.source,{align:"center",single:true});
   txt(p,xx-step*.49,gy+gh+3,step*.98,15,r.period||r.label,3.1,muted,false,"label",r.source,{align:"center"});
  });
 });return p;});
}
function donutPages(rows,s){
 const p=createPage(s,0);basePage(p,s,1);const m=s.margin,top=m+35,aw=s.width-2*m,ah=s.height-2*m-45;
 const units=new Set(rows.map(r=>r.unit)),periods=new Set(rows.map(r=>r.period)),scopes=new Set(rows.map(r=>r.scope)),groupsSet=new Set(rows.map(r=>r.group)),labels=new Set(rows.map(r=>r.label));
 const values=rows.map(r=>numeric(r.value)),total=values.reduce((a,b)=>a+b,0);
 const valid=s.compositionConfirmed&&rows.length>=2&&rows.length<=10&&units.size===1&&rows[0].unit&&periods.size===1&&scopes.size===1&&rows[0].scope&&groupsSet.size===1&&labels.size===rows.length&&values.every(v=>Number.isFinite(v)&&v>=0)&&total>0;
 if(!valid){txt(p,m,top,aw,36,"请选择同分类、同单位、同报告期、同口径的 2–10 项非负组成数据，并确认这些数据属于同一总体。",5,muted);p.warnings.push("环图构成关系或数据条件尚未确认");return [p];}
 const cx=m+aw*.29,cy=top+ah*.49,r=Math.min(aw*.24,ah*.43),inner=r*.6;let angle=-Math.PI/2;
 const colors=[s.color,s.secondary||"#92B79D",hexMix(s.color,"#FFFFFF",.45),hexMix(s.secondary||s.color,"#253A32",.3),"#B9A072","#6E8AA7","#A88C9D","#728858","#D0A68A","#8E9C94"];
 values.forEach((v,i)=>{const stop=angle+v/total*Math.PI*2,points=[],steps=Math.max(2,Math.ceil((stop-angle)*20));for(let j=0;j<=steps;j++){const a=angle+(stop-angle)*j/steps;points.push([cx+r*Math.cos(a),cy+r*Math.sin(a)]);}for(let j=steps;j>=0;j--){const a=angle+(stop-angle)*j/steps;points.push([cx+inner*Math.cos(a),cy+inner*Math.sin(a)]);}if(v>0)p.shapes.push({kind:"polygon",points,fill:colors[i]});
  const lx=m+aw*.60,ly=top+ah*.12+i*(ah*.8/rows.length),lw=aw*.40;rect(p,lx,ly+1,4,4,colors[i]);txt(p,lx+7,ly,lw-8,7,rows[i].label,4,ink,false,"label",rows[i].source);txt(p,lx+7,ly+7,lw-8,7,rows[i].value+" "+rows[i].unit+" · "+(v/total*100).toFixed(1)+"%",3.5,s.color,true,"value",rows[i].source);angle=stop;
 });
 txt(p,cx-inner,cy-7,inner*2,6,"构成比例",3.7,muted,false,"label","",{align:"center"});txt(p,cx-inner,cy,inner*2,14,"100%",7.5,s.color,true,"value","",{align:"center"});return [p];
}
function flowPages(rows,s){
 const m=s.margin,W=s.width,H=s.height,aw=W-2*m,ah=H-2*m-42,cols=aw>=225?3:2,rr=Math.max(1,Math.min(2,Math.floor(ah/44))),cap=cols*rr,blocks=chunk(rows,cap);if(!blocks.length)blocks.push([]);
 return blocks.map((items,i)=>{const p=createPage(s,i);basePage(p,s,blocks.length);const gap=9,w=(aw-gap*(cols-1))/cols,h=(ah-gap*(rr-1))/rr,c=s.color;
 items.forEach((r,j)=>{const col=j%cols,row=Math.floor(j/cols),x=m+col*(w+gap),y=m+35+row*(h+gap);
 rect(p,x,y,w,h,hexMix(c,paper,.93),hexMix(c,paper,.65),.23);rect(p,x,y,w,2,c);
 txt(p,x+5,y+5,w-10,10,String(i*cap+j+1).padStart(2,"0"),6,c,true,"step",r.source);
 txt(p,x+5,y+17,w-10,Math.min(17,h-22),r.label,5.3,c,true,"label",r.source);
 if(h>44)txt(p,x+5,y+36,w-10,h-39,[r.description,r.delta,r.value,r.unit].filter(Boolean).join(" "),3.7,muted,false,"description",r.source);
 else if(r.description||r.delta||r.value||r.unit)p.warnings.push("流程描述空间不足："+r.source);
 if(j<items.length-1&&col<cols-1){line(p,x+w+1,y+h/2,x+w+gap-1,y+h/2,c,.5);line(p,x+w+gap-3,y+h/2-1.4,x+w+gap-1,y+h/2,c,.5);line(p,x+w+gap-3,y+h/2+1.4,x+w+gap-1,y+h/2,c,.5);}
 });return p;});
}
function tablePages(rows,s){
 const m=s.margin,W=s.width,H=s.height,aw=W-2*m,top=m+34,ah=H-2*m-42,rowH=s.density==="compact"?10:s.density==="airy"?19:14, blocks=chunk(rows,Math.max(1,Math.floor((ah-11)/rowH)));if(!blocks.length)blocks.push([]);
 return blocks.map((items,i)=>{const p=createPage(s,i);basePage(p,s,blocks.length);const c=s.color,labels=["分类","指标","数值","单位","报告期","范围","同比"],ratios=s.showDelta?[.13,.24,.15,.12,.10,.15,.11]:[.15,.25,.16,.14,.12,.18];let x=m;
 rect(p,m,top,aw,11,c);ratios.forEach((r,k)=>{txt(p,x+2,top+2,aw*r-4,7,labels[k],3.5,paper,true,"column");x+=aw*r;});
 items.forEach((r,j)=>{const y=top+11+j*rowH;rect(p,m,y,aw,rowH,j%2?paper:hexMix(c,paper,.95));line(p,m,y+rowH,m+aw,y+rowH,hexMix(c,paper,.8),.2);let xx=m;const v=[r.group,r.label,r.value,r.unit,r.period,r.scope,r.delta];ratios.forEach((ratio,k)=>{txt(p,xx+2,y+2,aw*ratio-4,rowH-4,v[k],3.4,k===2?c:ink,k===2,k===2?"value":"body",r.source);xx+=aw*ratio;});});
 return p;});
}
function buildPages(rows,s,type){ink=s.ink||"#23372E";muted=s.muted||"#687A70";paper=s.paper||"#FFFFFF";if(type==="bar"||type==="trend")return chartPages(rows,s,type);if(type==="donut")return donutPages(rows,s);if(type==="flow")return flowPages(rows,s);if(type==="table")return tablePages(rows,s);return kpiPages(rows,s,type);}
function svgPage(p,s,withGuides=false){
 const out=['<svg xmlns="http://www.w3.org/2000/svg" width="'+p.width+'mm" height="'+p.height+'mm" viewBox="0 0 '+p.width+' '+p.height+'" role="img" aria-label="'+esc(s.title)+'" font-family="'+esc(s.font)+', Microsoft YaHei, sans-serif">'];
 p.shapes.forEach(a=>{if(a.kind==="rect")out.push('<rect x="'+a.x+'" y="'+a.y+'" width="'+a.w+'" height="'+a.h+'" fill="'+a.fill+'" stroke="'+a.stroke+'" stroke-width="'+a.sw+'"/>');
 else if(a.kind==="line")out.push('<line x1="'+a.x1+'" y1="'+a.y1+'" x2="'+a.x2+'" y2="'+a.y2+'" stroke="'+a.color+'" stroke-width="'+a.sw+'"/>');
 else if(a.kind==="circle")out.push('<circle cx="'+a.x+'" cy="'+a.y+'" r="'+a.r+'" fill="'+a.fill+'"/>');
 else if(a.kind==="polygon")out.push('<polygon points="'+a.points.map(p=>p.join(",")).join(" ")+'" fill="'+a.fill+'"/>');
 else{const x=a.align==="center"?a.x+a.w/2:a.align==="right"?a.x+a.w:a.x,anchor=a.align==="center"?"middle":a.align==="right"?"end":"start";out.push('<text font-size="'+a.size+'" font-weight="'+(a.bold?700:400)+'" fill="'+a.color+'" text-anchor="'+anchor+'" data-source="'+esc(a.source)+'">');a.lines.forEach((l,i)=>out.push('<tspan x="'+x+'" y="'+(a.y+a.size*(1+i*1.25))+'">'+esc(l)+'</tspan>'));out.push('</text>');}
 });
 if(withGuides){const m=s.margin;out.push('<rect x="'+m+'" y="'+m+'" width="'+(p.width-2*m)+'" height="'+(p.height-2*m)+'" fill="none" stroke="#4c9fa5" stroke-width=".28" stroke-dasharray="2 2"/><line x1="'+p.width/2+'" y1="0" x2="'+p.width/2+'" y2="'+p.height+'" stroke="#4c9fa5" stroke-width=".2" stroke-dasharray="2 2"/>');}
 return out.join("")+"</svg>";
}
function miniSVG(type){
 const color="#297A60",pale="#DCEBE1",light="#F2F7F2",gray="#A4B5A9";
 let shapes='<rect width="108" height="72" fill="#FBFCFA"/><rect x="9" y="7" width="2" height="7" fill="'+color+'"/><rect x="14" y="8" width="32" height="4" rx="1" fill="'+color+'"/><path d="M9 16H99" stroke="#D8E2D9" stroke-width=".7"/>';
 if(type==="bar"||type==="trend"){shapes+='<path d="M12 23V59H97M12 46H97M12 34H97" stroke="#D5E1D6" fill="none" stroke-width=".7"/>';if(type==="bar")for(let i=0;i<4;i++)shapes+='<rect x="'+(20+i*20)+'" y="'+(49-i*8)+'" width="11" height="'+(10+i*8)+'" fill="'+(i===3?color:"#A8CBB6")+'"/>';else shapes+='<path d="M20 49L43 39 65 43 88 24" stroke="'+color+'" stroke-width="2" fill="none"/><circle cx="20" cy="49" r="2" fill="'+color+'"/><circle cx="43" cy="39" r="2" fill="'+color+'"/><circle cx="65" cy="43" r="2" fill="'+color+'"/><circle cx="88" cy="24" r="2" fill="'+color+'"/>';}
 else if(type==="donut"){shapes+='<circle cx="33" cy="42" r="15" stroke="#DCEBE1" stroke-width="9" fill="none"/><circle cx="33" cy="42" r="15" stroke="'+color+'" stroke-width="9" fill="none" stroke-dasharray="50 95" transform="rotate(-90 33 42)"/><path d="M58 32h33m-33 10h26m-26 10h30" stroke="'+gray+'" stroke-width="2"/>';}
 else if(type==="flow"){for(let i=0;i<3;i++){shapes+='<rect x="'+(9+i*32)+'" y="25" width="26" height="27" rx="2" fill="'+pale+'" stroke="#A5C4AE" stroke-width=".5"/><rect x="'+(12+i*32)+'" y="29" width="7" height="5" fill="'+color+'"/><path d="M'+(12+i*32)+' 39h19m-19 4h14" stroke="'+gray+'" stroke-width="1"/>';if(i<2)shapes+='<path d="M'+(35+i*32)+' 38h6l-2 -2m2 2l-2 2" stroke="'+color+'" fill="none"/>';}}
 else if(type==="table"){shapes+='<rect x="9" y="23" width="90" height="7" fill="'+color+'"/>';for(let i=0;i<5;i++){shapes+='<rect x="9" y="'+(30+i*6)+'" width="90" height="6" fill="'+(i%2?"#FFFFFF":light)+'"/><path d="M9 '+(36+i*6)+'H99M38 '+(30+i*6)+'v6M76 '+(30+i*6)+'v6" stroke="#CBD9CF" stroke-width=".5"/>';}}
 else if(type==="hero"){for(let i=0;i<8;i++){const x=9+(i%4)*23,y=23+Math.floor(i/4)*20;shapes+='<path d="M'+x+' '+y+'h19" stroke="'+gray+'"/><rect x="'+x+'" y="'+(y+4)+'" width="9" height="2" fill="'+gray+'"/><rect x="'+x+'" y="'+(y+8)+'" width="'+(13+i%3*2)+'" height="5" fill="'+color+'"/>';}}
 else{for(let i=0;i<4;i++){const x=9+(i%2)*47,y=21+Math.floor(i/2)*21;if(type==="cards")shapes+='<rect x="'+x+'" y="'+y+'" width="43" height="18" rx="1" fill="'+light+'" stroke="'+pale+'"/>';if(type==="accent")shapes+='<rect x="'+x+'" y="'+y+'" width="43" height="4" fill="'+color+'"/>';else shapes+='<path d="M'+x+' '+(y+3)+'h43" stroke="'+color+'" stroke-width=".6"/><rect x="'+x+'" y="'+y+'" width="12" height="2" fill="'+color+'"/>';if(type==="columns"||type==="list"){for(let k=0;k<2;k++)shapes+='<rect x="'+(x+2)+'" y="'+(y+6+k*6)+'" width="23" height="1.7" fill="'+gray+'"/><rect x="'+(x+29)+'" y="'+(y+5+k*6)+'" width="11" height="3" fill="'+color+'"/>';}else for(let k=0;k<2;k++)shapes+='<rect x="'+(x+2+k*21)+'" y="'+(y+6)+'" width="11" height="2" fill="'+gray+'"/><rect x="'+(x+2+k*21)+'" y="'+(y+10)+'" width="16" height="5" fill="'+color+'"/>';}}
 return '<svg viewBox="0 0 108 72" aria-hidden="true">'+shapes+'</svg>';
}

function jsxExport(pages,s,projectName){
 const payload=JSON.stringify({settings:s,pages,projectName}).replace(/\u2028/g,"\\u2028").replace(/\u2029/g,"\\u2029");
 return "\uFEFF#target indesign\n// ESG Studio V2 - editable text / vector prototype. Review in InDesign before production.\nvar spec="+payload+";\n"+String.raw`
(function(){
 var doc=app.documents.add();
 var prefs=doc.documentPreferences;
 prefs.facingPages=false;prefs.pageWidth=spec.settings.width+"mm";prefs.pageHeight=spec.settings.height+"mm";
 prefs.documentBleedTopOffset=spec.settings.bleed+"mm";prefs.documentBleedBottomOffset=spec.settings.bleed+"mm";
 prefs.documentBleedInsideOrLeftOffset=spec.settings.bleed+"mm";prefs.documentBleedOutsideOrRightOffset=spec.settings.bleed+"mm";
 doc.viewPreferences.horizontalMeasurementUnits=MeasurementUnits.MILLIMETERS;
 doc.viewPreferences.verticalMeasurementUnits=MeasurementUnits.MILLIMETERS;
 doc.viewPreferences.rulerOrigin=RulerOrigin.PAGE_ORIGIN;
 var colors={}, styles={}, errors=[], font=null;
 try{font=app.fonts.itemByName(spec.settings.font);if(!font.isValid)font=null;}catch(e){}
 function mm(n){return n+"mm";}
 function rgb(hex){if(hex==="none")return doc.swatches.itemByName("None");if(colors[hex])return colors[hex];var name="ESG "+hex;
   var c=doc.colors.add({name:name,model:ColorModel.PROCESS,space:ColorSpace.RGB,colorValue:[parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)]});colors[hex]=c;return c;}
 function bounds(x,y,w,h){return [mm(y),mm(x),mm(y+h),mm(x+w)];}
 function style(a){var key=a.role+"_"+a.size.toFixed(2)+"_"+a.color+"_"+a.bold+"_"+a.align;if(styles[key])return styles[key];
   var ps=doc.paragraphStyles.add({name:"ESG "+key,pointSize:a.size*72/25.4,leading:a.size*1.25*72/25.4,fillColor:rgb(a.color)});
   if(font){try{ps.appliedFont=font;if(a.bold)ps.fontStyle="Bold";}catch(e){}}
   if(a.align==="center")ps.justification=Justification.CENTER_ALIGN;else if(a.align==="right")ps.justification=Justification.RIGHT_ALIGN;
   styles[key]=ps;return ps;}
 for(var p=0;p<spec.pages.length;p++){
  var pg=p===0?doc.pages[0]:doc.pages.add();pg.marginPreferences.top=mm(spec.settings.margin);pg.marginPreferences.bottom=mm(spec.settings.margin);pg.marginPreferences.left=mm(spec.settings.margin);pg.marginPreferences.right=mm(spec.settings.margin);
  var layer=spec.pages[p].shapes;
  for(var i=0;i<layer.length;i++){
   var a=layer[i];
   try{
    if(a.kind==="rect"){var r=pg.rectangles.add();r.geometricBounds=bounds(a.x,a.y,a.w,a.h);r.fillColor=rgb(a.fill);r.strokeColor=rgb(a.stroke);r.strokeWeight=a.sw*72/25.4;}
    else if(a.kind==="circle"){var o=pg.ovals.add();o.geometricBounds=bounds(a.x-a.r,a.y-a.r,a.r*2,a.r*2);o.strokeWeight=0;o.fillColor=rgb(a.fill);}
    else if(a.kind==="polygon"){var poly=pg.polygons.add();poly.paths[0].entirePath=a.points;poly.strokeWeight=0;poly.fillColor=rgb(a.fill);}
    else if(a.kind==="line"){var ln=pg.graphicLines.add();ln.paths[0].entirePath=[[a.x1,a.y1],[a.x2,a.y2]];ln.strokeColor=rgb(a.color);ln.strokeWeight=a.sw*72/25.4;}
    else if(a.kind==="text"){var tf=pg.textFrames.add();tf.geometricBounds=bounds(a.x,a.y,a.w,a.h);tf.textFramePreferences.insetSpacing=[0,0,0,0];tf.contents=a.text;tf.parentStory.paragraphs.everyItem().appliedParagraphStyle=style(a);tf.insertLabel("esg.source",a.source||"");tf.insertLabel("esg.role",a.role);if(tf.overflows)errors.push("Page "+(p+1)+": overset "+a.text);}
   }catch(e){errors.push("Page "+(p+1)+" item "+i+": "+e.message);}
  }
 }
 alert("ESG Studio: created "+doc.pages.length+" page(s). Review fonts, text accuracy, overset, color, links and print preset. "+(font?"":"Font family unavailable or could not be resolved. ")+(errors.length?errors.length+" issue(s):\n"+errors.slice(0,15).join("\n"):"No script-reported issues."));
})();
`;
}
