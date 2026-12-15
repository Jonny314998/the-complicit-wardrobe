(()=>{
 let owner=window;try{if(top.location.origin===location.origin)owner=top}catch{}
 if(owner!==window&&owner.ExperienceCamera){window.ExperienceCamera=owner.ExperienceCamera;return}
 if(window.ExperienceCamera)return;
 let base=null,pending=null,status='prompt',requests=0;const clones=new Set();
 const mark=()=>{if(document.body){document.body.dataset.cameraPermission=status;document.body.dataset.cameraRequests=String(requests);document.body.dataset.cameraSession=base?.getVideoTracks().some(track=>track.readyState==='live')?'connected':'idle'}};
 async function prime(){
  if(base?.getVideoTracks().some(track=>track.readyState==='live'))return base;if(pending)return pending;
  requests++;status='requesting';mark();pending=navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false}).then(stream=>{base=stream;status='granted';mark();return stream}).catch(error=>{status=error.name==='NotAllowedError'?'denied':'unavailable';mark();throw error}).finally(()=>pending=null);return pending;
 }
 async function acquire(){const source=await prime(),stream=source.clone();for(const track of stream.getTracks()){clones.add(track);track.addEventListener('ended',()=>clones.delete(track),{once:true})}return stream}
 window.ExperienceCamera={prime,acquire,release(stream){for(const track of stream.getTracks()){clones.delete(track);track.stop();}mark();},get diagnostics(){return{status,requests,connected:!!base?.getVideoTracks().some(t=>t.readyState==='live'),consumers:[...clones].filter(t=>t.readyState==='live').length}}};
 const prepare=async()=>{try{const permission=await navigator.permissions.query({name:'camera'});status=permission.state;mark();permission.onchange=()=>{status=permission.state;mark();if(status==='granted')prime().catch(()=>{})};if(status==='granted')prime().catch(()=>{})}catch{mark()}};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',prepare,{once:true});else prepare();
 addEventListener('pagehide',()=>{for(const track of clones)track.stop();base?.getTracks().forEach(track=>track.stop());base=null},{once:true});
})();
