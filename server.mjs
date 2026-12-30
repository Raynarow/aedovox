import {createServer} from 'node:http';
import {readdirSync,statSync,readFileSync,writeFileSync,createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const port=Number(process.argv[2]||8792);
const type={js:'text/javascript',mjs:'text/javascript',html:'text/html',css:'text/css',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',json:'application/json',webmanifest:'application/manifest+json',wasm:'application/wasm',flac:'audio/flac',wav:'audio/wav',epub:'application/epub+zip',txt:'text/plain'};
const list=readdirSync('.').filter(p=>/\.(css|js|html|webmanifest|svg|png|wav|wasm|txt)$/.test(p)&&!p.endsWith('.wav')&&!['sw.js','revisar.html'].includes(p));
for(const d of ['src','img','vendor','modelo','voces','voz','clasicos'])for(const f of readdirSync(d,{recursive:true})){
 const p=d+'/'+f;
 if(!f.startsWith('.')&&statSync(p).isFile())list.push(p);
}
const files=list.map(p=>({url:'/'+p,size:statSync(p).size,pack:p.startsWith('voces/aeda/')?'base':p.startsWith('modelo/piper/')&&!p.endsWith('.txt')?'ar':p.startsWith('modelo/pocket/')?(p.includes('/en/')?'en':p.includes('/pt/')?'pt':'es'):p.startsWith('voces/')||p.includes('kokoro-v1')?'ko':p.startsWith('vendor/ocr/')?'ocr':p.startsWith('clasicos/')&&p.endsWith('.epub')?'books':'base'}));
const hash=createHash('sha256').update(readFileSync('_pruebas/offline.js'));
for(const file of files)if(["es","en","pt","ar","ko"].includes(file.pack))file.sha256=createHash("sha256").update(readFileSync(file.url.slice(1))).digest("hex");
for(const file of files.sort((a,b)=>a.url<b.url?-1:1))hash.update(file.url).update(readFileSync(file.url.slice(1)));
const version=hash.digest('hex').slice(0,12);
writeFileSync('packs.json',JSON.stringify({version,files}));
writeFileSync('sw.js','const BUILD="'+version+'";\n'+readFileSync('_pruebas/offline.js','utf8'));
if(process.argv.includes('--build'))process.exit(0);
const valid=new Set([...list,'packs.json','sw.js']);
createServer((req,res)=>{
 const p=req.url.split('?')[0].slice(1)||'index.html';
 if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)||!valid.has(p)||!['GET','HEAD'].includes(req.method)){res.writeHead(404);res.end();return}
 const size=statSync(p).size;
 const h={'Content-type':type[p.split('.').pop()]||'application/octet-stream','Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp','Cross-Origin-Resource-Policy':'same-origin','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Content-Length':size};
 let range;
 if(req.headers.range&&/\.(wav|flac)$/.test(p)){
  const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
  if(m){const start=+m[1],end=Math.min(size-1,m[2]?+m[2]:size-1);if(end<start){res.writeHead(416);res.end();return}
  range={start,end};h['Content-Range']='bytes '+start+'-'+end+'/'+size;h['Content-Length']=end-start+1;}
 }
 res.writeHead(range?206:200,h);
 if(req.method==='HEAD')res.end();else createReadStream(p,range).pipe(res);
}).listen(port,'127.0.0.1',()=>console.log('Aedovox 2 · http://127.0.0.1:'+port));
