import {loadSource,pageInfo} from "./pdf.js";
import {styles} from "./folio-engine.js";

export async function openSample(file,canvas){
  const pdf=await loadSource(file);
  return {count:pdf.doc.numPages,close:()=>pdf.close(),async sample(n,side){
    const {page,width,height,text}=await pageInfo(pdf,n);
    const w=side==="full"?width:width/2,offset=side==="right"?w:0;
    const scale=Math.min(900/w,1100/height);
    canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(height*scale);
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    await page.render({canvasContext:ctx,viewport:page.getViewport({scale,offsetX:-offset*scale})}).promise;
    const bins=new Map(),sizes=new Map();
    for(const t of text.filter(t=>t.x>=offset&&t.x<offset+w&&t.y>height*.09&&t.y<height*.94)){
      const k=Math.round(t.size*2)/2;
      sizes.set(k,(sizes.get(k)||0)+t.s.length);
    }
    const bytes=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    for(let j=0;j<bytes.length;j+=12){
      const [r,g,b]=[bytes[j],bytes[j+1],bytes[j+2]];
      if(Math.max(r,g,b)-Math.min(r,g,b)<50||Math.min(r,g,b)>182)continue;
      const key=[r,g,b].map(x=>x>>4).join();
      if(!bins.has(key))bins.set(key,[0,0,0,0]);
      const bin=bins.get(key);bin[0]+=r;bin[1]+=g;bin[2]+=b;bin[3]++;
    }
    const swatches=[...bins.values()].sort((a,b)=>b[3]-a[3]).slice(0,5).map(bin=>"#"+bin.slice(0,3).map(v=>Math.round(v/bin[3]).toString(16).padStart(2,"0")).join(""));
    const freq=[...sizes].sort((a,b)=>b[1]-a[1]).map(([k])=>k);
    return {swatches,freq,mm:[w,height].map(v=>Math.round(v*25.4/72)).join(" × "),spread:width>height*1.2};
  }};
}
export function closest(color){
  const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  const d=key=>rgb(styles[key][1]).reduce((sum,v,i)=>sum+(rgb(color)[i]-v)**2,0);
  return Object.keys(styles).sort((a,b)=>d(a)-d(b))[0];
}
