"""Build an application registered under Aedovox, keeping the installed Python environment."""
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys
import sysconfig
import tempfile

HERE = Path(__file__).resolve().parent
BUNDLE = 'com.aedovox.desktop.alpha'

def compile_launcher(output):
    subprocess.run(['/usr/bin/clang','-arch','arm64','-mmacosx-version-min=12.0',
                    '-fobjc-arc','-framework','Cocoa',str(HERE/'mac-launcher.m'),'-o',str(output)],check=True)

def python_library():
    name=sysconfig.get_config_var('LDLIBRARY') or ''
    version=f'{sys.version_info.major}.{sys.version_info.minor}'
    for path in (Path(sys.base_prefix)/'lib'/f'libpython{version}.dylib',
                 Path(sys.base_prefix)/'Python',Path(sysconfig.get_config_var('LIBDIR') or '')/name):
        if path.is_file():
            return str(path.resolve())
    raise RuntimeError('Se necesita Python con biblioteca compartida para macOS.')

def install(target,script=HERE/'main.py',log=None):
    info=dict(CFBundleIdentifier=BUNDLE,CFBundleName='Aedovox',CFBundleDisplayName='Aedovox',
              CFBundleExecutable='Aedovox',CFBundleIconFile='Aedovox.icns',CFBundlePackageType='APPL',
              CFBundleShortVersionString='1.1.0',CFBundleVersion='2',CFBundleDevelopmentRegion='es',
              LSApplicationCategoryType='public.app-category.books',NSHighResolutionCapable=True,
              NSMicrophoneUsageDescription='Aedovox usa el micrófono para grabar una muestra de voz en esta Mac.',
              NSCameraUsageDescription='Aedovox usa la cámara para leer el código QR de progreso.',
              AedovoxRuntime=dict(python=sys.executable,library=python_library(),script=str(script),
                                  log=str(log) if log else '',
                                  **{k:os.environ[k] for k in ['AEDOVOX_MODELS','AEDOVOX_ENGINE_PYTHON','HF_HOME'] if k in os.environ}))
    target.parent.mkdir(parents=True,exist_ok=True)
    if target.is_symlink():
        raise RuntimeError('Destino enlazado')
    existing=target/'Contents/Info.plist'
    if target.exists():
        original=plistlib.loads(existing.read_bytes())
        if original.get('CFBundleIdentifier')!=BUNDLE:
            raise RuntimeError('La aplicación de destino pertenece a otro programa.')
        if original==info and (HERE/'mac-launcher').is_file() and (target/'Contents/MacOS/Aedovox').read_bytes()==(HERE/'mac-launcher').read_bytes():
            return
    with tempfile.TemporaryDirectory(dir=target.parent,prefix='.aedovox-') as tmp:
        bundle=Path(tmp)/target.name
        contents=bundle/'Contents'
        binary=contents/'MacOS/Aedovox'
        binary.parent.mkdir(parents=True)
        (contents/'Resources').mkdir()
        if (HERE/'mac-launcher').is_file():
            shutil.copyfile(HERE/'mac-launcher',binary)
        else:
            compile_launcher(binary)
        binary.chmod(0o755)
        shutil.copyfile(HERE/'Aedovox.icns',contents/'Resources/Aedovox.icns')
        (contents/'Info.plist').write_bytes(plistlib.dumps(info))
        subprocess.run(['/usr/bin/codesign','--force','--sign','-',str(bundle)],check=True)
        subprocess.run(['/usr/bin/codesign','--verify','--strict',str(bundle)],check=True)
        previous=Path(tmp)/'previous.app'
        if target.exists():target.rename(previous)
        try:bundle.rename(target)
        except BaseException:
            if previous.exists():previous.rename(target)
            raise

if __name__=='__main__':
    install(Path(sys.argv[1]))
