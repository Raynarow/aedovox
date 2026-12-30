const el=id=>document.getElementById('av-'+id);
const key=b=>'av-chapters-'+b.id;
export function chapterID(c){return c.page+'-'+c.s+'-'+c.end.page+'-'+c.end.s}
export function records(book){return JSON.parse(localStorage.getItem(key(book))||'{}')}
export function remember(book,chapters,label){
 const saved=records(book);
 for(const c of chapters)saved[chapterID(c)]=label;
 localStorage.setItem(key(book),JSON.stringify(saved));
}
export function selection({R,rangeTexts},list){
 if(!list.length)throw Error('Marcá al menos un capítulo.');
 return {texts:list.flatMap(c=>rangeTexts(R.pages,c,c.end)),whole:list.length===R.chapters.filter(c=>c.chars).length,chapters:list};
}
export function chapterPicker(ctx,label){
 const {R,chapterAt}=ctx,all=R.chapters.filter(c=>c.chars),book=R.book;
 const items=el('chapters'),mode=el('scope'),current=chapterAt(R.page,R.s);
 const inputs=all.map(c=>{
  const row=document.createElement('label'),box=document.createElement('input'),name=document.createElement('span'),badge=document.createElement('small');
  box.type='checkbox';box.checked=c===current;name.textContent=c.title;
  row.append(box,name,badge);return {row,c,box,badge};
 });
 if(inputs.length&&!inputs.some(r=>r.box.checked))inputs[0].box.checked=true;
 items.replaceChildren(...inputs.map(r=>r.row));
 const chosen=()=>inputs.filter(r=>r.box.checked||mode.value==='all').map(r=>r.c);
 function update(){
  items.hidden=mode.value==='all';
  const list=chosen();
  el('amount').textContent=list.length+' / '+all.length+' · ≈ '+Math.max(list.length?1:0,Math.round(list.reduce((n,c)=>n+c.chars,0)/13/60))+' min';
 }
 function refresh(){
  const saved=records(book);
  for(const {badge,c} of inputs){
   const info=saved[chapterID(c)];
   badge.textContent=info===label?'✓':info?'◷':'';
   badge.title=info||'';
  }
  el('read').hidden=!inputs.some(r=>saved[chapterID(r.c)]===label);
  update();
 }
 mode.value=all.length===1?'all':'some';
 mode.onchange=items.onchange=update;
 refresh();
 return {refresh,get:()=>selection(ctx,chosen()),resume(){
  const saved=records(book);
  const c=chosen().find(c=>saved[chapterID(c)]===label)||all.find(c=>saved[chapterID(c)]===label);
  if(c&&c!==current)ctx.jumpTo(c.page,c.s);
 }};
}
