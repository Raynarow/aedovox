"""Build ZIPs from the reader manifest and explicit desktop sources only."""
import hashlib
import json
from pathlib import Path
import sys
import zipfile

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"dist"
LAUNCHERS={"macOS-arm64":"Abrir Aedovox.command","Windows-x64":"Abrir Aedovox.cmd","Linux-x86_64":"aedovox.sh"}
SOURCES="README.md phone.py celular.py marcas.py calor.py movil.html movil.js movil.css mobile-sw.js engine.py main.py models.json requirements.txt server.py speech.txt start.py t3_mlx.py worker.py".split()

def files():
    manifest=json.loads((ROOT/"packs.json").read_text())
    result={"packs.json","sw.js","LICENSE","THIRD_PARTY.md"}
    for row in manifest["files"]:
        path=row["url"].removeprefix("/")
        file=ROOT/path
        if (not file.resolve().is_relative_to(ROOT) or file.is_symlink() or file.stat().st_size!=row["size"]
                or any(p.startswith(".") for p in Path(path).parts) or path.endswith((".py",".log",".pt",".safetensors",".mp3"))):
            raise ValueError(path)
        result.add(path)
    return result

def build(platform):
    paths=files()
    if platform=="web":
        paths.update({".htaccess","sitemap.xml"})
        name="Aedovox-Web-Beta-2"
    else:
        paths.update("desktop/"+p for p in SOURCES+[LAUNCHERS[platform]])
        if platform.startswith("macOS"):paths.add("desktop/mac-icon.png")
        name="Aedovox-Desktop-Alpha-1-"+platform
    archive=OUT/(name+".zip")
    with zipfile.ZipFile(archive,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=1) as z:
        for path in sorted(paths):
            method=zipfile.ZIP_STORED if path.endswith((".onnx",".bin",".epub",".gz",".flac")) else zipfile.ZIP_DEFLATED
            z.write(ROOT/path,path if platform=="web" else name+"/"+path,compress_type=method)
    with zipfile.ZipFile(archive) as z:
        bad=z.testzip()
        if bad:raise ValueError(bad)
    with archive.open("rb") as f:
        digest=hashlib.file_digest(f,"sha256").hexdigest()
    print(archive.name,archive.stat().st_size,len(paths),flush=True)
    return digest+"  "+archive.name+"\n"

if __name__=="__main__":
    OUT.mkdir(exist_ok=True)
    platforms=sys.argv[1:] or ["web",*LAUNCHERS]
    lines=[build(osname) for osname in platforms]
    (OUT/"SHA256SUMS.txt").write_text("".join(lines))
