"""Acceso al reproductor móvil. Solo la ventana local administra Tailscale."""
import base64, io, json, os, queue, re, secrets, subprocess, sys, threading, time, wave
from http.cookies import SimpleCookie
from pathlib import Path
from urllib.parse import urlsplit
import celular as C
import marcas

HERE=Path(__file__).resolve().parent
LIB_ID=re.compile(r'[a-zA-Z0-9-]{1,64}')
MOBILE={'/':'movil.html','/movil.js':'movil.js','/movil.css':'movil.css','/sw.js':'mobile-sw.js'}
SHARED={'/tdah.css','/tdah.js','/favicon.svg','/manifest.webmanifest','/icono-180.png','/icono-512.png'}

class Phone:
    def __init__(self,port,folder=None):
        self.port=port
        self.home=folder or Path.home()/'.aedovox'/'phone'
        self.home.mkdir(parents=True,exist_ok=True,mode=0o700)
        self.access=C.Access(self.home/'access.json')
        self.jobs=queue.Queue(64)
        self.answers={}
        self.awake=None
        self.streams=C.Streams()
        self.trips={}
        self.restored=False
        self.lock=threading.Lock()
        self.owner=(self.home/'owner').read_text() if (self.home/'owner').exists() else ''
        if self.owner and C.ts_status(True)['port']==self.port:self.keep_awake()

    def keep_awake(self):
        if sys.platform=='darwin' and not self.awake:
            self.awake=subprocess.Popen(['caffeinate','-s','-w',str(os.getpid())])

    def rpc(self,path,method='GET',body=None):
        if not self.owner:raise RuntimeError('Acceso desactivado')
        key=secrets.token_hex(16)
        answer=self.answers[key]=queue.Queue(1)
        try:
            self.jobs.put_nowait(dict(id=key,path=path,method=method,body=body))
            result=answer.get(timeout=610 if path=='/api/tts' else 30)
            if result.get('error'):raise RuntimeError('No se pudo leer el recurso')
            return result['value']
        finally:
            self.answers.pop(key,None)

    def local(self,action,data):
        if action=='poll':
            if not self.owner:return {'off':True}
            if not self.restored:
                self.restored=True
                threading.Thread(target=self.restore,daemon=True).start()
            try:return self.jobs.get(timeout=20)
            except queue.Empty:return {}
        if action=='reply':
            q=self.answers.get(data['id'])
            if q and q.empty():q.put_nowait(data)
            return {}
        with self.lock:
            if action=='pin':
                if not re.fullmatch(r'[0-9]{4,12}',str(data.get('pin',''))):
                    return {'error':'Elegí entre 4 y 12 números.'}
                self.access.set_pin(str(data['pin']))
                return {'ok':True}
            st=C.ts_status(True)
            if action=='estado':
                return dict(st,pin=self.access.has_pin(),serving=bool(self.owner and st["running"] and st["port"]==self.port and self.owner==st["owner"]),enabled=bool(self.owner),
                            url='https://'+(st['host'] or '')+':8443')
            if action!='activar':return {'error':'Opción inválida'}
            on=data.get('on') is True
            if on:
                if not (self.access.has_pin() and st['running'] and st['host'] and st['owner']):
                    return {'ok':False,'message':'Comprobá Tailscale y el PIN.'}
                if st.get('occupied') and st['port']!=self.port:
                    return {'ok':False,'message':'El puerto HTTPS 8443 ya está ocupado.'}
            else:
                self.owner=''
                (self.home/'owner').unlink(missing_ok=True)
                if self.awake:self.awake.terminate();self.awake=None
                for stream in list(self.streams.all.values()):stream.close()
                self.streams.all.clear()
            ok,msg,link=C.ts_serve(self.port,on)
            if ok and on:
                (self.home/'owner').write_text(st['owner'])
                self.owner=st['owner']
                self.keep_awake()
            return dict(ok=ok,message=msg,link=link)

    def restore(self):
        for f in self.home.glob('*/viaje.json'):
            t=C.Trip.load(self.home,f,lambda k:self.rpc('/api/library/texts/'+k),self.audio,self.streams.busy)
            if t:self.trips[t.id]=t

    def save_pos(self,key,page,s):
        self.rpc('position','PATCH',dict(id=key,page=int(page),s=int(s)))

    def audio(self,text,voice,lang,expr,book,shown=None):
        data=self.rpc('/api/tts','POST',dict(text=text[:1200],voice=(voice or 'cb:aeda').removeprefix('k:'),lang=lang,expr=expr,speed=1))
        with wave.open(io.BytesIO(base64.b64decode(data))) as w:
            pcm=w.readframes(w.getnframes())
            if w.getframerate()!=24000:
                pcm=subprocess.run([C.get_ffmpeg_exe(),'-loglevel','error','-i','pipe:0','-ac','1','-ar','24000','-f','s16le','pipe:1'],input=base64.b64decode(data),capture_output=True,check=True).stdout
        return pcm,marcas.word_marks(pcm,24000,shown or text)
def phone_page(body):
    return ("""<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/icono-180.png">
<link rel="manifest" href="/manifest.webmanifest"><title>Aedovox</title>
<style>body{font:17px -apple-system,sans-serif;background:#16150f;color:#ece7dc;display:grid;place-items:center;min-height:100vh;margin:0}
main{width:min(340px,88vw);text-align:center}h1{font:600 30px "Iowan Old Style",Georgia,serif}.brand-logo{display:block;height:34px;width:auto;margin:0 auto 18px}
input{font:28px -apple-system;letter-spacing:.3em;text-align:center;width:100%;padding:12px;border-radius:12px;border:1px solid #34322a;background:#22211b;color:inherit;box-sizing:border-box}
button{margin-top:14px;width:100%;font:600 18px -apple-system;padding:14px;border:0;border-radius:12px;background:#e08a5c;color:#16150f}
p{color:#a39d90;line-height:1.45}.err{color:#ff9b8a}</style></head><body><main>""" + body + "</main></body></html>").encode()


LOGIN_HTML = phone_page("""<h1 class="brand"><svg class="brand-logo" viewBox="-6 -6 1320 272" role="img" aria-label="Aedovox" xmlns="http://www.w3.org/2000/svg"><path fill="#E08A5B" fill-rule="evenodd" d="M2 231L104 39Q123 0 168 0Q212 0 232 40L333 231Q346 260 319 260H279Q254 260 245 240L175 98Q168 85 161 98L91 240Q82 260 57 260H17Q-10 260 2 231Z"/><path fill="currentColor" fill-rule="evenodd" d="M366 215L431 51H477L543 215H500L487 180H420L407 215Z M432 149H475L454 92Z M658 166H574C580 193 614 195 627 175L655 187C628 240 536 222 536 156C536 71 669 70 658 166Z M574 142H622C618 115 579 115 574 142Z M757 45H794V215H759V202C728 236 665 215 665 156C665 96 727 77 757 106Z M757 156C757 116 703 116 703 156C703 196 757 196 757 156Z M931 96H969L994 174L1019 96H1056L1014 215H974Z M1177 96H1218L1239 131L1263 96H1307L1264 156L1307 215H1263L1239 181L1218 215H1177L1214 156ZM803 156a65 65 0 1 0 130 0a65 65 0 1 0 -130 0Z M840 156a28 28 0 1 0 56 0a28 28 0 1 0 -56 0Z M1053 156a65 65 0 1 0 130 0a65 65 0 1 0 -130 0Z M1090 156a28 28 0 1 0 56 0a28 28 0 1 0 -56 0Z "/><path fill="currentColor" d="M139 162Q139 147 153 154L202 182Q215 190 202 199L153 228Q139 235 139 220Z"/></svg></h1><p>Escribí el PIN que elegiste en el equipo.</p>
<form id="f"><input id="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="12" autofocus>
<button>Entrar</button><p id="e" class="err"></p></form>
<script>document.getElementById('f').onsubmit=async(ev)=>{ev.preventDefault();
const r=await fetch('/api/acceso/entrar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:document.getElementById('pin').value})});
if(r.ok){location.href='/';}else{document.getElementById('e').textContent=(await r.json()).error||'No se pudo entrar.';}};</script>""")

class Mobile:
    def send_bytes(self,data,mime,status=200,headers=None):
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('X-Frame-Options','DENY')
        for k,v in (headers or {}).items():self.send_header(k,v)
        self.end_headers()
        self.wfile.write(data)

    def send_json(self,value,status=200,headers=None):
        self.send_bytes(json.dumps(value).encode(),'application/json',status,headers)

    def mobile(self):
        try:
            return self.handle_mobile()
        except (ValueError,TypeError,KeyError,RuntimeError,OSError,queue.Empty,queue.Full,subprocess.SubprocessError):
            self.send_json({'error':'No se pudo completar el pedido.'},503)

    def handle_mobile(self):
        phone=self.server.phone
        if not phone.owner:return self.send_error(403)
        st=C.ts_status()
        host=str(st['host'])+':8443'
        origin=self.headers.get('Origin')
        if (not st['running'] or not st['host'] or st['owner']!=phone.owner or
            self.headers.get('Tailscale-User-Login')!=phone.owner or self.headers.get('Host')!=host or
            (origin and origin!='https://'+host) or (self.command!='GET' and not origin)):
            return self.send_error(403)
        method=self.command
        path=urlsplit(self.path).path
        if method=='GET' and path=='/acceso':return self.send_bytes(LOGIN_HTML,'text/html;charset=utf-8')
        req={}
        if method in ('POST','PUT','PATCH'):
            n=int(self.headers.get('Content-Length',0))
            if not 0<n<=4_000_000 or self.headers.get_content_type()!='application/json':return self.send_error(400)
            req=json.loads(self.rfile.read(n))
            if not isinstance(req,dict):return self.send_error(400)
        if method=='POST' and path=='/api/acceso/entrar':
            token,msg=phone.access.login(str(req.get('pin',''))[:12])
            if not token:return self.send_json({'error':msg},401)
            return self.send_json({'ok':True},headers={'Set-Cookie':'__Host-av='+token+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000'})
        cookie=SimpleCookie(self.headers.get('Cookie','')).get('__Host-av')
        if not cookie or not phone.access.valid(cookie.value):
            if method=='GET' and path=='/':return self.send_bytes(b'','text/plain',302,{'Location':'/acceso'})
            return self.send_json({'error':'Ingresá tu PIN.'},401)
        if method=='GET':
            if path in MOBILE or path in SHARED:
                f=HERE/MOBILE[path] if path in MOBILE else HERE.parent/path[1:]
                return self.send_bytes(f.read_bytes(),{'.css':'text/css','.js':'text/javascript','.html':'text/html;charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'}[f.suffix])
            if re.fullmatch(r'/api/(voices|library/(books|settings|shelves|(?:texts|notes)/[A-Za-z0-9-]{1,64}))',path):
                return self.send_json(phone.rpc(path))
            if path=='/api/viajes':return self.send_json({'viajes':[t.status() for t in list(phone.trips.values())]})
            m=re.fullmatch(r'/api/stream/([A-Za-z0-9-]{8,64})/(lista\.m3u8|info|p(\d+)\.aac)',path)
            if m:return self.stream_get(*m.groups())
            m=re.fullmatch(r'/api/viaje/([A-Za-z0-9-]{8,64})(?:/parte/(\d{1,4})(\.m4a)?)?',path)
            if m:return self.trip_get(*m.groups())
        if method=='PUT' and re.fullmatch(r'/api/library/notes/[A-Za-z0-9-]{1,64}',path):
            return self.send_json(phone.rpc(path,method,req))
        if method=='PATCH' and re.fullmatch(r'/api/library/books/[A-Za-z0-9-]{1,64}',path):
            return self.send_json(phone.rpc(path,method,{'prefs':req['prefs']}))
        if method=='DELETE' and re.fullmatch(r'/api/viaje/[a-z0-9-]{8,64}',path):
            trip=phone.trips.pop(path.split('/')[-1],None)
            if trip:trip.close()
            return self.send_json({'ok':True})
        if method!='POST':return self.send_error(404)
        if path=='/api/clone/warm':return self.send_json({'ok':True})
        STREAMS,TRIPS=phone.streams,phone.trips
        save_pos,audio_for=phone.save_pos,phone.audio
        TRIPS_DIR=phone.home
        if self.path == "/api/posicion":  # dónde va el libro en el teléfono (también lo escuchado sin conexión)
            st = self.server.phone.streams.get(str(req.get("sid", "")))
            if st:
                st.client_said(req.get("t", 0), req.get("rate", 1), req.get("paused", False))
            if LIB_ID.fullmatch(str(req.get("book", ""))):
                save_pos(req["book"], req.get("page", 0), req.get("s", 0))
            return self.send_json({"ok": True})
        m = re.match(r"^/api/stream/([A-Za-z0-9-]{8,64})/crear$", self.path)
        if m:
            sid = m.group(1)
            book_id = str(req.get("book", ""))
            pages = phone.rpc("/api/library/texts/"+book_id) if LIB_ID.fullmatch(book_id) else None
            if pages is None:
                return self.send_json({"error": "No encontré el libro."}, 404)
            STREAMS.start(sid, book_id=book_id, pages=pages, page=int(req.get("page", 0)), s=int(req.get("s", 0)),
                          voice=str(req.get("voice", "")), lang=req.get("lang", "es"), expr=req.get("expr", "equilibrada"),
                          pron=phone.rpc("/api/library/settings").get("pron", []), audio_for=audio_for, save_pos=save_pos)
            return self.send_json({"ok": True})
        if self.path == "/api/viaje":
            book_id = str(req.get("book", ""))
            book = next((b for b in phone.rpc("/api/library/books") if b["id"]==book_id),None) if LIB_ID.fullmatch(book_id) else None
            pages = phone.rpc("/api/library/texts/"+book_id) if book else None
            if not pages:
                return self.send_json({"error": "No encontré el libro."}, 404)
            for t in [t for t in TRIPS.values() if t.meta["book"] == book_id]:  # un viaje por libro
                t.close()
                TRIPS.pop(t.id, None)
            for t in [t for t in TRIPS.values() if time.time() - t.meta["createdAt"] > 3 * 86400]:  # viajes olvidados
                t.close()
                TRIPS.pop(t.id, None)
            tid = secrets.token_hex(16)
            TRIPS[tid] = C.Trip.new(TRIPS_DIR, tid, book, pages, int(req.get("page", 0)), int(req.get("s", 0)),
                                    max(0.25, min(8, float(req.get("hours", 2)))), str(req.get("voice", "")),
                                    req.get("lang", "es"), req.get("expr", "equilibrada"),
                                    phone.rpc("/api/library/settings").get("pron", []), audio_for, STREAMS.busy)
            return self.send_json(TRIPS[tid].status())
        return self.send_error(404)

    def stream_get(self, sid, what, n):
        st = self.server.phone.streams.get(sid)
        if not st and what == "lista.m3u8":  # el iPhone puede pedir la lista un instante antes de que se cree
            for _ in range(50):
                time.sleep(0.1)
                if (st := self.server.phone.streams.get(sid)):
                    break
        if not st:
            return self.send_error(404)
        if what == "info":
            m = re.search(r"[?&]desde=(\d{1,6})", self.path)
            return self.send_json(st.info(int(m.group(1)) if m else 0))
        if what == "lista.m3u8":
            return self.send_bytes(st.playlist(), "application/vnd.apple.mpegurl")
        data = st.segment(int(n))
        return self.send_bytes(data, "audio/aac") if data else self.send_error(404)

    def trip_get(self, tid, k, audio):
        t = self.server.phone.trips.get(tid)
        if not t:
            return self.send_json({"error": "El equipo ya no tiene ese viaje."}, 404)
        if k is None:
            return self.send_json({**t.status(), "meta": t.meta})
        data = t.part(k, audio)
        if data is None:
            return self.send_json({"error": "Esa parte todavía no está lista."}, 404)
        return self.send_bytes(data, "audio/mp4") if audio else self.send_bytes(data, "application/json")
