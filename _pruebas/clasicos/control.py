# control final de cada EPUB: capítulos, restos ajenos, párrafos cortados y comparación con el original
import zipfile,re,html,glob,os
from collections import Counter
tx=lambda h:re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',h))).strip()
tot=0
for f in sorted(glob.glob('../libros/out/*.epub')):
    z=zipfile.ZipFile(f);assert z.testzip() is None;tot+=os.path.getsize(f);C=[z.read(f'c{i}.xhtml').decode() for i in range(sum(n.startswith('c') for n in z.namelist()))]
    import xml.dom.minidom as X;[X.parseString(z.read(n)) for n in z.namelist() if n.endswith(('html','opf','xml'))]
    T=' '.join(tx(re.sub(r'<head>.*?</head>','',c)) for c in C);n=[len(tx(c).split()) for c in C]
    mal=[k for k in('Gutenberg','gutenberg','Standard Ebooks','Transcrib','transcrip','http','Wikisource','jpg','Full Size','[p.','↩','\u2060','�') if k in T]
    P=[html.unescape(re.sub(r'<[^>]+>',' ',p)).strip() for c in C for p in re.findall(r'<p>(.*?)</p>',c,re.S)]
    cort=[p[-40:] for p in P if len(p)>90 and re.search(r'[a-záéíóúñãç]$',p)]
    print(f"{os.path.basename(f):22s} partes {len(C):3d} | más corta {min(n)} pal | restos {mal} | cortados {len(cort)} {cort[:3]}")
print('total',round(tot/1e6,2),'MB')
