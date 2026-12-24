"""Pone la versión de la web en version.txt y en web-api.js, para que los navegadores con la página abierta se actualicen.
Solo cambia si cambió algo del código. Lo corre solo el gancho de git (_pruebas/ganchos/pre-commit); una vez por copia del
repositorio hay que activarlo con: git config core.hooksPath _pruebas/ganchos"""
import hashlib, re, sys, time
from pathlib import Path
raiz = Path(__file__).resolve().parent.parent
api, txt, marca = raiz / 'web-api.js', raiz / 'version.txt', re.compile(r"const VERSION = '[^']*'")
archivos = sorted(p for d in ('.', 'voz', 'modelo/pocket') for e in ('js', 'html', 'css', 'json') for p in (raiz / d).glob(f'*.{e}'))
h = hashlib.sha256()
for p in archivos + sorted((raiz / 'modelo/pocket').glob('*/bundle.json')):
    h.update(p.name.encode() + marca.sub('', p.read_text('utf-8')).encode())
huella = h.hexdigest()[:12]
antes = txt.read_text().split('\n') if txt.exists() else ['', '']
if len(antes) > 1 and antes[1] == huella and f"'{antes[0]}'" in api.read_text('utf-8'):
    sys.exit()
v = time.strftime('%Y-%m-%d %H:%M')
txt.write_text(f'{v}\n{huella}\n')
api.write_text(marca.sub(f"const VERSION = '{v}'", api.read_text('utf-8'), count=1), 'utf-8')
print('versión', v)
