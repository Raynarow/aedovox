import qr from '../vendor/qr.js';
// 12 bytes of content identity, page, sentence, fractional progress and timestamp.
const stride=26,limit=30,pendingKey='av-pending-positions';
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
async function fingerprint(book,db){
 if(/^[a-f0-9]{32,}$/i.test(book.hash))return book.hash.slice(0,24).toLowerCase();
 const text=JSON.stringify(await db.getText(book.id));
 return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))).slice(0,12));
}
export function encodeGroup(rows){
 const bytes=new Uint8Array(rows.length*stride),dv=new DataView(bytes.buffer);
 for(const [i,r] of rows.entries()){
  const k=i*stride;
  bytes.set(r.id.match(/../g).map(b=>parseInt(b,16)),k);
  dv.setUint32(k+12,r.page);dv.setUint32(k+16,r.s);
  dv.setUint16(k+20,Math.round(65535*r.progress));dv.setUint32(k+22,Math.floor(r.time/1000));
 }
 return 'AV3:'+btoa(String.fromCharCode(...bytes));
}
export function decodeGroup(code){
 if(!code?.startsWith('AV3:'))throw Error('Elegí un QR de progreso de la biblioteca.');
 const buf=Uint8Array.from(atob(code.slice(4)),c=>c.charCodeAt(0));
 if(!buf.length||buf.length%stride||buf.length>limit*stride)throw Error('Código incompleto.');
 const dv=new DataView(buf.buffer),out=[];
 for(let k=0;k<buf.length;k+=stride){
  const time=dv.getUint32(k+22)*1000;
  if(time>Date.now()+86400000)throw Error('Fecha de progreso inválida.');
  out.push({id:hex(buf.slice(k,k+12)),page:dv.getUint32(k+12),s:dv.getUint32(k+16),progress:dv.getUint16(k+20)/65535,time});
 }
 return out;
}
function normalized(b,r){
 let {page,s}=r;
 if(!b.counts?.length)return;
 while(page<b.counts.length&&s===b.counts[page]){page++;s=0}
 if(page===b.counts.length&&r.progress===1){page=b.counts.findLastIndex(x=>x>0);s=b.counts[page]-1}
 if(!(page>=0&&s>=0&&s<b.counts[page]))return;
 return {...r,page,s};
}
function pending(){return new Map(JSON.parse(localStorage.getItem(pendingKey)||'[]'))}
async function apply(db,b,r){
 const next={...b,pos:{page:r.page,s:r.s},progress:r.progress,lastOpenedAt:r.time};
 const response=await db.savePos(next);
 if(response?.ok===false)throw Error('No se pudo guardar el progreso.');
 Object.assign(b,next);
}
export async function restorePending(db,books){
 const wait=pending();if(!wait.size)return;
 for(const b of books){
  if(b.temp||b.guide||b.lastOpenedAt||!b.total)continue;
  const key=await fingerprint(b,db),r=wait.get(key);
  if(!r)continue;
  const row=normalized(b,r);
  if(!row)continue;
  await apply(db,b,row);wait.delete(key);localStorage.setItem(pendingKey,JSON.stringify([...wait]));
 }
}

import {save} from './export.js';
const get=id=>document.getElementById('qr-'+id);
export function matrix(text){
 const code=qr(0,'M');code.addData(text);code.make();return code;
}
export function compatible(b,data){
 const {page,s,progress}=data;
 return !!b&&(b.hash||b.id)===data.id&&Number.isSafeInteger(page)&&page>=0&&Number.isSafeInteger(s)&&s>=0&&s<b.counts?.[page]&&Number.isFinite(progress)&&progress>=0&&progress<=1;
}
function draw(payload){
 const code=matrix(payload);
 const canvas=get('image'),n=code.getModuleCount();
 canvas.width=canvas.height=(n+8)*8;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='black';
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(code.isDark(y,x))ctx.fillRect(32+x*8,32+y*8,8,8);
 canvas.hidden=get('save').hidden=false;
 canvas.scrollIntoView({block:'nearest'});
}
async function decode(file){
 await import('../vendor/jsQR.js');
 const image=await createImageBitmap(file);
 const scale=Math.min(1,1800/Math.max(image.width,image.height));
 const c=document.createElement('canvas');c.width=image.width*scale;c.height=image.height*scale;
 const ctx=c.getContext('2d');ctx.drawImage(image,0,0,c.width,c.height);image.close();
 const code=globalThis.jsQR(ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height)?.data;
 return decodeGroup(code);
}
export async function openQR({db,R,renderLibrary}){
 if(R.book)throw Error('Cerrá el libro antes de sincronizar.');
 const books=(await db.books()).filter(b=>!b.temp&&!b.guide&&b.total).sort((a,b)=>b.lastOpenedAt-a.lastOpenedAt);
 const dlg=get('dlg'),msg=get('msg'),nav=get('nav'),image=get('image');
 const ids=new Map(),rows=new Map();
 for(const b of books){
  const id=await fingerprint(b,db);
  if(ids.has(id))continue;
  ids.set(id,b);
  const row=normalized(b,{id,page:b.pos?.page||0,s:b.pos?.s||0,progress:b.progress||0,time:b.lastOpenedAt||0});
  if(row)rows.set(id,row);
 }
 let i=0;
 const groups=[];
 const list=[...rows.values()];
 const count=list.length===1?'1 libro':list.length+' libros';
 for(let j=0;j<list.length;j+=limit)groups.push(encodeGroup(list.slice(j,j+limit)));
 function paint(){
  nav.hidden=groups.length<2;get('prev').disabled=i===0;get('next').disabled=i+1===groups.length;
  get('part').textContent=(i+1)+' / '+groups.length;
  msg.textContent=count+(groups.length>1?' · Leé todos los códigos para completar el traslado.':'');
  draw(groups[i]);
 }
 image.hidden=get('save').hidden=nav.hidden=true;
 msg.textContent=count+' · '+pending().size+' posiciones a la espera de su archivo';
 get('make').disabled=!list.length;
 get('make').onclick=paint;get('prev').onclick=()=>{i--;paint()};get('next').onclick=()=>{i++;paint()};
 get('save').onclick=()=>image.toBlob(blob=>save('aedovox-'+(i+1)+'-de-'+groups.length+'.png',blob));
 dlg.showModal();
 get('file').onchange=async e=>{
  const files=[...e.target.files];e.target.value='';if(!files.length)return;
  try{
   const incoming=new Map();
   for(const file of files)for(const r of await decode(file)){
    if(!incoming.has(r.id)||incoming.get(r.id).time<r.time)incoming.set(r.id,r);
   }
   const updates=[],wait=pending();let skipped=0,missing=0;
   for(const r of incoming.values()){
    const b=ids.get(r.id);
    if(!b){
     if((wait.get(r.id)?.time??-1)<r.time){wait.set(r.id,r);missing++}
     continue;
    }
    const row=normalized(b,r);
    if(!row||Math.floor((b.lastOpenedAt||0)/1000)*1000>=r.time){skipped++;continue}
    updates.push([b,row]);
   }
   const summary=updates.length+' para actualizar · '+missing+' pendientes de importar · '+skipped+' sin cambios o incompatibles';
   msg.textContent=summary;
   if(!updates.length&&!missing)return;
   if(!dlg.open||R.book||!confirm(summary+'. ¿Aplicar las posiciones? Los archivos faltantes recuperarán su posición cuando los agregues.'))return;
   for(const [b,row] of updates)await apply(db,b,row);
   localStorage.setItem(pendingKey,JSON.stringify([...wait]));await renderLibrary();
   msg.textContent='Progreso recibido. '+summary;
   image.hidden=get('save').hidden=nav.hidden=true;get('make').disabled=true;
  }catch(err){msg.textContent=err.message}
 };
}
