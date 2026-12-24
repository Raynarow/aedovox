# Aedovox web (en construcción)

La misma app, pero corriendo entera en el navegador: sin instalar nada y sin servidor.

- `web-api.js` reemplaza al servidor de la Mac: la biblioteca se guarda en el navegador (IndexedDB) y la voz sale del motor de abajo.
- `voz/worker.js` es el motor de voz natural (Kokoro, modelo liviano de ~90 MB, ONNX Runtime Web). Se baja una vez y queda guardado.
- `fonemas-es.js` pasa el español escrito a fonemas con reglas propias (coincide en un 96–98 % con eSpeak, el conversor de la versión de Mac). `fonemas-pt.js` hace lo mismo con el portugués de Brasil (coincide en un ~96 % por palabra con eSpeak pt-br). El inglés usa `vendor/phonemizer.js`.
- **Modo TDAH:** igual que en la Mac, el motor le agrega al modelo (en memoria) una salida con la duración de cada sonido, y de ahí sale cuándo empieza cada palabra (encabezado `X-Marcas`).
- **Copia de seguridad:** botón 💾 Copia. Guarda toda la biblioteca (libros, progreso, notas, estanterías) en un archivo `.aedovox` y la restaura, también en otra computadora.
- **Idioma de la interfaz:** `i18n.js` la muestra en español o en inglés según el navegador (otros idiomas → inglés; se cambia abajo de todo). Traduce lo que aparece en pantalla, sin tocar los textos de tus libros. Para sumar un idioma, se agrega un diccionario con las mismas claves.
- **Donaciones y código:** los enlaces van en `config.js`. Mientras el de donar esté vacío, el botón avisa que abre pronto.
- **Inglés:** `voz/fonemas-en.js` (eSpeak). `node _pruebas/comparar-en.mjs` lo compara con la Mac (96 % de palabras iguales; el resto son pausas que la web hace mejor, como "Mr.").
- `voces/` son las voces de Kokoro (sacadas de `voices-v1.0.bin`).
- **Versión:** `version.txt` y la constante `VERSION` de `web-api.js` las pone `_pruebas/sellar-version.py` antes de cada commit (activar una vez con `git config core.hooksPath _pruebas/ganchos`). Al volver a la pestaña, la app compara las dos y se recarga sola si hay una más nueva: en iPhone, Safari puede mostrar días enteros la copia vieja.
- `revisar.html` (enlace "Versión" del pie): comprueba en un dispositivo real la versión, el motor guardado, las muestras de voz y que el motor calcule lo mismo que en la Mac. Si cambia un modelo de Pocket en español, hay que actualizar ahí las huellas `EXPECTED`.
- `_pruebas/`: `node _pruebas/comparar.mjs` compara los fonemas con eSpeak; `servidor.py` sirve la página con los encabezados que habilitan varios hilos.

**Para publicarla hace falta:** un hosting que permita los encabezados `Cross-Origin-Opener-Policy: same-origin` y `Cross-Origin-Embedder-Policy: require-corp` (sin ellos el motor anda con un solo hilo y no llega a tiempo). En Apache/LiteSpeed (Hostinger) los pone `.htaccess`. El modelo (88 MB) va dentro del repositorio, por debajo del límite de 100 MB por archivo de GitHub.

## Clásicos gratis

La biblioteca ofrece libros completos de dominio público en el idioma de la página (`clasicos/indice.json` y un EPUB por libro).
Un toque lo agrega a la biblioteca del navegador; si se cambia el idioma, los que ya estaban siguen ahí.
Para sumar uno: verificar que el autor **y el traductor** hayan muerto hace más de 80 años, dejar el EPUB en `clasicos/`,
agregar su línea en `indice.json` y anotar el origen en `THIRD_PARTY.md`. Los actuales se armaron con `_pruebas/clasicos/`.
