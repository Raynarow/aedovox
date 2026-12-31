"""Run from the repository root after packaging."""
import hashlib
import json
import zipfile
from pathlib import Path
import argparse
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"scripts"))
from package import LAUNCHERS, archive_name
from limpiar_pruebas import limpiar

parser=argparse.ArgumentParser(description="Valida dist y limpia los ZIP de prueba tras una validación completa.")
parser.add_argument("--prueba",action="store_true",help="Validar solo dist/pruebas, sin limpiar")
args=parser.parse_args()
if not __debug__ or Path.cwd()!=ROOT:
    parser.error("Ejecutar desde la raíz del repositorio sin optimizaciones")
dist=ROOT/"dist"
out=dist/"pruebas" if args.prueba else dist
expected={archive_name(p)+".zip" for p in ["web",*LAUNCHERS]}
manifest=out/"SHA256SUMS.txt"
assert out.resolve()==out and not manifest.is_symlink()
lines=manifest.read_text().splitlines()
names=[line.split("  ")[1] for line in lines]
assert names and len(names)==len(set(names)) and set(names)<=expected, names


files=json.loads(Path("packs.json").read_text())["files"]
assert len(files)==len(set(f["url"] for f in files))
for entry in files:
    path=Path(entry["url"][1:])
    assert path.is_file() and path.stat().st_size==entry['size']<100*1024*1024,path
    assert not any(p.startswith(".") for p in path.parts)
    assert "modelo/aeda/" not in entry["url"]
    if entry["url"].endswith(".onnx"):
        assert entry["pack"]!="base"
digest=hashlib.sha256()
for i in range(4):
    digest.update(Path(f"modelo/piper/es_AR-daniela-high.onnx.{i}.bin").read_bytes())
assert digest.hexdigest()=="7ceb1fc0dab349418c5b54a639ae9ee595212d7c9ea422220d8419163d5cc985"
assert Path("version.txt").read_text().splitlines()[0] in Path("web-api.js").read_text()
assert "voz-alta-web" in Path("web-api.js").read_text()
for line in lines:
    sha,name=line.split("  ")
    p=out/name
    assert not p.is_symlink()
    with p.open("rb") as f:assert hashlib.file_digest(f,"sha256").hexdigest()==sha
    desktop="Desktop" in name
    with zipfile.ZipFile(p) as z:
        paths={n.split("/",1)[1] if desktop else n:n for n in z.namelist()}
        assert z.read(paths["version.txt"])==Path("version.txt").read_bytes(), name
        for entry in files:
            asset=entry["url"][1:]
            assert z.getinfo(paths[asset]).file_size==entry["size"]
        assert ("desktop/main.py" in paths)==desktop
        assert (".htaccess" in paths)!=desktop
        assert not any(n.startswith((".git/","_pruebas/","tools/")) or n.endswith((".log",".pyc",".pt",".safetensors",".mp3")) for n in paths)
        if desktop:
            assert len([n for n in paths if n.endswith((".command",".sh",".cmd"))])==1
    print("OK", name)

if not args.prueba and set(names)==expected:
    limpiar(dist,expected)
else:
    print("Validación parcial o de prueba. Se conservan los instaladores de prueba.")
