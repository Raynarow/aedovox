# Componentes de terceros / Third-party components

Cada uno conserva su propia licencia. / Each keeps its own license.

| Componente | Para qué | Licencia | Fuente |
|---|---|---|---|
| Kokoro-82M (modelo `modelo/` y voces `voces/`) | Voces neuronales | Apache-2.0 | https://huggingface.co/hexgrad/Kokoro-82M |
| kokoro-onnx (exportación ONNX int8) | Modelo para el navegador | MIT | https://github.com/thewh1teagle/kokoro-onnx |
| Pocket TTS (Kyutai) — modelo `modelo/pocket/` | Voces naturales y clonación | CC-BY-4.0 | https://huggingface.co/kyutai/pocket-tts |
| pocket-tts-onnx (exportación ONNX int8, xennonf4) | Modelo para el navegador | CC-BY-4.0 | https://huggingface.co/xennonf4/pocket-tts-onnx |
| pocket-tts-onnx (KevinAHM) — molde onnx de `modelo/pocket/es-2026-10/` | Modelo para el navegador | CC-BY-4.0 | https://huggingface.co/KevinAHM/pocket-tts-onnx |
| Pocket TTS en español de octubre de 2026 (Kyutai) — `modelo/pocket/es-2026-10/`, convertido y comprimido por nosotros (ver `_pruebas/actualizar-pocket.py`) | Modelo en español | CC-BY-4.0 | https://huggingface.co/kyutai/pocket-tts-without-voice-cloning |
| pocket-tts-web (KevinAHM) — base de `voz/pocket.js` | Motor en el navegador | Apache-2.0 | https://huggingface.co/spaces/KevinAHM/pocket-tts-web |
| sentencepiece.js (`voz/sentencepiece.js`) | Tokenizador de Pocket | Apache-2.0 | https://github.com/google/sentencepiece |
| Voces Pocket: Alba (Alba MacKenna) | Voz incluida | CC-BY-4.0 | https://huggingface.co/kyutai/tts-voices |
| Voces Pocket: Fantine, Eponine, Azelma (corpus VCTK, CSTR, Universidad de Edimburgo) | Voces incluidas | CC-BY-4.0 | https://datashare.ed.ac.uk/handle/10283/3443 |
| Voces Pocket: Marius, Javert (Unmute Voice Donation Project) | Voces incluidas | CC0 | https://huggingface.co/kyutai/tts-voices |
| ONNX Runtime Web (`vendor/ort/`) | Ejecutar el modelo | MIT | https://github.com/microsoft/onnxruntime |
| phonemizer.js (`vendor/phonemizer.js`) | Fonemas en inglés | Apache-2.0 (incluye eSpeak NG, GPL-3.0) | https://github.com/xenova/phonemizer |
| PDF.js (`vendor/pdf*.mjs`) | Leer PDF | Apache-2.0 | https://github.com/mozilla/pdf.js |
| Tesseract.js y tesseract.js-core (`vendor/ocr/`) | Reconocer el texto de PDF escaneados, solo cuando hace falta | Apache-2.0 | https://github.com/naptha/tesseract.js |
| Datos de idioma de Tesseract, español e inglés (`vendor/ocr/lang/`) | Idiomas del reconocedor | Apache-2.0 | https://github.com/tesseract-ocr/tessdata |

## Clásicos incluidos (`clasicos/`) / Included classics

Obras completas de dominio público: autores y traductores murieron hace más de 80 años. Se quitaron portadas, notas de editor, numeración de versos y marcas de cada fuente. / Complete public-domain works; authors and translators died more than 80 years ago.

| Libro | Traducción | De dónde sale el texto |
|---|---|---|
| La Odisea, Homero | Luis Segalá y Estalella (1873-1938) | Edición de 1910, digitalizada por Distributed Proofreaders |
| La Ilíada, Homero | Luis Segalá y Estalella (1873-1938) | Edición de Montaner y Simón, 1908, en https://es.wikisource.org |
| Don Quijote de la Mancha, Cervantes | — | Texto de 1605 y 1615 |
| Martín Fierro, José Hernández (1834-1886) | — | Ediciones de 1872 y 1879 (las dos partes, con la carta y el prólogo del autor), digitalizadas por la Biblioteca Digital Argentina |
| La Divina Comedia, Dante Alighieri | Manuel Aranda y Sanjuán (1845-1900), en prosa | Edición de la Universidad Nacional de México, 1921 |
| Hamlet, Shakespeare | Leandro Fernández de Moratín (1760-1828) | Edición de la Casa Editorial Maucci |
| Alice’s Adventures in Wonderland, Lewis Carroll · Moby Dick, Herman Melville | — | https://standardebooks.org (CC0) |
| Meditations, Marcus Aurelius | George Long (1800-1879) | https://standardebooks.org (CC0) |
| The Odyssey · The Iliad, Homer | Samuel Butler (1835-1902) | Ediciones de 1900 y 1898 |
| The Divine Comedy, Dante Alighieri | Henry Wadsworth Longfellow (1807-1882) | https://standardebooks.org (CC0) |
| Don Quixote, Cervantes | John Ormsby (1829-1895) | Edición de 1885 |
| Dom Casmurro · Memórias Póstumas de Brás Cubas, Machado de Assis | — | Ediciones de 1899 y 1881, con la ortografía actualizada para que la voz las lea bien |

En las traducciones de Segalá y Moratín solo se actualizaron tildes en desuso (á, ó, fué, dió). Cómo se arman: `_pruebas/clasicos/`.

Las voces de Pocket con licencia no comercial (Cosette, Jean) no se incluyen a propósito. / Pocket voices under non-commercial licenses (Cosette, Jean) are deliberately left out.

Clonar una voz exige el permiso explícito de esa persona (términos de uso de Kyutai). / Cloning a voice requires that person's explicit permission (Kyutai's terms of use).
