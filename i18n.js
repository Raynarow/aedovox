/* Idioma de la interfaz. La app está escrita en español; también se muestra en inglés y en portugués de Brasil
   (i18n-pt.js). Si el navegador está en otro idioma, en inglés. Para sumar otro idioma: un archivo como i18n-pt.js,
   con las mismas claves, y agregarlo a SUPPORTED.
   Cómo funciona: se traduce lo que aparece en la página (textos, títulos, avisos) apenas se muestra,
   así el resto del código no cambia. Nunca se tocan los textos de tus libros ni tus notas. */
(() => {
  const SUPPORTED = ['es', 'en', 'pt'];
  const pick = () => {
    const saved = localStorage.getItem('va-ui');
    if (SUPPORTED.includes(saved)) return saved;
    for (const l of navigator.languages || [navigator.language || 'en']) {
      const base = String(l).slice(0, 2).toLowerCase();
      if (SUPPORTED.includes(base)) return base;
    }
    return 'en';
  };
  const lang = pick();
  document.documentElement.lang = lang;
  // Título de la pestaña y descripción para buscadores, en el idioma de la página.
  if (lang === 'en') {
    const T = 'Aedovox — Free Text to Speech Reader for PDF & EPUB';
    const D = 'Listen to books, documents and notes with natural voices. Free, no sign-up, processed locally on your device. Works with PDF, EPUB, MOBI, Word, TXT and photos of pages.';
    document.title = T;
    const set = (sel, v) => document.querySelector(sel)?.setAttribute('content', v);
    set('meta[name="description"]', D); set('meta[property="og:title"]', T); set('meta[property="og:description"]', D);
  } else if (lang === 'pt') {
    const T = 'Aedovox — Leitor de texto em voz alta grátis para PDF e EPUB';
    const D = 'Ouça livros, documentos e anotações com vozes naturais. Grátis, sem cadastro e processado no seu dispositivo. Funciona com PDF, EPUB, MOBI, Word, TXT e fotos de páginas.';
    document.title = T;
    const set = (sel, v) => document.querySelector(sel)?.setAttribute('content', v);
    set('meta[name="description"]', D); set('meta[property="og:title"]', T); set('meta[property="og:description"]', D);
  }

  /* ---------- Inglés ---------- */
  const LN = { 'español': 'Spanish', 'inglés': 'English', 'portugués': 'Portuguese' };
  const EN = {
    // Biblioteca y portada
    'Aedovox es gratis y se sostiene con donaciones': 'Aedovox is free and runs on donations',
    'Donar': 'Donate', '♥ Donar': '♥ Donate',
    'Copia de seguridad de tu biblioteca': 'Back up your library',
    'Guardar o restaurar una copia de tu biblioteca': 'Save or restore a copy of your library',
    'Copia': 'Backup',
    '+ Agregar archivo': '+ Add file',
    '+ Agregar': '+ Add', 'archivo': 'file', 'Agregar archivo': 'Add file',
    'Volver al libro': 'Back to the book', 'Escuchando': 'Listening', 'Pausar': 'Pause',
    'Dejar de escuchar y cerrar el libro': 'Stop listening and close the book',
    'Cómo ver la biblioteca': 'How to view your library',
    'Toda la biblioteca, en orden alfabético': 'Your whole library, in alphabetical order',
    '▦ Biblioteca': '▦ Library', 'Ver por estanterías': 'View by shelves', '☰ Estanterías': '☰ Shelves',
    'Solo los libros que empezaste, del más avanzado al menos avanzado': 'Only the books you started, furthest along first',
    '▶ Escuchando': '▶ Listening',
    'Elegir varios libros para descargarlos, ordenarlos en estanterías o eliminarlos': 'Choose several books to sort them into shelves or remove them',
    'Seleccionar': 'Select', 'Continuar leyendo': 'Continue reading', 'Continuar escuchando': 'Continue listening',
    '▶ Seguir escuchando': '▶ Keep listening',
    'Escuchá lo que tenés que leer.': 'Listen to what you need to read.',
    'Tus libros, apuntes, papers y artículos, leídos en voz alta con una voz natural. Para estudiar, enfocarte o informarte en cualquier lado.':
      'Your books, notes, papers and articles, read aloud in a natural voice. To study, focus or keep up, anywhere.',
    '+ Agregar un archivo': '+ Add a file',
    'o arrastralo a esta ventana · PDF, EPUB, MOBI, Markdown o TXT': 'or drop it on this window · PDF, EPUB, MOBI, Markdown or TXT',
    'Gratis y sin cuenta.': 'Free, no account.', 'Entrás y usás.': 'Just open it and go.',
    'Privado.': 'Private.', 'Tus archivos no salen de tu navegador.': 'Your files never leave your browser.',
    'Español, inglés y portugués.': 'English, Spanish and Portuguese.', 'Voces naturales que siguen el texto frase por frase.': 'Natural voices that follow the text, sentence by sentence.',
    'Modo TDAH.': 'ADHD mode.', 'Palabra por palabra, para no perder el hilo.': 'Word by word, so you never lose track.',
    'nació para que cualquiera pueda escuchar sus propios textos (para estudiar, enfocarse, leer o informarse) en cualquier lado, de forma rápida, sencilla y gratuita.':
      'exists so anyone can listen to their own texts (to study, focus, read or keep up) anywhere, quickly, simply and for free.',
    'Es de código abierto y se sostiene con donaciones. Si te sirve, cualquier aporte nos ayuda a que siga siendo gratis para todos.':
      'It is open source and runs on donations. If it helps you, any contribution keeps it free for everyone.',
    '♥ Apoyar el proyecto': '♥ Support the project',
    'Cripto': 'Crypto', 'Apoyar Aedovox': 'Support Aedovox',
    'Restaurar una copia': 'Restore a backup', 'Versión': 'Version',
    'Aedovox se actualizó. Cerrá las otras pestañas de Aedovox (o reiniciá el navegador) para ver tu biblioteca.': 'Aedovox was updated. Close your other Aedovox tabs (or restart the browser) to see your library.',
    'Gratis y sin fines de lucro. ¡Gracias por sumar!': 'Free and non-profit. Thanks for chipping in!',
    'Tarjeta o PayPal': 'Card or PayPal', 'Desde Argentina': 'From Argentina', 'Con código QR': 'With a QR code',
    'Donar con cripto': 'Donate with crypto', '← Volver': '← Back',
    'Al enviar, elegí la red': 'When sending, choose the', '. Si usás otra red, la donación se pierde y no se puede recuperar.': ' network. If you use another network, the donation is lost and cannot be recovered.',
    'SOL, USDC, USDT y otros tokens de Solana': 'SOL, USDC, USDT and other Solana tokens',
    'BNB, USDT, USDC y otros tokens BEP20': 'BNB, USDT, USDC and other BEP20 tokens',
    'ETH, USDT, USDC y otros tokens ERC20': 'ETH, USDT, USDC and other ERC20 tokens',
    'Aedovox es gratis y sin fines de lucro. Se sostiene con lo que cada uno pueda aportar. ¡Gracias!': 'Aedovox is free and non-profit. It is sustained by whatever each person can give. Thank you!',
    'Con tarjeta o PayPal, desde cualquier país.': 'By card or PayPal, from any country.',
    'Desde Argentina, en pesos, con Mercado Pago o tarjeta.': 'From Argentina, in pesos, with Mercado Pago or card.',
    'Escaneá el código QR desde tu billetera.': 'Scan the QR code from your wallet.',
    'Mandá solo la moneda y la red indicadas: si usás otra red, el envío se pierde.': 'Send only the coin and network shown: using another network loses the transfer.',
    'Copiar dirección': 'Copy address', '✓ Copiada': '✓ Copied', 'Seleccionala y copiala': 'Select it and copy it',
    'Ko-fi: tarjeta o PayPal, desde cualquier país · Cafecito: desde Argentina, en pesos · Cripto: con código QR': 'Ko-fi: card or PayPal, from any country · Cafecito: from Argentina, in pesos · Crypto: with a QR code',
    'Ko-fi: tarjeta o PayPal, desde cualquier país · Cafecito: desde Argentina, en pesos': 'Ko-fi: card or PayPal, from any country · Cafecito: from Argentina, in pesos',
    'Ko-fi: tarjeta o PayPal, desde cualquier país · Cripto: con código QR': 'Ko-fi: card or PayPal, from any country · Crypto: with a QR code',
    'Tus archivos y tu progreso quedan solo en este navegador.': 'Your files and progress stay in this browser only.',
    'Código': 'Source code',
    'Las donaciones abren muy pronto. ¡Gracias por querer ayudar!': 'Donations open very soon. Thanks for wanting to help!',
    'Tu biblioteca está vacía': 'Your library is empty', 'Tu biblioteca': 'Your library',
    'Terminado': 'Finished', 'Nuevo': 'New', 'Terminados': 'Finished',
    'Tocá para ver el tiempo escuchado y el total': 'Tap to see time listened and total',
    'Tocá para ver cuánto falta': 'Tap to see time left', 'Tocá para volver al porcentaje': 'Tap to go back to percent',
    'Todavía no empezaste ningún libro. Dale ▶ a uno y va a aparecer acá.': "You haven't started any book yet. Press ▶ on one and it will show up here.",
    'Sin estantería': 'No shelf', 'Sin clasificar': 'Unsorted', 'Vacía': 'Empty', '← Estanterías': '← Shelves',
    'Renombrar estantería': 'Rename shelf', 'Nueva estantería': 'New shelf', '+ Nueva estantería': '+ New shelf',
    'Esta estantería está vacía. Agregá libros con el botón ⋯ de cada portada, o arrastrá un archivo acá.':
      'This shelf is empty. Add books with the ⋯ button on each cover, or drop a file here.',
    'Todavía no creaste estanterías.': "You haven't created any shelves yet.",
    'Tocá las tapas para elegir': 'Tap the covers to choose',
    'Ninguno de estos libros está en una estantería.': 'None of these books is on a shelf.',
    'ya están todos': 'all already there', 'Ninguno': 'None',
    'Soltá el archivo para agregarlo': 'Drop the file to add it',
    // Selección
    'Acciones para los libros elegidos': 'Actions for the chosen books', 'Todos': 'All',
    '+ A estantería': '+ To shelf', '− De estantería': '− From shelf', 'Eliminar': 'Delete',
    'Terminar de elegir': 'Done choosing', 'Terminar de elegir (Esc)': 'Done choosing (Esc)',
    // Copia
    'Copia de tu biblioteca': 'Your library backup',
    'Tus libros, tu progreso, tus notas y tus estanterías viven solo en este navegador. Si borrás los datos del navegador, se pierden. Guardá una copia de vez en cuando: también sirve para pasar tu biblioteca a otra computadora o a la app de Mac.':
      "Your books, progress, notes and shelves live only in this browser. If you clear the browser's data, they're gone. Save a copy now and then: it also lets you move your library to another computer or to the Mac app.",
    'Restaurar una copia…': 'Restore a copy…', '⤓ Guardar copia': '⤓ Save copy',
    'Todavía no hay libros para guardar.': 'No books to save yet.',
    'Copia guardada en tu carpeta de descargas. Guardala en un lugar seguro.': 'Copy saved to your downloads folder. Keep it somewhere safe.',
    'ese archivo no es una copia de Aedovox': "that file isn't a Aedovox backup",
    'la copia está incompleta': 'the backup is incomplete',
    'Listo: la voz natural quedó guardada en este navegador.': 'Done: the natural voice is now saved in this browser.',
    'Esto no está disponible en la versión web.': "This isn't available in the web version.",
    // Libro: opciones
    'Opciones': 'Options', 'Estanterías': 'Shelves', 'Un libro puede estar en varias estanterías a la vez.': 'A book can be on several shelves at once.',
    'Quitar de la biblioteca': 'Remove from library', 'Ej.: Ficción, Psicología, Papers, Terminados': 'E.g.: Fiction, Psychology, Papers, Finished',
    'Cancelar': 'Cancel', 'Guardar': 'Save', 'Cerrar': 'Close', 'Agregar': 'Add',
    // Lector
    'Volver a la biblioteca': 'Back to library', '← Biblioteca': '← Library',
    'Índice y buscador (⌘F)': 'Contents and search (⌘F)', 'Índice': 'Contents', 'Índice:': 'Contents:',
    'Tamaño de letra, tipografía y tema': 'Text size, font and theme', 'Ajustes de lectura': 'Reading settings',
    'Marcar esta página': 'Bookmark this page', 'Quitar el marcador de esta página': 'Remove this bookmark',
    'Marcadores, subrayados y notas de este libro': "This book's bookmarks, highlights and notes", 'Notas': 'Notes',
    'Modo TDAH: el texto palabra por palabra sobre un fondo animado, o minijuegos para no perder el hilo':
      'ADHD mode: the text word by word over an animated background, or mini-games to keep you on track',
    'TDAH': 'ADHD',
    'Alternar entre texto y página original': 'Switch between text and original page', 'Ver página': 'View page', 'Ver texto': 'View text',
    'Descargar o exportar audio, estanterías': 'Shelves and more', 'Más opciones del libro': 'More book options',
    'Controles de lectura': 'Playback controls', 'Página anterior': 'Previous page', 'Página': 'Page', 'Página siguiente': 'Next page',
    'Salir': 'Exit', 'Frase anterior': 'Previous sentence', 'Reproducir': 'Play', 'Frase siguiente': 'Next sentence',
    'Temporizador: pausar la lectura después de un rato': 'Sleep timer: pause reading after a while',
    'Temporizador para dormir': 'Sleep timer', 'Velocidad': 'Speed', 'Expresividad': 'Expressiveness',
    'Sutil': 'Subtle', 'Equilibrada': 'Balanced', 'Expresiva': 'Expressive', 'Idioma': 'Language',
    'Español': 'Spanish', 'Voz': 'Voice',
    'Corregir cómo se pronuncian nombres, siglas o palabras': 'Fix how names, acronyms or words are pronounced',
    'pronunciación': 'pronunciation', 'Pronunciación': 'Pronunciation',
    'Subrayar': 'Highlight', 'Nota': 'Note', 'Escuchar este pasaje en bucle': 'Listen to this passage on a loop', 'Repetir': 'Repeat',
    'Subrayado': 'Highlight', 'Escribí tu nota (opcional)': 'Write your note (optional)', 'Quitar subrayado': 'Remove highlight',
    '🔁 Repetir': '🔁 Repeat', 'Notas de este libro': 'Notes for this book',
    'Escuchar todos los subrayados seguidos, en orden': 'Listen to all highlights in a row, in order',
    '▶ Repasar subrayados': '▶ Review highlights',
    'Copia todo como texto (Markdown) para pegarlo en Notas o un documento': 'Copy everything as text (Markdown) to paste into a note or document',
    'Copiar': 'Copy', 'Quitar marcador': 'Remove bookmark', 'Quitar subrayado y su nota': 'Remove highlight and its note',
    'Marcador quitado.': 'Bookmark removed.',
    'Todavía no hay subrayados en este libro.': 'No highlights in this book yet.',
    'Todavía no hay nada. Seleccioná texto con el mouse para subrayarlo o anotarlo, o tocá la cinta de arriba para marcar una página.':
      'Nothing here yet. Select text to highlight it or add a note, or tap the ribbon at the top to bookmark a page.',
    'Notas copiadas. Pegalas donde quieras (Notas, Obsidian, un documento…).': 'Notes copied. Paste them wherever you like.',
    'No pude copiar.': "Couldn't copy.",
    'Temporizador': 'Sleep timer', 'Pausar la lectura…': 'Pause reading…', 'Apagado': 'Off',
    'En 5 minutos': 'In 5 minutes', 'En 15 minutos': 'In 15 minutes', 'En 30 minutos': 'In 30 minutes', 'En 45 minutos': 'In 45 minutes',
    'En 1 hora': 'In 1 hour', 'Al terminar el capítulo': 'At the end of the chapter',
    'Temporizador apagado.': 'Sleep timer off.', 'Temporizador: la lectura quedó en pausa. 🌙': 'Sleep timer: reading paused. 🌙',
    'La lectura se va a pausar al terminar este capítulo.': 'Reading will pause at the end of this chapter.',
    'Terminó el capítulo: la lectura quedó en pausa. 🌙': 'Chapter finished: reading paused. 🌙',
    'Tamaño': 'Size', 'Letra más chica': 'Smaller text', 'Letra más grande': 'Larger text', 'Letra': 'Font',
    'Letras más abiertas y espaciadas': 'More open, spaced-out letters', 'Legible': 'Readable', 'Interlineado': 'Line spacing',
    'Junto': 'Tight', 'Amplio': 'Wide', 'Ancho': 'Width', 'Angosto': 'Narrow', 'Tema': 'Theme', 'Sistema': 'System',
    'Claro': 'Light', 'Oscuro': 'Dark',
    'Tema: automático, como tu dispositivo': 'Theme: automatic, like your device', 'Tema: claro': 'Theme: light', 'Tema: oscuro': 'Theme: dark', 'Tema: sepia': 'Theme: sepia', 'Buscar': 'Search', 'Índice y buscador': 'Contents and search',
    'Buscar en el libro…': 'Search the book…', 'No aparece en el libro.': "It's not in the book.", 'Comienzo': 'Start',
    'Este PDF no trae índice: acá va por páginas. Para encontrar algo puntual, usá Buscar.': "This PDF has no table of contents, so it's listed by pages. To find something specific, use Search.",
    'Este libro no trae índice: acá va por partes.': "This book has no table of contents, so it's listed by parts.",
    'Cuando el texto diga una palabra de la izquierda, la voz va a leer lo de la derecha. Sirve para nombres, siglas y palabras en otro idioma. Vale para todos los libros y todas las voces.':
      'When the text says a word on the left, the voice will read what is on the right. Useful for names, acronyms and foreign words. It applies to every book and voice.',
    'Escrito (ej.: UBA)': 'Written (e.g.: NASA)', 'Se lee (ej.: uba)': 'Read as (e.g.: nasa)', 'Escuchar cómo suena': 'Hear how it sounds',
    'Todavía no agregaste ninguna.': "You haven't added any yet.",
    'Este archivo no tiene texto para leer.': 'This file has no text to read.',
    'Fin del documento 🎉': 'End of document 🎉',
    'Voces neuronales (Kokoro)': 'Neural voices (Kokoro)', 'Voces naturales (Pocket)': 'Natural voices (Pocket)',
    'Tus voces y sus grabaciones se guardan solo en este navegador: no se suben a ningún lado.': 'Your voices and their recordings are stored only in this browser: they are never uploaded.', 'Voces del sistema': 'System voices',
    'Nicole (susurrada)': 'Nicole (whispered)', 'Emma (británica)': 'Emma (British)', 'George (británico)': 'George (British)', 'Fable (británico)': 'Fable (British)',
    'Este navegador no puede hablar. Abrí Aedovox en Safari o Chrome.': "This browser can't speak. Open Aedovox in Safari or Chrome.",
    'Error de voz': 'Voice error',
    'no encontré texto para leer': "I didn't find any text to read",
    // Modo TDAH
    'Fondo': 'Scenery', 'Saltar': 'Jump', 'Palabras': 'Words', 'Ruta al atardecer': 'Sunset road', 'Bloques': 'Blocks', 'Corredor': 'Runner',
    'Interactúa': 'Interact', 'Timer': 'Timer', 'Clickear': 'Click', 'Cazar palabras': 'Word hunt', 'Juego': 'Game',
    'Fondo quieto': 'Still background', 'Lluvia en la ventana': 'Rain on the window', 'Chimenea navideña': 'Christmas fireplace',
    'Viaje en tren': 'Train ride', 'Paisaje nocturno': 'Night landscape', 'Escenario': 'Scene', 'Sonido de fondo': 'Background sound',
    'Volumen del sonido': 'Sound volume', 'Sin sonido': 'No sound', 'Ruido blanco': 'White noise', 'Ruido marrón': 'Brown noise', 'Ambiente': 'Ambience',
    'Escribir páginas': 'Write pages', 'páginas': 'pages', 'Lectura': 'Reading', 'Mejoras': 'Upgrades', 'Ayudantes': 'Helpers',
    'Mayúscula + clic compra 10.': 'Shift + click buys 10.', 'Página dorada: tocala para inspirarte': 'Golden page: tap it for inspiration',
    'Tus ayudantes escriben mientras escuchás.': 'Your helpers write while you listen.',
    '⏸ En pausa: los ayudantes descansan. Tocá ▶ para que sigan.': '⏸ Paused: your helpers are resting. Tap ▶ to keep them going.',
    'Comprá ayudantes para desbloquear mejoras.': 'Buy helpers to unlock upgrades.',
    '¡Inspiración! Producción ×7 durante 30 segundos ✨': 'Inspiration! Production ×7 for 30 seconds ✨',
    'Lápiz': 'Pencil', 'Máquina de escribir': 'Typewriter', 'Imprenta': 'Printing press', 'Biblioteca': 'Library', 'Editorial': 'Publisher',
    'Robot bibliotecario': 'Robot librarian', 'Red neuronal': 'Neural network', 'Satélite lector': 'Reading satellite', 'Biblioteca infinita': 'Infinite library',
    'Multiverso de páginas': 'Page multiverse', 'Dedo veloz': 'Quick finger',
    'Aleatorio': 'Random', 'Lluvia': 'Rain', 'Clic automático': 'Auto clicker', 'Dedos más rápidos': 'Faster fingers', 'Cuántos comprar': 'How many to buy',
    'Los clics automáticos van el doble de rápido.': 'Auto clicks go twice as fast.',
    'Todo lo que escriben tus ayudantes, un 50 % más.': 'Everything your helpers write, 50% more.',
    'Cada clic, tuyo o automático, escribe el doble de páginas (y suma un poco de lo que producís por segundo).': 'Every click, yours or automatic, writes twice as many pages (plus a bit of what you make per second).',
    '¡Frenesí! Cada clic vale ×10 durante 15 segundos 🔥': 'Frenzy! Every click is worth ×10 for 15 seconds 🔥',
    '⏸ En pausa: los ayudantes y los clics automáticos descansan. Tocá ▶ para que sigan.': '⏸ Paused: your helpers and auto clickers are resting. Tap ▶ to keep them going.',
    'Pasá el mouse por una mejora (o tocala una vez) para ver qué hace.': 'Hover over an upgrade (or tap it once) to see what it does.',
    'Café de la tarde': 'Afternoon coffee', 'Vela de lectura': 'Reading candle', 'Auriculares nuevos': 'New headphones', 'Club de lectura': 'Book club',
    'Musa inspiradora': 'Inspiring muse', 'Pluma de fénix': 'Phoenix quill', 'Mirada lejana': 'Far sight', 'Tinta de arcoíris': 'Rainbow ink',
    'Dragón escritor': 'Writer dragon', 'Corona de las letras': 'Crown of letters',
    'Cada clic escribe el doble de páginas (y suma un poco de lo que producís por segundo).': 'Each click writes twice as many pages (plus a bit of what you make per second).',
    'Deslizá el dedo (o arrastrá el mouse) para cortar cada palabra cuando aparezca.': 'Swipe your finger (or drag the mouse) to slice each word as it appears.',
    'Duración': 'Duration', 'Terminar': 'Finish', '▶ Empezar': '▶ Start', '▶ Seguir': '▶ Resume', '❚❚ Pausar': '❚❚ Pause',
    'Concentración': 'Focus', 'Descanso': 'Break', 'Sesión de concentración': 'Focus session',
    'Elegí cuánto tiempo y empezá: la lectura arranca sola y se pausa al terminar.': 'Pick a length and start: reading starts on its own and pauses when time is up.',
    'Terminó el descanso. ¿Otra sesión?': 'Break is over. Another session?',
    '¡Sesión completa! Es la primera de hoy. Tomate un descanso.': 'Session complete! That’s your first today. Take a break.',
    'Conservatorio': 'Conservatory', 'Imprenta': 'Print shop', 'Jazz de noche': 'Night jazz', 'Archivo': 'Archive', 'Ópera': 'Opera',
    'Poesía': 'Poetry', 'Laboratorio': 'Laboratory', 'Cósmico': 'Cosmic',
    'Salir del modo TDAH': 'Exit ADHD mode', 'Reproducir o pausar': 'Play or pause',
    'Notas que juntaste en esta sesión de lectura': 'Notes you collected this reading session',
    'Escuchá y tocá la palabra cuando aparezca en la lectura.': 'Listen and tap the word when it comes up in the reading.',
    'Todavía no… escuchá 👂': 'Not yet… listen 👂', '¡La cazaste! 🎯': 'Got it! 🎯', 'Esperando la próxima palabra': 'Waiting for the next word',
    // Errores de archivos
    'el archivo EPUB está dañado (no es un ZIP válido)': 'the EPUB file is damaged (not a valid ZIP)',
    'el EPUB usa una compresión no soportada': 'the EPUB uses an unsupported compression',
    'este EPUB tiene protección DRM y no se puede leer': "this EPUB is DRM-protected and can't be read",
    'no encontré el índice del EPUB': "couldn't find the EPUB's table of contents",
    'no es un archivo MOBI válido': "it isn't a valid MOBI file",
    'este libro tiene protección DRM (típico de los comprados en Amazon) y no se puede leer': "this book is DRM-protected (common for Amazon purchases) and can't be read",
    'este MOBI usa una compresión no soportada (HUFF/CDIC). Convertilo a EPUB con Calibre y cargalo de nuevo': 'this MOBI uses an unsupported compression (HUFF/CDIC). Convert it to EPUB with Calibre and add it again',
    'Tus archivos y tu progreso quedan solo en este navegador. Contamos visitas de forma anónima, sin cookies, para saber si Aedovox sirve; nunca qué leés ni tus voces.':
      "Your files and progress stay only in this browser. We count visits anonymously, without cookies, to know whether Aedovox is useful; never what you read or your voices.",
    // Reproductor de celular
    'velocidad': 'speed', 'índice': 'contents', 'dormir': 'sleep', 'voz': 'voice', 'lectura': 'reading', 'página': 'page',
    'subrayar': 'highlight', 'marcar': 'bookmark', 'notas': 'notes', 'fin cap.': 'end ch.', 'Velocidad': 'Speed', 'Voz': 'Voice',
    'Temporizador para dormir': 'Sleep timer', 'Apagado': 'Off', '15 minutos': '15 minutes', '30 minutos': '30 minutes',
    '45 minutos': '45 minutes', '1 hora': '1 hour', 'Al terminar el capítulo': 'At the end of the chapter', 'Más': 'More',
    '+ Clonar una voz': '+ Clone a voice', 'Pronunciación': 'Pronunciation', 'Preparando la voz…': 'Preparing the voice…',
    'Atrás unos 15 segundos': 'Back about 15 seconds', 'Adelante unos 15 segundos': 'Forward about 15 seconds',
    'Ver la página entera (texto corrido)': 'See the whole page (running text)', 'Idioma': 'Language',
    'Seleccioná el texto con el dedo para subrayarlo o anotarlo.': 'Select text with your finger to highlight it or add a note.',
    'Este archivo no tiene texto para leer.': "This file has no text to read.",
    'Modo TDAH: texto palabra por palabra con fondo animado o minijuegos': 'ADHD mode: word-by-word text over an animated background, or mini-games',
    // Mis voces (clonar)
    'Mis voces': 'My voices', '+ clonar una voz': '+ clone a voice', 'Agregar una voz': 'Add a voice',
    'Idioma de la grabación': 'Recording language', '● Grabar': '● Record', 'o': 'or', 'Subir audio': 'Upload audio',
    'Grabá al menos 15 segundos (hasta 3 minutos) leyendo este texto con naturalidad, en un lugar silencioso y con el micrófono a un palmo. También podés subir una grabación (m4a, mp3, wav). Cada voz puede tener una muestra en español y otra en inglés: así lee cada idioma con su acento natural.':
      'Record at least 15 seconds (up to 3 minutes) reading this text naturally, somewhere quiet, with the microphone a hand away. You can also upload a recording (m4a, mp3, wav). Each voice can have a Spanish and an English sample, so it reads each language with its natural accent.',
    'Nombre de la voz': 'Voice name', 'Ej.: Mi voz, Mamá, Juan': 'E.g.: My voice, Mom, John',
    'Es mi propia voz, o la persona me dio su permiso explícito para clonarla y usarla en esta app.': "It's my own voice, or the person gave me explicit permission to clone it and use it in this app.",
    'Guardar voz': 'Save voice', 'Guardar muestra': 'Save sample', 'Todavía no agregaste ninguna voz.': "You haven't added any voices yet.",
    'Borrar voz': 'Delete voice', 'Esta voz tiene más de una muestra. ¿Qué querés borrar? No se puede deshacer.': 'This voice has more than one sample. What do you want to delete? This cannot be undone.',
    'La voz entera, con todas sus muestras': 'The whole voice, with all its samples', 'No pude borrar la grabación. Probá de nuevo.': 'Could not delete the recording. Please try again.',
    'Mostrar opciones de fondo y sonido': 'Show background and sound options', 'Ocultar opciones de fondo y sonido': 'Hide background and sound options',
    'Mostrar opciones de sonido': 'Show sound options', 'Ocultar opciones de sonido': 'Hide sound options',
    '▶ Probar': '▶ Try', 'Generando…': 'Generating…', 'Borrar': 'Delete', '+ Español': '+ Spanish', '+ Inglés': '+ English',
    'No tengo permiso para usar el micrófono. Revisalo en los ajustes del navegador.': "I don't have permission to use the microphone. Check your browser settings.",
    'No pude leer ese audio. Probá con otro formato (m4a, mp3 o wav).': "Couldn't read that audio. Try another format (m4a, mp3 or wav).",
    'No pude leer ese audio. Probá con otro formato (m4a, mp3 o wav). Desde Notas de voz: tocá la grabación, Compartir, Guardar en Archivos, y elegila desde ahí.': "Couldn't read that audio. Try another format (m4a, mp3 or wav). From Voice Memos: tap the recording, Share, Save to Files, then pick it from there.",
    'Ese archivo no parece un audio. Elegí una grabación (m4a, mp3 o wav) o un video con tu voz.': "That file doesn't look like audio. Pick a recording (m4a, mp3 or wav) or a video with your voice.",
    'Leyendo el audio…': 'Reading the audio…',
    'Preparando audio por adelantado para que no se corte…': 'Preparing audio ahead so it plays without gaps…',
    'Guardando…': 'Saving…', 'Primero grabá o elegí un audio con tu voz.': 'First record or pick an audio clip with your voice.',
    'Portugués': 'Portuguese', 'No hay voces para este idioma': 'No voices for this language',
    // Guía, pegar texto, biblioteca
    'Clásicos gratis': 'Free classics', 'Libros completos y de dominio público. Tocá uno y queda en tu biblioteca.': 'Complete, public-domain books. Tap one and it stays in your library.',
    'Ocultar': 'Hide', 'Bajando…': 'Downloading…',
    'Probá antes de subir nada': 'Try it before uploading anything',
    'Pegar texto': 'Paste text', 'Escuchalo al instante': 'Listen right away', 'Pegar texto para escucharlo': 'Paste text to listen to it',
    'o pegá un texto': 'or paste some text',
    'o arrastralo a esta ventana · PDF, EPUB, MOBI, Markdown o TXT ·': 'or drop it on this window · PDF, EPUB, MOBI, Markdown or TXT ·',
    'o arrastralo a esta ventana · PDF, EPUB, Word, TXT, fotos y más ·': 'or drop it on this window · PDF, EPUB, Word, TXT, photos and more ·',
    'Arrastrá un archivo a esta ventana o tocá': 'Drop a file on this window or tap',
    ': PDF, EPUB, MOBI, Word, LibreOffice, RTF, HTML, FB2, Markdown, TXT o fotos de páginas.': ': PDF, EPUB, MOBI, Word, LibreOffice, RTF, HTML, FB2, Markdown, TXT or photos of pages.',
    'Preparando el reconocimiento de texto de la foto…': 'Getting text recognition ready for the photo…',
    'Reconociendo el texto de la foto…': 'Recognizing the text in the photo…',
    'no es un documento de Word válido': "it isn't a valid Word document", 'no es un documento de LibreOffice válido': "it isn't a valid LibreOffice document",
    'no es un archivo RTF válido': "it isn't a valid RTF file", 'no es un libro FB2 válido': "it isn't a valid FB2 book",
    'por ahora las fotos se leen en la versión web': 'for now photos can only be read in the web version',
    'no encontré texto en la foto. Probá con más luz y la página derecha y completa': "I couldn't find text in the photo. Try with more light and the whole page straight",
    'no encontré texto en las fotos': "I couldn't find text in the photos",
    'Tocá Agregar para sumar un archivo: PDF, EPUB, MOBI, Word, LibreOffice, RTF, una página web, FB2, Markdown o TXT. También podés arrastrarlo a la ventana.': 'Press Add to bring in a file: PDF, EPUB, MOBI, Word, LibreOffice, RTF, a web page, FB2, Markdown or TXT. You can also drag it onto the window.',
    '¿Qué querés escuchar?': 'What do you want to listen to?', 'Pegá o escribí tu texto acá.': 'Paste or type your text here.',
    'Texto para escuchar': 'Text to listen to', 'Guardar en mi biblioteca': 'Save to my library', '▶ Escuchar ahora': '▶ Listen now',
    'Ya está en tu biblioteca': 'Already in your library', 'Agregar igual': 'Add anyway', 'No, dejarlo': 'No, skip it',
    'Buscar por título o autor': 'Search by title or author', 'Buscar en tu biblioteca por título o autor': 'Search your library by title or author',
    'Ordenar la biblioteca': 'Sort your library', 'Por título': 'By title', 'Agregados recientemente': 'Recently added',
    'Escuchados recientemente': 'Recently listened', 'Mostrar': 'Show', '★ Favoritos': '★ Favorites', 'Sin terminar': 'Unfinished',
    'No hay libros con este filtro.': 'No books match this filter.',
    'Título': 'Title', 'Autor': 'Author', 'Opcional': 'Optional', '☆ Marcar como favorito': '☆ Mark as favorite', '★ Favorito': '★ Favorite', 'Favorito': 'Favorite',
    'Casi terminado': 'Almost done', 'menos de 1 min': 'less than 1 min',
    'Tocá para ver la página y el porcentaje': 'Tap to see the page and percentage', 'Tocá para volver al resumen': 'Tap to go back to the summary',
    // Descarga de la voz y reproductor
    'Estamos preparando tu voz': 'Getting your voice ready',
    'Aedovox necesita descargar el motor de voz para funcionar directamente en tu dispositivo. Esta descarga puede tardar unos instantes. Tus documentos permanecen privados.':
      'Aedovox needs to download the voice engine so it can run right on your device. This may take a moment. Your documents stay private.',
    'Preparando la clonación de voz': 'Getting voice cloning ready',
    'Descarga completa. Preparando el modelo en tu dispositivo…': 'Download complete. Setting up the model on your device…',
    'Tu voz está lista, pero no quedó guardada': 'Your voice is ready, but it wasn’t saved',
    'El navegador no dejó guardarla (poco espacio o navegación privada): la próxima vez se volverá a descargar.':
      'Your browser didn’t allow saving it (low storage or private browsing): it will download again next time.',
    'Tu voz quedó disponible en este dispositivo': 'Your voice is now available on this device',
    'La próxima vez arranca al instante, incluso sin conexión.': 'Next time it starts instantly, even offline.',
    'Entendido': 'Got it', 'Preparando la voz… (tocá para detener)': 'Preparing the voice… (tap to stop)',
    'Descarga cancelada. Tocá ▶ cuando quieras volver a intentarlo.': 'Download canceled. Tap ▶ whenever you want to try again.',
    'Hacé tuya la lectura': 'Make it yours',
    'Cambiá la voz, ajustá la velocidad o tocá una frase para empezar desde ahí.': 'Change the voice, adjust the speed, or tap a sentence to start from there.',
    'La luna es el temporizador: pausa la lectura después de un rato o al terminar el capítulo.': 'The moon is the sleep timer: it pauses after a while or at the end of the chapter.',
    'Tocá el progreso para ver el tiempo que falta de otras formas.': 'Tap the progress to see the time left in other ways.',
    'Seleccioná texto para subrayarlo o anotarlo.': 'Select text to highlight it or add a note.',
    'Velocidad de lectura': 'Reading speed', 'Idioma del texto': 'Text language', 'Mis voces: clonar una voz': 'My voices: clone a voice',
    // Accesibilidad
    'Accesibilidad': 'Accessibility', 'Saltar al contenido': 'Skip to content',
    'Se guarda en este navegador. El tamaño de letra, la tipografía y el interlineado del libro están en': 'Saved in this browser. The book’s text size, font and line spacing are under',
    ', dentro del lector.': ', inside the reader.',
    'Contraste alto': 'High contrast', 'Colores más marcados y bordes visibles.': 'Stronger colors and visible borders.',
    'Reducir movimiento': 'Reduce motion', 'Sin animaciones ni desplazamientos suaves.': 'No animations or smooth scrolling.',
    'Subrayar enlaces': 'Underline links', 'Para distinguirlos sin depender del color.': 'To tell them apart without relying on color.',
    'Color del resaltado': 'Highlight color', 'La frase que se está leyendo.': 'The sentence being read.',
    'Espacio entre letras': 'Letter spacing', 'Espacio entre palabras': 'Word spacing', 'Tamaño de toda la página': 'Size of the whole page',
    'Atajos de teclado': 'Keyboard shortcuts', 'recorre todos los botones;': 'moves through every button;', 'abre un libro.': 'opens a book.',
    'reproduce o pausa ·': 'plays or pauses ·', 'frase anterior o siguiente.': 'previous or next sentence.', 'marca la página ·': 'bookmarks the page ·',
    'o': 'or', 'busca en el libro.': 'searches the book.', 'cierra ventanas y vuelve a la biblioteca.': 'closes windows and goes back to the library.',
    'Restablecer': 'Reset', 'Listo': 'Done', 'Según el tema': 'Theme default', 'Amarillo': 'Yellow', 'Celeste': 'Light blue', 'Verde': 'Green', 'Rosa': 'Pink', 'Naranja': 'Orange',
    // Privacidad y apoyo
    'Tus documentos son tuyos.': 'Your documents are yours.',
    'Aedovox procesa tus textos directamente en tu dispositivo. No necesitás crear una cuenta ni enviar tus archivos a nuestros servidores. Vos decidís qué escuchar, qué guardar y qué eliminar.':
      'Aedovox processes your texts right on your device. You don’t need to create an account or send your files to our servers. You decide what to listen to, what to keep and what to delete.',
    'También escaneos.': 'Scans too.', 'Reconoce el texto de los PDF escaneados.': 'It reads the text in scanned PDFs.',
    'Ayudá a mantener Aedovox gratuito': 'Help keep Aedovox free',
    'Aedovox es un proyecto independiente y de código abierto. Tu aporte ayuda a mantenerlo, mejorarlo y hacerlo accesible para más personas.':
      'Aedovox is an independent, open source project. Your support helps keep it running, improve it and make it accessible to more people.',
    'Elegí la red, escaneá el código QR y enviá el importe que quieras desde tu billetera.': 'Choose the network, scan the QR code and send any amount you like from your wallet.',
    '¡Terminaste tu primer libro con Aedovox!': 'You finished your first book with Aedovox!',
    'Esperamos que hayas disfrutado la experiencia. Si querés ayudarnos a seguir desarrollando herramientas gratuitas, podés apoyar el proyecto.':
      'We hope you enjoyed it. If you’d like to help us keep building free tools, you can support the project.',
    '♥ Apoyar Aedovox': '♥ Support Aedovox', 'Ahora no': 'Not now',
  };
  const n = (k, one, many) => `${k} ${+k === 1 ? one : many}`;
  // Textos que llevan datos adentro: [patrón, reemplazo]. "t" traduce un pedazo de adentro.
  const EN_PATTERNS = [
    [/^(\d+) min$/, '$1 min'],
    [/^(.+) · (español|inglés|portugués)(?: \+ (español|inglés|portugués))?( \(también lee en (español|inglés|portugués)\))?$/s,
      (m, name, a, b, miss, c) => `${name} · ${LN[a]}${b ? ` + ${LN[b]}` : ''}${miss ? ` (also reads ${LN[c]})` : ''}`],
    [/^Este texto está en (español|inglés|portugués) y se lee en (?:español|inglés|portugués)\. Cualquier voz de la lista lo lee, también si la grabaste en otro idioma\.$/,
      (m, l) => `This text is in ${LN[l]}, so it's read in ${LN[l]}. Any voice in the list can read it, even one you recorded in another language.`],
    [/^(\d+) h de escucha$/, '$1 h of listening'], [/^Trad\. de (.+)$/s, 'Translated by $1'],
    [/^Agregar “(.+)”, de (.+), a tu biblioteca$/s, 'Add “$1”, by $2, to your library'],
    [/^No pude bajar “(.+)”\. Revisá la conexión y probá de nuevo\.$/s, 'Couldn’t download “$1”. Check your connection and try again.'],
    [/^Borrar “(.+)”$/s, (m, v) => `Delete “${v}”`],
    [/^Solo la muestra en (español|inglés|portugués)$/, (m, l) => `Only the ${LN[l]} sample`],
    [/^Borré la muestra en (español|inglés|portugués) de “(.+)”\.$/s, (m, l, v) => `Deleted the ${LN[l]} sample of “${v}”.`],
    [/^(Tiene|Sin) muestra en (español|inglés|portugués)$/, (m, w, l) => `${w === 'Tiene' ? 'Has' : 'No'} ${LN[l]} sample`],
    [/^Agregar una muestra en (español|inglés|portugués) para que lea ese idioma con su acento natural$/, (m, l) => `Add a ${LN[l]} sample so it reads that language with its natural accent`],
    [/^Muestra en (español|inglés|portugués) para “(.+)”$/s, (m, l, v) => `${LN[l]} sample for “${v}”`],
    [/^Grabá o subí a (.+) hablando en (español|inglés|portugués)\. Se suma a su voz: no crea una nueva\.$/s, (m, v, l) => `Record or upload ${v} speaking ${LN[l]}. It's added to their voice: it doesn't create a new one.`],
    [/^✓ Nueva voz creada: “(.+)” \((español|inglés|portugués)\)\. Elegila en el selector de voz del lector\.$/s, (m, v, l) => `✓ New voice created: “${v}” (${LN[l]}). Pick it in the reader's voice menu.`],
    [/^No pude guardar la voz \((.+)\)\. Probá de nuevo; si sigue, recargá la página\.$/s, "Couldn't save the voice ($1). Try again; if it keeps happening, reload the page."],
    [/^Listo: “(.+)” ahora tiene muestra en (español|inglés|portugués)\.$/s, (m, v, l) => `Done: “${v}” now has a ${LN[l]} sample.`],
    [/^¿Borrar la voz “(.+)” y su grabación\? No se puede deshacer\.$/s, 'Delete the voice “$1” and its recording? This can\'t be undone.'],
    [/^La grabación quedó muy corta \((\d+) s\)\. Hacen falta al menos 10 segundos de voz\.$/, 'The recording is too short ($1 s). At least 10 seconds of voice are needed.'],
    [/^■ Detener \((\d+) s\)$/, '■ Stop ($1 s)'],
    [/^(\d+) segundos de voz( \(alcanza, pero con 15 s o más se parece más\))?\.$/, (m, k, more) => `${k} seconds of voice${more ? ' (enough, but 15 s or more sounds closer)' : ''}.`],
    [/^No pude (probar la voz|guardar): (.+)$/s, (m, w, e, t) => `Couldn't ${w === 'guardar' ? 'save' : 'try the voice'}: ${t(e)}`],
    [/^“(.+)”: formato no soportado\. Podés cargar PDF, EPUB, MOBI, Word, LibreOffice, RTF, HTML, FB2, Markdown, TXT o fotos de páginas\.$/s, '“$1”: unsupported format. You can add PDF, EPUB, MOBI, Word, LibreOffice, RTF, HTML, FB2, Markdown, TXT or photos of pages.'],
    [/^Preparando el reconocimiento de texto de (\d+) fotos…$/, 'Getting text recognition ready for $1 photos…'],
    [/^Reconociendo el texto: foto (\d+) de (\d+)…$/, 'Recognizing the text: photo $1 of $2…'],
    [/^No pude abrir “(.+)”\. Probá con la foto en JPG o PNG\.$/s, "Couldn't open “$1”. Try the photo as JPG or PNG."],
    [/^No pude leer las fotos: (.+)$/s, (m, e, t) => `Couldn't read the photos: ${t(e)}`],
    [/^“(.+)” es un Word viejo \(\.doc\)\. Abrilo en Word, Pages o Google Docs y guardalo como \.docx o PDF\.$/s, '“$1” is an old Word file (.doc). Open it in Word, Pages or Google Docs and save it as .docx or PDF.'],
    [/^“(.+)” es un documento de Pages\. Abrilo en Pages y usá Archivo › Exportar a › Word o PDF\.$/s, '“$1” is a Pages document. Open it in Pages and use File › Export To › Word or PDF.'],
    [/^“(.+)” es una presentación( de Keynote)?\. Exportala como PDF y cargala de nuevo\.$/s, '“$1” is a presentation. Export it as PDF and add it again.'],
    [/^Procesando “(.+)”: página (\d+) de (\d+)…$/s, 'Processing “$1”: page $2 of $3…'],
    [/^Reconociendo el texto de “(.+)”: página (\d+) de (\d+)…$/s, 'Reading the text of “$1”: page $2 of $3…'],
    [/^“(.+)” es un escaneo: preparando el reconocimiento de texto…$/s, '“$1” is a scan: getting text recognition ready…'],
    [/^No pude reconocer el texto escaneado de “(.+)”: (.+)$/s, 'I couldn’t read the scanned text of “$1”: $2'],
    [/^“(.+)” no tiene texto que se pueda leer\. Lo agrego igual\.$/s, '“$1” has no readable text. Adding it anyway.'],
    [/^“(.+)” agregado \(español\)$/s, '“$1” added (Spanish)'],
    [/^“(.+)” agregado \(inglés\)$/s, '“$1” added (English)'],
    [/^“(.+)” agregado \(portugués\)$/s, '“$1” added (Portuguese)'],
    [/^No pude (?:abrir|leer|agregar) “(.+)”: (.+)$/s, (m, a, b, t) => `Couldn't open “${a}”: ${t(b)}`],
    [/^Sección (\d+): (.*)$/s, 'Section $1: $2'],
    [/^Páginas (\d+)–(\d+)$/, 'Pages $1–$2'],
    [/^Más de 300 resultados$/, 'More than 300 results'],
    [/^(\d+) resultados?$/, (m, k) => n(k, 'result', 'results')],
    [/^(\d+)% leído$/, '$1% read'],
    // Etiqueta accesible de cada libro: "Título, autor, favorito, 7% leído" (el título y el autor quedan como están).
    [/^(.+?)(, favorito)?, (\d+% leído|Nuevo|Terminado)$/s, (m, b, fav, p, t) => `${b}${fav ? ', favorite' : ''}, ${t(p)}`],
    [/^Opciones de (.+): estanterías y quitar$/s, 'Options for $1: shelves and remove'],
    [/^(Página|Pág\.|Parte) (\d+) de (\d+)(.*)$/s, (m, u, a, b, rest, t) => `${{ 'Página': 'Page', 'Pág.': 'Pg.', 'Parte': 'Part' }[u]} ${a} of ${b}${rest ? t(rest) : ''}`],
    [/^· (.+)$/s, (m, a, t) => `· ${t(a)}`],
    [/^Estantería (.+), (\d+) libros?$/s, (m, a, k) => `Shelf ${a}, ${n(k, 'book', 'books')}`],
    [/^(\d+) libros?$/, (m, k) => n(k, 'book', 'books')],
    [/^(\d+) libros? elegidos?$/, (m, k) => `${n(k, 'book', 'books')} chosen`],
    [/^¿Borrar la estantería “(.+)”\? Los libros no se borran: siguen en tu biblioteca\.$/s, 'Delete the shelf “$1”? The books stay in your library.'],
    [/^¿Quitar “(.+)” de la biblioteca\? Se borran el archivo, el progreso y las notas guardados en este navegador\.$/s, 'Remove “$1” from your library? Its file, progress and notes stored in this browser will be deleted.'],
    [/^¿Eliminar (\d+) libros? de Aedovox \((.+)\)\?\n\nSe borran de este navegador el archivo, el progreso y las notas\. No se puede deshacer\.$/s,
      (m, k, names) => `Delete ${n(k, 'book', 'books')} from Aedovox (${names.replace(/ y (\d+) más$/, ' and $1 more')})?\n\nTheir files, progress and notes will be deleted from this browser. This can't be undone.`],
    [/^(Agregar|Sacar) (\d+) libros? (a|de)…$/, (m, v, k) => `${v === 'Agregar' ? 'Add' : 'Remove'} ${n(k, 'book', 'books')} ${v === 'Agregar' ? 'to' : 'from'}…`],
    [/^(\d+) libros? (en|fuera de) “(.+)”\.$/s, (m, k, w, s) => `${n(k, 'book', 'books')} ${w === 'en' ? 'in' : 'out of'} “${s}”.`],
    [/^(\d+) de (\d+) ya están$/, '$1 of $2 already there'],
    [/^Esta (página|parte) no tiene texto para leer \(puede ser una imagen o estar en blanco\)\.$/, (m, w) => `This ${w === 'página' ? 'page' : 'part'} has no text to read (it may be an image or blank).`],
    [/^🔁 Repitiendo un pasaje \((\d+) frases?\) hasta que salgas$/, (m, k) => `🔁 Repeating a passage (${n(k, 'sentence', 'sentences')}) until you leave`],
    [/^▶ Repasando subrayados: (\d+) de (\d+)$/, '▶ Reviewing highlights: $1 of $2'],
    [/^(Página|Parte|Pág\.) (\d+) marcada\. La encontrás en Notas\.$/, (m, u, k) => `${u === 'Parte' ? 'Part' : 'Page'} ${k} bookmarked. You'll find it in Notes.`],
    [/^La lectura se va a pausar en (\d+) minutos\.$/, 'Reading will pause in $1 minutes.'],
    [/^La lectura se va a pausar en 1 hora\.$/, 'Reading will pause in 1 hour.'],
    [/^No pude generar la voz \((.+)\)\. Probá con otra voz o recargá la página\.$/s, "Couldn't generate the voice ($1). Try another voice or reload the page."],
    [/^Bajando la voz natural \(una sola vez\): (\d+)(?: de (\d+))? MB…$/, (m, a, b) => `Downloading the natural voice (one time only): ${a}${b ? ` of ${b}` : ''} MB…`],
    [/^Tenés (\d+) libros? y nunca guardaste una copia\.$/, (m, k) => `You have ${n(k, 'book', 'books')} and have never saved a copy.`],
    [/^Última copia: (.+)\. Tenés (\d+) libros?\.$/, (m, d, k) => `Last copy: ${d}. You have ${n(k, 'book', 'books')}.`],
    [/^No pude guardar la copia: (.+)$/s, (m, e, t) => `Couldn't save the copy: ${t(e)}`],
    [/^No pude restaurar: (.+)$/s, (m, e, t) => `Couldn't restore: ${t(e)}`],
    [/^Listo: (\d+) libros? restaurados?\.$/, (m, k) => `Done: ${n(k, 'book', 'books')} restored.`],
    [/^Se te pasó «(.+)»\. ¡Va otra!$/, 'You missed “$1”. Here comes another!'],
    [/^¡Bien! Racha de (\d+) 🔥$/, 'Nice! $1 in a row 🔥'],
    [/^Tocá cuando escuches: (.+)$/, 'Tap when you hear: $1'],
    [/^(\d+) puntos · racha (\d+) · récord (\d+)$/, '$1 points · streak $2 · best $3'],
    [/^(.+?): (.+) Cuesta (.+) páginas\.$/s, (m, n, d, c, t) => `${t(n)}: ${t(d)} Costs ${c} pages.`],
    [/^(.+) mejorado$/, (m, n, t) => `Improved ${t(n).toLowerCase()}`],
    [/^(.+): produce el doble\.$/, (m, n, t) => `${t(n)}: produces twice as much.`],
    [/^(.+) por segundo((?: · ✨ ×7)?(?: · 🔥 ×10)?)$/, (m, n, b) => `${n} per second${b || ''}`],
    [/^👆 (.+) por clic( · 🖱️ (.+) clics\/s)?$/, (m, a, b, c) => `👆 ${a} per click${b ? ` · 🖱️ ${c} clicks/s` : ''}`],
    [/^📄 (.+?) · \+(.+) clics\/s$/, '📄 $1 · +$2 clicks/s'],
    [/^¡(.+) páginas escritas! 🎉$/, '$1 pages written! 🎉'],
    [/^combo ×(\d+) · récord (\d+)$/, 'combo ×$1 · best $2'],
    [/^récord (\d+)$/, 'best $1'],
    [/^¡Combo ×(\d+)!$/, 'Combo ×$1!'],
    [/^¡Sesión completa! Ya van (\d+) hoy\. Tomate un descanso\.$/, 'Session complete! That’s $1 today. Take a break.'],
    [/^Sesiones de hoy: (\d+)$/, 'Today’s sessions: $1'],
    [/^“(.+)” ya está en tu biblioteca\. ¿Querés agregarlo otra vez\?$/s, '“$1” is already in your library. Do you want to add it again?'],
    [/^No encontré nada con “(.+)”\.$/s, 'Nothing found for “$1”.'],
    [/^No pude leer ese texto: (.+)$/s, (m, e, t) => `Couldn't read that text: ${t(e)}`],
    [/^No se pudo guardar en este navegador( \(.+\))?\. Recargá la página y probá de nuevo\. Si sigue pasando, revisá que no estés en navegación privada\.$/, "Couldn't save in this browser$1. Reload the page and try again. If it keeps happening, check you're not in private browsing."],
    [/^No queda espacio para guardar en este dispositivo\. Liberá espacio o borrá libros que ya no uses, y probá de nuevo\.$/, 'There is no space left to save on this device. Free up space or delete books you no longer use, and try again.'],
    [/^Opciones de (.+)$/s, 'Options for $1'],
    [/^(\d+)% · (\d+) de (\d+) MB$/, '$1% · $2 of $3 MB'],
    [/^Nuevo · (.+)$/, (m, d, t) => `New · ${t(d)}`],
    [/^(\d+)% · quedan (.+)$/, (m, k, d, t) => `${k}% · ${t(d)} left`],
    [/^(\d+)% completado · (.+)$/s, (m, k, rest, t) => `${k}% complete · ${rest.split(' · ').map((x) => t(x)).join(' · ')}`],
    [/^Quedan aproximadamente (.+)$/, (m, d, t) => `About ${t(d)} left`],
    [/^(Capítulo|Parte) ([\d:]+ \/ [\d:]+)$/, (m, u, c) => `${u === 'Capítulo' ? 'Chapter' : 'Part'} ${c}`],
    [/^(\d+) h(?: (\d+) min)?$/, (m, h, mm) => `${h} h${mm ? ` ${mm} min` : ''}`],
  ];

  const DICTS = { en: [EN, EN_PATTERNS], ...window.VOZ_I18N_DICTS }; // pt: i18n-pt.js
  const [dict, patterns] = DICTS[lang] || [null, []];

  const extra=[["Usar la frase actual","Use current sentence","Usar a frase atual"],
["Modo estudiante","Study mode","Modo estudante"],
["Estudio","Study","Estudo"],
["Configurar repaso","Review settings","Configurar revisão"],
["Escuchar al mostrar cada lado","Read each side aloud","Ouvir ao mostrar cada lado"],
["Ocultar una palabra si falta la nota","Hide a word if there is no note","Ocultar uma palavra quando não houver nota"],
["Practicar todas","Practice all","Praticar todas"],
["Exportar tarjetas","Export flashcards","Exportar cartões"],
["Exportar notas","Export notes","Exportar notas"],
["Para hoy","Due today","Para hoje"],
["Estás al día","You're all caught up","Tudo em dia"],
["¿Cómo te fue?","How did it go?","Como foi?"],
["Seleccioná un fragmento del libro y tocá Subrayar. Tu primera tarjeta aparecerá acá.","Select a passage and choose Highlight. Your first card will appear here.","Selecione um trecho e toque em Destacar. Seu primeiro cartão aparecerá aqui."],
["¿Qué recordás de este fragmento?","What do you remember about this passage?","O que você lembra deste trecho?"],
["Descargas y audio","Downloads and audio","Downloads e áudio"],
["Qué querés guardar","What to save","O que salvar"],
["Elegir capítulos","Select chapters","Escolher capítulos"],
["Todo el libro","Entire book","Livro completo"],
["Leer sin conexión","Read offline","Ler offline"],
["Guardar para leer sin conexión","Save for offline reading","Salvar para ler offline"],
["Guardar o continuar selección","Save or resume selection","Salvar ou continuar seleção"],
["Abrir en el lector","Open in reader","Abrir no leitor"],
["Administrar audio guardado","Manage saved audio","Gerenciar áudio salvo"],
["Quitar audio del libro","Remove book audio","Remover áudio do livro"],
["Exportar un archivo de audio","Export an audio file","Exportar um arquivo de áudio"],
["Exportar selección","Export selection","Exportar seleção"],
["La misma selección, en un solo archivo a velocidad normal y con los narradores asignados.","One file using your selection and narrators at normal speed.","Um arquivo com a seleção e os narradores na velocidade normal."],
["Guarda el lector y la narración en este navegador. Abrí el libro como siempre para seguir el texto, tomar notas y usar los modos de enfoque. Conservá la voz y los ajustes de lectura.","Saves the reader and narration in this browser. Open the book as usual to follow along, take notes and use focus modes. Keep the same voice and reading settings.","Salva o leitor e a narração neste navegador. Abra o livro normalmente para acompanhar o texto, fazer anotações e usar os modos de foco. Mantenha a voz e os ajustes de leitura."],
["Mantené abierto este panel durante la preparación.","Keep this panel open during preparation.","Mantenha este painel aberto durante a preparação."],
["Revisar PDF","Review PDF","Revisar PDF"],
["Revisar texto y columnas","Review text and columns","Revisar texto e colunas"],
["Crear copia revisada","Create reviewed copy","Criar cópia revisada"],
["Se creará una copia de lectura. El original mantiene su progreso, sus notas y sus descargas.","This creates a reading copy. The original keeps its progress, notes and downloads.","Vamos criar uma cópia para leitura. O original mantém o progresso, as notas e os downloads."],
["Crear QR de biblioteca","Create library QR","Criar QR da biblioteca"],
["Pasá el progreso de todos tus libros. Si falta un libro, agregá el mismo archivo después para recuperar la posición. Para trasladar archivos, voces y notas usá la copia completa.","Transfer reading progress for all books. Add missing files later to restore positions. Use a full backup for files, voices and notes.","Transfira o progresso de todos os livros. Adicione os mesmos arquivos depois para recuperar as posições. Use a cópia completa para arquivos, vozes e notas."],
["Sin contraseña. Quien tenga la imagen puede leer los identificadores y posiciones. No incluye títulos ni texto. Solo se aplican avances con fecha más reciente.","No password. Anyone with the image can read identifiers and positions. No titles or text. Only newer positions are applied.","Sem senha. Quem tiver a imagem pode ler os identificadores e as posições. Não há títulos nem texto. Só são aplicadas posições mais recentes."],
["Usá las ondas para elegir narradores, el birrete para estudiar y la flecha para guardar capítulos sin conexión o exportar audio.","Use the waveform for narrators, the graduation cap to study and the arrow to save chapters offline or export audio.","Use as ondas para escolher narradores, o capelo para estudar e a seta para salvar capítulos offline ou exportar áudio."],
["Unir capítulo desde acá","Join chapter from here","Unir capítulo a partir daqui"],["Preparando pista…","Preparing track…","Preparando faixa…"],
["Clonar voz","Clone voice","Clonar voz"],
["↓ Audio","↓ Audio","↓ Áudio"],
["Audio del libro","Book audio","Áudio do livro"],
["Audiolibro sin conexión","Offline audiobook","Audiolivro offline"],
["Exportar audio","Export audio","Exportar áudio"],
["Preparar libro","Prepare book","Preparar livro"],
["Continuar o actualizar","Resume or update","Continuar ou atualizar"],
["Quitar audio","Remove audio","Remover áudio"],
["Sin descargar","Not downloaded","Não baixado"],
["Queda en este navegador. Usá la misma voz, velocidad y pronunciación para escucharlo sin generar audio. Si cerrás, podés continuar después.","Saved in this browser. Use the same voice, speed and pronunciation for playback without synthesis. You can resume later.","Fica neste navegador. Use a mesma voz, velocidade e pronúncia para ouvir sem gerar áudio. Você pode continuar depois."],
["Otra vez","Again","De novo"],
["Difícil","Hard","Difícil"],
["Bien","Good","Bom"],
["Fácil","Easy","Fácil"],
["Próximo repaso","Next review","Próxima revisão"],
["Repasar pendientes","Review due cards","Revisar pendentes"],
["Pendientes","Due","Pendentes"],
["Repasos","Reviews","Revisões"],
["Bien o fácil","Good or easy","Bom ou fácil"],
["Escuchar este lado","Listen to this side","Ouvir este lado"],
["Pregunta de estudio","Study question","Pergunta de estudo"],
["Editar pregunta","Edit question","Editar pergunta"],
["Pregunta con IA local","Ask local AI","Pergunta com IA local"],
["Generando pregunta…","Generating question…","Gerando pergunta…"],
["Revisar texto del PDF","Review PDF text","Revisar texto do PDF"],
["El original se conserva. Revisá las omisiones sugeridas antes de importar. Las páginas editadas mantienen tus cambios hasta restablecerlas.","The original is preserved. Check suggested omissions before importing. Your edits stay until you reset the page.","O original é preservado. Confira as omissões antes de importar. Suas alterações permanecem até restaurar a página."],
["Ordenar columnas","Order columns","Ordenar colunas"],
["Omitir márgenes repetidos","Skip repeated margins","Omitir margens repetidas"],
["Omitir numeración","Skip page numbers","Omitir numeração"],
["Omitir citas numéricas y enlaces largos","Skip numbered citations and long links","Omitir citações numéricas e links longos"],
["Omitir bibliografía","Skip bibliography","Omitir bibliografia"],
["Omitir posibles tablas","Skip possible tables","Omitir possíveis tabelas"],
["Omitir posibles fórmulas","Skip possible formulas","Omitir possíveis fórmulas"],
["Omitir posibles notas al pie","Skip possible footnotes","Omitir possíveis notas de rodapé"],
["Restablecer página","Reset page","Restaurar página"],
["Importar texto revisado","Import reviewed text","Importar texto revisado"],
["Sincronizar progreso por QR","Sync progress by QR","Sincronizar progresso por QR"],
["Sincronizar por QR","Sync by QR","Sincronizar por QR"],
["Crear QR cifrado","Create encrypted QR","Criar QR criptografado"],
["Leer foto o imagen QR","Read QR photo or image","Ler foto ou imagem QR"],
["Guardar QR","Save QR","Salvar QR"],
["Pasá una posición de lectura entre dos bibliotecas con el mismo libro. El código no contiene texto, notas ni audio. Usá la misma contraseña en ambos equipos.","Transfer a reading position between libraries with the same book. No text, notes or audio are included. Use the same password on both devices.","Transfira a posição entre bibliotecas com o mesmo livro. O código não contém texto, notas ou áudio. Use a mesma senha nos dois dispositivos."],
["LECTOR PERSONAL","PERSONAL READER","LEITOR PESSOAL"],
    ["+ Agregar archivo","+ Add file","+ Adicionar arquivo"],
    ["Arrastrá un PDF, EPUB, Word, TXT o foto","Drop a PDF, EPUB, Word file, TXT or photo here","Arraste um PDF, EPUB, Word, TXT ou foto"],
    ["↓ Voces sin conexión","↓ Offline voices","↓ Vozes offline"],
    ["Voces sin conexión","Offline voices","Vozes offline"],
    ["Copias de seguridad","Backups","Cópias de segurança"],
    ["Escucha","Listen","Ouvir"],
    ["Lectura","Read","Ler"],
    ["Tarjetas","Flashcards","Cartões"],
    ["Voces y narradores","Voices and narrators","Vozes e narradores"],
    ["↓ Audio WAV","↓ WAV audio","↓ Áudio WAV"],
    ["Ayuda","Help","Ajuda"],
    ["Descargar audio WAV","Download WAV audio","Baixar áudio WAV"],
    ["Guardar capítulo","Save chapter","Salvar capítulo"],
    ["Guardar libro","Save book","Salvar livro"],
    ["Notas y tarjetas","Notes and flashcards","Notas e cartões"],
    ["Descargar notas .md","Download notes .md","Baixar notas .md"],
    ["Abrir en Obsidian","Open in Obsidian","Abrir no Obsidian"],
    ["Repasar tarjetas","Review flashcards","Revisar cartões"],
    ["Descargar Anki .tsv","Download Anki .tsv","Baixar Anki .tsv"],
    ["Enviar a Anki","Send to Anki","Enviar para o Anki"],
    ["Ver respuesta","Show answer","Ver resposta"],
    ["Siguiente tarjeta","Next card","Próximo cartão"],
    ["Subrayá una frase para crear una tarjeta. Agregale una nota como respuesta.","Highlight a sentence to make a flashcard. Add a note as your answer.","Destaque uma frase para criar um cartão. Adicione uma nota como resposta."],
    ["El subrayado va adelante y tu nota, atrás.","Your highlight goes on the front and your note on the back.","O destaque fica na frente e sua nota no verso."],
    ["En Voces y narradores podés elegir quién lee. En Notas encontrás las tarjetas, Anki y Obsidian. Para guardar el audio, elegí ↓ Audio.","Choose a voice in Voices and narrators. Find flashcards, Anki and Obsidian in Notes. Choose ↓ Audio to save the recording.","Escolha a voz em Vozes e narradores. Encontre cartões, Anki e Obsidian em Notas. Para salvar o áudio, escolha ↓ Áudio."],
    ["Descargá el lector y las voces que quieras usar. Los libros ya están en este navegador.","Download the reader and the voices you want. Books are already stored in this browser.","Baixe o leitor e as vozes que quiser. Os livros já estão neste navegador."],
    ["Descargar","Download","Baixar"],
    ["Listo","Ready","Pronto"],
    ["Quitar","Remove","Remover"],
    ["Narradores por personaje","Character voices","Vozes por personagem"],
    ["Para leer «Ana: Hola» con otra voz, elegila y escribí Ana. Dejá el nombre vacío para las frases que comienzan con raya o comillas.","To read “Ana: Hi” in a different voice, select it and type Ana. Leave the name blank for dialogue starting with a dash or quotation mark.","Para ler “Ana: Olá” com outra voz, escolha a voz e digite Ana. Deixe o nome vazio para falas que começam com travessão ou aspas."],
    ["Voz para diálogos con raya o comillas","Dialogue voice","Voz para diálogos"],
    ["Nombre del personaje al inicio del parlamento","Character name at the start of the line","Nome do personagem no início da fala"],
    ["Asignar voz de diálogo","Assign voice","Atribuir voz"],
    ["Quitar reparto","Clear cast","Limpar elenco"],
    ["Elegí una voz","Choose a voice","Escolha uma voz"],
    ["Controles grandes","Large controls","Controles grandes"],
    ["Esperando acceso al micrófono…","Waiting for microphone access…","Aguardando acesso ao microfone…"],
    ["Permití el micrófono para Aedovox en Ajustes del Sistema → Privacidad y seguridad → Micrófono. Después volvé a abrir la aplicación.","Allow Aedovox in System Settings → Privacy & Security → Microphone. Then reopen the app.","Permita o acesso do Aedovox em Ajustes do Sistema → Privacidade e Segurança → Microfone. Depois reabra o aplicativo."],
    ["Revisá el permiso del micrófono para Aedovox en los ajustes del sistema.","Check microphone access for Aedovox in your system settings.","Confira o acesso do Aedovox ao microfone nos ajustes do sistema."],
    ["No se encontró un micrófono. Conectá uno y volvé a intentar.","No microphone found. Connect one and try again.","Nenhum microfone encontrado. Conecte um e tente novamente."],
    ["No se pudo iniciar la grabación. Revisá el dispositivo de entrada y volvé a intentar.","Could not start recording. Check your input device and try again.","Não foi possível iniciar a gravação. Confira o dispositivo de entrada e tente novamente."],
    ["No se recibió audio del micrófono.","No audio was received from the microphone.","Não recebemos áudio do microfone."],
    ["Enfoque","Focus","Foco"],
    ["Concentración","Focus","Foco"],
    ["La exportación usa la voz neuronal elegida a velocidad normal. Para libros largos, guardá una parte por vez.","Audio uses the selected neural voice at normal speed. For long books, save one section at a time.","O áudio usa a voz neural escolhida na velocidade normal. Para livros longos, salve uma parte por vez."],
    ["El archivo incluye los narradores asignados. Mantené esta ventana abierta mientras se genera el audio.","Includes assigned voices. Keep this window open while audio is generated.","Inclui as vozes atribuídas. Mantenha esta janela aberta durante a geração do áudio."],
    ["Cifrar con contraseña (solo versión 2). Las copias incluyen las muestras de voz.","Encrypt with a password (version 2 only). Backups include voice samples.","Criptografar com senha (somente versão 2). As cópias incluem amostras de voz."],
    ["Motor de Kokoro","Kokoro engine","Motor do Kokoro"],
    ["Comparar voces y recomendar · hasta 260 MB","Compare and recommend voices · up to 260 MB","Comparar e recomendar vozes · até 260 MB"],
    ["Exportar diccionario","Export dictionary","Exportar dicionário"],
    ["Importar JSON","Import JSON","Importar JSON"],
    ["Versión local de prueba sin estadísticas externas.","Local test version without external analytics.","Versão de teste local sem estatísticas externas."]];
  if(dict)for(const [es,en,pt] of extra)dict[es]=lang==='pt'?pt:en;
  function t(s) {
    if (!dict || typeof s !== 'string') return s;
    const core = s.trim();
    if (!core) return s;
    let out = dict[core];
    if (out == null) {
      for (const [re, rep] of patterns) {
        const m = core.match(re);
        if (!m) continue;
        out = typeof rep === 'function' ? rep(...m, t) : core.replace(re, rep);
        break;
      }
    }
    if (out == null || out === core) return s;
    const lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0];
    return lead + out + trail;
  }

  window.VOZ_I18N = { lang, t, locale: { es: 'es-AR', en: 'en-US', pt: 'pt-BR' }[lang], set(l) { localStorage.setItem('va-ui', l); location.reload(); } };

  // Los avisos del navegador (confirmar, preguntar) también.
  const { confirm, alert, prompt } = window;
  window.confirm = (m) => confirm.call(window, t(m));
  window.alert = (m) => alert.call(window, t(m));
  window.prompt = (m, d) => prompt.call(window, t(m), d);

  if (!dict) return;

  // Lo que es tuyo (el texto de los libros, títulos, notas, nombres de estanterías) no se traduce.
  const KEEP = '#page-preview, #player-tip, #av-chapters, #pdf-area, #av-title, #av-audio-voice, #av-cast, #notes-flash blockquote, #flash-answer, #anki-options option, .foot-lang, #text, #m-text, .m-title, .page-text, .card-title, .reader-title, .np-title, .info h2, .shelf-name, .shelf-title, .note-note, .note-go, .pron-from, .pron-to, #search-list, #book-dlg-title, .tdah-caption, .cover, script, style, textarea';
  const ATTRS = ['title', 'aria-label', 'placeholder', 'label'];
  const keep = (el) => el && el.closest?.(KEEP);

  function translateTree(root) {
    if (root.nodeType === 3) { translateText(root); return; }
    if (root.nodeType !== 1 || keep(root)) return;
    translateAttrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (nd) => (nd.nodeType === 1 && nd.matches(KEEP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let nd = w.nextNode(); nd; nd = w.nextNode()) {
      if (nd.nodeType === 3) translateText(nd); else translateAttrs(nd);
    }
  }
  function translateText(nd) {
    if (keep(nd.parentElement)) return;
    const v = t(nd.nodeValue);
    if (v !== nd.nodeValue) nd.nodeValue = v;
  }
  function translateAttrs(el) {
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (v) { const tv = t(v); if (tv !== v) el.setAttribute(a, tv); }
    }
  }

  const start = () => {
    translateTree(document.body);
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'childList') m.addedNodes.forEach(translateTree);
        else if (m.type === 'characterData') translateText(m.target);
        else if (m.type === 'attributes' && !keep(m.target)) translateAttrs(m.target);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
