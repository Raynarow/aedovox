import json,re,subprocess,itertools,unicodedata
from collections import Counter
W=json.load(open('pt_pal.json'))
def ok(L):
    L=sorted(set(L));return set(json.loads(subprocess.run(['./ptok'],input=json.dumps(L),capture_output=True,text=True).stdout))
CL={'me','te','se','lhe','lhes','nos','vos','o','a','os','as','lo','la','los','las','no','na','nos','nas','ha','hei','hia','hão','ia','ei','ás'}
RG=[('ph','f'),('th','t'),('rh','r'),('ll','l'),('nn','n'),('mm','m'),('pp','p'),('tt','t'),('ff','f'),('cç','ç'),('cc','c'),('cc','cç'),('dd','d'),('bb','b'),('gg','g'),('ct','t'),('pt','t'),('pç','ç'),('y','i'),('ch','c'),('ch','qu'),('sce','ce'),('sci','ci'),('gn','n'),('mn','n'),('mpt','nt'),('gm','m'),('z','s'),('s','z'),('s','ç'),('ç','s'),('ss','ç'),('x','s'),('chr','cr'),('k','c'),('w','v'),('éo','éu'),('éa','eia'),('êa','eia'),('ea','eia'),('áo','au'),('ão','am'),('oe','oi'),('ae','ai'),('ão','ã'),('ou','oi'),('oi','ou'),('eu','êu'),('e','i'),('o','u'),('i','e'),('u','o')]
AC={'a':'áâã','e':'éê','i':'í','o':'óôõ','u':'ú'};SIN=str.maketrans('áâãàéêíóôõúü','aaaaeeiooouu')
FLOJ=len(RG)-4
def hijos(w,n):
    for k,(a,b) in enumerate(RG):
        i=w.find(a)
        while i>=0:
            yield w[:i]+b+w[i+len(a):],(3 if k>=FLOJ else 1.4 if k>=FLOJ-22 else 1);i=w.find(a,i+1)
    for m in re.finditer(r'(?<=[aeiouáéíóú])h(?=[aeiouáéíóú])',w): yield w[:m.start()]+w[m.end():],1
    for i,c in enumerate(w):
        d=c.translate(SIN)
        if d!=c:
            yield w[:i]+d+w[i+1:],.8
            for q in AC.get(d,''):
                if q!=c: yield w[:i]+q+w[i+1:],.9
        elif c in AC:
            for q in AC[c]: yield w[:i]+q+w[i+1:],.7
def base(w): # parte verbal y pronombre
    m=re.match(r"^(.+?[aeiouáéêô])l-([oa]s?)$",w)
    if m: return m[1],'-l'+m[2],True
    if '-' in w:
        a,b=w.split('-',1)
        if set(b.split('-'))<=CL: return a,'-'+b,False
    return w,'',False
TON={'a':'á','e':'ê','i':'i','o':'ô','á':'á','ê':'ê','é':'ê','ô':'ô','ó':'ô','í':'i','u':'u','ú':'u'}
buenas=ok(W+[w.lower() for w in W]);todo={}
P={}
for w in W:
    if w in buenas or w.lower() in buenas: continue
    b,s,inf=base(w)
    P[w]=((b[:-1]+TON.get(b[-1],b[-1])) if inf else b,s,inf)
B={v[0].lower() for v in P.values()};inf_ok=ok([b.translate(SIN)+'r' for b in B])
M={}
niv={b:{b:0} for b in B}
hecho=ok(B);R={b:b for b in B if b in hecho}
for paso in range(4):
    nue={}
    for b in B:
        if b in R: continue
        c=dict(niv[b])
        for w,k in sorted(niv[b].items(),key=lambda z:z[1])[:60 if paso else 1]:
            for h,q in hijos(w,0):
                if h not in c or c[h]>k+q: c[h]=k+q
        nue[b]=c
    L=set().union(*nue.values()) if nue else set();S=ok(L);inf={b for w,(b_,s,i) in P.items() if i for b in [b_.lower()]}
    Si=ok([h.translate(SIN)+'r' for b in nue if b in inf for h in nue[b]])
    for b,c in nue.items():
        x=sorted((k,h) for h,k in c.items() if h in S and h!=b and (b not in inf or h.translate(SIN)+'r' in Si))
        if x and x[0][0]<=2.9: R[b]=x[0][1]
        niv[b]=c
    print('paso',paso+1,'resueltas',len(R),'de',len(B),flush=True)
def caso(o,n): return n.upper() if o.isupper() and len(o)>1 else n[:1].upper()+n[1:] if o[:1].isupper() else n
for w,(b,s,i) in P.items():
    r=R.get(b.lower())
    if r is None: continue
    n=caso(w,r+s) if not i else caso(w,r+'-l'+s[2:])
    if n!=w: M[w]=n
json.dump(M,open('pt_mod0.json','w'),ensure_ascii=False,indent=0)
import random;random.seed(4);print(len(M),'cambios');print(random.sample(sorted(M.items()),110));print('sin resolver:',random.sample([w for w in P if P[w][0].lower() not in R],40))
