import {margins} from './documents.js';
const patterns={
 tables:/^(?:tabla|table|tabela)\s+\d|(?:\d[.,\d]*%?\s+){2,}\d|(?:\S+\s{3,}){2,}\S/i,
 formulas:/[∑∫√∂≈≤≥∞]|(?:\w|\))\s*=\s*[-+\w(]/,
 footnotes:/^(?:[¹²³⁴⁵⁶⁷⁸⁹]+|\*{1,3}|\d{1,2}[.)])\s+\S/,
 numbers:/^(?:\d{1,4}|p[áa]g(?:ina|e)?\.?\s*\d+|\d+\s*(?:\/|de|of)\s*\d+)$/i
};
export function academic(raw,opts){
 let refs=false;
 return (opts.headers?margins(raw):raw).map(page=>page.split('\n').filter(line=>{
  const s=line.trim();
  if(/^(?:bibliograf[ií]a|refer[eê]ncias(?: bibliográficas)?|references|bibliography|works cited)\s*:?$/i.test(s))refs=true;
  if(/^(?:anexo|ap[ée]ndice|appendix|supplement)\b/i.test(s))refs=false;
  if(opts.refs&&refs)return false;
  return !Object.entries(patterns).some(([name,re])=>opts[name]&&re.test(s));
 }).join('\n')).map(p=>opts.cites?p.replace(/https?:\/\/\S{26,}|\[(?:\d{1,3}[,– -]*)+\]/gu,''):p);
}
export function preview(raw,columns,settings,clean){
 const dlg=document.querySelector('#av-preview'),get=id=>dlg.querySelector('#pdf-'+id);
 const area=get('area'),page=get('page'),edits=new Map();
 const options={columns:settings.columns??true,headers:settings.cleanPdf??true,numbers:true,cites:settings.cleanPdf??true,refs:false,tables:false,formulas:false,footnotes:false};
 let pages,i=0;
 function show(){
  area.value=edits.get(i)??pages[i];page.value=i+1;
  get('prev').disabled=!i;get('next').disabled=i===pages.length-1;
  get('reset').disabled=!edits.has(i);
 }
 function recalc(){
  pages=academic(options.columns?columns:raw,options).map(t=>clean(t,false));show();
 }
 for(const key in options){
  const box=get(key);box.checked=options[key];
  box.onchange=()=>{options[key]=box.checked;recalc()};
 }
 area.oninput=()=>{edits.set(i,area.value);get('reset').disabled=false};
 get('reset').onclick=()=>{edits.delete(i);show()};
 page.max=raw.length;get('total').textContent='/ '+raw.length;
 page.onchange=()=>{i=Math.min(raw.length-1,Math.max(0,Math.floor(+page.value)-1));show()};
 get('prev').onclick=()=>{i--;show()};get('next').onclick=()=>{i++;show()};
 recalc();dlg.returnValue='';dlg.showModal();
 return new Promise(resolve=>dlg.onclose=()=>{
  for(const [index,value] of edits)pages[index]=value;
  resolve(dlg.returnValue==='ok'?pages:null);
  area.value='';dlg.onclose=null;
  for(const e of dlg.querySelectorAll('input,textarea,button'))e.onclick=e.onchange=e.oninput=null;
 });
}
