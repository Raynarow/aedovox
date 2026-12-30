"""Síntesis del lector de escritorio. Los pesos y los perfiles personales quedan fuera del repositorio."""
from pathlib import Path
import gc, io, os, time, wave, tempfile, hashlib, threading
os.environ.setdefault("HF_HUB_OFFLINE", "1")  # todo local: nada se baja en tiempo de uso
os.environ.setdefault("TQDM_DISABLE", "1")  # sin barras de progreso en la consola
# Tope de memoria de la GPU (fracción de lo que macOS le recomienda usar). Sin tope, PyTorch acumula
# memoria frase tras frase y puede llegar a decenas de GB.
os.environ.setdefault("PYTORCH_MPS_HIGH_WATERMARK_RATIO", "0.3")  # tope duro (~14 GB en una Mac de 64 GB)
os.environ.setdefault("PYTORCH_MPS_LOW_WATERMARK_RATIO", "0.2")   # desde acá, libera antes de pedir más
IDLE_UNLOAD_S = int(os.environ.get("VOZALTA_IDLE_UNLOAD", "600"))  # sin uso 10 min → libera toda la memoria
import torch  # noqa: E402
import chatterbox.mtl_tts as M  # noqa: E402
# MLX (el sistema de Apple para sus chips) genera los "sonidos" ~3 veces más rápido que PyTorch.
try:
    if not torch.backends.mps.is_available():
        raise ImportError("MPS unavailable")
    import mlx.core as mx  # noqa: E402
    from t3_mlx import Interrupted, MlxT3  # noqa: E402
    mx.set_cache_limit(256 * 2**20)  # MLX guarda poca memoria de reserva
except ImportError:
    mx = None

    class Interrupted(Exception):
        pass

ROOT = Path(__file__).resolve().parent.parent
CK = Path(os.environ.get("AEDOVOX_MODELS", Path.home()/".aedovox"/"models"))
lock = threading.Lock()
EXPR = {
    "sutil": {"exaggeration": 0.35, "cfg_weight": 0.5, "temperature": 0.7},
    "equilibrada": {"exaggeration": 0.5, "cfg_weight": 0.5, "temperature": 0.8},
    "expresiva": {"exaggeration": 0.9, "cfg_weight": 0.35, "temperature": 0.9},
}
STYLE_OF = {"sutil": "calma", "expresiva": "viva"}  # equilibrada: la muestra tal cual (lo más limpio primero)
state = {"ready": False, "error": None, "device": None, "loaded": [], "loading": False}
models = {}
warmed = set()  # voces ya "en calor" con el modelo cargado
shared = {}  # piezas comunes a los dos idiomas (codificador de voz, decodificador, tokenizador)
conds_cache = {}
def load_t3(fname, device):
    t3 = M.T3(M.T3Config.multilingual())
    sd = M.load_safetensors(CK / fname)
    if "model" in sd:
        sd = sd["model"][0]
    t3.load_state_dict(sd)
    return t3.to(device).eval()


# "latam": ajuste de español latino (por defecto en español) · "mtl": multilingüe (inglés, y español "general").
T3_FILES = {"latam": "t3_es_mx_latam.safetensors", "mtl": "t3_mtl23ls_v3.safetensors"}


def model_key(accent, lang):
    return "latam" if lang == "es" and accent!="general" else "mtl"

def load_shared(device):
    cpu = torch.device("cpu")
    ve = M.VoiceEncoder()
    ve.load_state_dict(torch.load(CK / "ve.pt", map_location=cpu, weights_only=True))
    ve.to(device).eval()
    s3 = M.S3Gen()
    # s3gen_v3 no incluye dos tablas fijas del tokenizador (filtro mel y ventana): S3Gen ya las calcula al crearse.
    res = s3.load_state_dict(torch.load(CK / "s3gen_v3.pt", map_location=cpu, weights_only=True), strict=False)
    bad = set(res.missing_keys) - {"tokenizer._mel_filters", "tokenizer.window"}
    if bad or res.unexpected_keys:
        raise RuntimeError(f"s3gen_v3 incompatible: faltan {sorted(bad)}, sobran {res.unexpected_keys}")
    s3.to(device).eval()
    tok = M.MTLTokenizer(str(CK / "grapheme_mtl_merged_expanded_v1.json"))
    shared.update(ve=ve, s3=s3, tok=tok)


def free_memory():
    gc.collect()
    if torch.backends.mps.is_available():
        torch.mps.empty_cache()
    if mx is not None:
        mx.clear_cache()


def model_for(key):
    """Devuelve el modelo del idioma, cargándolo si hace falta. Se llama con `lock` tomado.
    Con MLX, cada idioma ocupa ~1 GB y los dos quedan cargados (cambiar de voz es instantáneo).
    Sin MLX, solo un idioma a la vez: al cambiar se descarga el otro (~2 GB)."""
    key = key if key in T3_FILES else "latam"
    if key in models:
        return models[key]
    state["loading"] = True
    try:
        t = time.time()
        device = state["device"]
        if not shared:
            load_shared(device)
        fast = mx is not None and device == "mps"
        if not fast:
            for other in list(models):
                del models[other]
            conds_cache.clear()
            warmed.clear()
            free_memory()
        if fast:
            # Se arma en la memoria común, el transformador pasa a MLX y solo el resto (chico) sube a la placa.
            t3 = load_t3(T3_FILES[key], torch.device("cpu"))
            engine = MlxT3(t3)
            engine.interrupt = lambda: False
            engine.release_original()
            t3 = t3.to(device)
            t3.inference = engine.inference
        else:
            t3 = load_t3(T3_FILES[key], device)
        models[key] = M.ChatterboxMultilingualTTS(t3, shared["s3"], shared["ve"], shared["tok"], device)
        state["loaded"] = sorted(models)
        free_memory()
        print(f"Modelo {key} cargado en {device}{' + MLX' if fast else ''} ({time.time() - t:.0f}s)", flush=True)
        return models[key]
    finally:
        state["loading"] = False

def styled_ref(ref, expr):
    """Para sutil y expresiva: la misma muestra, pero empezando por su fragmento de 10 s más parejo
    o más animado (entre los que se escuchan bien). El modelo imita cómo habla la persona ahí.
    Se calcula una sola vez por muestra y queda guardado junto a ella."""
    style = STYLE_OF.get(expr)
    if not style:
        return ref
    out = ref.with_name(f"{ref.stem}-{style}.wav")
    if out.exists() and out.stat().st_mtime >= ref.stat().st_mtime:
        return out
    import librosa
    import numpy as np
    import soundfile as sf
    y, sr = sf.read(ref, dtype="float32")
    if y.ndim > 1:
        y = y.mean(axis=1)
    win, hop = 10 * sr, sr
    if len(y) < win + 5 * sr:  # muestra corta: no hay de dónde elegir
        return ref
    y16 = librosa.resample(y, orig_sr=sr, target_sr=16000)
    f0, voiced, _ = librosa.pyin(y16, fmin=70, fmax=500, sr=16000, frame_length=1024, hop_length=400)
    fps = 16000 / 400
    rows = []
    for start in range(0, len(y) - win + 1, hop):
        a, b = int(start / sr * fps), int((start + win) / sr * fps)
        v = voiced[a:b]
        f = f0[a:b][v]
        if len(f) < 20:
            continue
        rows.append((start, v.mean(), np.std(12 * np.log2(f / np.median(f)))))
    if not rows:
        return ref
    best_voicing = max(r[1] for r in rows)
    clean = [r for r in rows if r[1] >= max(0.4, 0.8 * best_voicing)]
    pick = (min if style == "calma" else max)(clean, key=lambda r: r[2])[0]
    sf.write(out, np.concatenate([y[pick:pick + win], y[:pick], y[pick + win:]]), sr, subtype="PCM_16")
    return out


state["device"] = "mps" if torch.backends.mps.is_available() else "cpu"

def render(text, lang, expr, reference=None, accent='latino'):
    import soundfile as sf
    if lang not in ("es", "pt", "en") or expr not in EXPR or not isinstance(text,str) or not 0 < len(text) <= 1200:
        raise ValueError("Solicitud de lectura inválida")
    with lock, tempfile.TemporaryDirectory(prefix="aedovox-") as tmp:
        if reference is None:
            samples, sr = sf.read(ROOT/"voces"/"aeda"/f"aeda-{lang}.flac", dtype="int16")
            buf = io.BytesIO()
            sf.write(buf,samples,sr,format="WAV",subtype="PCM_16")
            reference=buf.getvalue()
        with wave.open(io.BytesIO(reference)) as wav:
            if (wav.getnchannels(),wav.getsampwidth(),wav.getframerate())!=(1,2,24000) or not 0<wav.getnframes()<=180*24000:
                raise ValueError("Audio inválido")
        variant=model_key(accent,lang)
        key=(hashlib.sha256(reference).digest(),variant,expr)
        model=model_for(variant)
        params=EXPR[expr]
        if key not in conds_cache:
            path=Path(tmp)/"voice.wav"
            path.write_bytes(reference)
            model.prepare_conditionals(str(styled_ref(path,expr)),exaggeration=params["exaggeration"])
            if len(conds_cache)>=4:
                del conds_cache[next(iter(conds_cache))]
            conds_cache[key]=model.conds
        model.conds=conds_cache[key]
        clips=[]
        while text:
            end=len(text) if len(text)<=240 else max(text.rfind(" ",0,240),0) or 240
            part,text=text[:end].strip(),text[end:].strip()
            if part:
                audio=model.generate(part, language_id=lang, **params)
                clips.append((audio.squeeze(0).detach().cpu().numpy().clip(-1,1)*32767).astype("<i2").tobytes())
        conds_cache[key]=model.conds
        buf=io.BytesIO()
        with wave.open(buf,"wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(model.sr)
            w.writeframes(b"".join(clips))
        return buf.getvalue()
