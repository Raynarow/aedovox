"""Un proceso para todo el modelo. Las referencias personales se reciben por la entrada estándar."""
import base64
import json
import sys
import traceback

output = sys.stdout.buffer
sys.stdout = sys.stderr
import engine

for line in sys.stdin.buffer:
    try:
        request = json.loads(line)
        reference = base64.b64decode(request["wav"], validate=True) if request.get("wav") else None
        audio = engine.render(request["text"], request["lang"], request["expr"], reference, request.get("accent","latino"))
        output.write(base64.b64encode(audio) + b"\n")
    except Exception as error:
        print(type(error).__name__, file=sys.stderr)
        output.write(b"ERROR\n")
    output.flush()
