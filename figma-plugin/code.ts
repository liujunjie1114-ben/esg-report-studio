type RectShape = {kind:"rect"; x:number;y:number;w:number;h:number;fill:string;stroke?:string;sw?:number};
type CircleShape = {kind:"circle";x:number;y:number;r:number;fill:string};
type LineShape = {kind:"line";x1:number;y1:number;x2:number;y2:number;color:string;sw?:number};
type PolygonShape = {kind:"polygon";points:number[][];fill:string};
type TextShape = {kind:"text";x:number;y:number;w:number;h:number;text:string;size:number;color:string;bold?:boolean;align?:string;source?:string;role?:string};
type SyncShape = RectShape|CircleShape|LineShape|PolygonShape|TextShape;
type SyncComponent = {key:string;name:string;componentVersion:string;revision:number;width:number;height:number;font:string;tokens:Record<string,string>;shapes:SyncShape[]};
type SyncPackage = {schema:string;projectId:string;revision:number;components:SyncComponent[]};
// ESG Studio package importer. This is also the entrypoint for the account plugin.
const SCALE = 96 / 25.4;
const PANEL_WIDTH = 356;
const KEY = "esg.component.key";
const LAYER = "esg.managed.layer";
let busy = false;
let availableFonts: FontName[] | null = null;
const loaded = new Map<string, FontName>();
let activeTokens = new Map<string, Variable>();
const tokenCache = new Map<string, Map<string, Variable>>();

function emit(message: unknown) { figma.ui.postMessage(message); }
function paint(hex: string): SolidPaint[] {
  if (hex === "none") return [];
  if (typeof hex !== "string" || !/^#[0-9a-f]{6}$/i.test(hex)) throw Error("颜色格式无效");
  const solid: SolidPaint={type:"SOLID",color:{r:parseInt(hex.slice(1,3),16)/255,g:parseInt(hex.slice(3,5),16)/255,b:parseInt(hex.slice(5,7),16)/255}};
  const variable=activeTokens.get(hex.toLowerCase());
  return [variable?figma.variables.setBoundVariableForPaint(solid,"color",variable):solid];
}
async function ensureTokens(projectId: string, tokens: Record<string,string>): Promise<Map<string,Variable>> {
  const palette=Object.entries(tokens||{}).filter(([,value])=>typeof value==="string"&&/^#[0-9a-f]{6}$/i.test(value)).sort(([a],[b])=>a.localeCompare(b));
  const key=String(projectId).slice(0,32)+" / "+palette.map(([,value])=>value.slice(1).toUpperCase()).join("-");
  const cached=tokenCache.get(key);if(cached)return cached;
  const name="ESG Studio / "+key;
  const collections=await figma.variables.getLocalVariableCollectionsAsync();
  const collection=collections.find(c=>c.name===name)||figma.variables.createVariableCollection(name);
  const variables=(await figma.variables.getLocalVariablesAsync("COLOR")).filter(v=>v.variableCollectionId===collection.id);
  const map=new Map<string,Variable>();
  for(const [role,hex] of palette){
    const variable=variables.find(v=>v.name==="Brand/"+role)||figma.variables.createVariable("Brand/"+role,collection,"COLOR");
    variable.scopes=["FRAME_FILL","SHAPE_FILL","TEXT_FILL","STROKE_COLOR"];
    variable.setVariableCodeSyntax("WEB","var(--esg-"+role.replace(/[^a-z0-9-]/gi,"-")+")");
    variable.setValueForMode(collection.defaultModeId,{r:parseInt(hex.slice(1,3),16)/255,g:parseInt(hex.slice(3,5),16)/255,b:parseInt(hex.slice(5,7),16)/255});
    map.set(hex.toLowerCase(),variable);
  }
  tokenCache.set(key,map);return map;
}
function dim(value: number) { if (!Number.isFinite(value) || Math.abs(value) > 5000) throw Error("组件尺寸无效"); return Math.max(.01, value*SCALE); }
function position(value: number) { if (!Number.isFinite(value) || Math.abs(value)>5000) throw Error("坐标无效"); return value*SCALE; }
function validatePackage(data: SyncPackage) {
  if (!data || data.schema !== "esg-studio-figma-v2" || !Array.isArray(data.components) || !data.components.length || data.components.length > 600) throw Error("请选择有效的 ESG Studio V2 同步包（1–600 页）");
  const keys = new Set(); let shapes = 0;
  for (const item of data.components) {
    if (!item || typeof item.key !== "string" || keys.has(item.key) || typeof item.name !== "string" || !Array.isArray(item.shapes) || item.shapes.length>6000) throw Error("组件数据或稳定标识无效");
    if (!(item.width>=100&&item.width<=1000&&item.height>=100&&item.height<=1000)) throw Error("页面规格无效");
    keys.add(item.key); shapes+=item.shapes.length;
  }
  if(shapes>100000)throw Error("本次同步形状超过 100000 个，请拆分同步包");
}
async function resolveFont(family: string, bold: boolean): Promise<FontName> {
  const cacheKey=family+"|"+bold;
  const cached=loaded.get(cacheKey);if(cached)return cached;
  if(!availableFonts)availableFonts=(await figma.listAvailableFontsAsync()).map(f=>f.fontName);
  const candidates=[family,"Noto Sans CJK SC","Noto Sans SC","Microsoft YaHei","PingFang SC","Source Han Sans SC","Inter"];
  for(const name of candidates){
    const variants=availableFonts.filter(f=>f.family.toLowerCase()===String(name).toLowerCase());
    const font=variants.find(f=>(bold?/^(Bold|SemiBold|Semibold|Medium|Heavy)$/i:/^(Regular|Normal|Book)$/i).test(f.style))||variants[0];
    if(!font)continue;
    try{await figma.loadFontAsync(font);loaded.set(cacheKey,font);return font;}catch{}
  }
  const fallback={family:"Inter",style:bold?"Bold":"Regular"};await figma.loadFontAsync(fallback);loaded.set(cacheKey,fallback);return fallback;
}
async function createShape(shape: SyncShape, parent: FrameNode, fontFamily: string, warnings: Set<string>, index: number) {
  if(!shape||typeof shape.kind!=="string")throw Error("形状格式无效");
  let node;
  if(shape.kind==="rect"){
    node=figma.createRectangle();parent.appendChild(node);node.resize(dim(shape.w),dim(shape.h));node.x=position(shape.x);node.y=position(shape.y);
    node.fills=paint(shape.fill);node.strokes=paint(shape.stroke||"none");node.strokeWeight=Math.max(0,Number(shape.sw)||0)*SCALE;
  }else if(shape.kind==="circle"){
    node=figma.createEllipse();parent.appendChild(node);node.resize(dim(shape.r*2),dim(shape.r*2));node.x=position(shape.x-shape.r);node.y=position(shape.y-shape.r);node.fills=paint(shape.fill);node.strokes=[];
  }else if(shape.kind==="line"){
    const dx=shape.x2-shape.x1,dy=shape.y2-shape.y1;
    node=figma.createLine();parent.appendChild(node);node.resize(dim(Math.hypot(dx,dy)),0);node.rotation=-Math.atan2(dy,dx)*180/Math.PI;node.x=position(shape.x1);node.y=position(shape.y1);node.strokes=paint(shape.color);node.strokeWeight=Math.max(.1,Number(shape.sw)||.3)*SCALE;
  }else if(shape.kind==="polygon"){
    if(!Array.isArray(shape.points)||shape.points.length<3||shape.points.length>1000)throw Error("多边形数据无效");
    const points=shape.points.map(p=>[position(p[0]),position(p[1])]);
    const minX=Math.min(...points.map(p=>p[0])),minY=Math.min(...points.map(p=>p[1]));
    const maxX=Math.max(...points.map(p=>p[0])),maxY=Math.max(...points.map(p=>p[1]));
    const color=paint(shape.fill);if(!color.length)throw Error("多边形颜色无效");
    const width=Math.max(.01,maxX-minX),height=Math.max(.01,maxY-minY);
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><polygon points="'+points.map(p=>(p[0]-minX)+","+(p[1]-minY)).join(" ")+'" fill="'+shape.fill+'"/></svg>';
    node=figma.createNodeFromSvg(svg);parent.appendChild(node);node.x=minX;node.y=minY;
  }else if(shape.kind==="text"){
    if(typeof shape.text!=="string"||shape.text.length>100000)throw Error("文本格式无效");
    const font=await resolveFont(fontFamily,!!shape.bold);
    if(font.family.toLowerCase()!==String(fontFamily).toLowerCase())warnings.add("字体 "+fontFamily+" 已使用 "+font.family+"，请核对中文字形");
    node=figma.createText();parent.appendChild(node);node.fontName=font;node.fontSize=dim(shape.size);node.fills=paint(shape.color);
    node.lineHeight={unit:"PIXELS",value:dim(shape.size*1.25)};node.characters=shape.text;
    node.textAlignHorizontal=shape.align==="center"?"CENTER":shape.align==="right"?"RIGHT":"LEFT";
    node.textAutoResize="NONE";node.resize(dim(shape.w),dim(shape.h));node.x=position(shape.x);node.y=position(shape.y);
    node.setPluginData("esg.source",String(shape.source||"").slice(0,2000));node.setPluginData("esg.role",String(shape.role||""));
  }else throw Error("无法识别形状");
  node.name=shape.kind==="text"?String(shape.role||"文字")+" · "+String(shape.text).slice(0,40):shape.kind+" "+(index+1);
  return node;
}

async function sync(data: SyncPackage) {
  validatePackage(data);
  const page=figma.currentPage,existing=new Map<string, ComponentNode>();
  for(const node of page.findAllWithCriteria({types:["COMPONENT"]})){
    const key=node.getPluginData(KEY);if(key)existing.set(key,node);
  }
  const result={created:0,updated:0,skipped:0,failed:0,stale:0};const warnings=new Set<string>(),selected: ComponentNode[]=[];
  const incoming=new Set(data.components.map(item=>item.key));
  const prefixes=new Set(data.components.map(item=>item.key.replace(/:p\d+$/,"")));
  let cursorX=figma.viewport.center.x+80,cursorY=figma.viewport.center.y,rowHeight=0,column=0;
  const existingRight=page.children.filter(n=>n.type==="COMPONENT"&&n.getPluginData(KEY)).map(n=>n.x+n.width);
  if(existingRight.length)cursorX=Math.max(cursorX,Math.max(...existingRight)+80);
  const originX=cursorX;
  for(let i=0;i<data.components.length;i++){
    const item=data.components[i],old=existing.get(item.key);
    if(old&&Number(old.getPluginData("esg.revision")||0)>Number(item.revision||data.revision||0)){result.skipped++;continue;}
    emit({type:"progress",current:i+1,total:data.components.length,message:item.name});
    let managed: FrameNode|null=null,created: ComponentNode|null=null;
    try{
      activeTokens=await ensureTokens(data.projectId,item.tokens);
      managed=figma.createFrame();managed.name="ESG · 同步内容";managed.resize(dim(item.width),dim(item.height));managed.fills=[];managed.clipsContent=false;managed.setPluginData(LAYER,"1");
      for(let j=0;j<item.shapes.length;j++)await createShape(item.shapes[j],managed,item.font,warnings,j);
      const component=old||figma.createComponent();if(!old)created=component;
      if(!old){component.x=cursorX;component.y=cursorY;component.fills=[];component.clipsContent=false;}
      component.resize(dim(item.width),dim(item.height));
      // Stage the replacement first; retain any unrelated hand-authored nodes.
      const managedOld=component.children.filter(n=>n.getPluginData(LAYER)==="1");
      component.appendChild(managed);managed.x=0;managed.y=0;
      component.name=item.name;component.description="ESG Studio "+item.componentVersion+" / 文稿 V"+item.revision;
      component.setPluginData(KEY,item.key);component.setPluginData("esg.revision",String(item.revision||data.revision||0));component.setPluginData("esg.component.version",String(item.componentVersion||""));component.setPluginData("esg.tokens",JSON.stringify(item.tokens||{}));
      component.setPluginData("esg.stale","");
      for(const previous of managedOld)previous.remove();
      if(!old){result.created++;cursorX+=component.width+40;rowHeight=Math.max(rowHeight,component.height);column++;if(column===3){column=0;cursorX=originX;cursorY+=rowHeight+64;rowHeight=0;}}
      else result.updated++;
      selected.push(component);
    }catch(error){
      result.failed++;warnings.add(String(item.name)+": "+String(error));
      if(created&&!created.removed)created.remove();else if(managed&&!managed.removed)managed.remove();
    }
  }
  if(!result.failed){
    for(const [key,component] of existing){
      const prefix=key.replace(/:p\d+$/,"");
      if(prefixes.has(prefix)&&!incoming.has(key)&&Number(component.getPluginData("esg.revision")||0)<=Number(data.revision||0)){
        component.setPluginData("esg.stale","1");
        if(!component.description.includes("此页未出现于最新同步包"))component.description+=" · 此页未出现于最新同步包，请确认是否保留";
        result.stale++;
      }
    }
  }
  if(selected.length){page.selection=selected.slice(0,30);figma.viewport.scrollAndZoomIntoView(selected.slice(0,30));}
  emit({type:"done",...result,warnings:[...warnings].slice(0,15)});
}

figma.showUI(__html__,{width:PANEL_WIDTH,height:380,themeColors:true});
figma.ui.onmessage=async message=>{
  if(message.type==="resize"){figma.ui.resize(PANEL_WIDTH,Math.max(250,Math.min(800,Math.round(message.height))));return;}
  if(message.type!=="sync"||busy)return;
  busy=true;
  try{await sync(message.data);}catch(error){emit({type:"error",message:String(error)});}finally{busy=false;}
};
