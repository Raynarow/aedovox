# Aedovox web Beta 2.1

La web funciona como sitio estático en la raíz de un dominio HTTPS. No necesita Python, la aplicación de escritorio ni un servicio de síntesis. Conserva la base IndexedDB `voz-alta-web` de la primera versión en el mismo origen. El perfil de escritorio es independiente.

## Desarrollo

Usá Node 24 y ejecutá `node server.mjs` desde la raíz. Abrí [la web local](http://127.0.0.1:8792/). El servidor de prueba genera el manifiesto de descargas y el service worker. Para regenerarlos sin iniciar un servidor ejecutá `node server.mjs --build`. El código de instalación y caché está en `_pruebas/offline.js`. La versión precalculada de Blood está en `motor.wasm`, con fuentes en `motor/`. Para reconstruir el módulo instalá Blood, clang y wasm-ld en `tools/` y ejecutá `sh build.sh`.

Ejecutá las pruebas desde la raíz con Node.

```sh
for test in v2 reader production library piper aeda engines; do
  node "_pruebas/$test.mjs" || exit 1
done
```

## Distribución

Ejecutá `python3 scripts/package.py web` después de generar el manifiesto. El ZIP de `dist/` incluye los recursos web y las cabeceras de Apache. Publicá solo su contenido en la raíz, conservando la copia previa hasta verificar el resultado. Para otros servidores configurá los tipos MIME de módulos, WebAssembly y FLAC, además de las cabeceras COOP, COEP y CORP indicadas en `.htaccess`. El nombre del repositorio y el dominio web son independientes. Subir un commit no despliega por sí mismo el dominio.

La caché opcional guarda el lector y los modelos elegidos. El panel diferencia el tamaño total de lo que queda por descargar. Para leer con Aeda por primera vez hacen falta unos 120 MiB por idioma de Pocket. Sus perfiles adicionales pesan entre 280 y 392 KiB. La bienvenida reproduce una única lectura de Aeda Pocket. En Voces sin conexión, el selector del lector y Clonar voz se puede autorizar la descarga opcional de Chatterbox (1,56 GB desde Hugging Face). El motor se comparte entre Aeda y las voces personales. La síntesis se ejecuta localmente, necesita varios GB de memoria y puede tardar minutos por frase. El navegador puede eliminar los datos si falta espacio.

La descarga de lectura conserva las frases, los modos de enfoque y las notas. La exportación de audio genera archivos independientes. Las copias de seguridad excluyen el audio generado. El QR no lleva contraseña y contiene identificadores y posiciones. Compartilo solo con quien deba recibirlos.

En **Voces sin conexión → Guardar o importar un motor**, elegí Pocket por idioma, Kokoro, Daniela o Chatterbox y guardá el archivo `.avmotor`. Se reutilizan los recursos disponibles en el navegador. Lo que falte se descarga al archivo. En otro navegador abrí el mismo apartado y elegí **Importar archivo**. El lector comprueba la versión, el tamaño y los SHA-256 de todos los bloques antes de instalarlos. El paquete no incluye la biblioteca ni las voces personales. Se necesita espacio para el archivo y para la copia instalada. En móviles con poca memoria conviene usar la descarga normal.
