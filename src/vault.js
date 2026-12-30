const magic='AEDOVOX-LOCK-1\n', encode=new TextEncoder();
function password(){
  return new Promise((resolve,reject)=>{
    const dlg=document.querySelector('#av-pass'),input=dlg.querySelector('input');
    dlg.returnValue='';input.value='';
    dlg.onclose=()=>{
      const value=input.value;input.value='';
      if(dlg.returnValue!=='ok')reject(Error('Operación cancelada.'));
      else resolve(value);
    };
    dlg.showModal();
  });
}
async function derive(salt){
  const key=await crypto.subtle.importKey('raw',encode.encode(await password()),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function protect(blob,force=false){
  if(!force&&!document.querySelector('#av-lock').checked)return blob;
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  return new Blob([magic,salt,iv,await crypto.subtle.encrypt({name:'AES-GCM',iv},await derive(salt),await blob.arrayBuffer())]);
}
async function unlock(f){
  if(await f.slice(0,magic.length).text()!==magic)return f;
  const data=new Uint8Array(await f.slice(magic.length).arrayBuffer());
  const key=await derive(data.slice(0,16));
  try{return new Blob([await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(16,28)},key,data.slice(28))])}
  catch{throw Error('Contraseña incorrecta o copia dañada.')}
}
const read=(db,store)=>new Promise((resolve,reject)=>{
  const r=db.transaction(store).objectStore(store).getAll();
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});
async function restore(db,index,files,stores){
  const data=index.data;
  if(!Array.isArray(data?.books)||!Array.isArray(data.texts)||!Array.isArray(data.notes))throw Error('Índice inválido');
  const books=new Map((await read(db,'books')).map(b=>[b.id,b]));
  const clashes=data.books.filter(([id])=>books.has(id));
  const newer=new Set(clashes.filter(([id,b])=>(books.get(id).lastOpenedAt||0)>=(b.lastOpenedAt||0)).map(([id])=>id));
  if(!confirm(`La copia del ${new Date(index.made).toLocaleString()} trae ${data.books.length} libros, ${data.voices?.length||0} voces y ${files.length} archivos. Coinciden ${clashes.length} libros. También se importarán sus ajustes, estantes y voces. ¿Continuar?`))return null;
  const keep=newer.size&&confirm(`¿Conservar los ${newer.size} libros locales de fecha igual o posterior, con sus notas y progreso? Cancelar esta opción reemplaza esos libros por los de la copia.`);
  if(clashes.length&&!confirm(`Se reemplazarán ${clashes.length-(keep?newer.size:0)} libros locales. ¿Aplicar la restauración?`))return null;
  const payload=[];
  for(const [k,b] of files)if(!keep||!newer.has(k))payload.push([k,new Blob([await b.arrayBuffer()],{type:b.type})]);
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(stores,'readwrite');
    tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Importación revertida.'));
    try{
      for(const s of ['books','texts','notes','voices','kv','shelves']){
        for(const [k,v] of data[s]||[]){
          if(keep&&newer.has(k)&&['books','texts','notes'].includes(s))continue;
          tx.objectStore(s).put(v,k);
        }
      }
      for(const [k,b] of payload)tx.objectStore('files').put(b,k);
      tx.objectStore('embs').clear();
    }catch(e){tx.abort();reject(e)}
  });
  return data.books.length-(keep?newer.size:0);
}
export const vault={protect,unlock,restore};
