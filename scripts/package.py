"""Build ZIPs from the reader manifest and explicit desktop sources only."""
import hashlib
import json
from pathlib import Path
import sys
import zipfile
import tempfile
import subprocess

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

def archive_name(platform):
    return "Aedovox-Web-Beta-2.1" if platform=="web" else "Aedovox-Desktop-Alpha-1.1-"+platform

def build(platform):
    name=archive_name(platform)
    paths=files()
    if platform=="web":
        paths.update({".htaccess","sitemap.xml"})
    else:
        paths.update("desktop/"+p for p in SOURCES+[LAUNCHERS[platform]])
        if platform.startswith("macOS"):
            paths.update({"desktop/mac-icon.png","desktop/Aedovox.icns","desktop/mac_app.py","desktop/mac-launcher.m"})
    archive=OUT/(name+".zip")
    with zipfile.ZipFile(archive,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=1) as z:
        if platform.startswith("macOS") and sys.platform=="darwin":
            # Build once on the release Mac. Users do not need developer tools.
            with tempfile.TemporaryDirectory() as tmp:
                launcher=Path(tmp)/"mac-launcher"
                subprocess.run([sys.executable,"-c","from desktop.mac_app import compile_launcher; import sys; compile_launcher(sys.argv[1])",str(launcher)],cwd=ROOT,check=True)
                z.write(launcher,name+"/desktop/mac-launcher")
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
    args=sys.argv[1:]
    if "--prueba" in args:
        args.remove("--prueba")
        OUT=OUT/"pruebas"
    platforms=args or ["web",*LAUNCHERS]
    if not set(platforms).issubset({"web",*LAUNCHERS}):
        sys.exit("Plataforma desconocida")
    if OUT.resolve()!=OUT:
        sys.exit("No se permiten enlaces en la carpeta de salida")
    OUT.mkdir(parents=True,exist_ok=True)
    for target in ["SHA256SUMS.txt",*(archive_name(p)+".zip" for p in platforms)]:
        path=OUT/target
        if path.is_symlink() or (path.exists() and path.stat().st_nlink!=1):
            sys.exit(f"Salida enlazada: {path}")
    lines=[build(osname) for osname in platforms]
    (OUT/"SHA256SUMS.txt").write_text("".join(lines))
