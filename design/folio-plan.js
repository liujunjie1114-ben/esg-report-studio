import {kinds} from "./folio-source.js";

export function brief(doc,s,layout){
  const blocks=doc.blocks.map((b,id)=>({
    id,类型:kinds[b.kind],字数:b.text.length,行数:b.text.split("\n").length,图片数:b.images.length,
    已锁定分页:!!b.break
  }));
  const pages=layout.pages.map(p=>({版块:p.ids,占用百分比:Math.round(p.fill*100)}));
  return [
    "作为报告排版师，请根据下面的版块结构调整分栏、逻辑图和页首。只返回一个 JSON 对象。禁止改文、调换顺序、添加内容或更改视觉规范。",
    "columns 仅可用 one 或 two。flow 仅可用 row、grid 或 list。breaks 是建议另起一页的版块 id 数组。锁定分页始终保留，避免孤立标题、过多空白和图注分离。示例格式",
    JSON.stringify({columns:s.columns,flow:s.flow,breaks:[]}),
    "每页尺寸为 210 × 285 mm。固定的版式参数与当前测量值如下",
    JSON.stringify({规范:s,版块:blocks,当前版面:pages})
  ].join("\n");
}

export function proposal(value,doc,s){
  const obj=JSON.parse(value.trim().replace(/^```(?:json)?\s*/,"").replace(/\s*```$/,""));
  if(!obj||Object.keys(obj).some(k=>!["columns","flow","breaks"].includes(k))||
    !["one","two"].includes(obj.columns)||!["row","grid","list"].includes(obj.flow)||
    !Array.isArray(obj.breaks)||obj.breaks.some(n=>!Number.isInteger(n)||n<1||n>=doc.blocks.length)){
    throw Error("只接受 columns、flow 和有效的 breaks 编号，请检查方案。");
  }
  return {doc:{...doc,blocks:doc.blocks.map((b,id)=>({...b,break:!!b.break||obj.breaks.includes(id)}))},spec:{...s,columns:obj.columns,flow:obj.flow}};
}
