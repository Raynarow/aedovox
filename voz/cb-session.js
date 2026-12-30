import * as ort from '../vendor/ort/ort.wasm.min.mjs';
import {asset} from './cb-model.js';
ort.env.wasm.wasmPaths=new URL('../vendor/ort/',import.meta.url).href;
ort.env.wasm.numThreads=self.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||1):1;
export const floats=(data,dims)=>new ort.Tensor('float32',data,dims);
export async function session(name){
 const path=name+'.onnx_data';
 return ort.InferenceSession.create(await asset('onnx/'+name+'.onnx'),{
  executionProviders:['wasm'],graphOptimizationLevel:'basic',enableCpuMemArena:false,
  externalData:[{path,data:await asset('onnx/'+path)}]
 });
}
export {ort};
