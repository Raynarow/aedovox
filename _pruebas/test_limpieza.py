"""Prueba el empaquetador y el validador con ZIP pequeños y aislados."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from package import LAUNCHERS, SOURCES, archive_name


class Limpieza(unittest.TestCase):
    def test_ciclo(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            for path in ["scripts/package.py", "scripts/limpiar_pruebas.py", "_pruebas/release.py"]:
                (root / path).parent.mkdir(exist_ok=True)
                shutil.copy(ROOT / path, root / path)
            (root / "modelo").mkdir()
            (root / "modelo/piper").symlink_to(ROOT / "modelo/piper")
            (root / "desktop").mkdir()
            for file in ("mac_app.py", "mac-launcher.m", "Aedovox.icns"):
                shutil.copy(ROOT / "desktop" / file, root / "desktop" / file)
            for name in [*SOURCES, *LAUNCHERS.values(), "mac-icon.png"]:
                (root / "desktop" / name).touch()
            for name in ["sw.js", "LICENSE", "THIRD_PARTY.md", ".htaccess", "sitemap.xml"]:
                (root / name).touch()
            (root / "version.txt").write_text("v1")
            (root / "web-api.js").write_text("voz-alta-web v1")
            (root / "packs.json").write_text(json.dumps({"files":[{"url":"/version.txt","size":2}]}))

            def ejecutar(script, *args, falla=False):
                r = subprocess.run([sys.executable, "-B", script, *args], cwd=root, capture_output=True)
                self.assertEqual(r.returncode != 0, falla, r.stderr)

            paquete, validar = "scripts/package.py", "_pruebas/release.py"
            dist = root / "dist"
            pruebas = dist / "pruebas"
            ejecutar(paquete, "--prueba")
            ejecutar(validar, "--prueba")
            ejecutar(paquete, "web")
            ejecutar(validar)
            self.assertEqual(len(list(pruebas.glob("*.zip"))), 4)
            ejecutar(paquete)
            web = dist / (archive_name("web") + ".zip")
            datos = web.read_bytes()
            web.write_bytes(b"fallo")
            ejecutar(validar, falla=True)
            self.assertEqual(len(list(pruebas.glob("*.zip"))), 4)
            web.write_bytes(datos)
            reciente = pruebas / (archive_name("macOS-arm64") + ".zip")
            os.utime(reciente, (2000000000, 2000000000))
            enlace = pruebas / (archive_name("Windows-x64") + ".zip")
            enlace.unlink()
            enlace.symlink_to(web)
            otro = pruebas / "personal.zip"
            otro.touch()
            ejecutar(validar)
            self.assertEqual(set(pruebas.glob("*.zip")), {reciente, enlace, otro})
            self.assertEqual(web.read_bytes(), datos)
            self.assertEqual(len(list(dist.glob("*.zip"))), 4)


if __name__ == "__main__":
    unittest.main()
