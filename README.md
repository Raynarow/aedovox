<div align="center">

<img src="icono-180.png" width="96" height="96" alt="Aedovox">

# Aedovox Beta 2.1

**Escuchá tus propios textos con voces naturales. Gratis, sin cuenta y entero en tu navegador.**

*Listen to your own texts with natural voices. Free, no account, fully in your browser.*

[**aedovox.com**](https://aedovox.com) · [Apoyar el proyecto](https://ko-fi.com/raynarow) · [English](#english)

[![Licencia AGPL-3.0](https://img.shields.io/badge/licencia-AGPL--3.0-blue)](LICENSE)
[![Sitio](https://img.shields.io/badge/probalo-aedovox.com-E08A5B)](https://aedovox.com)
[![Independiente](https://img.shields.io/badge/independiente-♥-E08A5B)](#apoyar-el-proyecto)

</div>

---

## Por qué existe

Tenés el PDF del apunte, el libro que compraste, el paper que te pasaron. Son tuyos. Pero para escucharlos con una voz que no suene a robot casi siempre hay que pagar una suscripción, crear una cuenta o subir el archivo a un servidor ajeno.

**Aedovox nace para resolver eso:** que cualquier persona pueda escuchar en voz alta los archivos que le pertenecen, con voces naturales, sin pagar y sin entregar sus datos. Para estudiar, para enfocarse, para leer mientras viaja o cocina, o porque leer en pantalla le cuesta.

Todo pasa en tu dispositivo: el archivo no sale de tu navegador y la voz se genera con el procesador de tu propia compu o celular.

## Web y escritorio

[Beta 1](https://github.com/Raynarow/aedovox/tree/web-beta-1) → [Beta 2](https://github.com/Raynarow/aedovox/releases/tag/web-beta-2) → [Beta 2.1](https://github.com/Raynarow/aedovox/releases/tag/web-beta-2.1)

[Usar la web](https://aedovox.com/) · [Descargar Desktop Alpha 1.1](https://github.com/Raynarow/aedovox/releases/tag/desktop-alpha-1.1) · [Instalación y requisitos](desktop/README.md)

En la Beta 2.1 y la Alpha 1.1 podés arrastrar la barra para ver un fragmento y el capítulo antes de confirmar el salto. Deshacer (⌘Z o Ctrl+Z) recupera la frase donde estabas. En PDF también aparece una miniatura de la página.

La Beta 2 incorpora Aeda en tres idiomas, Daniela de Argentina, narradores por personaje, repaso con tarjetas y exportación de notas. Podés guardar capítulos con seguimiento de lectura, exportar WAV o MP3, cifrar una copia y llevar el progreso de varios libros con QR.

Chatterbox es opcional en la web. La descarga de 1,56 GB desde Hugging Face sirve para Aeda y las voces personales. La síntesis local puede llevar minutos por frase.

La app de escritorio para macOS con Apple Silicon, Windows x64 y Linux x86_64 usa Chatterbox como primera opción y Pocket como alternativa. Permite escuchar desde el celular con Tailscale y PIN. Es una alpha distribuida por separado y requiere Python. Leé los requisitos antes de descargarla.

## Qué hace

- 📄 **Lee PDF, EPUB, MOBI, Word (.docx), LibreOffice (.odt), RTF, páginas web (.html), FB2, Markdown, TXT y fotos de páginas**, en **español, inglés y portugués**. Detecta solo el idioma del texto; el portugués de Brasil tiene sus propias voces naturales (Dora, Alex y Santa).
- 🔍 **También PDF escaneados:** si las páginas son fotos, reconoce el texto en tu dispositivo (OCR), incluso páginas escaneadas de costado. Solo se activa cuando hace falta.
- 🗣️ **Voces naturales** que corren en tu dispositivo, con **Pocket TTS** (Kyutai), **Piper** y **Kokoro**. El modelo se descarga una sola vez y queda guardado.
- 🎙️ **Tu propia voz:** grabá unos segundos leyendo y Aedovox lee tus textos con ella, también en tu dispositivo. Podés sumar una muestra por idioma para que cada uno suene con su acento natural.
- ✨ **Sigue el texto frase por frase:** la frase que suena se resalta y la página avanza sola.
- 🧠 **Modo TDAH** para no perder el hilo (más abajo).
- 📋 **Pegar texto:** pegá un correo, un artículo o la respuesta de una IA y escuchalo al instante, guardándolo o no.
- 🚀 **Guía "Empezá por aquí":** un texto corto para probar todo antes de subir nada.
- 📚 **Biblioteca** con buscador, orden por fecha o por último escuchado, favoritos, filtro de terminados, tiempo restante estimado, estanterías y aviso de duplicados.
- 🖍️ **Subrayados, notas y marcadores**, un índice con buscador, y la opción de escuchar un pasaje en bucle.
- ⏱️ **Velocidad ajustable y temporizador** para dormirse escuchando.
- 🗣️ **Pronunciación:** corregí cómo se leen nombres, siglas o palabras difíciles.
- 📱 **Pensado también para el celular:** en la pantalla del teléfono el lector es un reproductor simple, con la frase grande y controles al alcance del pulgar.
- 🌗 **Temas claro, oscuro y sepia**, tamaño y tipografía de letra a gusto.
- 💾 **Copia de seguridad:** guardá tu biblioteca en un archivo y pasala a otra compu o navegador.

## Accesibilidad e inclusión

Aedovox está pensado para personas a las que leer en pantalla se les hace cuesta arriba, sin que tengan que pagar por una herramienta que lo resuelva:

- **Baja visión:** escuchar en lugar de leer, con letra grande y alto contraste cuando querés seguir el texto.
- **Dislexia:** voz y texto resaltado a la vez, color del resaltado a elección y espacio extra entre letras y palabras.
- **Panel de Accesibilidad** (en el pie de página): contraste alto, reducir movimiento, subrayar enlaces, tamaño de toda la página y atajos de teclado. Todo se puede usar con teclado y lector de pantalla.
- **TDAH:** un modo pensado para sostener la atención (ver abajo).
- **Sin barreras de entrada:** gratis, sin cuenta, sin instalar nada y en tres idiomas (español, inglés y portugués de Brasil). Funciona en computadoras y celulares con un navegador actual.
- **Tu voz o la de alguien querido:** escuchar los textos con una voz conocida puede hacer la diferencia.

¿Encontraste algo que no se puede usar con lector de pantalla, teclado o alguna otra necesidad? [Contanos](../../issues): la accesibilidad es prioridad.

## Modo TDAH

Para cuando cuesta mantener la atención en una página llena de texto. El modo TDAH muestra el texto **de a pocas palabras, grande y al ritmo de la voz**, y le suma un estímulo que acompaña sin distraer:

- **Fondo:** el texto aparece sobre un escenario a elegir: *fondo quieto*, *lluvia en la ventana*, *chimenea navideña* en 8 bits, *viaje en tren*, *paisaje nocturno*, *ruta al atardecer*, *bloques* y *corredor*, o **aleatorio**, que va cambiando de escenario cada tanto. Podés sumarle **lluvia suave, ruido blanco, ruido marrón o el sonido del ambiente** (lluvia, fuego, tren o noche), generado en el momento sin descargar nada.
- **Interactúa:** dos juegos para elegir. *Saltar*, un minijuego de correr y saltar con la línea que suena debajo del personaje, y *Clickear*, un juego incremental: tocás el libro para escribir páginas, comprás clics automáticos, ayudantes y mejoras, y todo sigue escribiendo solo mientras escuchás.
- **Palabras:** *Cazar palabras* (tocá la palabra cuando aparece en la lectura) o *Word Slicer*: cada palabra que suena sale volando y la cortás con el dedo o el mouse. Te obliga a tener la vista en el texto.
- **Timer:** sesiones de concentración de 10 a 60 minutos. La lectura arranca sola, se pausa al terminar y empieza un descanso.

## Privacidad

- **Tus archivos no salen de tu navegador.** Los libros, tu progreso, tus notas y tus voces se guardan solo en tu dispositivo. No hay servidor que los reciba.
- **Sin cuentas ni cookies.**
- **Clonación con consentimiento:** solo podés clonar tu voz o la de alguien que te dio permiso explícito. La grabación también queda solo en tu navegador.
- **Estadísticas anónimas:** en aedovox.com contamos visitas y acciones con [Umami](https://umami.is), sin cookies (por ejemplo, que alguien agregó un archivo o tocó play). **Nunca qué leés, ni tus textos, ni tus voces.**

## Cómo se usa

1. Entrá a **[aedovox.com](https://aedovox.com)**.
2. Tocá **+ Agregar** y elegí un archivo (o arrastralo a la ventana).
3. Abrilo y dale **▶**. La primera vez se descarga la voz; después arranca al instante.
4. ¿Querés escucharlo con tu voz? Tocá el 🎙 de arriba, grabá unos segundos leyendo el texto que aparece y elegí tu voz en el lector.

## Cómo funciona

Aedovox es una página estática: HTML, CSS y JavaScript sin *frameworks* ni servidor propio.

| Pieza | Qué hace |
|---|---|
| [Pocket TTS](https://huggingface.co/kyutai/pocket-tts) (Kyutai) | Voces naturales y clonación de voz |
| [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) | Voces neuronales livianas |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) | Corre los modelos en el navegador (WebAssembly, con todos los núcleos) |
| [PDF.js](https://github.com/mozilla/pdf.js) | Lee los PDF |
| [Tesseract.js](https://github.com/naptha/tesseract.js) | Reconoce el texto de los PDF escaneados (se descarga solo si hace falta) |
| IndexedDB y Cache Storage | Guardan tu biblioteca y los modelos en tu dispositivo |

La lista completa de componentes y sus licencias está en [THIRD_PARTY.md](THIRD_PARTY.md). Detalles técnicos en [LEEME-WEB.md](LEEME-WEB.md).

## Transparencia y desarrollo comunitario

Aedovox fue concebido con el propósito de facilitar el acceso a la lectura, preservar la privacidad de sus usuarios y ofrecer una alternativa gratuita a las herramientas tradicionales de lectura en voz alta.

El código fuente está disponible públicamente para que cualquier persona pueda comprender su funcionamiento, examinar cómo se procesan los documentos, realizar auditorías independientes y contribuir al desarrollo del proyecto.

La versión oficial de Aedovox se encuentra disponible en [aedovox.com](https://aedovox.com/).

## Desarrollo local y auditoría

Si sos desarrollador, investigador o simplemente tenés interés en conocer el funcionamiento interno de Aedovox, podés ejecutar una copia local para estudiar el código, reproducir errores, verificar su comportamiento y probar posibles mejoras.

```bash
git clone https://github.com/Raynarow/aedovox.git
cd aedovox
node server.mjs
```

Una vez iniciado el entorno local, accedé a http://127.0.0.1:8792.

## ¿Cómo podés contribuir?

Toda colaboración que permita mejorar la experiencia de lectura es bienvenida.

- Reportar errores y problemas de compatibilidad.
- Proponer nuevas funcionalidades.
- Mejorar la accesibilidad.
- Incorporar traducciones.
- Optimizar el rendimiento.
- Revisar el funcionamiento y la privacidad.
- Presentar mejoras de código mediante *pull requests*.

Las contribuciones serán evaluadas por el responsable del proyecto antes de su incorporación a la versión oficial, procurando mantener la coherencia, estabilidad, privacidad y accesibilidad de Aedovox.

Leé [CONTRIBUTING.md](CONTRIBUTING.md) antes de mandar un *pull request*. Para problemas de seguridad o privacidad, usá **Security → Report a vulnerability** en lugar de un *issue* público.

## Identidad del proyecto

Aedovox cuenta con una identidad visual propia y una distribución oficial disponible en [aedovox.com](https://aedovox.com/).

Las versiones independientes deberán evitar generar confusión respecto de su vinculación, aprobación o respaldo por parte del proyecto oficial, conforme a los derechos de marca aplicables.

## Apoyar el proyecto

Aedovox es un proyecto **independiente y de código abierto**, **gratis y sin publicidad**. Tu aporte ayuda a mantenerlo, mejorarlo y hacerlo accesible para más personas: cubre el dominio, el hosting y el tiempo de desarrollo.

Si te sirve, podés apoyarlo desde el botón **Donar** de [aedovox.com](https://aedovox.com):

- **[Ko-fi](https://ko-fi.com/raynarow):** con tarjeta o PayPal, desde cualquier país.
- **[Cafecito](https://cafecito.app/raynarow):** desde Argentina, con Mercado Pago o tarjeta.
- **Cripto:** con código QR, en la red **Solana** (SOL, USDC, USDT), **BNB Smart Chain (BEP20)** o **Ethereum (ERC20)**. Elegí siempre la red indicada: en otra red la donación se pierde.

Otras formas de ayudar, igual de valiosas:

- ⭐ Dale una estrella al repositorio.
- 📣 Compartilo con quien le pueda servir: estudiantes, docentes, personas con baja visión, dislexia o TDAH.
- 🐞 Reportá errores o proponé ideas en [*Issues*](../../issues).

## Licencia

Código bajo [AGPL-3.0](LICENSE): podés usarlo, estudiarlo, modificarlo y compartirlo, y si publicás una versión modificada como servicio, tenés que compartir su código. Los modelos y las voces conservan sus propias licencias ([THIRD_PARTY.md](THIRD_PARTY.md)).

---

<a id="english"></a>

## English

**Aedovox reads your own files aloud with natural voices, for free, with no account, entirely in your browser.** → [aedovox.com](https://aedovox.com)

### Why it exists
Your lecture notes, the book you bought, the paper someone sent you: they're yours. Yet listening to them with a voice that doesn't sound robotic usually means paying a subscription, creating an account, or uploading the file to someone else's server. **Aedovox started to fix that:** anyone should be able to listen to the files they own, with natural voices, without paying and without handing over their data. Everything runs on your device.

An optional 1.56 GB Chatterbox download from Hugging Face supports Aeda and personal voices in the browser. Local synthesis may take minutes per sentence.

[Desktop Alpha 1.1 for macOS, Windows and Linux](https://github.com/Raynarow/aedovox/releases/tag/desktop-alpha-1.1) uses Chatterbox by default and offers Pocket as an alternative. It requires Python and a separate model download.

### Features
- **Reads PDF, EPUB, MOBI, Word (.docx), LibreOffice (.odt), RTF, web pages (.html), FB2, Markdown, TXT and photos of pages** in **English, Spanish and Portuguese**, with automatic language detection; Brazilian Portuguese has its own natural voices (Dora, Alex and Santa).
- **Scanned PDFs too:** when pages are images, it recognizes the text on your device (OCR), even sideways pages. Only used when needed.
- **Natural on-device voices** with **Pocket TTS** (Kyutai), **Piper** and **Kokoro**, downloaded once and cached.
- **Your own voice:** record a few seconds and Aedovox reads with it, also on your device. Add one sample per language for a natural accent in each.
- **Follows along sentence by sentence**, highlighting what's being read.
- **ADHD mode**, library with shelves and progress, highlights, notes, bookmarks, search, passage loop, speed control, sleep timer, pronunciation fixes, light/dark/sepia themes and a phone-friendly player.
- **Paste text** (an email, an article, an AI answer) and listen right away, saved or not.
- **"Start here" guide** to try everything before uploading anything.
- **Library search**, sort by date added or last listened, favorites, finished filter, estimated time left, title/author editing and duplicate detection.
- **Backup** your library to a file and move it to another device.

### Accessibility and inclusion
Built for people who find reading on a screen hard, without making them pay for it: **low vision** (listen instead, large high-contrast text), **dyslexia** (voice plus highlighted text, your choice of highlight color, extra letter and word spacing), an **Accessibility panel** in the footer (high contrast, reduced motion, underlined links, page size, keyboard shortcuts), full keyboard and screen reader support, **ADHD** (see below), and **no barriers**: free, no account, nothing to install, three languages (English, Spanish and Brazilian Portuguese), works on computers and phones. Found an accessibility problem? [Let us know](../../issues).

### ADHD mode
Shows the text **a few words at a time, large, in sync with the voice**, with a gentle stimulus:
- **Scenery:** still background, rain on the window, an 8-bit Christmas fireplace, a train ride, a night landscape and more, or **random** to switch scenes every so often, plus optional **soft rain, white, brown or ambient noise** generated on the fly.
- **Interact:** *Jump* (a run-and-jump game) or *Click*, an incremental game with auto clickers, helpers and upgrades that keep writing pages while you listen.
- **Words:** *Word hunt* (tap each word as it's read) or *Word Slicer*, where every spoken word flies up and you slice it.
- **Timer:** focus sessions with automatic breaks; reading starts and pauses on its own.

### Privacy
Your files, progress, notes and voices stay in your browser; there is no server that receives them. No accounts, no cookies. Voice cloning requires the speaker's explicit consent. aedovox.com counts visits and actions anonymously with [Umami](https://umami.is), cookie-free, **never what you read or your voices**.

### Transparency and community development
Aedovox was created to make reading more accessible, protect its users' privacy and offer a free alternative to traditional read-aloud tools.

The source code is publicly available so that anyone can understand how it works, examine how documents are processed, carry out independent audits and contribute to the project.

The official version of Aedovox is available at [aedovox.com](https://aedovox.com/).

### Local development and auditing
If you are a developer, a researcher or simply curious about how Aedovox works inside, you can run a local copy to study the code, reproduce bugs, verify its behavior and try out improvements.

```bash
git clone https://github.com/Raynarow/aedovox.git
cd aedovox
node server.mjs
```

Once the local environment is running, open http://127.0.0.1:8792.

### How can you contribute?
Any help that improves the reading experience is welcome.

- Report bugs and compatibility problems.
- Suggest new features.
- Improve accessibility.
- Add translations.
- Improve performance.
- Review how it works and how it protects privacy.
- Submit code improvements through pull requests.

Contributions will be reviewed by the project maintainer before being added to the official version, to keep Aedovox consistent, stable, private and accessible. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first, and report security or privacy issues through **Security → Report a vulnerability**, not a public issue.

### Project identity
Aedovox has its own visual identity and an official distribution at [aedovox.com](https://aedovox.com/).

Independent versions must avoid causing confusion about any affiliation with, approval by or endorsement from the official project, in accordance with applicable trademark rights.

### Support
Aedovox is an **independent, open source** project, **free and ad-free**. Your support helps keep it running, improve it and make it accessible to more people. Use the **Donate** button on [aedovox.com](https://aedovox.com): **[Ko-fi](https://ko-fi.com/raynarow)** (card or PayPal), **[Cafecito](https://cafecito.app/raynarow)** (from Argentina) or **crypto** via QR code on **Solana**, **BNB Smart Chain (BEP20)** or **Ethereum (ERC20)**. You can also star the repo or share it with someone who could use it.

### License
Code under [AGPL-3.0](LICENSE). Models and voices keep their own licenses ([THIRD_PARTY.md](THIRD_PARTY.md)).
