import {compileGeometry} from './stitch-geometry.mjs';
let guides;const ready=fetch(new URL('./all-guides.json',import.meta.url)).then(response=>{if(!response.ok)throw Error('Stitch geometry unavailable');return response.json()}).then(value=>{guides=value;postMessage({type:'ready'})});
self.onmessage=async event=>{const {id,key,artBox,anchor}=event.data;try{await ready;if(!guides[key])throw Error('Unknown stitched text '+key);const geometry=compileGeometry(guides[key].paths,artBox,anchor);postMessage({id,geometry},geometry.curves.map(curve=>curve.data.buffer));}catch(error){postMessage({id,error:error.message})}};
ready.catch(error=>postMessage({type:'error',error:error.message}));
