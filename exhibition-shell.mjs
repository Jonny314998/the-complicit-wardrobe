import {getStandbyMusic} from './shared/standby-music.mjs';
import {visionService} from './shared/vision-service.mjs';
import './shared/sequence-cache.mjs';
const music=getStandbyMusic(),vision=visionService();music.setActive(true,{fadeSeconds:0});
window.ExhibitionResources={liveRenderers:0,created:0,disposed:0,highWater:0};
let cycle=null,recycling=false;
const shell=window.ExhibitionShell={
 attach(host){if(cycle?.contentWindow===host.view)window.ExperienceHost=host;},
 ready(source){if(source!==cycle?.contentWindow)return;cycle.style.opacity='1';document.body.dataset.exhibitionState='running';recycling=false;window.openingView?.ready();},
 restart(source){if(recycling||source!==cycle?.contentWindow)return;recycling=true;
  document.body.dataset.exhibitionState='renewing';music.setActive(true,{fadeSeconds:1.5});
  const previous=cycle;previous.contentWindow.ExperienceLifecycle?.dispose();window.ExperienceHost=null;vision.reset();
  const count=Number(sessionStorage.getItem('wardrobe-exhibition-visits')||0)+1;sessionStorage.setItem('wardrobe-exhibition-visits',String(count));
  previous.remove();mount();
 }
};
function mount(){
 window.openingView?.begin();
 cycle=document.createElement('iframe');cycle.id='exhibition-cycle';cycle.allow='camera; autoplay';cycle.title='共谋的衣橱 / The Complicit Wardrobe';cycle.src='experience-cycle.html?v=curtain17b';cycle.style.opacity='0';document.body.append(cycle);
 document.body.dataset.exhibitionVisits=sessionStorage.getItem('wardrobe-exhibition-visits')||'0';
}
addEventListener('message',event=>{if(event.origin!==location.origin||event.source!==cycle?.contentWindow)return;if(event.data?.type==='exhibition:ready')shell.ready(event.source);if(event.data?.type==='exhibition:restart')shell.restart(event.source);});
mount();
