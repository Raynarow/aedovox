"""Run from the repository root after packaging."""
import hashlib
import json
import zipfile
from pathlib import Path
from urllib.parse import urlsplit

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
for line in Path("dist/SHA256SUMS.txt").read_text().splitlines():
    sha,name=line.split("  ")
    p=Path("dist")/name
    with p.open("rb") as f:assert hashlib.file_digest(f,"sha256").hexdigest()==sha
    desktop="Desktop" in name
    with zipfile.ZipFile(p) as z:
        paths={n.split("/",1)[1] if desktop else n:n for n in z.namelist()}
        for entry in files:
            asset=entry["url"][1:]
            assert z.getinfo(paths[asset]).file_size==entry["size"]
        assert ("desktop/main.py" in paths)==desktop
        assert (".htaccess" in paths)!=desktop
        assert not any(n.startswith((".git/","_pruebas/","tools/")) or n.endswith((".log",".pyc",".pt",".safetensors",".mp3")) for n in paths)
        if desktop:
            assert len([n for n in paths if n.endswith((".command",".sh",".cmd"))])==1
    print("OK", name)
