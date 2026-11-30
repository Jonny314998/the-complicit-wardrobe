export async function decodeImage(image,src) {
 if(src&&image.getAttribute('src')!==src)image.src=src;
 if(!image.complete)await new Promise((resolve,reject)=>{const done=()=>{image.removeEventListener('load',loaded);image.removeEventListener('error',failed)};const loaded=()=>{done();resolve()};const failed=()=>{done();reject(Error('Image could not load: '+image.src))};image.addEventListener('load',loaded,{once:true});image.addEventListener('error',failed,{once:true});if(image.complete){if(image.naturalWidth)loaded();else failed()}});
 if(!image.naturalWidth)throw Error('Image has no decoded pixels: '+image.src);
 // onload plus naturalWidth establishes the drawable main image. Request decode
 // in advance without making the visitor-round readiness depend on that promise.
 image.decode().catch(()=>{});
 return image;
}
export function preparePOV(image){let ready;const load=()=>ready||=(decodeImage(image,'./assets/mannequin-pov.png').then(()=>true).catch(error=>{document.body.dataset.povPrepareError=error.message;ready=null;return false}));load();return load;}
