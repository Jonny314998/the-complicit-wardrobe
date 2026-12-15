import './shared/vision-service.mjs';
import {getStandbyMusic} from './shared/standby-music.mjs';
(() => {
  window.AtelierRound.begin();
  const standbyMusic=getStandbyMusic();standbyMusic.setActive(true,{fadeSeconds:0});
  const order = ['standby', 'explore', 'characters', 'studio'];
  const frames = new Map(), ready = new Set(), waiters = new Map();
  let language = localStorage.getItem('wardrobe.language') === 'en' ? 'en' : 'zh';
  let active = 'standby', changing = false;
  let completedCycle=false;
  const t = (zh, en) => language === 'en' ? en : zh;
  const host = window.ExperienceHost = {
    view:window,
    get language() { return language; },
    get active() { return active; },
    isReady(name) { return frames.has(name)&&ready.has(name); },
    report(name, source) {
      if (frames.get(name)?.contentWindow !== source) return;
      ready.add(name); document.body.dataset.prepared = [...ready].join(',');
      for (const task of waiters.get(name) || []){clearTimeout(task.timer);task.resolve();}
      waiters.delete(name);
      if(document.querySelector('#failure').dataset.failedStage===name)document.querySelector('#failure').hidden=true;
      if(name===active){source.postMessage({type:'experience:active',active:true},location.origin);warmFollowing(active);}
      if(name==='standby')parent.postMessage({type:'exhibition:ready'},location.origin);
    },
    navigate,
    unlockAudio(stage,source){const frame=frames.get(stage);if(stage!==active||!frame||!source||(source!==frame.contentWindow&&source.parent!==frame.contentWindow))return;standbyMusic.prime();window.ExperienceFoley?.prime();if(window.ExperienceCamera?.diagnostics.status!=='denied')window.ExperienceCamera?.prime().catch(()=>{});frames.get('characters')?.contentWindow.ExperienceAudio?.prime();frames.get('studio')?.contentWindow.ExperienceAudio?.prime();},
  };
  parent.ExhibitionShell?.attach(host);
  function setLanguage(next) {
    language = next === 'en' ? 'en' : 'zh';
    localStorage.setItem('wardrobe.language', language);
    document.documentElement.lang = language === 'en' ? 'en' : 'zh-CN';
    document.title = t('共谋的衣橱', 'The Complicit Wardrobe');
    document.querySelector('#experience').setAttribute('aria-label', document.title);
    for (const button of document.querySelectorAll('[data-language]')) button.setAttribute('aria-pressed', String(button.dataset.language === language));
    const labels={standby:['橱窗','Window'],explore:['衣橱','Wardrobe'],characters:['人偶','Mannequins'],studio:['工作室','Atelier']};
    document.querySelector('#languages').setAttribute('aria-label',t('语言','Language'));
    for (const [name,frame] of frames) {
      frame.title=t(...labels[name]);
      frame.contentWindow.postMessage({type:'experience:language', language}, location.origin);
    }
    document.body.dataset.language = language;
  }
  let warmTimer=0;
  function warmFollowing(name){clearTimeout(warmTimer);const next=order[order.indexOf(name)+1];if(!next||frames.has(next))return;warmTimer=setTimeout(()=>{if(active===name&&!frames.has(next)){createStage(next,true);setLanguage(language);}},1100);}
  function waitUntilReady(name) {
    if (ready.has(name)) return Promise.resolve();
    return new Promise((resolve,reject) => { if (!waiters.has(name)) waiters.set(name, []);const task={resolve,reject,timer:setTimeout(()=>{waiters.set(name,(waiters.get(name)||[]).filter(item=>item!==task));reject(Error('Scene preparation timed out'));},180000)};waiters.get(name).push(task); });
  }
  function showStageFailure(name){
   const error=document.querySelector('#failure');error.hidden=false;error.dataset.failedStage=name;error.textContent=t('这个场景未能载入，已保留记录。','This scene could not load. Your records are kept.');
   const retry=document.createElement('button');retry.type='button';retry.textContent=t('重新载入此场景','RETRY THIS SCENE');retry.style.cssText='margin-left:14px;padding:9px 15px;background:#2c1d12;color:#ead6b0;border:1px solid #b69561;cursor:pointer';error.append(retry);
   retry.onclick=()=>{error.hidden=true;const old=frames.get(name);old?.contentWindow.ExperienceLifecycle?.dispose();old?.remove();frames.delete(name);ready.delete(name);createStage(name,name!==active);setLanguage(language);if(name!==active)navigate(name);};
  }
  async function navigate(name, source) {
    if (changing || order.indexOf(name) !== order.indexOf(active) + 1 || (source && source !== frames.get(active)?.contentWindow)) return false;
    changing = true; document.body.dataset.pending = name;
    // Keep the current scene on screen until the already warming target is render-ready.
    if(!frames.has(name))createStage(name,true);
    try{await waitUntilReady(name);}catch{changing=false;delete document.body.dataset.pending;showStageFailure(name);return false;}
    const interlude={characters:'02-figures',studio:'04-studio'}[name];
    const previous = frames.get(active), next = frames.get(name);let revealedAt=0;
    const reveal=()=>{
    revealedAt=performance.now();
    previous.contentWindow.postMessage({type:'experience:active', active:false}, location.origin);
    previous.inert = true; previous.setAttribute('aria-hidden','true'); previous.tabIndex = -1;
    previous.classList.add('departing'); previous.classList.remove('active');
    active = name; standbyMusic.setActive(name==='standby'); document.body.dataset.stage = name;
    next.inert = false; next.removeAttribute('aria-hidden'); next.tabIndex = 0;
    next.contentWindow.postMessage({type:'experience:active', active:true}, location.origin);
    next.classList.add('active');
    document.querySelector('#languages').hidden = true;
    };
    if(interlude)await window.StitchTransition.run(interlude,{language,onReveal:reveal});else reveal();
    setTimeout(() => {
      previous.classList.remove('departing');
      next.focus({preventScroll:true}); changing = false; delete document.body.dataset.pending;
      // Release completed WebGL scenes, decoded frames, media and camera tracks.
      // Future scenes remain resident and ready; the flow is intentionally forward-only.
      previous.contentWindow.ExperienceLifecycle?.dispose();previous.remove(); frames.delete(previous.dataset.stage);ready.delete(previous.dataset.stage);document.body.dataset.prepared=[...ready].join(',');warmFollowing(active);
    // The stage fade starts in reveal(), beneath the stitched overlay's exit.
    // Wait only for the remainder; keep the complete 850ms CSS fade plus guard.
    }, Math.max(0,920-(performance.now()-revealedAt)));
    return true;
  }
  function createStage(name,prewarm=false){
    ready.delete(name);
    const frame=document.createElement('iframe');frame.className='stage';frame.dataset.stage=name;
    frame.title={standby:'橱窗 / Window',explore:'衣橱 / Wardrobe',characters:'人偶 / Mannequins',studio:'工作室 / Atelier'}[name];
    frame.allow='autoplay; camera';frame.loading='eager';
    if(name===active&&!prewarm)frame.classList.add('active');else{frame.inert=true;frame.setAttribute('aria-hidden','true');frame.tabIndex=-1;}
    frames.set(name,frame);frame.src=`${name}/index.html${prewarm?'?prewarm=1':''}`;document.querySelector('#experience').append(frame);const timer=setTimeout(()=>{if(frames.get(name)===frame&&!ready.has(name)&&(active===name||document.body.dataset.pending===name))showStageFailure(name);},180000);frame.addEventListener('load',()=>{if(ready.has(name))clearTimeout(timer);},{once:true});window.ExperienceLifecycle?.onDispose(()=>clearTimeout(timer));return frame;
  }
  async function restart(source){
    if(changing||!completedCycle||active!=='studio'||source!==frames.get('studio')?.contentWindow)return false;
    // A fresh document per visitor bounds worker, decoder, audio and WebGL
    // lifetimes for all-day exhibitions. sessionStorage keeps every garment.
    changing=true;if(parent!==window&&parent.ExhibitionShell){parent.postMessage({type:'exhibition:restart'},location.origin);return true;}
    window.ExperienceVision?.close();window.ExperienceLifecycle?.dispose();
    const visitCount=Number(sessionStorage.getItem('wardrobe-exhibition-visits')||0)+1;
    sessionStorage.setItem('wardrobe-exhibition-visits',String(visitCount));
    location.replace(location.href);return true;
  }
  window.addEventListener('message', event => {
    if (event.origin !== location.origin) return;
    const name = [...frames].find(([,frame]) => frame.contentWindow === event.source)?.[0];
    if (!name) return;
    if (event.data?.type === 'experience:ready') host.report(name, event.source);
    if (event.data?.type === 'experience:navigate') navigate(event.data.stage, event.source);
    if(event.data?.type==='experience:cycle-complete'&&name==='studio'&&active==='studio'){completedCycle=true;if(!frames.has('standby'))createStage('standby',true);}
    if(event.data?.type==='experience:restart')restart(event.source);
    if (event.data?.type === 'experience:error') {
      for(const task of waiters.get(name)||[]){clearTimeout(task.timer);task.reject(Error('Scene preparation failed'));}waiters.delete(name);showStageFailure(name);
    }
  });
  // Let the standby image/video become visible before starting GPU preparation.
  // report('standby') schedules the existing staged prewarm after its first paint.
  createStage('standby');
  for (const button of document.querySelectorAll('[data-language]')) button.addEventListener('click', () => setLanguage(button.dataset.language));
  for(const type of ['pointerdown','keydown'])document.addEventListener(type,event=>{if(event.isTrusted)host.unlockAudio(active,frames.get(active)?.contentWindow);},{capture:true,passive:true});
  setLanguage(language);
})();
