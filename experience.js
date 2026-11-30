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
    get language() { return language; },
    get active() { return active; },
    isReady(name) { return ready.has(name); },
    report(name, source) {
      if (frames.get(name)?.contentWindow !== source) return;
      ready.add(name); document.body.dataset.prepared = [...ready].join(',');
      for (const resolve of waiters.get(name) || []) resolve();
      waiters.delete(name);
    },
    navigate,
    unlockAudio(stage,source){const frame=frames.get(stage);if(stage!==active||!frame||!source||(source!==frame.contentWindow&&source.parent!==frame.contentWindow))return;standbyMusic.prime();window.ExperienceFoley?.prime();if(window.ExperienceCamera?.diagnostics.status!=='denied')window.ExperienceCamera?.prime().catch(()=>{});frames.get('characters')?.contentWindow.ExperienceAudio?.prime();frames.get('studio')?.contentWindow.ExperienceAudio?.prime();},
  };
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
  function waitUntilReady(name) {
    if (ready.has(name)) return Promise.resolve();
    return new Promise(resolve => { if (!waiters.has(name)) waiters.set(name, []); waiters.get(name).push(resolve); });
  }
  async function navigate(name, source) {
    if (changing || order.indexOf(name) !== order.indexOf(active) + 1 || (source && source !== frames.get(active)?.contentWindow)) return false;
    changing = true; document.body.dataset.pending = name;
    // Keep the current scene on screen until the already warming target is render-ready.
    await waitUntilReady(name);
    const interlude={characters:'02-figures',studio:'04-studio'}[name];
    const previous = frames.get(active), next = frames.get(name);
    const reveal=()=>{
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
      previous.remove(); frames.delete(previous.dataset.stage);
    }, 920);
    return true;
  }
  function createStage(name,prewarm=false){
    ready.delete(name);
    const frame=document.createElement('iframe');frame.className='stage';frame.dataset.stage=name;
    frame.title={standby:'橱窗 / Window',explore:'衣橱 / Wardrobe',characters:'人偶 / Mannequins',studio:'工作室 / Atelier'}[name];
    frame.allow='autoplay; camera';frame.loading='eager';
    if(name===active&&!prewarm)frame.classList.add('active');else{frame.inert=true;frame.setAttribute('aria-hidden','true');frame.tabIndex=-1;}
    frames.set(name,frame);frame.src=`${name}/index.html${prewarm?'?prewarm=1':''}`;document.querySelector('#experience').append(frame);return frame;
  }
  async function restart(source){
    if(changing||!completedCycle||active!=='studio'||source!==frames.get('studio')?.contentWindow)return false;
    changing=true;await waitUntilReady('standby');
    const next=frames.get('standby'),previous=[...frames.values()].filter(frame=>frame!==next);
    for(const frame of previous){frame.contentWindow.postMessage({type:'experience:active',active:false},location.origin);frame.inert=true;frame.setAttribute('aria-hidden','true');frame.classList.add('departing');frame.classList.remove('active');frames.delete(frame.dataset.stage);ready.delete(frame.dataset.stage);}
    // Garments live in sessionStorage for the entire tab. Only the next visitor's
    // confirmations reset; previous journal entries cannot become their choices.
    window.AtelierRound.begin();
    completedCycle=false;active='standby';standbyMusic.setActive(true,{fadeSeconds:1.5});document.body.dataset.stage='standby';next.inert=false;next.removeAttribute('aria-hidden');next.tabIndex=0;next.classList.add('active');next.contentWindow.postMessage({type:'experience:active',active:true},location.origin);document.querySelector('#languages').hidden=false;
    for(const name of order.slice(1))createStage(name);
    setLanguage(language);document.body.dataset.prepared=[...ready].join(',');
    setTimeout(()=>{for(const frame of previous)frame.remove();changing=false;next.focus({preventScroll:true});},920);return true;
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
      const error = document.querySelector('#failure');
      error.hidden = false; error.textContent = t('场景准备未完成，请刷新重试。', 'The scene could not be prepared. Please refresh to retry.');
    }
  });
  for(const name of order)createStage(name);
  for (const button of document.querySelectorAll('[data-language]')) button.addEventListener('click', () => setLanguage(button.dataset.language));
  for(const type of ['pointerdown','keydown'])document.addEventListener(type,event=>{if(event.isTrusted)host.unlockAudio(active,frames.get(active)?.contentWindow);},{capture:true,passive:true});
  setLanguage(language);
})();
