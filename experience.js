import './shared/vision-service.mjs';
import {getStandbyMusic} from './shared/standby-music.mjs';
(() => {
  window.AtelierRound.begin();
  const standbyMusic=getStandbyMusic();standbyMusic.setActive(true,{fadeSeconds:0});
  const order = ['standby', 'explore', 'characters', 'studio'];
  const frames = new Map(), ready = new Set(), waiters = new Map();
  const preview=document.querySelector('#arrival-preview'),failure=document.querySelector('#failure');
  let entryProgress,entryEnd,entryFailure=null;
  const deferredFailures=new Map();
  const transfer=document.createElement('div');
  transfer.id='scene-transfer';transfer.hidden=true;transfer.setAttribute('role','status');
  transfer.style.cssText="position:fixed;bottom:5%;left:50%;transform:translateX(-50%);z-index:9;max-width:85vw;padding:10px 18px;border-left:2px solid #b69259;background:#24180ed4;color:#e5d0aa;font:14px/1.7 Georgia,'Microsoft YaHei',serif;letter-spacing:.07em;pointer-events:none;text-align:center";
  document.body.append(transfer);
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
      deferredFailures.delete(name);
      ready.add(name); document.body.dataset.prepared = [...ready].join(',');
      for (const task of waiters.get(name) || []){clearTimeout(task.timer);task.resolve();}
      waiters.delete(name);
      if(!failure.hidden&&failure.dataset.failedStage===name){
        failure.hidden=true;
        // A late load can finish after the wait timer gave the visitor a retry.
        // Resume only that requested handoff, never a background preload.
        if(!changing&&name!==active&&(name==='characters'||name==='studio'))queueMicrotask(()=>navigate(name));
      }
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
    if(deferredFailures.has(name))return Promise.reject(deferredFailures.get(name));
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
  function stageFailed(name,reason){
    if(ready.has(name))return;
    const cause=Error(reason||'network');
    deferredFailures.set(name,cause);
    for(const task of waiters.get(name)||[]){clearTimeout(task.timer);task.reject(cause);}
    waiters.delete(name);
  }
  function replaceStage(name){
    const old=frames.get(name);
    frames.delete(name);ready.delete(name);deferredFailures.delete(name);
    try{old?.contentWindow.ExperienceLifecycle?.dispose();}catch{}
    old?.remove();
    if(name==='studio')top.ExperienceVision?.reset();
    createStage(name,true);setLanguage(language);
  }
  async function awaitTransfer(name){
    if(ready.has(name))return;
    let last='',lastChange=performance.now();
    function progress(){
      const doc=frames.get(name)?.contentDocument;
      const count=name==='characters' ? top.ExperienceSequenceCache?.diagnostics.images||0 :
        (doc?.body?.dataset.preparedModules||'').split(',').filter(Boolean).length;
      const label=name==='characters'?t('正在准备人偶空间','Preparing the mannequin room'):t('正在准备工作室','Preparing the atelier');
      const message=label+'…'+(count>0?'  ·  '+count+' / '+(name==='characters'?252:4):'');
      if(message!==last){
        transfer.textContent=message;last=message;lastChange=performance.now();
        if(!failure.hidden&&failure.dataset.failedStage===name){failure.hidden=true;transfer.hidden=false;}
        for(const task of waiters.get(name)||[])task.renew();
      }
      if(performance.now()-lastChange>45000&&failure.hidden){
        showStageFailure(name,Error('slow'));
      }
    }
    const show=setTimeout(()=>{progress();transfer.hidden=false;},450);
    const updates=setInterval(progress,750);
    try{
      // A prewarm error must never move the visitor out of the active scene.
      // Retry only the requested destination, never repeat the user's click.
      let retried=false;
      for(;;){
        try{await waitUntilReady(name);break;}
        catch(error){
          if(!deferredFailures.has(name)||(retried&&error.message!=='manual'))throw error;
          retried=true;
          replaceStage(name);last='';failure.hidden=true;
          progress();transfer.hidden=false;
        }
      }
    }finally{
      clearTimeout(show);clearInterval(updates);transfer.hidden=true;
      if(failure.dataset.failedStage===name)failure.hidden=true;
    }
  }
  function showStageFailure(name,cause){
   const error=document.querySelector('#failure');error.hidden=false;error.dataset.failedStage=name;error.textContent=t('这个场景未能载入，已保留记录。','This scene could not load. Your records are kept.');
   if(name==='explore')error.textContent=cause?.message==='graphics'
    ?t('衣橱需要 WebGL 2，请开启浏览器图形加速并重启浏览器。','WebGL 2 is required. Enable graphics acceleration and restart the browser.')
    :t('衣橱载入中断，请检查网络后重试。','Loading was interrupted. Check your connection and try again.');
   const retry=document.createElement('button');retry.type='button';retry.textContent=t('重新载入此场景','RETRY THIS SCENE');retry.style.cssText='margin-left:14px;padding:9px 15px;background:#2c1d12;color:#ead6b0;border:1px solid #b69561;cursor:pointer';error.append(retry);
   if(cause?.message==='slow'){
     transfer.hidden=true;
     error.firstChild.textContent=t('载入较慢，可继续等待或重试。','Loading is taking longer. You can wait or retry.');
     retry.onclick=()=>{error.hidden=true;stageFailed(name,'manual');};
   }else retry.onclick=()=>{
     if(changing)return;
     error.hidden=true;
     if(name==='standby'){parent.location.reload();return;}
     if(name!=='explore'&&!ready.has(name))replaceStage(name);
     navigate(name);
   };
  }
  async function navigate(name, source) {
    if (changing || order.indexOf(name) !== order.indexOf(active) + 1 || (source && source !== frames.get(active)?.contentWindow)) return false;
    changing = true; document.body.dataset.pending = name;
    if(name==='explore')top.ExhibitionLabels?.warm(language,['02-figures','03-carousel','04-studio']);
    if(name==='studio')top.ExhibitionLabels?.warm(language,['05-layering','06-colour','07-silhouette','08-material','09-generate','10-shared']);
    if(name==='explore'){
      failure.hidden=true;
      if(entryFailure && entryFailure.message!=='graphics')discardRoom();
      entryPending(true);
    }
    // Keep the current scene on screen until the already warming target is render-ready.
    if(!frames.has(name))createStage(name,true);
    try{
      if(name==='explore')await waitUntilReady(name);
      else await awaitTransfer(name);
    }catch(cause){
      changing=false;delete document.body.dataset.pending;
      if(name==='explore'){entryPending(false);discardRoom();}
      showStageFailure(name,cause);return false;
    }
    const interlude={characters:'02-figures',studio:'04-studio'}[name];
    const previous = frames.get(active), next = frames.get(name);let revealedAt=0;
    if(name==='characters')await previous.contentWindow.finishCurtainApproach?.();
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
    url.searchParams.set('v','labels17d');
    frame.src=url.href;document.querySelector('#experience').append(frame);
    if(name==='explore'){
      frame.addEventListener('load',()=>{
        if(frames.get(name)!==frame || ready.has(name))return;
        if(!frame.contentDocument?.querySelector('#arrival'))roomFailed('network');
      },{once:true});
      return frame;
    }
    if(name!=='standby')frame.addEventListener('load',()=>{
      if(frames.get(name)===frame&&!frame.contentDocument?.querySelector(name==='studio'?'#room':'#space'))stageFailed(name,'network');
    },{once:true});
    return frame;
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
      if(name==='standby'){if(active==='standby')parent.openingView?.retry();return;}
      stageFailed(name,event.data.reason);
    }
  });
  // Let the standby image/video become visible before starting GPU preparation.
  // report('standby') schedules the existing staged prewarm after its first paint.
  createStage('standby');
  for (const button of document.querySelectorAll('[data-language]')) button.addEventListener('click', () => setLanguage(button.dataset.language));
  for(const type of ['pointerdown','keydown'])document.addEventListener(type,event=>{if(event.isTrusted)host.unlockAudio(active,frames.get(active)?.contentWindow);},{capture:true,passive:true});
  setLanguage(language);
})();
