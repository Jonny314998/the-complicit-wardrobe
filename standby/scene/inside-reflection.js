export function createInsideReflection(container,reduced){
 const video=document.createElement('video');video.className='inside-composited-video';video.muted=true;video.loop=true;video.playsInline=true;video.preload='auto';video.poster='./assets/mannequin-pov.png';video.src='./assets/animation/standby-inside-safari.mp4';video.setAttribute('aria-hidden','true');
 video.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 50%;pointer-events:none;opacity:0;transition:opacity 850ms ease 160ms';container.append(video);
 let active=false,ready=false,disposed=false,syncTime=0;
 function update(state){active=state==='enteringPOV'||state==='insidePOV'||state==='returningOutside';video.style.opacity=active&&ready?'1':'0';if(!ready||disposed||reduced.matches||document.hidden||!Experience.active||Experience.visualsPaused||!active){video.pause();return;}if(Math.abs(video.currentTime-syncTime)>.12)video.currentTime=syncTime;video.playbackRate=1;video.play().catch(()=>{});syncTime=video.currentTime;}
 const loaded=()=>{ready=true;update(active?'insidePOV':'outsideIdle')};video.addEventListener('loadeddata',loaded,{once:true});if(video.readyState>=2)loaded();
 const visibility=()=>update(active?'insidePOV':'outsideIdle');document.addEventListener('visibilitychange',visibility);const stopActive=Experience.onActive(visibility);
 return{sync(time){syncTime=Number.isFinite(time)?time:0;if(ready)video.currentTime=syncTime},update,dispose(){disposed=true;stopActive();video.pause();video.removeAttribute('src');video.load();document.removeEventListener('visibilitychange',visibility);video.remove()}};
}
