import {esc as e,fonts,photo} from "./design-data.js";
import {kinds} from "./folio-source.js";

export const styles={
 rose:["绛红 · 三栏","#ba3d7e","浅粉通栏页眉，折角案例框，六边形图标"],
 jade:["青绿 · 线框","#22816d","胶囊标题，细线案例框，弧线底纹"],
 gold:["暖金 · 侧栏","#a57b28","斜切分段导航，左数右文，实景衬底"],
 orange:["橙色 · 纵列","#c65a2b","右侧页眉，斜标渐变条，圆章纵向排列"],
 power:["草绿 · 分区","#508e37","章节编号，实色表头，侧签与双栏图文"]
};
export const bounds={size:[8,13],leading:[12,25],tracking:[-30,120],gap:[2,12],top:[20,42],bottom:[12,34],inner:[15,36],outer:[12,35],gutter:[2,12],h1:[16,32],h2:[12,23],big:[16,34]};
export const defaults={style:"rose",color:styles.rose[1],size:9,leading:16,tracking:0,gap:6,top:30,bottom:20,inner:25,outer:20,gutter:5,h1:24,h2:18,big:24,face:"han",icon:"line",flow:"row",columns:"one",table:"auto",ink:"#4c4948"};
export const families={...fonts,han:'"Source Han Sans CN","思源黑体 CN","Microsoft YaHei","PingFang SC",sans-serif',mi:'MiSans,"Microsoft YaHei",sans-serif'};
export function scheme(data){
  const r={...defaults};
  if(!data||!Object.hasOwn(styles,data.style))throw Error("不支持的版式");
  for(const [k,[min,max]]of Object.entries(bounds)){
    if(!Number.isFinite(data[k])||data[k]<min||data[k]>max)throw Error("请检查版式参数 "+k);
    r[k]=data[k];
  }
  for(const [k,list]of Object.entries({face:Object.keys(families),icon:["line","solid"],flow:["row","grid","list"],columns:["one","two"],table:["auto","stripe","rules","solid"]})){
    if(!list.includes(data[k]))throw Error("未知参数 "+k);
    r[k]=data[k];
  }
  for(const k of ["color","ink"]){
    if(!/^#[0-9a-f]{6}$/i.test(data[k]))throw Error("色值无效");
    r[k]=data[k];
  }
  r.style=data.style;
  return r;
}
export function signature(blocks){
  const n=blocks.length||1;
  return [...Object.keys(kinds).map(k=>blocks.filter(b=>b.kind===k).length/n),blocks.filter(b=>b.images.length).length/n,
    Math.min(1,blocks.reduce((s,b)=>s+b.text.length,0)/n/250)];
}
// Nearest approved example by normalized document structure. Never persist text in the style bank.
export function nearest(blocks,bank){
  const v=signature(blocks);
  return bank.map(item=>({...item,distance:Math.sqrt(item.features.reduce((s,x,i)=>s+(x-v[i])**2,0))})).sort((a,b)=>a.distance-b.distance)[0];
}
const iconPaths=[
 "M3 4h18v13H3z M7 21h10 M12 17v4 M7 13l4-5 3 3 4-4",
 "M4 20l12-12 M6 17C1 4 14 7 20 3c1 14-5 18-14 14Z",
 "M12 3l8 3v6q-1 6-8 9-7-3-8-9V6z M8 12l3 3 5-6",
 "M3 19V7l6-3 6 3 6-3v13l-6 3-6-3z M9 4v13 M15 7v13",
 "M4 5h16v16H4z M9 5V3h6v2 M8 10h8 M8 14h8 M8 18h5"
];
function icon(i){
  return '<i class="fp-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+iconPaths[i%5]+'" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.6"/></svg></i>';
}
const tx=text=>e(text).replaceAll("\n","<br>");
const cap=t=>t?'<div class="fp-caption">'+tx(t)+'</div>':"";
function gallery(images,captions=[]){
  if(!images.length)return "";
  return '<div class="fp-images" style="--n:'+Math.min(3,images.length)+'">'+images.map((image,i)=>
    '<figure><img alt="" src="'+e(image==="sample"?photo:image)+'">'+cap(captions[i])+'</figure>').join("")+'</div>'+cap(captions.slice(images.length).join("\n"));
}
function render(b,s){
  let {kind,text,title,images}=b;
  const rows=text.split("\n"),prefix=title?'<strong class="fp-desc">'+tx(title)+'</strong>':"";
  let pictures=gallery(images),body="";
  if(kind==="case"){
    const last=images.length===1&&rows.length>1&&rows.at(-1).length<155;
    body='<div class="fp-case"><div class="fp-label">'+icon(4)+'<b>案例</b><strong>'+tx(title)+'</strong></div>'+
      '<div class="fp-case-body">'+tx(last?rows.slice(0,-1).join("\n"):text)+
      (last?'<div class="fp-side"><div>'+tx(rows.at(-1))+'</div>'+pictures+'</div>':pictures)+'</div></div>';
    pictures="";
  }else if(kind==="cards"||kind==="steps"){
    const grid=kind==="cards"?(s.style==="orange"?"list":rows.length===4?"grid":"row"):s.flow;
    body=prefix+'<div class="fp-items fp-'+grid+'" style="--n:'+Math.min(rows.length,kind==="steps"?5:3)+'">'+rows.map((line,i)=>{
      const m=line.match(/^([^：:]{1,24})([:：])(.+)$/);
      return '<div class="fp-item">'+icon(i)+'<div><strong>'+(kind==="steps"&&!/^\s*\d+[、）).]/.test(line)?'<small>'+String(i+1).padStart(2,"0")+'</small> ':"")+
        tx(m?m[1]:line.length<=18?line:"")+'</strong>'+(m?'<p>'+tx(m[3])+'</p>':line.length>18?'<p>'+tx(line)+'</p>':"")+'</div></div>';
    }).join("")+'</div>';
  }else if(kind==="bars"){
    const values=rows.map(row=>Number(row.split("|")[1]?.replace(/[,，%％]/g,"")));
    const max=Math.max(...values.filter(Number.isFinite),0);
    body=prefix+rows.map((row,i)=>{
      const [label,...parts]=row.split("|");
      const length=max&&Number.isFinite(values[i])?Math.max(0,values[i]/max*100):0;
      return '<div class="fp-bar"><span>'+e(label)+'</span><div><i style="width:'+length+'%"></i></div><b>'+e(parts.join(" "))+'</b></div>';
    }).join("");
  }else if(kind==="metrics"){
    body=prefix+'<div class="fp-values">'+rows.map((row,i)=>{
      const [label,value,...unit]=row.split("|");
      return '<div>'+icon(i)+'<span>'+e(label)+'</span><b>'+e(value)+'</b> '+e(unit.join("|"))+'</div>';
    }).join("")+'</div>';
  }else if(kind==="photos"){
    body=prefix+(images.length?gallery(images,rows):tx(text));pictures="";
  }else if(kind==="table"){
    const style=s.table==="auto"?({rose:"stripe",power:"solid",orange:"solid",jade:"rules",gold:"stripe"})[s.style]:s.table;
    body=prefix+'<table class="fp-'+style+'">'+rows.map((row,i)=>'<tr>'+row.split("|").map(c=>i?'<td>'+e(c)+'</td>':'<th>'+e(c)+'</th>').join("")+'</tr>').join("")+'</table>';
  }else if(kind==="title"||kind==="sub")body=prefix+'<div class="fp-heading">'+tx(text)+'</div>';
  else body=prefix+'<div class="fp-prose">'+tx(text)+'</div>';
  return '<section class="fp-b fp-'+(kind==="case"?"story":kind)+'" data-block="'+b.id+'">'+body+pictures+'</section>';
}
function page(d,s,n){
  const el=document.createElement("article");
  el.className="fp-page fp-"+s.style+" fp-"+s.icon+" fp-"+s.columns+(n%2?" fp-right":"");
  const vars={c:s.color,ink:s.ink,font:families[s.face],tracking:s.tracking/1000+"em"};
  for(const k of ["top","bottom","inner","outer","gap","gutter"])vars[k]=s[k]+"mm";
  for(const k of ["size","leading","h1","h2","big"])vars[k]=s[k]+"pt";
  for(const [k,val]of Object.entries(vars))el.style.setProperty("--"+k,val);
  let label=e(n%2?d.chapter:d.report);
  if(s.style==="gold")label='<em>'+e(d.report)+'</em><em>'+e(d.chapter)+'</em>';
  if(s.style==="jade"||s.style==="orange")label=e(d.chapter);
  el.innerHTML='<header><b>'+n+'</b><span>'+label+'</span></header><div class="fp-live"></div><footer>'+n+'</footer>';
  return el;
}

function units(d,s){
  return d.blocks.flatMap((b,id)=>{
    const item={...b,id};
    if(b.kind==="body"&&b.text.length>370){
      const parts=[];let rest=b.text;
      while(rest.length>370){
        let cut=Math.max(...["。","；","！","？","，"," ","."].map(t=>rest.lastIndexOf(t,350)))+1;
        if(cut<160)cut=Array.from(rest).slice(0,320).join("").length;
        parts.push(rest.slice(0,cut));rest=rest.slice(cut);
      }
      return [...parts,rest].map((text,i)=>({...item,break:!i&&b.break,text,title:i?"":b.title,images:i===parts.length?b.images:[]}));
    }
    if(b.kind==="table"){
      const [head,...lines]=b.text.split("\n"),result=[];
      let buf=[],cost=0;
      for(const row of lines){
        const cells=row.split("|");
        const value=1+Math.max(...cells.map(c=>Math.floor(c.length*cells.length*s.size/420)));
        if(buf.length&&cost+value>16){result.push(buf);buf=[];cost=0;}
        buf.push(row);cost+=value;
      }
      if(result.length)return [...result,buf].map((rows,i)=>({...item,text:[head,...rows].join("\n"),title:b.title+(i?"（续）":""),break:!i&&b.break,images:i?[]:b.images}));
    }
    return [item];
  });
}
// Measure in the browser at print size. Minimize short pages and orphaned headings under fixed geometry.
export function paginate(host,d,s){
  host.replaceChildren();
  const measure=page(d,s,d.start);
  host.append(measure);
  const live=measure.querySelector(".fp-live");
  if(getComputedStyle(live).display!=="flex"||live.clientHeight<1||getComputedStyle(host).position!=="fixed"){
    host.replaceChildren();
    throw Error("排版样式未生效，请重新打开工作台后再试。");
  }
  const items=units(d,s),html=items.map(b=>render(b,s));
  for(let a=0;a<items.length-1;a++){
    const b=items[a],c=items[a+1];
    if(c.break||b.images.length)continue;
    let pair="",take=1;
    if(s.style==="gold"&&b.kind==="metrics"){
      if(c.kind==="sub"&&items[a+2]?.kind==="body"&&!items[a+2].break)take=2;
      else if(!["body","steps","table","cards"].includes(c.kind))continue;
      pair="fp-pair";
    }else if(b.kind==="body"&&c.kind==="photos"&&c.images.length===1&&b.text.length>=80&&b.text.length<=310&&s.columns==="one"){
      pair="fp-pair fp-photo-pair";
    }else continue;
    html[a]='<div class="'+pair+'">'+html[a]+'<div>'+html.slice(a+1,a+1+take).join("")+'</div></div>';
    b.beside=items.splice(a+1,take).map(item=>item.id);
    html.splice(a+1,take);
  }
  live.innerHTML=html.join("");
  const gap=parseFloat(getComputedStyle(live).rowGap),max=live.getBoundingClientRect().height;
  const heights=[...live.children].map(n=>n.getBoundingClientRect().height+parseFloat(getComputedStyle(n).marginTop));
  const count=items.length,dp=new Array(count+1).fill(Infinity),take=[];
  dp[count]=0;
  for(let i=count-1;i>=0;i--){
    let h=0;
    for(let j=i;j<count;j++){
      if(j>i&&items[j].break)break;
      h+=heights[j]+(j===i?0:gap);
      if(h>max+.1&&j>i)break;
      const orphan=["title","sub"].includes(items[j].kind);
      const spare=Math.max(0,1-h/max);
      const score=dp[j+1]+1+(orphan?20:0)+spare**2*(j===count-1?.4:2.1)+
        (items[j+1]?.kind==="photos"?.85:0)+(items[j+1]?.kind==="title"?-.25:0);
      if(score<dp[i]){dp[i]=score;take[i]=j+1;}
    }
  }
  const pages=[],warnings=[],used=new Set();
  let i=0;
  while(i<count){
    const end=take[i],number=d.start+pages.length,el=page(d,s,number),area=el.querySelector(".fp-live");
    area.innerHTML=html.slice(i,end).join("");
    host.append(el);
    const ids=items.slice(i,end).flatMap(b=>[b.id,...(b.beside||[])]);
    ids.forEach(id=>used.add(id));
    const fill=(area.lastChild.getBoundingClientRect().bottom-area.getBoundingClientRect().top)/max;
    const warn=(msg,id=items[end-1].id)=>warnings.push({msg:"第 "+number+" 页 · "+msg,id});
    if(fill>1.001)warn("越过底边距，请拆分此块或调整规范");
    if(fill<.55&&end<count&&!items[end].break)warn("留白较多，可调整内容顺序");
    if(["title","sub"].includes(items[end-1].kind))warn("标题孤立，请与下段同页");
    if(area.scrollWidth>area.clientWidth+1)warn("有内容超过栏宽");
    const head=el.querySelector("header");
    if(head.scrollWidth>head.clientWidth+1||head.scrollHeight>head.clientHeight+4)warn("页眉文字过长",items[i].id);
    pages.push({el,fill,number,ids:[...new Set(ids)]});
    i=end;
  }
  measure.remove();
  d.blocks.forEach((b,id)=>{
    const warn=msg=>warnings.push({msg:kinds[b.kind]+" · "+msg,id});
    if(!used.has(id))warn("未能排入版面");
    if(!b.text.trim()&&!(b.kind==="photos"&&b.images.length))warn("内容为空");
    if(b.kind==="photos"&&!b.images.length)warn("缺少图片");
    if(b.kind==="case"&&!b.title)warn("请补齐案例标题");
    if(b.kind==="metrics"&&b.text.split("\n").some(line=>line.split("|").length<2))warn("缺少数值分隔符");
    if(b.kind==="bars"){
      const data=b.text.split("\n").map(line=>line.split("|"));
      if(data.some(([,v])=>!v?.trim()||!(Number(v.replace(/[,，%％]/g,""))>=0)))warn("仅支持非负数值，其他值不绘制");
      if(new Set(data.map(r=>r[2])).size>1)warn("单位不同，请拆为多张图");
    }
    if(b.kind==="steps"&&(b.text.split("\n").length<3||b.text.split("\n").length>5))warn("建议使用 3 至 5 步");
    if(b.kind==="table"&&new Set(b.text.split("\n").map(row=>row.split("|").length)).size>1)warn("各行列数不同，请核对合并单元格");
  });
  if(s.leading<s.size*1.4)warnings.push({msg:"行距偏小，建议至少为正文的 1.4 倍",id:0});
  return {pages,warnings};
}
