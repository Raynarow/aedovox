# Aedovox Desktop Alpha 1.1

Esta edición de prueba corre en una ventana de Qt. El motor principal es Chatterbox Multilingual. Podés seleccionar Aeda con Pocket desde el reproductor o cambiar el motor de tus voces en **Clonar voz**. El audio y los documentos se procesan en tu equipo. No hace falta una suscripción.

## Instalación

Descargá tu ZIP desde [GitHub Releases](https://github.com/Raynarow/aedovox/releases/tag/desktop-alpha-1.1) y descomprimí la carpeta entera antes de abrirla. Conservá la carpeta descomprimida para iniciar la app en el futuro. Esta alpha se distribuye con código fuente y un lanzador por sistema. Los paquetes no están firmados.

Instalá Python de 64 bits (3.11, 3.12 o 3.13) con pip y venv. Para Linux también necesitás un entorno gráfico compatible con Qt 6, bibliotecas XCB, NSS y audio. En macOS usá Python arm64 con biblioteca compartida. El primer inicio crea Aedovox Alpha.app en la carpeta desktop. En adelante podés abrir esa aplicación directamente. Si movés la carpeta, ejecutá de nuevo Abrir Aedovox.command. Cuando grabes una voz, permití el acceso para Aedovox en Ajustes del Sistema → Privacidad y seguridad → Micrófono. Reservá unos 15 GB de disco para la instalación y los archivos temporales.

| Sistema | Inicio desde la carpeta descomprimida | Estado |
| --- | --- | --- |
| macOS 12 o posterior, Apple Silicon | Abrí `desktop/Abrir Aedovox.command` o ejecutá `python3 desktop/start.py` | Prueba local con modelos existentes |
| Windows x64 | Abrí `desktop/Abrir Aedovox.cmd` o ejecutá `py -3.12 desktop/start.py` | Pendiente de prueba en Windows |
| Linux x86_64 | Ejecutá `sh desktop/aedovox.sh` en una terminal | Pendiente de prueba en Linux |

Al aceptar el primer inicio, el instalador crea un entorno privado en `~/.aedovox`, instala dependencias y descarga unos 5,35 GB de pesos de Resemble AI. Verifica los archivos mediante SHA-256. Si se interrumpe la conexión, volvé a abrir el lanzador. No ejecutes dos instalaciones al mismo tiempo.

Para trabajar desde el repositorio completo, seguí los mismos pasos. Los archivos de la interfaz ya están compilados.

## Cómo probarla

1. Abrí la guía y comprobá que esté seleccionada **Aeda · Chatterbox**. La primera frase requiere cargar los modelos. En Mac con Apple Silicon la aceleración usa MPS y MLX. En Windows y Linux la alpha usa CPU y puede tardar más que la duración del audio.
2. Probá **Aeda · Pocket** o una voz personal. Cambiar el motor modifica el timbre y puede requerir volver a preparar el audio descargado.
3. En **Descargas y audio** elegí capítulos o el libro completo. Podés conservar la lectura con seguimiento o exportar un WAV o MP3.
4. En **Modo estudiante** repasá tarjetas. Usá AnkiConnect en el puerto 8765 o abrí una bóveda local de Obsidian. Revisá siempre el destino antes de confirmar.
5. Hacé una copia de seguridad antes de cambiar de equipo. La alpha usa un perfil local de Qt independiente. No migra automáticamente la biblioteca de una app anterior. Las copias compatibles del lector web se pueden restaurar. El QR transporta posiciones, sin adjuntar los libros.

El puerto 8877 de la interfaz local debe estar libre. El proceso de voz se cierra al salir. Los datos del perfil Qt y los modelos persisten aunque borres la carpeta descomprimida. Esta alpha todavía requiere pruebas de instalación limpia y lecturas largas.

## Escuchar en el celular

Conectá ambos equipos a Tailscale con la misma cuenta. En la ventana de escritorio elegí **Celular**, guardá un PIN de 4 a 12 números y tocá **Activar**. Si la cuenta necesita HTTPS, completá la autorización de Tailscale y volvé a activar. Abrí la dirección indicada en Safari y escribí el PIN. Cambiarlo invalida las sesiones anteriores.

El reproductor móvil usa la biblioteca de la ventana abierta, con audio continuo HLS, posición, notas y **Para el viaje**. Para escuchar sin señal guardá las partes en el teléfono antes de salir. El acceso requiere Tailscale Serve y el puerto HTTPS 8443 libre. El botón **Desactivar el acceso** bloquea la conexión en Aedovox y solicita apagar ese puerto. El teléfono guarda una cookie de sesión y las descargas elegidas. El uso del servidor local y los viajes se probaron con una identidad simulada. Falta la prueba entre dispositivos en una red Tailscale real.
