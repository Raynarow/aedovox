"""Ritmo de los trabajos largos (descargas, viajes del teléfono, exportar audio) para que la Mac no se caliente.

En vez de generar frase tras frase con la placa de video al 100 % todo el tiempo, después de cada frase
se descansa un rato proporcional a lo que tardó:
  - enchufada y fresca: 40 % de descanso (la descarga sigue siendo más rápida que escucharla);
  - con batería o en modo de bajo consumo: tanto descanso como trabajo;
  - si macOS avisa que está tibia: el doble; caliente: casi en pausa hasta que se enfríe.
Solo biblioteca estándar: lo usan los dos procesos (server.py y clone_worker.py).
"""
import ctypes
import ctypes.util
import subprocess
import threading
import time

_cache = {"t": 0.0, "thermal": 0, "battery": False, "low": False}
_lock = threading.Lock()


def _process_info():
    """NSProcessInfo de macOS: estado térmico (0 normal, 1 tibia, 2 caliente, 3 crítica) y bajo consumo."""
    try:
        objc = ctypes.cdll.LoadLibrary(ctypes.util.find_library("objc"))
        ctypes.cdll.LoadLibrary("/System/Library/Frameworks/Foundation.framework/Foundation")
        objc.objc_getClass.restype = ctypes.c_void_p
        objc.sel_registerName.restype = ctypes.c_void_p
        send = objc.objc_msgSend
        send.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
        send.restype = ctypes.c_void_p
        pi = send(objc.objc_getClass(b"NSProcessInfo"), objc.sel_registerName(b"processInfo"))
        send.restype = ctypes.c_long
        thermal = send(pi, objc.sel_registerName(b"thermalState"))
        low = send(pi, objc.sel_registerName(b"isLowPowerModeEnabled"))
        send.restype = ctypes.c_void_p
        return int(thermal), bool(low)
    except Exception:  # noqa: BLE001 (otro sistema o algo cambió: se asume normal)
        return 0, False


def state():
    """Estado actual, consultado como mucho cada 20 segundos."""
    with _lock:
        if time.time() - _cache["t"] > 20:
            thermal, low = _process_info()
            try:
                batt = "Battery Power" in subprocess.run(["pmset", "-g", "batt"], capture_output=True,
                                                         text=True, timeout=5).stdout
            except (OSError, subprocess.SubprocessError):
                batt = False
            _cache.update(t=time.time(), thermal=thermal, battery=batt, low=low)
        return dict(_cache)


def rest_for(work_s):
    """Cuántos segundos descansar después de un trabajo de work_s segundos."""
    s = state()
    if s["thermal"] >= 2:
        return max(30.0, work_s * 4)
    k = 0.4
    if s["battery"] or s["low"]:
        k = 1.0
    if s["thermal"] == 1:
        k = max(k, 2.0)
    return work_s * k


def rest(work_s, stop=lambda: False):
    """Descansa lo que corresponda; corta antes si stop() se vuelve verdadero (cancelado, o hay algo urgente)."""
    end = time.time() + rest_for(work_s)
    while time.time() < end and not stop():
        time.sleep(min(0.5, max(0.0, end - time.time())))
