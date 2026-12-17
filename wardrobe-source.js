// Public page only. Start the transfer alongside the window view, but leave
// all parsing and GPU work to the existing scene. Reuse one Blob across visits.
(()=>{
  const url=new URL('./explore/assets/wardrobe-clean.glb',document.currentScript.src);
  const size=69846788;
  let job,loaded=0,attempt=0;
  async function download(retry){
    attempt=retry?2:1; loaded=0;
    const controller=new AbortController();
    let lastByte=performance.now();
    const watchdog=setInterval(()=>{if(performance.now()-lastByte>28000)controller.abort()},1000);
    try {
      const r=await fetch(url,{signal:controller.signal,cache:retry?'reload':'default',priority:'low'});
      if(!r.ok)throw Error('Wardrobe HTTP '+r.status);
      const stream=r.body.pipeThrough(new TransformStream({
        transform(chunk,dest){loaded+=chunk.byteLength;lastByte=performance.now();dest.enqueue(chunk);}
      }));
      const blob=await new Response(stream).blob();
      if(blob.size!==size)throw Error('Incomplete wardrobe');
      return blob;
    }finally{clearInterval(watchdog)}
  }
  function get(){
    if(!job){
      job=download(false).catch(()=>download(true));
      job.catch(()=>{job=null;});
    }
    return job;
  }
  if(!window.TransformStream)return;
  window.ExhibitionModel={get, get progress(){return {loaded,size,attempt}}};
  get();
})();
