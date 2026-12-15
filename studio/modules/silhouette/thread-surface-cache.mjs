export const THREAD_MODEL_SHA256='19954b9bfc7bd1d893f3201f86438244ef5c87350316391c31485492a1482e7b';
export function validThreadSamples(data,box){
 if(data?.version!==1||data.modelSha256!==THREAD_MODEL_SHA256||Object.keys(data.samples||{}).length!==110)return null;
 if(!['min','max'].every(side=>data.bounds?.[side]?.length===3&&data.bounds[side].every((n,i)=>Number.isFinite(n)&&Math.abs(n-box[side].getComponent(i))<1e-6)))return null;
 for(const hit of Object.values(data.samples))if(hit!==null&&!['point','normal'].every(key=>hit?.[key]?.length===3&&hit[key].every(Number.isFinite)))return null;
 return data.samples;
}
export async function loadThreadSamples(){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),3000);
 try{const response=await fetch(new URL('./assets/thread-surface-samples.json',import.meta.url),{signal:controller.signal});return response.ok?await response.json():null;}catch{return null;}finally{clearTimeout(timer);}
}
