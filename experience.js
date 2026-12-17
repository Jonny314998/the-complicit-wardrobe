import './shared/vision-service.mjs';
import {getStandbyMusic} from './shared/standby-music.mjs';
(() => {
  window.AtelierRound.begin();
  const standbyMusic=getStandbyMusic();standbyMusic.setActive(true,{fadeSeconds:0});
  const order = ['standby', 'explore', 'characters', 'studio'];
  const frames = new Map(), ready = new Set(), waiters = new Map();
  const preview=document.querySelector('#arrival-preview'),failure=document.querySelector('#failure');
  let entryProgress,entryEnd,entryFailure=null;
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
  function warmFollowing(name){clearTimeout(warmTimer);const next=order[order.indexOf(name)+1];if(!next||frames.has(next))return;warmTimer=setTimeout(()=>{if(active===name&&!frames.has(next)){createStage(next,true);setLanguage(language);}},name==='standby'?220:1100);}
  function entryPending(pending){
    frames.get('standby')?.contentWindow.postMessage({type:'experience:entry-pending',pending},location.origin);
    clearInterval(entryProgress);clearTimeout(entryEnd);
    if(!pending){
      preview.classList.remove('shown');
      entryEnd=setTimeout(()=>{preview.hidden=true;preview.firstElementChild.textContent='';delete document.body.dataset.arriving;},600);
      return;
    }
    if(ready.has('explore'))return;
    preview.hidden=false;
    let lastBytes=-1;
    function update(){
      const transfer=top.ExhibitionModel?.progress;
      let label=t('正在准备衣橱…','Preparing the wardrobe…');
      if(transfer){
        const {loaded,size,attempt}=transfer;
        if(loaded!==lastBytes){
          lastBytes=loaded;
          for(const task of waiters.get('explore')||[])task.renew();
        }
        if(loaded<size){
          label=attempt>1?t('正在重新连接','Reconnecting'):t('正在载入衣橱','Loading the wardrobe');
          if(loaded>0)label+=' · '+Math.floor(100*loaded/size)+'%';
        }
      }
      if(preview.firstElementChild.textContent!==label)preview.firstElementChild.textContent=label;
    }
    update();entryProgress=setInterval(update,300);
    requestAnimationFrame(()=>{if(document.body.dataset.pending==='explore'&&!ready.has('explore'))preview.classList.add('shown')});
  }
  function discardRoom(){
    const room=frames.get('explore');
    frames.delete('explore');ready.delete('explore');
    try{room?.contentWindow.ExperienceLifecycle?.dispose();}catch{}
    room?.remove();entryFailure=null;
  }
  function waitUntilReady(name) {
    if (ready.has(name)) return Promise.resolve();
    if(name==='explore'&&entryFailure)return Promise.reject(entryFailure);
    return new Promise((resolve,reject) => {
      if(!waiters.has(name))waiters.set(name,[]);
      const task={resolve,reject,renew(){
        clearTimeout(task.timer);
        task.timer=setTimeout(()=>{
          waiters.set(name,(waiters.get(name)||[]).filter(item=>item!==task));
          reject(Error('Scene preparation timed out'));
        },name==='explore'?75000:180000);
      }};
      task.renew();waiters.get(name).push(task);
    });
  }
  function showStageFailure(name,cause){
   const error=document.querySelector('#failure');error.hidden=false;error.dataset.failedStage=name;error.textContent=t('这个场景未能载入，已保留记录。','This scene could not load. Your records are kept.');
   if(name==='explore')error.textContent=cause?.message==='graphics'
    ?t('衣橱需要 WebGL 2，请开启浏览器图形加速并重启浏览器。','WebGL 2 is required. Enable graphics acceleration and restart the browser.')
    :t('衣橱载入中断，请检查网络后重试。','Loading was interrupted. Check your connection and try again.');
   const retry=document.createElement('button');retry.type='button';retry.textContent=t('重新载入此场景','RETRY THIS SCENE');retry.style.cssText='margin-left:14px;padding:9px 15px;background:#2c1d12;color:#ead6b0;border:1px solid #b69561;cursor:pointer';error.append(retry);
   retry.onclick=()=>{error.hidden=true;if(name==='explore'){navigate(name);return;}const old=frames.get(name);old?.contentWindow.ExperienceLifecycle?.dispose();old?.remove();frames.delete(name);ready.delete(name);createStage(name,name!==active);setLanguage(language);if(name!==active)navigate(name);};
  }
  async function navigate(name, source) {
    if (changing || order.indexOf(name) !== order.indexOf(active) + 1 || (source && source !== frames.get(active)?.contentWindow)) return false;
    changing = true; document.body.dataset.pending = name;
    if(name==='explore'){
      failure.hidden=true;
      if(entryFailure && entryFailure.message!=='graphics')discardRoom();
      entryPending(true);
    }
    // Keep the current scene on screen until the already warming target is render-ready.
    if(!frames.has(name))createStage(name,true);
    try{await waitUntilReady(name);}catch(cause){
      changing=false;delete document.body.dataset.pending;
      if(name==='explore'){entryPending(false);discardRoom();}
      showStageFailure(name,cause);return false;
    }
    const interlude={characters:'02-figures',studio:'04-studio'}[name];
    const previous = frames.get(active), next = frames.get(name);let revealedAt=0;
    const reveal=()=>{
    revealedAt=performance.now();
    if(name==='explore'&&preview.classList.contains('shown'))document.body.dataset.arriving='true';
    previous.contentWindow.postMessage({type:'experience:active', active:false}, location.origin);
    previous.inert = true; previous.setAttribute('aria-hidden','true'); previous.tabIndex = -1;
    previous.classList.add('departing'); previous.classList.remove('active');
    active = name; standbyMusic.setActive(name==='standby'); document.body.dataset.stage = name;
    next.inert = false; next.removeAttribute('aria-hidden'); next.tabIndex = 0;
    next.contentWindow.postMessage({type:'experience:active', active:true}, location.origin);
    next.classList.add('active');
    if(name==='explore')entryPending(false);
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
    frames.set(name,frame);
    const url=new URL(name+'/index.html',location.href);
    if(prewarm)url.searchParams.set('prewarm','1');
    if(name==='standby'||name==='explore')url.searchParams.set('v','entry17');
    frame.src=url.href;document.querySelector('#experience').append(frame);
    if(name==='explore'){
      frame.addEventListener('load',()=>{
        if(frames.get(name)!==frame || ready.has(name))return;
        if(!frame.contentDocument?.querySelector('#arrival'))roomFailed('network');
      },{once:true});
      return frame;
    }
    const timer=setTimeout(()=>{if(frames.get(name)===frame&&!ready.has(name)&&(active===name||document.body.dataset.pending===name))showStageFailure(name);},180000);frame.addEventListener('load',()=>{if(ready.has(name))clearTimeout(timer);},{once:true});window.ExperienceLifecycle?.onDispose(()=>clearTimeout(timer));return frame;
  }
  function roomFailed(reason){
    entryFailure=Error(reason||'network');
    for(const task of waiters.get('explore')||[]){clearTimeout(task.timer);task.reject(entryFailure);}
    waiters.delete('explore');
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
      if(name==='explore'){roomFailed(event.data.reason);return;}
      if(name==='standby'&&active==='standby')parent.openingView?.retry();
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
