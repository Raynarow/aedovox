import {createPiperPhonemize} from '../vendor/piper/piper_phonemize.js';
let assets;
async function read(s){
 const url=new URL('../vendor/piper/piper_phonemize.'+s,import.meta.url);
 const response=await fetch(url.href);
 if(!response.ok)throw Error('No se pudo cargar el diccionario latinoamericano.');
 return response.arrayBuffer();
}
export async function ipa(text){
 const [data,wasmBinary]=await (assets??=Promise.all([read('data'),read('wasm')]).catch(e=>{assets=null;throw e}));
 let result;
 const ph=await createPiperPhonemize({wasmBinary,getPreloadedPackage:()=>data,print:r=>{result=JSON.parse(r)}});
 ph.callMain(['-l','es-419','--input',JSON.stringify([{text}]),'--espeak_data','/espeak-ng-data']);
 if(!result?.phoneme_ids?.length)throw Error('No se pudo procesar la pronunciación.');
 return result;
}
