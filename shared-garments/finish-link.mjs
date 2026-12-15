// Only constructed after the hanging/influence story has fully completed.
export function installFinishLink({onReturn}){
 const button=document.createElement('button');button.type='button';button.className='shared-finish-link';button.setAttribute('translate','no');
 const style=document.createElement('style');style.textContent=`.shared-finish-link{position:fixed;left:50%;bottom:5%;transform:translateX(-50%);z-index:14;margin:0;padding:10px 18px;max-width:85vw;border:0;border-left:2px solid #b69259;background:#24180ed4;color:#e5d0aa;font:14px/1.7 Georgia,'Microsoft YaHei',serif;letter-spacing:.08em;text-align:center;cursor:pointer;opacity:0;transition:opacity .8s ease,background .3s}.shared-finish-link.visible{opacity:1}.shared-finish-link:hover{background:#392719ee}.shared-finish-link:focus-visible{outline:1px solid #d5b67e;outline-offset:5px}`;document.head.append(style);
 const label=()=>{button.textContent=Experience.t('结束浏览，回到待机页','Finish exploring · Return to the window');};label();addEventListener('experience:language',label);
 let used=false;button.addEventListener('click',()=>{if(used||!Experience.active)return;used=true;button.disabled=true;onReturn();});
 document.body.append(button);requestAnimationFrame(()=>button.classList.add('visible'));
 const off=Experience.onActive(active=>{button.hidden=!active;});
 window.ExperienceLifecycle?.onDispose(()=>{off();removeEventListener('experience:language',label);button.remove();style.remove();});
 return button;
}
