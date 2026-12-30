# Aedovox web Beta 2

La web funciona como sitio estático en la raíz de un dominio HTTPS. No necesita Python, la aplicación de escritorio ni un servicio de síntesis. Conserva la base IndexedDB `voz-alta-web` de la primera versión en el mismo origen. El perfil de escritorio es independiente.

## Desarrollo

Usá Node 24 y ejecutá `node server.mjs` desde la raíz. Abrí [la web local](http://127.0.0.1:8792/). El servidor de prueba genera el manifiesto de descargas y el service worker. Para regenerarlos sin iniciar un servidor ejecutá `node server.mjs --build`. El código de instalación y caché está en `_pruebas/offline.js`. La versión precalculada de Blood está en `motor.wasm`, con fuentes en `motor/`. Para reconstruir el módulo instalá Blood, clang y wasm-ld en `tools/` y ejecutá `sh build.sh`.

Ejecutá las pruebas desde la raíz con Node.

```sh
for test in v2 reader production library piper aeda; do
  node "_pruebas/$test.mjs" || exit 1
done
```

## Distribución

Ejecutá `python3 scripts/package.py web` después de generar el manifiesto. El ZIP de `dist/` incluye los recursos web y las cabeceras de Apache. Publicá solo su contenido en la raíz, conservando la copia previa hasta verificar el resultado. Para otros servidores configurá los tipos MIME de módulos, WebAssembly y FLAC, además de las cabeceras COOP, COEP y CORP indicadas en `.htaccess`. El nombre del repositorio y el dominio web son independientes. Subir un commit no despliega por sí mismo el dominio.

La caché opcional guarda el lector y los modelos elegidos. El panel diferencia el tamaño total de lo que queda por descargar. Para leer con Aeda por primera vez hacen falta unos 120 MiB por idioma de Pocket. Sus perfiles adicionales pesan entre 280 y 392 KiB. Las comparaciones A/B usan FLAC bajo demanda. El modelo de Chatterbox se instala únicamente en escritorio.

La descarga de lectura conserva las frases, los modos de enfoque y las notas. La exportación de audio genera archivos independientes. Las copias de seguridad excluyen el audio generado. El QR no lleva contraseña y contiene identificadores y posiciones. Compartilo solo con quien deba recibirlos.
