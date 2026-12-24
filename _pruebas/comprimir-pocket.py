"""Comprime un modelo de Pocket TTS a 8 bits con una escala por columna.
La versión int8 ya hecha usa una sola escala por matriz: en flow_lm_main (español) la parte V de la primera capa, que es
muy chica al lado de Q y K, quedaba con 52 % de ceros, y las voces clonadas mezclaban palabras y perdían fuerza.
Original: https://huggingface.co/KevinAHM/pocket-tts-onnx → onnx/spanish/flow_lm_main.onnx (302 MB)
Uso: python comprimir-pocket.py flow_lm_main.onnx salida_int8.onnx   (necesita onnx y numpy)
Desde diciembre de 2026 el español sale de actualizar-pocket.py, que usa como molde un archivo hecho con este.
Al cambiar el modelo: nombre de archivo nuevo en voz/pocket.js y tamaño en bundle.json. Medir siempre las palabras que
entiende un reconocedor de voz, no el volumen ni la sonoridad."""
import os,sys
import numpy as np,onnx
from onnx import numpy_helper as h,helper as H,TensorProto as TP
def q(src,dst,skip=()):
    m=onnx.load(src);g=m.graph;I={i.name:i for i in g.initializer}
    for n in g.node:
        if n.op_type=='Constant' and n.attribute and n.attribute[0].name=='value' and len(n.attribute[0].t.dims)==2: I[n.output[0]]=n.attribute[0].t
    # Gemm(transB) y MatMul contra una matriz fija de 2 dimensiones
    out=[];done={};dq={};k=0;uses={}
    for n in g.node:
        for i in n.input: uses[i]=uses.get(i,0)+1
    for n in g.node:
        w=n.input[1] if len(n.input)>1 else None;A={a.name:H.get_attribute_value(a) for a in n.attribute}
        ok=n.op_type=='MatMul' and w in I and len(I[w].dims)==2
        gm=n.op_type=='Gemm' and w in I and A.get('alpha',1)==1 and A.get('beta',1)==1 and not A.get('transA',0)
        if not(ok or gm) or any(s in n.name or s in w for s in skip) or min(I[w].dims)<2: out.append(n);continue
        x=n.input[0];key=(w,gm and A.get('transB',0))
        if key not in done:
            W=h.to_array(I[w]).astype(np.float32);W=W.T if gm and A.get('transB',0) else W
            s=np.maximum(np.abs(W).max(0),1e-9)/127;b=w.replace('/','_')
            g.initializer.extend([h.from_array(np.clip(np.round(W/s),-127,127).astype(np.int8),b+'_q'),h.from_array(s.astype(np.float32),b+'_s'),h.from_array(np.zeros((),np.int8),b+'_z')]);done[key]=b
        b=done[key]
        if x not in dq:
            t=f'dq{len(dq)}';out.append(H.make_node('DynamicQuantizeLinear',[x],[t+'_x',t+'_s',t+'_z'],name=t));dq[x]=t
        t=dq[x];p=f'mi{k}';y=n.output[0];k+=1
        out+=[H.make_node('MatMulInteger',[t+'_x',b+'_q',t+'_z',b+'_z'],[p+'_i'],name=p),H.make_node('Cast',[p+'_i'],[p+'_f'],to=TP.FLOAT,name=p+'c'),H.make_node('Mul',[t+'_s',b+'_s'],[p+'_ss'],name=p+'s'),H.make_node('Mul',[p+'_f',p+'_ss'],[y if not(gm and len(n.input)>2) else p+'_m'],name=p+'m')]
        if gm and len(n.input)>2: out.append(H.make_node('Add',[p+'_m',n.input[2]],[y],name=p+'a'))
    used={i for n in out for i in n.input}|{o.name for o in g.output}
    out=[n for n in out if n.op_type!='Constant' or n.output[0] in used];del g.node[:];g.node.extend(out)
    keep=[i for i in g.initializer if i.name in used];del g.initializer[:];g.initializer.extend(keep);del g.value_info[:]
    onnx.save(m,dst);print(dst,k,'matrices',round(os.path.getsize(src)/1e6,1),'→',round(os.path.getsize(dst)/1e6,1),'MB',flush=True)
if __name__=='__main__': q(sys.argv[1],sys.argv[2])
