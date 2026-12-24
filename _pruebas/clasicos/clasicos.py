# -*- coding: utf-8 -*-
"""Arma EPUB livianos y limpios de obras de dominio público: capítulo por archivo, sin aparato editorial."""
import zipfile,re,html,glob,sys,os,json
from html.parser import HTMLParser
os.chdir(os.environ.get('LIBROS','libros'));os.makedirs('out',exist_ok=True)
VOID={'br','img','hr','link','meta','input','wbr','col'}
SKIPC={'num','x-ebookmaker-pageno','pagenum','pageno','figcenter','fig','caption','footnote','fnanchor','figure','noprint','ws-noexport','references','reference','pg-boilerplate','ws-illustrator','toc','mw-references-wrap'}
class P(HTMLParser):
    """→ bloques [(etiqueta, texto con \\n en los cortes de verso)]"""
    def __init__(s): super().__init__(convert_charrefs=True);s.o=[];s.b='';s.tag='p';s.skip=0;s.st=[]
    def corta(s,t='p'):
        x='\n'.join(re.sub(r'[ \t\r\f\v\u00a0\u2009\u200a]+',' ',l).strip() for l in s.b.split('\n')).strip('\n ');x=re.sub(r'\n+','\n',x)
        if x: s.o.append((s.tag,x))
        s.b='';s.tag=t
    def handle_starttag(s,t,a):
        a=dict(a);c=set((a.get('class')or'').split())
        if t in VOID:
            if t=='br' and not s.skip: s.b+='\n'
            return
        sk=bool(c&SKIPC) or t in('style','script','head','sup','figure','figcaption','img') or a.get('epub:type') in('noteref','backlink') or a.get('id') in('pg-header','pg-footer','pg-start-separator','pg-end-separator') or 'vertical-align:super' in (a.get('style')or'') or 'display:none' in (a.get('style')or'').replace(' ','')
        if sk or s.skip: s.skip+=1
        s.st.append((t,sk or s.skip>0))
        if s.skip: return
        if t in('p','h1','h2','h3','h4','h5','h6','li','div','blockquote','section','tr','hgroup','header','table','ul','ol'): s.corta(t if t[0]=='h' and t[1:].isdigit() else 'p')
        if t=='span' and c&{'i1','i2','i3','i4'} or (t=='span' and s.st[-2:-1] and s.st[-2][0]=='p' and s.verso): s.b+='\n'
        if t=='td': s.b+=' '
    verso=False
    def handle_endtag(s,t):
        if t in VOID: return
        while s.st:
            q,k=s.st.pop()
            if k and s.skip: s.skip-=1
            if q==t: break
        if not s.skip and t in('p','h1','h2','h3','h4','h5','h6','li','div','blockquote','section','tr','hgroup','header','table'): s.corta()
    def handle_startendtag(s,t,a):
        if t in VOID: s.handle_starttag(t,a)
    def handle_data(s,d):
        if not s.skip: s.b+=d.replace('\n',' ').replace('\u2060','').replace('\u200b','').replace('\ufeff','')
def bloques(h):
    p=P();p.feed(h);p.close();p.corta();return p.o
def epub(f):
    z=zipfile.ZipFile(f'orig/{f}.epub');opf=[x for x in z.namelist() if x.endswith('.opf')][0];o=z.read(opf).decode();it={}
    for m in re.findall(r'<item\b[^>]*>',o): it[re.search(r'\bid="([^"]+)"',m)[1]]=re.search(r'href="([^"]+)"',m)[1]
    h='\n'.join(z.read(opf.rsplit('/',1)[0]+'/'+it[i]).decode() for i in re.findall(r'<itemref[^>]*idref="([^"]+)"',o) if i in it and it[i].endswith('html'))
    B=bloques(h);a=next((i for i,b in enumerate(B) if '*** START OF THE' in b[1]),-1)+1;z_=next((i for i,b in enumerate(B) if '*** END OF THE' in b[1] or 'FULL PROJECT GUTENBERG' in b[1]),len(B));return B[a:z_]
R=dict(I=1,V=5,X=10,L=50,C=100,D=500,M=1000)
def rom(s):
    n=0
    for a,b in zip(s,s[1:]+' '): n+=-R[a] if R.get(b,0)>R[a] else R[a]
    return n
una=lambda t:re.sub(r'\s+',' ',t.replace('\n',' ')).strip()
PROP=set()
def propios(textos): # palabras que en el libro van casi siempre con mayúscula a mitad de frase: nombres propios
    from collections import Counter
    m,n=Counter(),Counter()
    for t in textos:
        for a,w in re.findall(r"([a-záéíóúñü,] )([^\W\d_]+)",t):
            (m if w[0].isupper() else n)[w.lower()]+=1
    PROP.clear();PROP.update(w for w,k in m.items() if k>n[w]*2 and len(w)>2)
def frase(t): # de MAYÚSCULAS a frase, sin perder los nombres propios
    t=una(t)
    if t!=t.upper(): return t
    t=re.sub(r"[^\W\d_]+",lambda w:w[0].lower() if w[0].lower() not in PROP else w[0].capitalize(),t)
    return re.sub(r"(^\W*|[.!?] )([^\W\d_])",lambda m:m[1]+m[2].upper(),t)
def moderno(t): # ortografía de 1900: á, é, ó, ú sueltas y fué, dió…
    for a,b in(('á','a'),('é','e'),('ó','o'),('ú','u'),('Á','A'),('É','E'),('Ó','O'),('Ú','U'),('fué','fue'),('Fué','Fue'),('fuí','fui'),('dió','dio'),('Dió','Dio'),('vió','vio'),('Vió','Vio'),('ví','vi'),('dí','di')): t=re.sub(rf'(?<!\w){a}(?!\w)',b,t)
    return t
def titular(t): # "Canto 1. Concilio… . Exhortación…" → "Canto 1: Concilio…; exhortación…" (con punto, la app lo parte en dos)
    t=re.sub(r'^((?:Part|Parte|Chapter|Canto|Capítulo|Book)\b[^.]*?)\. ',r'\1: ',t)
    return re.sub(r'(?<=[^\W\d_]{3})[.?!]+ (\w+)',lambda m:'; '+(m[1] if m[1].lower() in PROP else m[1][0].lower()+m[1][1:]),t) if t[:5] in('Canto',) else t
def limpia(x): # signos de imprenta que en voz alta estorban: corchetes, llaves del reparto, asteriscos
    x=x.replace('VOLTIMAN, |\nCORNELIO, }\nRICARDO, } cortesanos.\nGUILLERMO, }\nENRIQUE, |\nMARCELO, }\nBERNARDO, } soldados.\nFRANCISCO, }','VOLTIMAN, CORNELIO, RICARDO, GUILLERMO y ENRIQUE, cortesanos.\nMARCELO, BERNARDO y FRANCISCO, soldados.')
    return re.sub(r'[\[\]]','',x.replace('[signature]','').replace(' class="center"','').replace('***,','…,').replace('***','…'))
def escribe(slug,lang,title,author,trans,src,C):
    C=[(titular(limpia(t)),[(g,limpia(x)) for g,x in B if limpia(x).strip()]) for t,B in C]
    e=lambda s:html.escape(s,quote=False);n=len(C);f=f'out/{slug}.epub'
    pg=lambda T,b:f'<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="{lang}" lang="{lang}"><head><title>{e(T)}</title></head><body>{b}</body></html>'
    with zipfile.ZipFile(f,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        w=lambda n_,s,c=zipfile.ZIP_DEFLATED:z.writestr(zipfile.ZipInfo(n_,(2026,12,24,0,0,0)),s,c,9)
        w('mimetype','application/epub+zip',zipfile.ZIP_STORED)
        w('META-INF/container.xml','<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="b.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
        w('b.opf',f'<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="i"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="i">aedovox-{slug}</dc:identifier><dc:title>{e(title)}</dc:title><dc:creator>{e(author)}</dc:creator>'+(f'<dc:contributor>{e(trans)}</dc:contributor>' if trans else '')+f'<dc:language>{lang}</dc:language><dc:source>{e(src)}</dc:source><dc:rights>Dominio público / Public domain</dc:rights><meta property="dcterms:modified">2026-12-24T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>'+''.join(f'<item id="c{i}" href="c{i}.xhtml" media-type="application/xhtml+xml"/>' for i in range(n))+'</manifest><spine>'+''.join(f'<itemref idref="c{i}"/>' for i in range(n))+'</spine></package>')
        w('nav.xhtml',pg(title,'<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><ol>'+''.join(f'<li><a href="c{i}.xhtml">{e(t)}</a></li>' for i,(t,_) in enumerate(C))+'</ol></nav>'))
        for i,(t,B) in enumerate(C): w(f'c{i}.xhtml',pg(t,f'<h2>{e(t)}</h2>'+''.join((f'<h3>{e(una(x))}</h3>' if g=='h3' else '<p>'+e(x).replace('\n','<br/>')+'</p>') for g,x in B)))
    pal=sum(len(x.split()) for _,B in C for _,x in B);print(f'{slug:22s} {os.path.getsize(f)/1e6:.2f} MB | {len(C):3d} partes | {pal:7d} palabras | {C[0][0][:34]} … {C[-1][0][:40]}')
    return dict(id=slug,lang=lang,title=title,author=author,translator=trans,words=pal,chars=sum(len(x) for _,B in C for _,x in B),bytes=os.path.getsize(f))
def partir(B,es): # es(bloque)->título o None
    C=[]
    for i,b in enumerate(B):
        t=es(b,i)
        if t: C.append([t,[]])
        elif C: C[-1][1].append(('p',b[1]))
    return C
