"""Aedovox en el celular: acceso por Tailscale, audio continuo y "Llevar para el viaje".

- Acceso: el iPhone entra por Tailscale Serve (https://<mac>.<red>.ts.net), que solo ven tus dispositivos.
  Además pide un PIN la primera vez en cada teléfono (después queda una sesión guardada).
- Audio continuo: el iPhone frena la página entre frases cuando la pantalla está bloqueada, así que el
  celular recibe un audio continuo (HLS, el formato de audio por partes que el iPhone reproduce de fondo).
  La Mac lo va generando frase por frase, unos minutos por delante de lo que escuchás.
- Viaje: un solo archivo de audio con las próximas horas, para escuchar sin señal.
Nada de esto sale de tus dispositivos: el audio va de tu Mac a tu teléfono por la red privada.
"""
import hashlib
import json
import os
import re
import secrets
import shutil
import struct
import subprocess
import tempfile
import threading
import time
import wave
from pathlib import Path

import calor
from imageio_ffmpeg import get_ffmpeg_exe

SR = 24000
AHEAD = 12 * 60         # cuánto audio se genera por delante de lo que se está escuchando
CHARS_PER_SEC = 13

# ---------------------------------------------------------------- Tailscale
TS_BINS = [str(Path(os.environ.get("ProgramFiles","C:/Program Files"))/"Tailscale"/"tailscale.exe"),"/Applications/Tailscale.app/Contents/MacOS/Tailscale", "/usr/local/bin/tailscale", "/opt/homebrew/bin/tailscale"]
_ts_cache = {"t": 0, "v": None}


# Sin esto, el programa de Tailscale para Mac, llamado sin una terminal (como lo llama la app),
# intenta abrir su ventana en vez de responder.
TS_ENV = {**os.environ, "TAILSCALE_BE_CLI": "1"}


def ts_bin():
    return next((b for b in TS_BINS if os.path.exists(b)), shutil.which("tailscale"))


def ts_status(fresh=False):
    """Nombre de esta Mac en Tailscale, su dueño, y si el https y el acceso (serve) están activos."""
    if not fresh and time.time() - _ts_cache["t"] < 30:
        return _ts_cache["v"]
    out = {"installed": False, "running": False, "host": None, "owner": None, "https": False, "serving": False, "port": None}
    b = ts_bin()
    if b:
        out["installed"] = True
        try:
            st = json.loads(subprocess.run([b, "status", "--json"], capture_output=True, timeout=5, env=TS_ENV).stdout)
            me = st.get("Self") or {}
            out["running"] = st.get("BackendState") == "Running"
            out["host"] = (me.get("DNSName") or "").rstrip(".") or None
            user = (st.get("User") or {}).get(str(me.get("UserID")), {})
            out["owner"] = user.get("LoginName")
            caps = " ".join(me.get("Capabilities") or []) + " " + " ".join((me.get("CapMap") or {}).keys())
            out["https"] = bool(st.get("CertDomains")) or "cap/https" in caps
            sv = json.loads(subprocess.run([b, "serve", "status", "--json"], capture_output=True, timeout=5, env=TS_ENV).stdout or b"{}")
            for host, web in (sv.get("Web") or {}).items():
                if not host.endswith(":8443"):
                    continue
                out["occupied"] = True
                for key,h in (web.get("Handlers") or {}).items():
                    if key != "/" or len(web.get("Handlers") or {})!=1 or not h.get("Proxy","").startswith("http://127.0.0.1:"):
                        continue
                    m = re.search(r":(\d+)", h.get("Proxy", ""))
                    if m:
                        out["serving"], out["port"] = True, int(m.group(1))
        except Exception as e:  # noqa: BLE001
            print("Tailscale:", e)
    _ts_cache.update(t=time.time(), v=out)
    return out


def ts_serve(port, on=True):
    """Publica (o deja de publicar) Aedovox solo dentro de tu red de Tailscale.
    Devuelve (listo, mensaje, enlace): si a tu cuenta le falta activar algo (HTTPS), Tailscale da un enlace
    y se solicita volver a activar después de autorizar el servicio."""
    b = ts_bin()
    if not b:
        return False, "Tailscale no está instalado.", None
    if not on:
        status=ts_status(True)
        if status["port"] != port:
            return False, "No se modificaron otros servicios.", None
        result=subprocess.run([b, "serve", "--https=8443", "off"], capture_output=True, timeout=15, env=TS_ENV)
        if result.returncode:
            return False, "No se pudo detener Tailscale Serve.", None
        _ts_cache["t"] = 0
        return True, "", None
    proc = subprocess.Popen([b, "serve", "--bg", "--https=8443", str(port)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, env=TS_ENV)
    lines = []

    def pump():
        for line in proc.stdout:
            lines.append(line)

    threading.Thread(target=pump, daemon=True).start()
    end = time.time() + 20
    while time.time() < end and proc.poll() is None:
        link = re.search(r"https://login\.tailscale\.com/\S+", "".join(lines))
        if link:
            proc.terminate()
            return False, "", link.group(0)
        time.sleep(0.2)
    time.sleep(0.2)
    _ts_cache["t"] = 0
    msg = "".join(lines).strip()
    if proc.poll() is None:
        proc.terminate()
        return False, msg or "Tailscale no respondió.", None
    return proc.returncode == 0, msg, None


# ---------------------------------------------------------------- Acceso con PIN
class Access:
    """PIN del celular y sesiones guardadas (solo sus huellas: el PIN no queda escrito en ningún lado)."""

    def __init__(self, path):
        self.path = path
        self.lock = threading.RLock()
        self.fails = []

    def _read(self):
        try:
            return json.loads(self.path.read_text())
        except (OSError, ValueError):
            return {}

    def _write(self, d):
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(d))
        os.chmod(tmp, 0o600)
        tmp.replace(self.path)

    @staticmethod
    def _hash(pin, salt):
        return hashlib.pbkdf2_hmac("sha256", pin.encode(), bytes.fromhex(salt), 200_000).hex()

    def has_pin(self):
        return bool(self._read().get("pin"))

    def set_pin(self, pin):
        salt = secrets.token_hex(16)
        with self.lock:
            self._write({"pin": self._hash(pin, salt), "salt": salt, "sessions": []})  # cambiar el PIN cierra las sesiones

    def login(self, pin):
        """Devuelve un token de sesión, o None. Después de 5 errores, espera 10 minutos."""
        with self.lock:
            return self._login(pin)

    def _login(self,pin):
        now = time.time()
        self.fails = [t for t in self.fails if now - t < 600]
        if len(self.fails) >= 5:
            return None, "Demasiados intentos. Probá de nuevo en 10 minutos."
        d = self._read()
        if not d.get("pin") or not secrets.compare_digest(self._hash(pin, d["salt"]), d["pin"]):
            self.fails.append(now)
            return None, "PIN incorrecto."
        token = secrets.token_urlsafe(32)
        with self.lock:
            d = self._read()
            d.setdefault("sessions", []).append(hashlib.sha256(token.encode()).hexdigest())
            d["sessions"] = d["sessions"][-20:]
            self._write(d)
        return token, None

    def valid(self, token):
        if not token:
            return False
        h = hashlib.sha256(token.encode()).hexdigest()
        return any(secrets.compare_digest(h, s) for s in self._read().get("sessions", []))


# ---------------------------------------------------------------- Pronunciación (igual que en la app)
def spoken(text, pron):
    for p in pron or []:
        src, dst = str(p.get("from", "")).strip(), p.get("to")
        if src and dst is not None:
            text = re.sub(rf"(?<!\w){re.escape(src)}(?!\w)", lambda _m, d=dst: d, text, flags=re.IGNORECASE)
    return text


def pause_after(text, expr, page_end):
    base = {"sutil": 0.15, "equilibrada": 0.3, "expresiva": 0.45}.get(expr, 0.3)
    if re.search(r"[?!][\"”»)\]]*$", text):
        base += 0.15
    return base + (0.45 if page_end else 0)


# ---------------------------------------------------------------- AAC por partes (HLS "packed audio")
def id3_timestamp(seconds):
    """Etiqueta que el iPhone necesita al comienzo de cada parte: en qué momento empieza (reloj de 90 kHz)."""
    pts = int(round(seconds * 90000)) & ((1 << 33) - 1)
    owner = b"com.apple.streaming.transportStreamTimestamp\x00"
    data = owner + struct.pack(">Q", pts)
    frame = b"PRIV" + _synchsafe(len(data)) + b"\x00\x00" + data
    return b"ID3\x04\x00\x00" + _synchsafe(len(frame)) + frame


def _synchsafe(n):
    return bytes([(n >> 21) & 0x7F, (n >> 14) & 0x7F, (n >> 7) & 0x7F, n & 0x7F])


def encode_aac(pcm, workdir, name, fmt="adts"):
    wav, out = Path(workdir) / f"{name}.wav", Path(workdir) / f"{name}.{'aac' if fmt == 'adts' else 'm4a'}"
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm)
    subprocess.run([get_ffmpeg_exe(), "-loglevel","error","-y","-i",str(wav),"-c:a","aac","-b:a","64k",str(out)],check=True)
    wav.unlink(missing_ok=True)
    return out


def silence(sec):
    return b"\x00\x00" * int(SR * sec)


def sentences_from(pages, page, s):
    """(página, frase, texto) desde una posición hasta el final del libro."""
    for p in range(page, len(pages)):
        sents = pages[p] or []
        for i in range(s if p == page else 0, len(sents)):
            yield p, i, sents[i], i == len(sents) - 1


# ---------------------------------------------------------------- Audio continuo

FRAME_S = 1024 / SR
SEG_FRAMES = 93          # ~4 s por parte
TARGET = 4


def read_exact(f, n):
    out = b""
    while len(out) < n:
        chunk = f.read(n - len(out))
        if not chunk:
            break
        out += chunk
    return out


class Stream:
    """Una escucha en el celular: genera el audio desde una posición del libro, unos minutos por delante,
    con un solo codificador continuo (sin cortes entre partes)."""

    def __init__(self, sid, book_id, pages, page, s, voice, lang, expr, pron, audio_for, save_pos):
        self.sid, self.book_id = sid, book_id
        self.dir = Path(tempfile.mkdtemp(prefix="vozalta-escucha-"))
        self.segs = []                   # {"n", "t0", "dur", "file"}
        self.timeline = []               # [t0, página, frase]: dónde empieza cada frase en el audio
        self.t = 0.0                     # audio ya codificado
        self.pcm_t = 0.0                 # audio ya generado
        self.done = False
        self.error = None
        self.cancel = False
        self.played = -1                 # última parte que pidió el teléfono
        self.used = time.time()
        self.client_pos_at = 0
        self.alive_at = time.time()      # último pedido del reproductor del teléfono (lo pide seguido mientras suena)
        self.heard = None                # (hora, segundo del audio, velocidad, en pausa): lo último que avisó el teléfono
        self.saved_at = 0
        self.cv = threading.Condition()
        self.args = (pages, page, s, voice, lang, expr, pron)
        self.audio_for, self.save_pos = audio_for, save_pos
        self.enc = subprocess.Popen([get_ffmpeg_exe(), "-loglevel","error","-f","s16le","-ar","24000","-ac","1","-i","pipe:0","-c:a","aac","-b:a","64k","-f","adts","pipe:1"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, bufsize=-1)
        threading.Thread(target=self.reader, daemon=True).start()
        threading.Thread(target=self.run, daemon=True).start()

    def ahead(self):
        start = self.segs[self.played]["t0"] if 0 <= self.played < len(self.segs) else 0
        return self.pcm_t - start

    def emit(self, frames):
        n = len(self.segs)
        f = self.dir / f"p{n}.aac"
        f.write_bytes(id3_timestamp(self.t) + b"".join(frames))
        with self.cv:
            self.segs.append({"n": n, "t0": round(self.t, 3), "dur": len(frames) * FRAME_S, "file": f})
            self.t += len(frames) * FRAME_S
            self.cv.notify_all()

    def reader(self):
        frames = []
        try:
            while True:
                hdr = read_exact(self.enc.stdout, 7)
                if len(hdr) < 7:
                    break
                length = ((hdr[3] & 0x03) << 11) | (hdr[4] << 3) | (hdr[5] >> 5)
                frames.append(hdr + read_exact(self.enc.stdout, length - 7))
                # La primera parte sale apenas hay ~2 s, para empezar a sonar antes.
                if len(frames) >= (47 if not self.segs else SEG_FRAMES):
                    self.emit(frames)
                    frames = []
            if frames and not self.cancel:
                self.emit(frames)
        finally:
            with self.cv:
                self.done = True
                self.cv.notify_all()

    def run(self):
        pages, page, s, voice, lang, expr, pron = self.args
        try:
            for p, i, text, page_end in sentences_from(pages, page, s):
                # Si el teléfono dejó de pedir audio (app cerrada), no se sigue preparando.
                while not self.cancel and (self.ahead() > AHEAD or time.time() - self.alive_at > 90):
                    time.sleep(0.5)
                if self.cancel:
                    return
                t0 = time.time()
                pcm, marks = self.audio_for(spoken(text, pron), voice, lang, expr, self.book_id, shown=text)
                # Con un par de minutos ya listos, sin apuro: descansa entre frases para no recalentar la Mac.
                if self.ahead() > 120:
                    calor.rest(time.time() - t0, stop=lambda: self.cancel or self.ahead() < 90)
                pcm += silence(pause_after(text, expr, page_end))
                with self.cv:  # [inicio, página, frase, (texto: solo en viajes), inicio de cada palabra]
                    self.timeline.append([round(self.pcm_t, 3), p, i, None, marks])
                self.enc.stdin.write(pcm)
                self.enc.stdin.flush()
                self.pcm_t += len(pcm) / 2 / SR
        except Exception as e:  # noqa: BLE001
            if not self.cancel:
                print("Error en el audio continuo:", e)
                self.error = str(e)
        finally:
            try:
                self.enc.stdin.close()  # el codificador entrega lo que le queda y termina
            except OSError:
                pass

    def playlist(self):
        """Lista de partes (m3u8) que el iPhone vuelve a pedir cada pocos segundos mientras crece."""
        with self.cv:
            end = time.time() + (45 if not self.segs else 10)  # el primer arranque del motor puede tardar
            while len(self.segs) < 2 and not self.done and time.time() < end:
                self.cv.wait(timeout=0.5)
            segs, done = list(self.segs), self.done
        self.used = self.alive_at = time.time()
        self.fallback_save()
        lines = ["#EXTM3U", "#EXT-X-VERSION:3", f"#EXT-X-TARGETDURATION:{TARGET}", "#EXT-X-MEDIA-SEQUENCE:0",
                 "#EXT-X-PLAYLIST-TYPE:EVENT", "#EXT-X-START:TIME-OFFSET=0,PRECISE=YES"]
        for sg in segs:
            lines += [f"#EXTINF:{sg['dur']:.3f},", f"p{sg['n']}.aac"]
        if done:
            lines.append("#EXT-X-ENDLIST")
        return ("\n".join(lines) + "\n").encode()

    def segment(self, n):
        self.used = self.alive_at = time.time()
        if not 0 <= n < len(self.segs):
            return None
        if self.heard is None and n == 0:
            self.heard = (time.time(), 0.0, 1.0, False)  # empezó a sonar desde el principio
        self.played = max(self.played, n)
        self.fallback_save()
        return self.segs[n]["file"].read_bytes()

    def client_said(self, t, rate, paused):
        """El teléfono avisó dónde va: segundo del audio, velocidad y si está en pausa."""
        self.client_pos_at = time.time()
        try:
            self.heard = (time.time(), max(0.0, float(t)), min(4.0, max(0.25, float(rate or 1))), bool(paused))
        except (TypeError, ValueError):
            pass

    def estimate(self):
        """Segundo del audio que debería estar sonando, contando el tiempo desde el último aviso del teléfono.
        Solo mientras el reproductor sigue vivo: al cerrar la app deja de pedir y el reloj se frena ahí."""
        if self.heard is None:
            return None
        at, t, rate, paused = self.heard
        if paused:
            return t
        est = t + max(0.0, min(time.time(), self.alive_at + 2) - at) * rate
        if 0 <= self.played < len(self.segs):  # nunca más allá de lo que el teléfono ya bajó
            sg = self.segs[self.played]
            est = min(est, sg["t0"] + sg["dur"])
        return est

    def fallback_save(self):
        # Con la pantalla bloqueada el teléfono puede dejar de avisar; la Mac guarda la posición estimada
        # (no la de las partes bajadas, que van minutos por delante de lo que se escucha).
        now = time.time()
        if now - self.client_pos_at <= 45 or now - self.saved_at < 10:
            return
        est = self.estimate()
        if est is None:
            return
        hit = [x for x in self.timeline if x[0] <= est - 2]
        if hit:
            self.saved_at = now
            self.save_pos(self.book_id, hit[-1][1], hit[-1][2])

    def info(self, since=0):
        """Estado del audio. Con since, solo las frases nuevas desde esa (para no mandar todo cada vez)."""
        self.used = time.time()
        with self.cv:
            return {"ready": round(self.t, 2), "parts": len(self.segs), "timeline": self.timeline[since:],
                    "since": since, "total": len(self.timeline), "done": self.done, "error": self.error}

    def close(self):
        self.cancel = True
        try:
            self.enc.kill()
        except OSError:
            pass
        shutil.rmtree(self.dir, ignore_errors=True)


class Streams:
    def __init__(self):
        self.all = {}
        self.lock = threading.Lock()
        threading.Thread(target=self._reaper, daemon=True).start()

    def get(self, sid):
        return self.all.get(sid)

    def start(self, sid, **kw):
        with self.lock:
            if sid in self.all:
                return self.all[sid]
            for other in list(self.all.values()):  # una sola escucha a la vez: las otras se cierran
                other.close()
                self.all.pop(other.sid, None)
            st = Stream(sid, **kw)
            self.all[sid] = st
            return st

    def busy(self):
        """Hay alguien escuchando en el teléfono y le falta audio preparado: tiene prioridad sobre los viajes."""
        now = time.time()
        return any(not st.done and not st.cancel and now - st.alive_at < 30 and st.ahead() < 120
                   for st in list(self.all.values()))

    def _reaper(self):
        while True:
            time.sleep(60)
            with self.lock:
                for sid, st in list(self.all.items()):
                    if time.time() - st.used > 6 * 3600:
                        st.close()
                        self.all.pop(sid, None)


# ---------------------------------------------------------------- Llevar para el viaje
class Trip:
    """Las próximas horas de un libro para escuchar sin conexión, en partes de pocos minutos.
    Cada parte se puede bajar apenas está lista (la primera, en un par de minutos). Todo queda en disco
    (en la carpeta temporal, fuera de iCloud), así que sobrevive si la Mac o la app se reinician."""

    FIRST = 150      # la primera parte es corta, para tener algo enseguida
    PART = 600       # las demás, de unos 10 minutos

    def __init__(self, folder, state, pages, audio_for, busy=lambda: False):
        self.dir = Path(folder) / state["id"]
        self.dir.mkdir(parents=True, exist_ok=True)
        self.state = state           # lo que se guarda en viaje.json
        self.id = state["id"]
        self.meta = state["meta"]
        self.cancel = False
        self.cur_t = 0.0             # lo preparado de la parte que se está armando
        self.lock = threading.Lock()
        self.pages = pages
        self.audio_for, self.busy = audio_for, busy
        self.save()
        if not state.get("done"):
            threading.Thread(target=self.run, daemon=True).start()

    @classmethod
    def new(cls, folder, tid, book, pages, page, s, hours, voice, lang, expr, pron, audio_for, busy):
        state = {"id": tid, "target": hours * 3600, "seconds": 0.0, "done": False, "error": None, "parts": [],
                 "next": {"page": page, "s": s}, "expr": expr, "pron": pron,
                 "meta": {"id": tid, "book": book["id"], "title": book.get("title"), "author": book.get("author"),
                          "lang": lang, "voice": voice, "hours": hours, "start": {"page": page, "s": s},
                          "createdAt": time.time()}}
        return cls(folder, state, pages, audio_for, busy)

    @classmethod
    def load(cls, folder, path, pages_of, audio_for, busy):
        """Retoma un viaje guardado (después de reiniciar la Mac o la app)."""
        try:
            state = json.loads(Path(path).read_text())
            pages = pages_of(state["meta"]["book"])
        except (OSError, ValueError, KeyError):
            return None
        if not pages or time.time() - state["meta"]["createdAt"] > 3 * 86400:
            return None
        state["error"] = None
        return cls(folder, state, pages, audio_for, busy)

    def save(self):
        tmp = self.dir / "viaje.tmp"
        tmp.write_text(json.dumps(self.state, ensure_ascii=False))
        tmp.replace(self.dir / "viaje.json")

    def run(self):
        st = self.state
        nxt = st["next"]
        voice, lang = st["meta"]["voice"], st["meta"]["lang"]
        pcm, timeline, t, first = [], [], 0.0, None
        try:
            for p, i, text, page_end in sentences_from(self.pages, nxt["page"], nxt["s"]):
                if self.cancel:
                    return
                if st["seconds"] + t >= st["target"]:
                    break
                while self.busy() and not self.cancel:  # primero lo que estás escuchando ahora
                    time.sleep(1)
                t0 = time.time()
                chunk, marks = self.audio_for(spoken(text, st["pron"]), voice, lang, st["expr"], st["meta"]["book"], shown=text)
                # Descanso entre frases (más si la Mac está con batería o tibia): el viaje se arma de a poco, sin recalentar.
                calor.rest(time.time() - t0, stop=lambda: self.cancel or self.busy())
                chunk += silence(pause_after(text, st["expr"], page_end))
                if first is None:
                    first = {"page": p, "s": i}
                timeline.append([round(t, 2), p, i, text, marks])
                pcm.append(chunk)
                t += len(chunk) / 2 / SR
                self.cur_t = t
                if t >= (self.FIRST if not st["parts"] else self.PART):
                    self.finish_part(b"".join(pcm), timeline, t, first, {"page": p, "s": i})
                    pcm, timeline, t, first = [], [], 0.0, None
            if pcm and not self.cancel:
                self.finish_part(b"".join(pcm), timeline, t, first, {"page": timeline[-1][1], "s": timeline[-1][2]})
            st["done"] = True
        except Exception as e:  # noqa: BLE001
            print("Error al preparar el viaje:", e)
            st["error"] = str(e)
        finally:
            if not self.cancel:
                with self.lock:
                    self.save()

    def finish_part(self, pcm, timeline, secs, start, end):
        st = self.state
        k = len(st["parts"])
        encode_aac(pcm, self.dir, f"parte-{k}", fmt="m4a")
        (self.dir / f"parte-{k}.json").write_text(json.dumps(
            {"k": k, "start": start, "end": end, "duration": round(secs, 2), "timeline": timeline}, ensure_ascii=False))
        # La que sigue arranca en la frase siguiente a la última de esta parte.
        nxt = next(sentences_from(self.pages, end["page"], end["s"] + 1), None)
        with self.lock:
            st["parts"].append({"k": k, "duration": round(secs, 2), "start": start, "end": end})
            st["seconds"] += secs
            self.cur_t = 0.0
            st["next"] = {"page": nxt[0], "s": nxt[1]} if nxt else end
            self.save()

    def status(self):
        st = self.state
        return {"id": self.id, "book": st["meta"]["book"], "title": st["meta"]["title"],
                "seconds": round(st["seconds"] + (0 if st["done"] else self.cur_t)),
                "target": st["target"], "done": st["done"], "error": st["error"],
                "parts": [{"k": x["k"], "duration": x["duration"]} for x in st["parts"]]}

    def part(self, k, audio=False):
        f = self.dir / f"parte-{int(k)}.{'m4a' if audio else 'json'}"
        return f.read_bytes() if f.exists() else None

    def close(self):
        self.cancel = True
        shutil.rmtree(self.dir, ignore_errors=True)
