"""Cuándo empieza cada palabra dentro del audio de una frase (para el modo TDAH).

Las voces no dicen en qué momento suena cada palabra, así que se mide en el audio:
dónde arranca y termina la voz, y dónde están las pausas (que caen en las comas y los puntos).
Entre pausa y pausa, las palabras se reparten por cantidad de sílabas.
"""
import io
import re
import wave

PUNCT = re.compile(r"[,;:.!?…—–)\]»”\"']$")
VOWELS = re.compile(r"[aeiouáéíóúüàèìòùy]+", re.IGNORECASE)


def weight(word):
    """Cuánto tarda en decirse una palabra, en sílabas aproximadas."""
    digits = sum(c.isdigit() for c in word)
    syl = len(VOWELS.findall(word)) + 2 * digits
    return max(1, syl) + 0.35


def word_marks(pcm, sr, text):
    """pcm: int16 mono. Devuelve un tiempo de inicio (s) por cada palabra de text.split()."""
    import numpy as np  # aquí adentro: el servidor arranca aunque falte (sin Kokoro)

    words = text.split()
    if not words:
        return []
    a = np.frombuffer(pcm[: len(pcm) // 2 * 2], dtype="<i2").astype(np.float32)
    hop = max(1, sr // 100)  # cuadros de 10 ms
    n = len(a) // hop
    w = np.array([weight(x) for x in words])
    if n < 10:
        return [0.0] * len(words)
    e = np.sqrt((a[: n * hop].reshape(n, hop) ** 2).mean(1))
    thr = max(float(np.percentile(e, 95)) * 0.06, 150.0)
    voiced = e > thr
    idx = np.flatnonzero(voiced)
    if not len(idx):
        return [0.0] * len(words)
    start, end = int(idx[0]), int(idx[-1]) + 1

    # Pausas dentro de la voz (≥ 90 ms): [inicio, fin) en cuadros.
    gaps = []
    k = start
    while k < end:
        if not voiced[k]:
            j = k
            while j < end and not voiced[j]:
                j += 1
            if j - k >= 9:
                gaps.append((k, j))
            k = j
        else:
            k += 1

    # Cortes posibles: después de cada palabra con puntuación (menos la última).
    cum = np.concatenate([[0.0], np.cumsum(w)])
    total = cum[-1]
    span = end - start
    anchors = []  # (índice de la palabra que arranca después de la pausa, fin de la pausa, inicio de la pausa)
    used = -1
    for b in [i for i, x in enumerate(words[:-1]) if PUNCT.search(x)]:
        expected = start + span * cum[b + 1] / total
        best = None
        for g, (g0, g1) in enumerate(gaps):
            if g <= used:
                continue
            d = abs((g0 + g1) / 2 - expected)
            if d < span * 0.3 and (best is None or d < best[0]):
                best = (d, g)
        if best:
            used = best[1]
            anchors.append((b + 1, gaps[best[1]][1], gaps[best[1]][0]))

    # Tramos de voz entre pausas; en cada uno, las palabras se reparten por sílabas.
    marks = [0.0] * len(words)
    segs = []
    w0, t0 = 0, start
    for wi, g1, g0 in anchors:
        segs.append((w0, wi, t0, g0))
        w0, t0 = wi, g1
    segs.append((w0, len(words), t0, end))
    for a0, a1, s0, s1 in segs:
        sub = w[a0:a1]
        acc = np.concatenate([[0.0], np.cumsum(sub)])
        for j in range(a1 - a0):
            marks[a0 + j] = (s0 + (s1 - s0) * acc[j] / acc[-1]) * hop / sr
    return [round(float(x), 2) for x in marks]


def wav_marks(data, text):
    """Lo mismo, a partir de un WAV. None si no es un WAV mono de 16 bits."""
    try:
        with wave.open(io.BytesIO(data)) as f:
            if f.getsampwidth() != 2 or f.getnchannels() != 1:
                return None
            return word_marks(f.readframes(f.getnframes()), f.getframerate(), text)
    except (wave.Error, EOFError):
        return None


def _has_sound(word):
    return any(c.isalnum() for c in word)


def from_timings(timings, text):
    """Tiempos exactos a partir de los fonemas que informa Kokoro. None si no coinciden las palabras."""
    import unicodedata

    starts, new = [], True
    for t in timings:
        ph = t.phoneme
        if ph.isspace():
            new = True
            continue
        if all(unicodedata.category(c)[0] == "P" for c in ph):
            continue
        if new:
            starts.append(t.start)
            new = False
    words = text.split()
    real = [i for i, w in enumerate(words) if _has_sound(w)]
    if len(real) != len(starts):
        return None
    marks = [None] * len(words)
    for i, s in zip(real, starts):
        marks[i] = round(float(s), 2)
    nxt = marks[real[-1]] if real else 0.0
    for i in range(len(words) - 1, -1, -1):  # signos sueltos ("—"): con la palabra que sigue
        if marks[i] is None:
            marks[i] = nxt
        nxt = marks[i]
    return marks


# Modelo de Kokoro con la duración de cada sonido a la vista: se agrega en memoria una salida "duration"
# (un nodo Identity sobre la duración que el modelo ya calcula). El archivo del modelo no se toca.
def _varint(n):
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        out.append(b | (0x80 if n else 0))
        if not n:
            return bytes(out)


def _read_varint(b, i):
    n = shift = 0
    while True:
        c = b[i]
        i += 1
        n |= (c & 0x7F) << shift
        shift += 7
        if not c & 0x80:
            return n, i


def _field(num, payload):
    if isinstance(payload, str):
        payload = payload.encode()
    return _varint(num << 3 | 2) + _varint(len(payload)) + payload


def timed_model(data, tensor="/encoder/Clip_output_0"):
    """Bytes del modelo ONNX con una salida más ("duration"). ValueError si no se puede."""
    node = _field(1, tensor) + _field(2, "duration") + _field(3, "duration_out") + _field(4, "Identity")
    vinfo = _field(1, "duration") + _field(2, _field(1, b"\x08\x01"))  # tensor float
    extra = _field(1, node) + _field(12, vinfo)
    i = 0
    while i < len(data):
        tag, j = _read_varint(data, i)
        num, wt = tag >> 3, tag & 7
        if wt == 0:
            _, k = _read_varint(data, j)
        elif wt == 1:
            k = j + 8
        elif wt == 5:
            k = j + 4
        elif wt == 2:
            ln, j = _read_varint(data, j)
            k = j + ln
            if num == 7:  # el grafo
                if tensor.encode() not in data:
                    raise ValueError("el modelo no tiene esa duración")
                return data[:i] + _varint(7 << 3 | 2) + _varint(ln + len(extra)) + data[j:k] + extra + data[k:]
        else:
            raise ValueError("formato inesperado")
        i = k
    raise ValueError("sin grafo")
