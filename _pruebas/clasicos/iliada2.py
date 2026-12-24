Rm='I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII XIX XX XXI XXII XXIII XXIV'.split();C=[]
for k,r in enumerate(Rm,1):
    B=[tuple(b) for b in bloques(open(f'iliada/La Ilíada (Luis Segalá y Estalella)__Canto {r}.html').read())]
    B=B[next(i for i,b in enumerate(B) if re.match(r'CANTO\b',b[1]))+1:];O=[];i=0
    while i<len(B):
        x=una(B[i][1])
        if re.match(r'\(Canto [IVXL]+[,;:.]? *versos?\b',x): # leyenda de una lámina: afuera, con su cita, y se une el párrafo cortado
            cita=O.pop();a=O[-1][1] if O else '';b=B[i+1][1] if i+1<len(B) else ''
            if a and not re.search(r'[.!?»:;…)]$',a) or b[:1].islower():
                pega='' if a.endswith('-') or k in(7,23) else ' ';VER.append((k,a[-28:],'|',b[:28],'| leyenda:',cita[1][:50]));O[-1]=('p',a.rstrip('-')+pega+b);i+=1
            else: VER.append((k,'(entre párrafos)','leyenda:',cita[1][:50]))
        else: O.append(('p',B[i][1]))
        i+=1
    C.append([f'Canto {k}',O])
C[-1][1]=[b for b in C[-1][1] if b[1]!='FIN']
