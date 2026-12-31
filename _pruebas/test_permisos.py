"""Exercise Qt's actual permission enum without opening a microphone or camera."""
from pathlib import Path
import sys
from types import SimpleNamespace
from unittest import TestCase, main
from unittest.mock import patch, Mock

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'desktop'))
import main as desktop

class Capture(TestCase):
    def test_origin_and_consent(self):
        kinds=desktop.QWebEnginePermission.PermissionType
        host='127.0.0.1:8877'
        box=desktop.QMessageBox
        for kind,origin,answer,asks,allowed in [
            (kinds.MediaAudioCapture,'http://'+host,box.Yes,True,True),
            (kinds.MediaVideoCapture,'http://'+host,box.Yes,True,True),
            (kinds.MediaAudioCapture,'http://'+host,box.No,True,False),
            (kinds.MediaAudioCapture,'http://127.0.0.1:9900',box.Yes,False,False),
            (kinds.MediaAudioCapture,'https://example.com',box.Yes,False,False),
            (kinds.DesktopVideoCapture,'http://'+host,box.Yes,False,False),
        ]:
            with self.subTest(kind=kind,origin=origin,answer=answer):
                request=Mock()
                request.permissionType.return_value=kind
                request.origin.return_value=desktop.QUrl(origin)
                with patch.object(desktop,'server',SimpleNamespace(host=host),create=True), \
                     patch.object(desktop,'view',None,create=True), \
                     patch.object(box,'question',return_value=answer) as question:
                    desktop.permission(request)
                self.assertEqual(question.call_count,int(asks))
                self.assertEqual(request.grant.call_count,int(allowed))
                self.assertEqual(request.deny.call_count,int(not allowed))

if __name__=='__main__':
    main()
