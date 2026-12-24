import json,re,sys,zipfile,html
from collections import Counter
sys.argv=['x'];src=open('ptmod.py').read().split("CL={")[0];exec(src)
M=json.load(open('pt_mod0.json'))
SIN=str.maketrans('áâãàéêíóôõúü','aaaaeeiooouu')
# acento brasileño
cand={n:re.sub('é(?=[mn][aeiouáãh])','ê',re.sub('ó(?=[mn][aeiouáãh])','ô',n)) for n in M.values()};S=ok([c for n,c in cand.items() if c!=n]);M={w:(cand[n] if cand[n] in S else n) for w,n in M.items()}
for w,n in list(M.items()):
    m=re.match(r'(.*)([aeio])-l([oa]s?)$',n)
    if m and re.search(r"l-[oa]s?$",w): M[w]=m[1]+{'a':'á','e':'ê','i':'i','o':'ô'}[m[2]]+'-l'+m[3]
M.update({'paes':'pais','Paes':'Pais','Resurreição':'Ressurreição','resurreição':'ressurreição','Vocès':'Vocês','dòr':'dor','còro':'coro','lè':'lê','Dezesete':'Dezessete','dezesete':'dezessete','Machiavelli':'Maquiavel','bemvindo':'bem-vindo','creaturinha':'criaturinha','distribue':'distribui','floreceu':'floresceu','Braz':'Brás','BRAZ':'BRÁS'})
json.dump(M,open('pt_mod.json','w'),ensure_ascii=False)
T=' '.join(json.load(open('pt_txt.json')));N=Counter(w.lower() for w in re.findall(r'[^\W\d_]+',T));AC={'a':'áâ','e':'éê','i':'í','o':'óô','u':'ú'}
L={w:[w[:i]+q+w[i+1:] for i,c in enumerate(w) for q in AC.get(c,'')] for w in N if w.translate(SIN)==w and len(w)>2 and w not in {k.lower() for k in M}};B=ok([x for v in L.values() for x in v])
o=[(N[w],w,[x for x in v if x in B]) for w,v in L.items() if any(x in B for x in v)];o.sort(reverse=True);print(len(o));print(' '.join(f"{w}:{n}>{'/'.join(x)}" for n,w,x in o[:330]))
