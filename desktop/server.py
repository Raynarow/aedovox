"""Servidor exclusivo de la ventana local. Solo entrega recursos del manifiesto."""
import base64
import json
import mimetypes
import os
import shutil
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
ASSETS = {x["url"] for x in json.loads((ROOT/"packs.json").read_text())["files"]}
ASSETS.update(("/packs.json", "/sw.js"))
TYPES = {".js":"text/javascript",".mjs":"text/javascript",".wasm":"application/wasm",
         ".flac":"audio/flac",".wav":"audio/wav",".json":"application/json",".css":"text/css",
         ".html":"text/html",".webmanifest":"application/manifest+json"}

class Speech:
    def __init__(self):
        self.proc = None
        self.lock = threading.Lock()

    def start(self):
        # Importar las dependencias en el proceso hijo. Los pesos esperan al primer libro.
        if self.proc is None or self.proc.poll() is not None:
            self.proc = subprocess.Popen([os.environ.get("AEDOVOX_ENGINE_PYTHON",sys.executable),
                str(HERE/"worker.py")], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))

    def synthesize(self, data):
        with self.lock:
            self.start()
            self.proc.stdin.write(json.dumps(data).encode()+b"\n")
            self.proc.stdin.flush()
            line = self.proc.stdout.readline()
            if not line or line == b"ERROR\n":
                raise RuntimeError("Chatterbox no está disponible")
            audio = base64.b64decode(line.strip(),validate=True)
            if not audio.startswith(b'RIFF') or len(audio)<46:
                raise ValueError("WAV inválido")
            return audio

    def close(self):
        p = self.proc
        if p and p.poll() is None:
            p.terminate()
            try:
                p.wait(4)
            except subprocess.TimeoutExpired:
                p.kill()
                p.wait()

from phone import Mobile, Phone

class Handler(Mobile,BaseHTTPRequestHandler):
    def remote_request(self):
        return (self.headers.get("Host")!=self.server.host or
                "Tailscale-User-Login" in self.headers or "X-Forwarded-For" in self.headers)

    do_PATCH=do_PUT=do_DELETE=Mobile.mobile

    def log_message(self,*args):
        pass

    def headers_for(self, mime, length, marks=None):
        self.send_response(200)
        if marks:
            self.send_header("X-Marcas",",".join(map(str,marks)))
        self.send_header("Content-Type",mime)
        self.send_header("Content-Length",str(length))
        self.send_header("Cross-Origin-Opener-Policy","same-origin")
        self.send_header("Cross-Origin-Embedder-Policy","require-corp")
        self.send_header("Cross-Origin-Resource-Policy","same-origin")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("X-Frame-Options","DENY")
        self.send_header("Cache-Control","no-store")
        self.end_headers()

    def do_GET(self):
        if self.remote_request():return self.mobile()
        name = urlsplit(self.path).path
        if name == "/":
            name = "/index.html"
        if self.headers.get("Host") != self.server.host or name not in ASSETS:
            return self.send_error(404)
        file = ROOT/name[1:]
        if not file.is_file() or not file.resolve().is_relative_to(ROOT):
            return self.send_error(404)
        mime = TYPES.get(file.suffix) or mimetypes.guess_type(name)[0] or "application/octet-stream"
        prefix = b'window.AV_DESKTOP=true;\n' if name=="/config.js" else b''
        self.headers_for(mime, file.stat().st_size+len(prefix))
        self.wfile.write(prefix)
        with file.open('rb') as f:
            shutil.copyfileobj(f,self.wfile)

    def do_POST(self):
        if self.remote_request():return self.mobile()
        if (self.headers.get("Host")!=self.server.host
                or self.headers.get("Origin")!="http://"+self.server.host
                or self.headers.get("X-Aedovox")!="desktop"
                or self.headers.get_content_type()!="application/json"):
            return self.send_error(403)
        try:
            length = int(self.headers.get("Content-Length",0))
            if self.path.startswith("/desktop/phone/"):
                action=self.path.split("/")[-1]
                if not 0<length<=(100_000_000 if action=="reply" else 1024):return self.send_error(413)
                request=json.loads(self.rfile.read(length))
                try:
                    response=self.server.phone.local(action,request)
                    return self.send_json(response,400 if 'error' in response else 200)
                except (OSError,subprocess.SubprocessError):
                    return self.send_json(dict(ok=False,message='No se pudo conectar con Tailscale.'),503)
            if self.path!="/desktop/tts":return self.send_error(404)
            if not 0 < length <= 12_000_000:
                return self.send_error(413)
            data=json.loads(self.rfile.read(length))
            if (not isinstance(data,dict) or not isinstance(data.get("text"),str)
                    or not 0<len(data["text"])<=1200 or data.get("lang") not in ("es","en","pt")
                    or data.get("expr") not in ("sutil","equilibrada","expresiva")):
                return self.send_error(400)
        except (ValueError,TypeError):
            return self.send_error(400)
        try:
            audio=self.server.speech.synthesize(data)
            try:
                from marcas import wav_marks
                marks=wav_marks(audio,data["text"])
            except (ImportError,ValueError,ArithmeticError):
                marks=None
            self.headers_for("audio/wav",len(audio),marks)
            self.wfile.write(audio)
        except (RuntimeError,ValueError,OSError):
            self.send_error(503)

def serve(port=8877,folder=None):
    server=ThreadingHTTPServer(("127.0.0.1",port), Handler)
    server.host="127.0.0.1:"+str(server.server_port)
    server.phone=Phone(server.server_port,folder)
    server.speech=Speech()
    threading.Thread(target=server.serve_forever,daemon=True).start()
    return server
