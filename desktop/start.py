"""Primer inicio de Aedovox. No requiere privilegios de administrador."""
import hashlib
import json
import os
from pathlib import Path
import platform
import shutil
import subprocess
import sys
import urllib.request
import venv

HERE = Path(__file__).resolve().parent
HOME = Path.home()/".aedovox"
MODELS = HOME/"models"
ENV = HOME/f"alpha1-{sys.version_info.major}.{sys.version_info.minor}-{platform.machine()}"
PYTHON = ENV/("Scripts/python.exe" if os.name=="nt" else "bin/python")
REPOS = ["chatterbox","Chatterbox-Multilingual-es-mx-latam"]

def verify(file,size,digest):
    if not file.is_file() or file.stat().st_size != size:
        return False
    with file.open("rb") as f:
        return hashlib.file_digest(f,"sha256").hexdigest()==digest

def download(name,size,digest):
    dest=MODELS/name
    if verify(dest,size,digest):
        return
    part=dest.with_suffix(dest.suffix+".part")
    repo=REPOS[int(name=="t3_es_mx_latam.safetensors")]
    url=f"https://huggingface.co/ResembleAI/{repo}/resolve/main/{name}"
    if part.exists() and part.stat().st_size>=size:
        part.unlink()
    start=part.stat().st_size if part.exists() else 0
    print(f"{name} ({size/2**20:.0f} MiB)",flush=True)
    request=urllib.request.Request(url,headers={"Range":f"bytes={start}-"} if start else {})
    with urllib.request.urlopen(request,timeout=120) as response:
        with part.open("ab" if response.status==206 else "wb") as f:
            while chunk:=response.read(1024*1024):
                f.write(chunk)
                print(f"\r{f.tell()*100/size:.1f}%",end="",flush=True)
    print()
    if not verify(part,size,digest):
        raise ValueError("Descarga incompleta o no verificada. Volvé a iniciar para reintentar.")
    part.replace(dest)

def setup():
    if sys.version_info[:2] not in [(3,11),(3,12),(3,13)]:
        raise SystemExit("Usá Python de 64 bits, versión 3.11, 3.12 o 3.13.")
    if sys.platform=="darwin" and platform.machine()!="arm64":
        raise SystemExit("Esta alpha de macOS requiere Apple Silicon y Python arm64.")
    manifest=json.loads((HERE/"models.json").read_text())
    stamp=ENV/"installed.txt"
    version=hashlib.sha256(b"".join((HERE/f).read_bytes() for f in ("requirements.txt","speech.txt","models.json"))).hexdigest()
    if (PYTHON.is_file() and stamp.exists() and stamp.read_text()==version and
        all((MODELS/f).is_file() and (MODELS/f).stat().st_size==v[0] for f,v in manifest.items())):
        return
    print("Aedovox Desktop Alpha 1.1 · instalación por usuario")
    print("Se descargarán las dependencias desde PyPI, PyTorch y GitHub y 5,35 GB de modelos desde Hugging Face.")
    print("Carpeta de instalación",HOME)
    if input("¿Continuar? [s/N] ").strip().lower() not in ("s","si","sí","y","yes"):
        raise SystemExit(0)
    MODELS.mkdir(parents=True,exist_ok=True)
    if not PYTHON.is_file():
        venv.create(ENV,with_pip=True)
    def pip(*args):
        subprocess.run([str(PYTHON),"-m","pip","install",*args],check=True)
    pip("--upgrade","pip")
    if sys.platform!="darwin":
        pip("--index-url","https://download.pytorch.org/whl/cpu","torch==2.6.0","torchaudio==2.6.0")
    pip("-r",str(HERE/"requirements.txt"))
    pip("--no-deps","-r",str(HERE/"speech.txt"))
    subprocess.run([str(PYTHON),"-c","import engine,perth;from PySide6 import QtWebEngineWidgets;assert perth.PerthImplicitWatermarker"],cwd=HERE,check=True)
    for name,(size,digest) in manifest.items():
        download(name,size,digest)
    stamp.write_text(version)

if __name__=="__main__":
    setup()
    os.environ["AEDOVOX_MODELS"]=str(MODELS)
    os.environ["AEDOVOX_ENGINE_PYTHON"]=str(PYTHON)
    if sys.platform=="darwin":
        bundle=HERE/"Aedovox Alpha.app"
        subprocess.run([str(PYTHON),str(HERE/"mac_app.py"),str(bundle)],check=True)
        raise SystemExit(subprocess.call(["/usr/bin/open",str(bundle)]))
    raise SystemExit(subprocess.call([str(PYTHON),str(HERE/"main.py")]))
