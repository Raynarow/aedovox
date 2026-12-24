# Martín Fierro (español) y la Divina Comedia (español en prosa, inglés en verso). Se corre solo; suma a out/indice.json.
from clasicos import *
import zipfile
LAB_=os.path.dirname(os.path.abspath(sys.argv[0]))+'/' if os.path.isabs(sys.argv[0]) else os.environ['LAB']
from collections import Counter
M=[];OUT=lambda *a:M.append(escribe(*a))
def corridos(P): # la app muestra cada estrofa como un párrafo: la mayúscula de comienzo de verso sobra si la frase sigue
    m,n=Counter(),Counter()
    for t in P:
        for a,w in re.findall(r"([\w,;] )([^\W\d_]+)",t.replace('\n',' \x00')):
            if w[0].isupper(): m[w.lower()]+=1
            else: n[w.lower()]+=1
    def f(t):
        L=[l.strip() for l in t.split('\n') if l.strip()];o=L[0]
        for l in L[1:]:
            w=re.match(r"[^\W\d_]+",l)
            if w and l[0].isupper() and re.search(r"[^.!?…:—”\"’]$",o) and w[0] not in('I','O') and n[w[0].lower()]>m[w[0].lower()]: l=l[0].lower()+l[1:]
            o+=' '+l
        return o
    return [f(t) for t in P]
# ---------- Martín Fierro ----------
def estrofas(B):
    o=[]
    for g,x in B:
        x=x.strip()
        if re.fullmatch(r'[*\s]+|\d+',x): continue
        m=re.match(r'(MARTÍN FIERRO|EL MORENO) (?=\d+ )',una(x))
        if m: o.append(('h3','Martín Fierro' if 'F' in m[1] else 'El Moreno'));x=una(x)[m.end():]
        if g[0]=='h': o.append(('h3',{'MARTÍN FIERRO':'Martín Fierro','PICARDÍA':'Picardía','EL HIJO MAYOR DE MARTÍN FIERRO':'El hijo mayor de Martín Fierro','EL HIJO SEGUNDO DE MARTÍN FIERRO':'El hijo segundo de Martín Fierro','LA PENITENCIARIA':'La penitenciaría','A OTRO':'A otro'}[x]));continue
        for e in re.split(r'(?:^|\s)\d{1,4}\s+(?!años)(?=[^\d\s])',x):
            if e.strip(): o.append(('p',e.strip()))
    return o
MF=lambda t:t.replace('MALES QUE CONOCEN TODOS, PERO QUE NAIDES CONTÓ','males que conocen todos, pero que naides contó').replace('verernos','veremos').replace('de bozal y, rienda','de bozal y rienda').replace('san pedro','San Pedro').replace('hacia astillas','hacía astillas').replace('hacia alarde','hacía alarde').replace('silbaba venia','silbaba venía').replace(', se llevarlo',', sé llevarlo')
FIX=json.load(open(LAB_+'fierro_fix.json'))
def MF(t,MF0=MF): return re.sub(r"[^\W\d_]+",lambda w:FIX.get(w[0]) or (lambda q:q[0].upper()+q[1:] if q and w[0][0].isupper() else w[0])(FIX.get(w[0].lower())),MF0(t))
def cantos(B,parte): # corta en los números romanos; un título de personaje suelto antes del número va con el canto que sigue
    C=[];pend=[]
    for g,x in B:
        m=re.match(r'([IVXL]+)(?:\.| -|$)',x)
        if m:
            assert rom(m[1])==len(C)+1,(x,len(C));C.append([f'{parte}, canto {len(C)+1}',pend]);pend=[]
        elif g=='h4' and x!='FIN' : pend.append((g,x))
        elif x=='FIN': break
        else: C[-1][1].append((g,x))
    assert not pend;return C
A=epub('fierro1-es')[:-1];i1=next(i for i,b in enumerate(A) if b[1].startswith('I - '));V=epub('fierro2-es')[:-1];i2=next(i for i,b in enumerate(V) if b[1]=='I')
C=cantos(A[i1:],'El gaucho Martín Fierro')+cantos(V[i2:],'La vuelta de Martín Fierro');assert len(C)==46,len(C)
C=[[t,estrofas(B)] for t,B in C];P=corridos([x for _,B in C for g,x in B if g=='p']);it=iter(P)
C=[[t,[(g,x if g!='p' else (lambda y:y if re.search(r'[.!?…:;"”)]$',y) else y.rstrip(',- ')+'.')(MF(next(it)))) for g,x in B]] for t,B in C]
print('   estrofas:',len(P))
k1=next(i for i,b in enumerate(A) if b[1].startswith('Querido amigo'));k2=next(i for i,b in enumerate(V) if b[1].startswith('Entrego'))
carta=[(g,x) for g,x in A[k1:i1-1]];g,x=carta[-1];y=una(x);j=y.index('Su verdadero amigo');carta[-1:]=[(g,'Y con lo dicho'+y.split('Y con lo dicho')[1][:j-len('Y con lo dicho')].rstrip()+' su verdadero amigo,'),(g,'José Hernández. '+y[j:].split('HERNÁNDEZ')[1].strip())]
ORT=json.load(open(LAB_+'fierro_ort.json'))
def orto(t):
    t=re.sub(r'(?<=[^\W\d_])ion\b','ión',moderno(una(t)));return re.sub(r"[^\W\d_]+",lambda w:ORT.get(w[0],ORT.get(w[0].lower(),w[0].lower()).capitalize() if w[0][0].isupper() and w[0].lower() in ORT else w[0]),t)
pro=[(g,orto(x).replace('bienestar-','bienestar;')) for g,x in V[k2:i2-1] if not re.fullmatch(r'[*\s]+',x) and 'JOSÉ HERNÁNDEZ' not in x];pro=[(g,re.sub(r'-$',';',x)) for g,x in pro]+[('p','José Hernández.')]
pr=lambda t:re.sub(r'\bUd\.','usted',re.sub(r'\bD\. (?=[A-Z])','don ',t)).replace('LA VUELTA DE MARTIN FIERRO','La vuelta de Martín Fierro').replace('LA VUELTA DE MARTÍN FIERRO','La vuelta de Martín Fierro').replace('MARTÍN FIERRO','Martín Fierro').replace('MARTIN FIERRO','Martín Fierro').replace('LA VUELTA DE Martín FIERRO','La vuelta de Martín Fierro').replace('EL Heraldo','El Heraldo').replace('LAS NEUROSIS','Las neurosis').replace('pero;;','pero:').replace('Platon ','Platón ').replace('Seneca','Séneca').replace('Lopez','López').replace('e intima','e íntima').replace('doctor Don','doctor don').replace('Dr. ','doctor ').replace('Sr. ','señor ').replace('. - ','. ')
carta=[(g,pr(x)) for g,x in carta];pro=[(g,pr(x)) for g,x in pro]
OUT('martin-fierro-es','es','Martín Fierro','José Hernández','','Ediciones de 1872 y 1879',C+[['Carta del autor a don José Zoilo Miguens',carta],['Cuatro palabras de conversación con los lectores',pro]])
# ---------- La Divina Comedia (Manuel Aranda y Sanjuán) ----------
CAP=dict(INTERRUMPIO='Interrumpió',ASI='Así',ENCONTRABAME='Encontrábame',HABIASE='Habíase',DESPUES='Después',HABIAMOS='Habíamos',ALEGRATE='Alégrate',SOLIA='Solía')
DF={'acorbardado':'acobardado','dirijen':'dirigen','dispon':'dispón','dón':'don','sér':'ser','tí':'ti','díle':'dile','enmedio':'en medio','escribistéis':'escribisteis','reunas':'reúnas','sirviendoos':'sirviéndoos','oirla':'oírla','oirlas':'oírlas','oirle':'oírle','oir':'oír','mohina':'mohína','husada':'husada'}
dan=lambda t:re.sub(r"[^\W\d_]+",lambda w:DF.get(w[0],w[0]),re.sub(r'uíd([oa]s?)\b',r'uid\1',t))
z=zipfile.ZipFile('orig/dante-es.epub');C=[];parte='';k=0
for n in sorted([n for n in z.namelist() if '-h-' in n],key=lambda n:int(re.search(r'-h-(\d+)\.',n)[1])):
    t=z.read(n).decode();h=una(re.sub(r'<[^>]+>','',(re.search(r'<h[23][^>]*>(.*?)</h[23]>',t,re.S) or ['',''])[1]))
    if h in('INFIERNO','PURGATORIO','PARAISO'): parte={'PARAISO':'Paraíso'}.get(h,h.capitalize());k=0
    if not h.startswith('CANTO'): continue
    k+=1
    def cap(m):
        w=re.match(r'(\W*)([^\W\d_]+)(\s?)([^\W\d_]*)',m[1]+m[2]);a=m[1]+m[2]
        if m[1].endswith(' '): return '<p>'+a
        r=w[2];q=CAP.get(r,('¿Quién' if w[1]=='¿' and r=='QUIEN' else r.capitalize()).lstrip('¿') if r==r.upper() else r);return '<p>'+w[1]+q+a[w.end(2):]
    t,j=re.subn(r'<div class="ddropcapbox"><span class="idropcap"[^>]*>([^<]*)</span></div>\s*<p class="pfirst">([^<]*)',cap,t);assert j==1,(h,j)
    B=[(g,moderno(una(x)).replace('huír','huir').replace('Huír','Huir')) for g,x in bloques(t) if not x.startswith('CANTO') and x!='FIN'];B=[(g,dan(x)) for g,x in B];C.append([f'{parte}, canto {k}',B])
print('   Dante:',Counter(c[0].split(',')[0] for c in C))
OUT('divina-comedia-es','es','La Divina Comedia','Dante Alighieri','Manuel Aranda y Sanjuán','Universidad Nacional de México, 1921',C)
# ---------- The Divine Comedy (Longfellow) ----------
C=[]
for f in('inferno','purgatorio','paradiso'):
    t=open(f'se/dante/src/epub/text/{f}.xhtml').read();S=re.findall(rf'<section id="({f}-[a-z0-9-]+)"[^>]*>(.*?)</section>',t,re.S);k=0
    for i,h in S:
        if 'preface' in i: continue
        k+=1;h=re.sub(r'<a [^>]*noteref[^>]*>.*?</a>','',re.sub(r'<h3.*?</h3>','',h,flags=re.S),flags=re.S);h=re.sub(r'<br/>\s*','<br/>',re.sub(r'</span>\s*<br/>','<br/>',h))
        h=re.sub(r'<span[^>]*class="i\d"[^>]*>','<span>',h);P=[]
        for g,x in bloques(h):
            if P and not re.search(r'[.!?][”’"]*$',P[-1]): P[-1]+='\n'+x
            else: P.append(x)
        C.append([f'{f.capitalize()}, canto {k}',P])
al=corridos([x for _,P in C for x in P]);it=iter(al);C=[[t,[('p',next(it)) for _ in P]] for t,P in C];print('   Longfellow:',Counter(c[0].split(',')[0] for c in C))
OUT('divine-comedy-en','en','The Divine Comedy','Dante Alighieri','Henry Wadsworth Longfellow','standardebooks.org (CC0)',C)
I=[x for x in json.load(open('out/indice.json')) if x['id'] not in {m['id'] for m in M}]+M;json.dump(I,open('out/indice.json','w'),ensure_ascii=False,indent=1)
