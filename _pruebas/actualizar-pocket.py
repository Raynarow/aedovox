"""Pasa un modelo oficial nuevo de Pocket TTS (Kyutai, CC BY 4.0) a los archivos onnx de 8 bits que usa la app.
Sirve mientras la arquitectura no cambie (6 capas, 1024): toma los onnx actuales como molde y les cambia los pesos.
Original: https://huggingface.co/kyutai/pocket-tts-without-voice-cloning → languages/<idioma>/model.safetensors,
tokenizer.model y embeddings/<voz>.safetensors (en carpeta voces/). El codificador de la muestra viene en cero en esa versión:
se usa uno que ya tenemos con EXACTAMENTE el mismo códec (se comprueba acá; el español de octubre de 2026 usa el del inglés
de abril, no el del español viejo) y solo se le cambia la última matriz, speaker_proj_weight.
Todas las matrices quedan con una escala por columna (ver comprimir-pocket.py).
Uso: python actualizar-pocket.py carpeta-con-lo-bajado ../modelo/pocket/es ../modelo/pocket/en ../modelo/pocket/es-AAAA-MM
Carpeta nueva para cada modelo: así ninguna pestaña abierta mezcla piezas de dos versiones. Después: DIR en voz/pocket.js,
EMB_V en web-api.js (las voces subidas se preparan de nuevo) y EXPECTED en revisar.html."""
import json,os,shutil,struct,sys
import numpy as np,onnx
from onnx import numpy_helper as h
def leer(p):
    b=np.memmap(p,np.uint8,'r');n=struct.unpack('<Q',b[:8].tobytes())[0];H=json.loads(b[8:8+n].tobytes());o={}
    for k,v in H.items():
        if k=='__metadata__': continue
        a,z=v['data_offsets'];r=b[8+n+a:8+n+z].tobytes();t=v['dtype']
        x=(np.frombuffer(r,np.uint16).astype(np.uint32)<<16).view(np.float32) if t=='BF16' else np.frombuffer(r,{'F32':np.float32,'F16':np.float16,'I64':np.int64,'BOOL':np.uint8}[t])
        o[k]=x.reshape(v['shape'])
    return o
def cos(a,b): a,b=a.ravel().astype(np.float64),b.ravel().astype(np.float64);return float(a@b/np.sqrt((a@a)*(b@b)+1e-30))
class Molde:
    def __init__(s,p): s.m=onnx.load(p);s.I={i.name:i for i in s.m.graph.initializer};s.hecho=set();s.sim={}
    def val(s,n): return h.to_array(s.I[n])
    def pon(s,n,x):
        i=s.I[n];v=h.to_array(i);x=np.asarray(x).astype(v.dtype);assert v.shape==x.shape or not v.shape,(n,v.shape,x.shape)
        i.CopyFrom(h.from_array(x,n));s.hecho.add(n)
    def flotante(s,n,x): s.sim[n]=cos(s.val(n),x);s.pon(n,x)
    def matriz(s,q,e,z,W): # W ya traspuesta: [entrada, salida]
        v=(s.val(q).astype(np.float32)-s.val(z).astype(np.float32))*s.val(e);s.sim[q]=cos(v,W)
        k=np.maximum(np.abs(W).max(0),1e-9)/127;s.pon(q,(np.clip(np.round(W/k),-127,127)+(128 if s.val(q).dtype==np.uint8 else 0)))
        s.pon(e,k.astype(np.float32));s.pon(z,np.array(128 if s.val(q).dtype==np.uint8 else 0))
    def guardar(s,p):
        for i in list(s.m.graph.value_info): s.m.graph.value_info.remove(i)
        onnx.checker.check_model(s.m);onnx.save(s.m,p)
        falta=[n for n,i in s.I.items() if n not in s.hecho and np.prod(i.dims or [1])>=32]
        w=sorted(s.sim.items(),key=lambda z:z[1]);print(os.path.basename(p),len(s.hecho),'pesos cambiados, sin cambiar:',len(falta))
def voz(src,dst): # memoria ya preparada de una voz incluida → PTVB1 en float16, como la lee voz/pocket.js
    n=os.path.basename(src).split('.')[0].encode();D=leer(src);o=b'PTVB1'+struct.pack('<I',1)+struct.pack('<H',len(n))+n
    K=sorted(k for k in D if not k.endswith('/pad'));o+=struct.pack('<H',len(K))
    for k in K:
        assert k.endswith('/cache') or k.endswith('/offset'),k
        x=D[k].astype(np.float16) if k.endswith('/cache') else D[k].astype(np.int64);b=x.tobytes()
        o+=struct.pack('<H',len(k))+k.encode()+struct.pack('<BB',3 if x.dtype==np.float16 else 1,x.ndim)+struct.pack(f'<{x.ndim}I',*x.shape)+struct.pack('<I',len(b))+b
    assert all(not D[k].any() for k in D if k.endswith('/pad'));open(dst,'wb').write(o)
def main(nuevo,viejo,codec,sal):
    N=leer(f'{nuevo}/model.safetensors');os.makedirs(f'{sal}/voces',exist_ok=True);cp=lambda n:f'{viejo}/{n}'
    act=[n for n in os.listdir(viejo) if n.startswith('flow_lm_main')][0]
    M=Molde(cp(act))
    for n in list(M.I):
        if n in N and M.val(n).shape==N[n].shape: M.flotante(n,N[n])
    mats=sorted({n[:-2] for n in M.I if n.endswith('_q')},key=lambda n:int(n.split('_')[-1]))
    dest=['flow_lm.input_linear.weight']+[f'flow_lm.transformer.layers.{l}.{k}.weight' for l in range(6) for k in('self_attn.in_proj','self_attn.out_proj','linear1','linear2')]
    assert len(mats)==len(dest)
    for a,b in zip(mats,dest): M.matriz(a+'_q',a+'_s',a+'_z',N[b].T)
    M.guardar(f'{sal}/flow_lm_main_int8.onnx')
    F=Molde(cp([n for n in os.listdir(viejo) if n.startswith('flow_lm_flow')][0]))
    for n in list(F.I):
        t='flow_lm.'+n
        if t in N and F.val(n).shape==N[t].shape: F.flotante(n,N[t])
        elif n.endswith('_quantized') and t[:-10] in N: b=n[:-10];F.matriz(n,b+'_scale',b+'_zero_point',N[t[:-10]].T)
    al=[N[f'flow_lm.flow_net.time_embed.{k}.mlp.3.alpha'] for k in(0,1)]
    for n in [n for n in F.I if n not in F.hecho and list(F.I[n].dims)==[512]]:
        c=[cos(F.val(n),a) for a in al];F.flotante(n,al[int(np.argmax(c))])
    F.guardar(f'{sal}/flow_lm_flow_int8.onnx')
    T=Molde(cp([n for n in os.listdir(viejo) if n.startswith('text_cond')][0]));T.flotante('conditioner.embed.weight',N['flow_lm.conditioner.embed.weight']);T.guardar(f'{sal}/text_conditioner_int8.onnx')
    for n in F.I:
        if list(F.I[n].dims)==[128]: assert cos(F.val(n),N['flow_lm.flow_net.time_embed.0.freqs'])>.9999
    D=Molde(f'{codec}/mimi_decoder_int8.onnx');E=Molde(f'{codec}/mimi_encoder_int8.onnx')
    dif=max(float(np.abs(X.val(n)-N[n]).max()) for X in(D,E) for n in X.I if n in N and X.val(n).shape==N[n].shape and np.abs(N[n]).max()>0);print('códec: diferencia máxima',dif);assert dif==0,'es otro códec'
    for k in('emb_mean','emb_std'): D.flotante(k,N['flow_lm.'+k])
    D.guardar(f'{sal}/mimi_decoder_int8.onnx')
    q=[n for n in E.I if n.endswith('_quantized') and list(E.I[n].dims)==[32,1024]][0][:-10];E.matriz(q+'_quantized',q+'_scale',q+'_zero_point',N['flow_lm.speaker_proj_weight'].T);E.guardar(f'{sal}/mimi_encoder_int8.onnx')
    for v in os.listdir(f'{nuevo}/voces'): voz(f'{nuevo}/voces/{v}',f"{sal}/voces/{v.split('.')[0]}.bin")
    np.save(f'{sal}/bos_before_voice.npy',N['flow_lm.bos_before_voice']);shutil.copy(f'{nuevo}/tokenizer.model',f'{sal}/tokenizer.model')
    B=json.load(open(cp('bundle.json')));B['sizes']={n:os.path.getsize(f'{sal}/{n}') for n in sorted(os.listdir(sal)) if n not in('voces','bundle.json')}
    json.dump(B,open(f'{sal}/bundle.json','w'))
if __name__=='__main__': main(*sys.argv[1:5])
