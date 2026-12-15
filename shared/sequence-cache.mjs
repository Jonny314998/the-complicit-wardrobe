// Immutable source frames belong to the exhibition shell, not to each visitor.
// Decode in the owner's realm so cached elements cannot retain a retired iframe.
export function sequenceCache(){
 let owner=window;try{if(top.location.origin===location.origin)owner=top}catch{}
 if(owner.ExperienceSequenceCache)return owner.ExperienceSequenceCache;
 const images=new Map(),bitmaps=new Map(),ownedImages=new WeakSet(),ownedBitmaps=new WeakSet();let disposed=false;
 const mark=()=>{if(owner.document.body){owner.document.body.dataset.sequenceImages=String(images.size);owner.document.body.dataset.sequenceBitmaps=String(bitmaps.size);}};
 const cache={
  image(url){if(disposed)return Promise.reject(Error('Exhibition closed'));if(!images.has(url)){const task=(async()=>{const image=new owner.Image();ownedImages.add(image);image.src=url;await image.decode();return image;})();images.set(url,task);task.catch(()=>{images.delete(url);mark();});mark();}return images.get(url);},
  bitmap(image,rect){const key=image.src+'|'+(rect||[]).join(',');if(disposed)return Promise.reject(Error('Exhibition closed'));if(!bitmaps.has(key)){const task=(async()=>{const bitmap=await owner.createImageBitmap(image,...rect||[]);ownedBitmaps.add(bitmap);return bitmap;})();bitmaps.set(key,task);task.catch(()=>{bitmaps.delete(key);mark();});mark();}return bitmaps.get(key);},
  ownsImage:image=>ownedImages.has(image),ownsBitmap:bitmap=>ownedBitmaps.has(bitmap),
  setCrop(image,meta){image.sequenceCrop=owner.structuredClone(meta);},
  get diagnostics(){return{images:images.size,bitmaps:bitmaps.size}},
  dispose(){if(disposed)return;disposed=true;for(const task of bitmaps.values())task.then(bitmap=>bitmap.close()).catch(()=>{});for(const task of images.values())task.then(image=>image.removeAttribute('src')).catch(()=>{});images.clear();bitmaps.clear();mark();}
 };
 owner.ExperienceSequenceCache=cache;owner.addEventListener('pagehide',()=>cache.dispose(),{once:true});return cache;
}
sequenceCache();
