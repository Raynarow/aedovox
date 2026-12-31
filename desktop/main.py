"""Aedovox Desktop. Una ventana Qt con perfil persistente propio."""
import sys
from pathlib import Path
from PySide6.QtCore import QUrl, QStandardPaths, QEvent
from PySide6.QtGui import QDesktopServices, QIcon
from PySide6.QtWidgets import QApplication, QFileDialog, QMessageBox
from PySide6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile, QWebEnginePermission
from PySide6.QtWebEngineWidgets import QWebEngineView
from server import ROOT, serve

class Page(QWebEnginePage):
    def acceptNavigationRequest(self, url, kind, main):
        if url.authority()==server.host and url.scheme()=="http":
            return True
        if not main and url.scheme() in ("blob","about"):
            return True
        if url.scheme() in ("https","obsidian","mailto"):
            QDesktopServices.openUrl(url)
        return False

    def javaScriptConsoleMessage(self, level, message, line, source):
        if level == QWebEnginePage.JavaScriptConsoleMessageLevel.ErrorMessageLevel:
            print("Error de interfaz",QUrl(source).fileName(),line, file=sys.stderr)

def download(item):
    location = Path(QStandardPaths.writableLocation(QStandardPaths.DownloadLocation))
    filename,_ = QFileDialog.getSaveFileName(view,"Guardar archivo",str(location/Path(item.downloadFileName()).name))
    if not filename:
        item.cancel()
        return
    item.setDownloadDirectory(str(Path(filename).parent))
    item.setDownloadFileName(Path(filename).name)
    item.accept()

def permission(request):
    kind=QWebEnginePermission.PermissionType
    devices={kind.MediaAudioCapture:'micrófono',kind.MediaVideoCapture:'cámara'}
    device=devices.get(request.permissionType())
    if (device and request.origin().scheme()=="http" and request.origin().authority()==server.host
        and QMessageBox.question(view,'Aedovox',f'¿Permitir el uso de {device}?')==QMessageBox.Yes):
        request.grant()
    else:
        request.deny()

def external(request):
    if request.isUserInitiated() and request.requestedUrl().scheme() in ("https","mailto","obsidian"):
        QDesktopServices.openUrl(request.requestedUrl())

if __name__=='__main__':
    app=QApplication(sys.argv)
    app.setApplicationName('Aedovox Alpha')
    app.setOrganizationName('Aedovox')
    app.setWindowIcon(QIcon(str(ROOT/'desktop'/'mac-icon.png' if sys.platform=='darwin' else ROOT/'icono-512.png')))
    try:
        server=serve()
    except OSError:
        QMessageBox.warning(None,'Aedovox','No se pudo abrir el puerto local 8877. Comprobá si Aedovox Alpha ya está abierto.')
        sys.exit(1)
    try:
        server.speech.start()
    except OSError:
        pass  # Pocket sigue disponible. Chatterbox reintenta al leer.
    view=QWebEngineView()
    profile=QWebEngineProfile('aedovox-alpha',app)
    profile.downloadRequested.connect(download)
    page=Page(profile,view)
    page.permissionRequested.connect(permission)
    page.newWindowRequested.connect(external)
    view.setPage(page)
    view.setWindowTitle('Aedovox Desktop Alpha 1.1')
    view.resize(1180,820)
    view.load(QUrl('http://'+server.host+'/'))
    view.show()
    result=app.exec()
    server.shutdown()
    server.speech.close()
    server.server_close()
    view.deleteLater()
    app.sendPostedEvents(view,QEvent.Type.DeferredDelete)
    sys.exit(result)
