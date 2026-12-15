import {drawSequenceFrame} from './sequence-loader.mjs';
import { updateProjectedShadow } from './contact-shadow-pass.js';
import {sequenceCache} from '/the-complicit-wardrobe/shared/sequence-cache.mjs';
// Keep source frames and timing intact. Interpolate premultiplied color/alpha
// inside a tightly bounded surface rather than repainting the entire room.
export async function prepareSequence(canvas, images, width, height) {
  const crop=images[0]?.sequenceCrop;
  let x,y,w,h;
  if(crop){
    // The supplied atlas already stores the exact bounds. No GPU readback or
    // repaint of every frame is needed to rediscover those same bounds.
    ({x,y,w,h}=crop);
  }else{
  const probe = document.createElement('canvas');
  probe.width = 512; probe.height = 288;
  const pc = probe.getContext('2d', {willReadFrequently:true});
  for (const image of images) drawSequenceFrame(pc,image,512,288);
  const alpha = pc.getImageData(0,0,512,288).data;
  let x0=512,y0=288,x1=0,y1=0;
  for(let y=0;y<288;y++) for(let x=0;x<512;x++) {
    if(alpha[(y*512+x)*4+3]) {x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
  }
  x=Math.max(0,x0*4-12);y=Math.max(0,y0*4-12);
  w=Math.min(width,(x1+1)*4+12)-x;h=Math.min(height,(y1+1)*4+12)-y;
  }
  const frames=[],cache=sequenceCache();let disposed=false;
  const dispose=()=>{disposed=true;frames.length=0;};window.ExperienceLifecycle?.onDispose(dispose);
  for (const image of images){const bitmap=await cache.bitmap(image,crop?null:[x,y,w,h]);if(disposed)throw Error('Scene closed');frames.push(bitmap);}
  canvas.width=w;canvas.height=h;
  Object.assign(canvas.style,{inset:'auto',left:`${x/width*100}%`,top:`${y/height*100}%`,width:`${w/width*100}%`,height:`${h/height*100}%`});
  const ctx=canvas.getContext('2d');
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  let last=-1, paints=0;
  return {
    draw(progress) {
      if(disposed)return;
      const position=Math.max(0,Math.min(1,progress))*(frames.length-1);
      if(position===last)return;
      const i=Math.floor(position),j=Math.min(i+1,frames.length-1),mix=position-i;
      ctx.clearRect(0,0,w,h);
      ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1-mix;
      ctx.drawImage(frames[i],0,0);
      if(mix>0){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=mix;ctx.drawImage(frames[j],0,0);}
      ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';last=position;
      updateProjectedShadow(canvas,x,y,w,h);
      canvas.dataset.frame=String(Math.round(position));
      canvas.dataset.subframe=position.toFixed(3);
      canvas.dataset.paints=String(++paints);
    },
    dispose
  };
}
