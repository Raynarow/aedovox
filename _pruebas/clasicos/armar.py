import os,sys
LAB=os.environ.get('LAB',os.path.dirname(os.path.abspath(sys.argv[0]))+'/')
sys.path.insert(0,LAB)
from clasicos import *
M=[];OUT=lambda *a:M.append(escribe(*a))
# ---------- inglés: Standard Ebooks (CC0) ----------
def se(d,n):
    t=open(f'se/{d}/src/epub/text/{n}.xhtml').read();P.verso=False
    t=re.sub(r'</span>\s*<br/>\s*<span[^>]*>','<br/>',t);t=re.sub(r'<br/>\s*<span','<br/><span',t);return t
def cap(d,n,pre,k):
    h=se(d,n);hd=re.search(r'<(hgroup|h2)\b.*?</\1>',h,re.S);x=[una(re.sub(r'<[^>]+>',' ',q)) for q in re.findall(r'<(?:h2|p)\b.*?</(?:h2|p)>',hd[0],re.S)];x=[html.unescape(q).replace('\u2060','') for q in x]
    t=f'{pre} {k}'+(f'. {x[1]}' if len(x)>1 else '');return [t,[b for b in bloques(h.replace(hd[0],''))]]
C=[['All in the Golden Afternoon',[b for b in bloques(se('alice','epigraph')) if 'Golden Afternoon' not in b[1]]]]+[cap('alice',f'chapter-{k}','Chapter',k) for k in range(1,13)]
OUT('alice-en','en','Alice’s Adventures in Wonderland','Lewis Carroll','','standardebooks.org (CC0)',C)
C=[cap('meditations',f'book-{k}','Book',k) for k in range(1,13)];OUT('meditations-en','en','Meditations','Marcus Aurelius','George Long','standardebooks.org (CC0)',C)
N={i:una(html.unescape(re.sub(r'<[^>]+>','',re.sub(r'<a [^>]*backlink.*?</a>','',b)))).replace('\u2060','') for i,b in re.findall(r'<li id="note-(\d+)"[^>]*>(.*?)</li>',open('se/moby/src/epub/text/endnotes.xhtml').read(),re.S)}
usadas=set()
def moby(h): # las notas son del propio Melville: van después de su párrafo
    def f(m):
        ns=re.findall(r'#note-(\d+)"[^>]*epub:type="noteref"|#note-(\d+)"',m[0]);ns=[a or b for a,b in ns];usadas.update(ns);return m[0]+''.join(f'<p>[Author’s note: {html.escape(N[k])}]</p>' for k in ns)
    return re.sub(r'<p\b[^>]*>(?:(?!</p>).)*?href="endnotes(?:(?!</p>).)*</p>',f,h,flags=re.S)
se0=se
def se(d,n): return moby(se0(d,n)) if d=='moby' else se0(d,n)
C=[['Etymology',bloques(re.sub(r'<h2.*?</h2>','',se('moby','etymology'),count=1,flags=re.S))],['Extracts',bloques(re.sub(r'<h2.*?</h2>','',se('moby','extracts'),count=1,flags=re.S))]]+[cap('moby',f'chapter-{k}','Chapter',k) for k in range(1,136)]+[['Epilogue',bloques(re.sub(r'<h2.*?</h2>','',se('moby','epilogue'),count=1,flags=re.S))]]
C[0][1].insert(0,('p','In token of my admiration for his genius, this book is inscribed to Nathaniel Hawthorne.'))
OUT('moby-dick-en','en','Moby Dick','Herman Melville','','standardebooks.org (CC0)',C);print('   notas de Melville:',len(usadas),'de',len(N))
# ---------- Homero en inglés (Samuel Butler) ----------
for f,t in(('odyssey','The Odyssey'),('iliad','The Iliad')):
    B=epub(f+'-en');k=0
    def es(b,i):
        global k
        m=re.match(r'BOOK ([IVXL]+)\.?$',una(b[1]))
        if m and b[0]=='h2': k+=1;assert rom(m[1])==k,(m[1],k);return f'Book {k}'
        return 'FIN' if b[0]=='h2' and k==24 else None
    C=[c for c in partir(B,es) if c[0]!='FIN'];assert len(C)==24
    for c in C: # el resumen en mayúsculas de cada libro pasa a frase
        if c[1][0][1].isupper(): c[1][0]=('p',una(c[1][0][1]))
        c[1]=[(g,re.sub(r'\[\d+\]','',x)) for g,x in c[1]]
    OUT(f+'-en','en',t,'Homer','Samuel Butler','Samuel Butler, 1898–1900',C)
# ---------- Don Quixote (John Ormsby) ----------
B=epub('quixote-en');B=[b for b in B if not re.search(r'\.jpg \(|^Full Size$',b[1])];propios(b[1] for b in B);a=next(i for i,b in enumerate(B) if b[0][0]=='h' and 'AUTHOR’S PREFACE' in b[1]);v=0
def es(b,i):
    global v
    x=una(b[1]);m=re.match(r'CHAPTER ([IVXL]+)\.?\s*(.*)',x)
    if b[0][0]!='h': return None
    if 'AUTHOR’S PREFACE' in x: v+=1;return f'Part {v}. The Author’s Preface'
    if x.startswith('SOME COMMENDATORY'): return 'Some commendatory verses'
    if x.startswith('DEDICATION OF PART I'): return 'Dedication of Part 1'
    if x.startswith('DEDICATION OF VOLUME II'): return 'Dedication of Part 2'
    if m: return f'Part {max(v,1)}, chapter {rom(m[1])}. {frase(m[2])}'
    return None
C=partir(B[a:],es);C=[c for c in C if c[1]]
OUT('don-quixote-en','en','Don Quixote','Miguel de Cervantes','John Ormsby','John Ormsby, 1885',C);print('   capítulos:',sum('chapter' in c[0] for c in C))
# ---------- Odisea e Ilíada (Luis Segalá) ----------
B=epub('odisea-es');k=0
def es(b,i):
    global k
    x=una(b[1])
    if b[0]=='h2':
        if x.startswith('CANTO '): k+=1;return f'Canto {k}'
        return 'FIN'
C=[c for c in partir(B,es) if c[0]!='FIN'];assert len(C)==24
def homero(C):
    propios(x for c in C for g,x in c[1])
    for c in C:
        c[1]=[(g,re.sub(r' {2,}',' ',moderno(x))) for g,x in c[1]]
        x=c[1][0][1]
        if x.isupper(): c[0]+='. '+moderno(una(frase(re.sub(r'\.—\s*','. ',una(x))))).rstrip('.');c[1]=c[1][1:]
    return C
OUT('odisea-es','es','La Odisea','Homero','Luis Segalá y Estalella','Montaner y Simón, 1910',homero(C))
VER=[];exec(open(LAB+'iliada2.py').read());OUT('iliada-es','es','La Ilíada','Homero','Luis Segalá y Estalella','Montaner y Simón, 1908 (Wikisource)',homero(C))

# ---------- Don Quijote ----------
B=[(g,x.replace('asaduras.along','asaduras.').replace('asaduras. along','asaduras.')) for g,x in epub('quijote-es')]
for i in range(len(B)-1,0,-1):
    if B[i][1].startswith('ver sus libros;') and B[i-1][1].endswith('fue ir a'): B[i-1]=(B[i-1][0],B[i-1][1]+' '+B[i][1]);del B[i]
propios(b[1] for b in B);p=0
def es(b,i):
    global p
    x=una(b[1])
    if b[0] not in('h2','h3','h1'): return None
    if x=='TASA': p+=1
    m=re.match(r'Capítulo ([Pp]rimero|[IVXL]+)\.?\s*(.*)',x)
    if m: return f'Parte {p}, capítulo {1 if m[1].lower()=="primero" else rom(m[1])}. {m[2]}'.rstrip('. ')
    if x.startswith('Segunda parte del ingenioso') or x.startswith('El ingenioso hidalgo') or x.startswith('por Miguel'): return 'FUERA'
    return f'Parte {p}. {frase(x)}'.rstrip(',.')
C=[c for c in partir(B,es) if c[0]!='FUERA' and c[1]]
leg=[c for c in C if re.search(r'Tasa|erratas|El rey|Aprobaciones',c[0],re.I)];C=[c for c in C if c not in leg] # trámites de imprenta de 1605 y 1615: al final
for c in leg: c[0]='Documentos de la edición original. '+c[0]
print('   Quijote:',sum('capítulo' in c[0] for c in C),'capítulos |',[c[0][:44] for c in C if 'capítulo' not in c[0]],[c[0][36:] for c in leg])
OUT('don-quijote-es','es','Don Quijote de la Mancha','Miguel de Cervantes','','Ediciones de 1605 y 1615',C+leg)
# ---------- Hamlet (Moratín) ----------
B=epub('hamlet-es');a=next(i for i,b in enumerate(B) if una(b[1])=='PERSONAJES' and b[0][0]=='h');C=[]
for g,x in B[a:]:
    y=una(x)
    if re.match(r'FIN\b',y) or re.match(r'(?i)obras (de|publicadas)|colecci[oó]n de',y): break
    if g[0]=='h':
        y=moderno(y.replace('barra decorativa ',''));m=re.match(r'ACTO (PRIMERO|[IV]+)$',y)
        if m: C.append([f"Acto {1 if m[1]=='PRIMERO' else rom(m[1])}",[]])
        elif y=='PERSONAJES': C.append(['Personajes',[]])
        else:
            l=[moderno(una(q)) for q in x.split('\n') if q.strip()];m=re.match(r'ESCENA (PRIMERA|[IVXL]+)',l[0]);C[-1][1].append(('h3',f"Escena {sum(b[0]=='h3' for b in C[-1][1])+1}. "+'. '.join(q.title() if q==q.upper() and len(q)>3 else q for q in l[1:])))
    elif C: C[-1][1].append(('p',moderno(x)))
print('   Hamlet:',[(c[0],sum(b[0]=='h3' for b in c[1]),c[1][-1][1][-60:]) for c in C])
OUT('hamlet-es','es','Hamlet','William Shakespeare','Leandro Fernández de Moratín','Casa Editorial Maucci',C)

# ---------- Machado de Assis ----------
PT=json.load(open(LAB+'pt_mod.json')) if os.path.exists(LAB+'pt_mod.json') else {}
def pt(t): return re.sub(r"[^\W\d_]+(?:-[^\W\d_]+)*",lambda m:PT.get(m[0],m[0]),t)
nums=[]
for f,tit,ano in(('casmurro','Dom Casmurro','1899'),('cubas','Memórias Póstumas de Brás Cubas','1881')):
    B=epub(f+'-pt');C=[];k=0;esp=False
    for g,x in B:
        y=una(x);m=re.match(r'(?:CAP[IÍ]T?ULO )?([IVXLC]+)$',y)
        if y in('FIM','INDICE','ÍNDICE') and C and k>100: break
        if g=='h5' and m and rom(m[1])<=k+3 and not y=='OBRAS': k+=1;C.append([f'Capítulo {k}',[]]);esp=True;nums.append((k,rom(m[1])));continue
        if g[0]=='h' and y=='AO LEITOR': C.append(['Ao leitor',[]]);continue
        if g=='h4' and esp: C[-1][0]+='. '+pt(y).rstrip('.');esp=False;continue
        if C: C[-1][1].append(('p',pt(x)))
    TXT_PT=globals().setdefault('TXT_PT',[]);TXT_PT+=[x for g,x in B]
    print('   ',f,len(C),'cap; desajustes de número:',[(a,b) for a,b in nums if a!=b][:5],'vacíos:',[c[0] for c in C if not c[1]]);nums.clear()
    OUT(f+'-pt','pt',tit,'Machado de Assis','',ano,C)
json.dump(M,open('out/indice.json','w'),ensure_ascii=False,indent=1)
json.dump(TXT_PT,open(LAB+'pt_txt.json','w'),ensure_ascii=False)
json.dump(sorted({w for t in TXT_PT for w in re.findall(r"[^\W\d_]+(?:-[^\W\d_]+)*",t)}),open(LAB+'pt_pal.json','w'),ensure_ascii=False)
