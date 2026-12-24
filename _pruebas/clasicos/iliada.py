# La Ilíada (Segalá, 1908) por el servicio oficial de Wikisource: de a un pedido, con pausa, y respetando si pide esperar
import json,subprocess,sys,time,urllib.parse,os
D=sys.argv[1];W=6
def api(**k):
    k.update(format='json',formatversion=2,maxlag=5);u='https://es.wikisource.org/w/api.php?'+urllib.parse.urlencode(k)
    for i in range(6):
        s=subprocess.run(['curl','-s','--compressed','-m','60','-A','epub-text-fetch/1.0',u],capture_output=True,text=True).stdout;time.sleep(W)
        try:
            d=json.loads(s)
            if 'error' not in d or d['error'].get('code')!='maxlag': return d
        except ValueError: print('espero:',s[:80].replace('\n',' '),flush=True)
        time.sleep(30)
    raise SystemExit('sin respuesta')
T='La Ilíada (Luis Segalá y Estalella)'
L=[p['title'] for p in api(action='query',list='allpages',apprefix=T,aplimit=100)['query']['allpages']];print(len(L),L,flush=True)
for t in L:
    f=f"{D}/{t.replace('/','__')}.html"
    if os.path.exists(f): continue
    d=api(action='parse',page=t,prop='text',disableeditsection=1)
    if 'parse' in d: open(f,'w').write(d['parse']['text']);print(t[len(T):],len(d['parse']['text']),flush=True)
    else: print(t,d.get('error'),flush=True)
print('LISTO')
