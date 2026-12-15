import {GARMENTS_KEY} from './selection.mjs';
import {contributorCount} from './collective-caption.mjs';
const FORMAT='wardrobe-gzip-v1';
const base64=bytes=>{let text='';for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(text);};
const bytes=text=>Uint8Array.from(atob(text),char=>char.charCodeAt(0));
async function streamResult(stream){let timer;try{return await Promise.race([new Response(stream).arrayBuffer(),new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('Garment archive processing timed out')),8000))]);}finally{clearTimeout(timer);}}
export async function readGarments({storage=globalThis.sessionStorage}={}){
 const value=JSON.parse(storage.getItem(GARMENTS_KEY)||'[]');if(Array.isArray(value))return value;
 if(value?.format!==FORMAT||typeof value.data!=='string'||typeof DecompressionStream!=='function')throw Error('Garment archive is unavailable');
 const data=await streamResult(new Blob([bytes(value.data)]).stream().pipeThrough(new DecompressionStream('gzip'))),records=JSON.parse(new TextDecoder().decode(data));
 if(!Array.isArray(records)||records.length!==value.totalRecords)throw Error('Garment archive is incomplete');return records;
}
export async function writeGarments(records,{storage=globalThis.sessionStorage,threshold=750000}={}){
 const plain=JSON.stringify(records);let value=plain;
 if(plain.length>=threshold&&typeof CompressionStream==='function'){
  const compressed=new Uint8Array(await streamResult(new Blob([plain]).stream().pipeThrough(new CompressionStream('gzip'))));
  const packed=JSON.stringify({format:FORMAT,totalRecords:records.length,contributors:contributorCount(records),data:base64(compressed)});if(packed.length<plain.length)value=packed;
 }
 // One atomic write: an error leaves the previous complete archive intact.
 storage.setItem(GARMENTS_KEY,value);return{records:records.length,characters:value.length,compressed:value!==plain};
}
