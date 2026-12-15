(() => {
  addEventListener('error',event=>{const error={message:event.message,file:event.filename,line:event.lineno,stack:event.error?.stack||''};const mark=()=>{if(document.body)document.body.dataset.runtimeErrorStack=JSON.stringify(error)};if(document.body)mark();else document.addEventListener('DOMContentLoaded',mark,{once:true});});
  const role = document.currentScript.dataset.role;
  const rootStage = role.split(':')[0];
  let language = localStorage.getItem('wardrobe.language') === 'en' ? 'en' : 'zh';
  let active = window === top || (rootStage === 'standby' && !new URLSearchParams(location.search).has('prewarm'));
  const listeners = new Set(),visualPauses=new Set(),pausedVideos=new Set();
  for(const type of ['pointerdown','keydown'])document.addEventListener(type,event=>{if(!event.isTrusted||!active)return;window.ExperienceFoley?.prime();if(window.ExperienceCamera?.diagnostics.status!=='denied')window.ExperienceCamera?.prime().catch(()=>{});try{top.ExperienceHost?.unlockAudio(rootStage,window);}catch{}},{capture:true,passive:true});
  const api = window.Experience = {
    role,
    get visualsPaused(){return visualPauses.size>0;},
    setVisualPaused(token,value){const before=visualPauses.size>0;if(value)visualPauses.add(token);else visualPauses.delete(token);const paused=visualPauses.size>0;if(before===paused)return;document.documentElement.toggleAttribute("data-visual-paused",paused);if(paused){for(const video of document.querySelectorAll("video"))if(!video.paused){pausedVideos.add(video);video.pause();}}else{for(const video of pausedVideos)if(active&&!document.hidden)video.play().catch(()=>{});pausedVideos.clear();}dispatchEvent(new CustomEvent("experience:visual-pause",{detail:paused}));},
    get active() { return active; },
    get language() { return language; },
    t(zh,en) { return language === 'en' ? en : zh; },
    onActive(callback) { listeners.add(callback); callback(active); return () => listeners.delete(callback); },
    whenActive(callback) { if (active) callback(); else { const fn = value => { if (value) { listeners.delete(fn); callback(); } }; listeners.add(fn); } },
    setActive(value) {
      if (active === value) return;
      active = !!value;
      document.documentElement.dataset.active = String(active);
      for (const callback of listeners) callback(active);
      dispatchEvent(new CustomEvent('experience:active',{detail:active}));
      if (!active) for (const video of document.querySelectorAll('video')) {
        video.pause(); if (video.srcObject) for (const track of video.srcObject.getTracks()) track.enabled = false;
      }
      else for (const video of document.querySelectorAll('video')) if (video.srcObject) {
        for (const track of video.srcObject.getTracks()) track.enabled = true;
        video.play().catch(()=>{});
      }
    },
    ready() {
      document.body.dataset.prepared = 'true';
      parent.postMessage({type:'experience:ready', role}, location.origin);
    },
    navigate(stage) { parent.postMessage({type:'experience:navigate', stage}, location.origin); },
  };
  const dictionary = new Map([
    ['共谋的衣橱','The Complicit Wardrobe'],['月相色盘','Moon Phase Colour Wheel'],
    ['裁缝工作室 · Atelier','Atelier'],['裁缝工作室','Atelier'],['衣橱空间','Wardrobe'],
    ['层叠特写','Layering Study'],['色彩转盘特写','Colour Wheel Study'],['轮廓特写','Silhouette Study'],
    ['启动手势','START GESTURE'],['手势已启用','GESTURE ON'],
    ['层叠','LAYERING'],['色彩','COLOUR'],['材料','MATERIALS'],['轮廓','SILHOUETTE'],
    ['贴身','CLOSE'],['结构','STRUCTURE'],['体积','VOLUME'],['垂坠','DRAPE'],['覆盖','COVER'],
    ['记录个人喜好','SAVE MY PREFERENCES'],['音乐','MUSIC'],['静音','MUTED'],
    ['坐在沙发上','Sit on the sofa'],['恢复站立','Stand up'],['进入下一阶段','Enter the next stage'],
    ['正在载入圆盘…','Preparing the platforms…'],['圆盘载入失败，请刷新重试','Platforms could not load. Please refresh.'],
    ['人物载入失败，请刷新重试','Mannequins could not load. Please refresh.'],
    ['色盘正在载入，请稍候','Preparing the colour wheel. Please wait.'],['纸样正在载入，请稍候','Preparing the patterns. Please wait.'],
    ['轮廓模型正在载入，请稍候','Preparing the silhouette. Please wait.'],
    ['记录未能保存，请检查浏览器存储空间','Unable to save. Please check browser storage.'],
    ['记录未保存，请检查浏览器存储空间','Unable to save. Please check browser storage.'],
    ['共谋的衣橱：橱窗','The Complicit Wardrobe: Window'],
    ['橱窗外，双手贴近玻璃的人偶与街景倒影','Mannequin at the window with reflections of the street'],
    ['从人偶眼中望向窗外，双手前方是阴雨街道、行人与车辆','A view through the mannequin’s eyes towards a rainy street'],
    ['层叠 Layering','Layering'],['色彩 Colour','Colour'],['材料 Materials','Materials'],['轮廓 Silhouette','Silhouette'],
    ['特写空间','Study'],['暖色灯光下的裁缝工作室，纸样墙、色盘、材料册与轮廓工具','Warmly lit atelier with patterns, a colour wheel, fabric swatches and silhouette tools'],
    ['第三部分 · 机械转盘','Mannequin Selection'],['八圆盘 · 空间','Mannequin Carousel'],
    ['共谋的衣橱 · 家具透明渲染置换','The Complicit Wardrobe: Mannequins'],
    ['转盘展示空间','Mannequin Carousel'],['第三部分空间','Mannequin Gallery'],
    ['共谋的衣橱室内空间','Interior mannequin gallery'],['八个旧铜圆盘与暖色室内空间','Eight aged brass platforms in a warmly lit room'],
    ['巨型台灯下的圆形展台空间','Circular platforms beneath the large lamp'],
    ['由指定 Blender 家具模型渲染的灯、秋千和桌子','The lamp, swing and tables'],
    ['随人物一起摆动的秋千','Swing moving with the mannequin'],
    ['让中央红衣人偶转头正视屏幕；移开恢复，回车切换','Turn the central mannequin towards you; move away to reset, Enter to toggle'],
    ['让围巾人偶转头正视屏幕；移开恢复，回车切换','Turn the scarf mannequin towards you; move away to reset, Enter to toggle'],
    ['让石头服装人偶上半身转动并正视屏幕；移开恢复，回车切换','Turn the swing mannequin towards you; move away to reset, Enter to toggle'],
    ['让最右侧人偶转头正视屏幕；移开恢复，回车切换','Turn the far-right mannequin towards you; move away to reset, Enter to toggle'],
    ['让红衣人偶转头正视屏幕；移开恢复，回车切换','Turn the red mannequin towards you; move away to reset, Enter to toggle'],
    ['让黑白衣人偶转头正视屏幕；移开恢复，回车切换','Turn the black-and-white mannequin towards you; move away to reset, Enter to toggle'],
    ['让白衣人偶转脸并切换动作；移开恢复，回车切换','Turn the white mannequin towards you; move away to reset, Enter to toggle'],
    ['倒放蓝裙人偶动作；移开恢复尾帧，回车切换','Move the blue-dress mannequin; move away to reset, Enter to toggle'],
  ]);
  const original = new WeakMap();
  function translate(value) {
    const clean = value.trim();
    if (!clean) return value;
    if (dictionary.has(clean)) return language === 'en' ? dictionary.get(clean) : clean;
    if (/[\u3400-\u9fff]/.test(clean) && /\s\/\s/.test(clean)) {
      const pieces = clean.split(/\s\/\s/);
      if (pieces.length === 2) return language === 'en' ? pieces[1] : pieces[0];
    }
    return value;
  }
  function localize(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.parentElement?.closest('script,style,svg,code,pre')) return;
      const previous = original.get(node);
      const source = !previous || node.textContent !== previous.output ? node.textContent : previous.input;
      const output = translate(source);
      original.set(node,{input:source,output});
      if (node.textContent !== output) node.textContent = output;
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.matches('script,style,svg,code,pre')) return;
    for (const attr of ['aria-label','title','alt']) if (node.hasAttribute(attr)) {
      const key = `i18n${attr.replace(/[^a-z]/g,'')}`;
      const previous = node.dataset[key + 'Output'];
      if (!previous || node.getAttribute(attr) !== previous) node.dataset[key] = node.getAttribute(attr);
      const output = translate(node.dataset[key]);
      node.dataset[key + 'Output'] = output;
      if (node.getAttribute(attr) !== output) node.setAttribute(attr,output);
    }
    for (const child of node.childNodes) localize(child);
  }
  function applyLanguage() {
    const root=document.documentElement;
    if(!root)return;
    root.lang = language === 'en' ? 'en' : 'zh-CN';
    localize(root);
    for (const child of document.querySelectorAll('iframe')) child.contentWindow.postMessage({type:'experience:language',language},location.origin);
    dispatchEvent(new CustomEvent('experience:language',{detail:language}));
  }
  addEventListener('message',event=>{
    if (event.origin !== location.origin || event.source !== parent) return;
    if (event.data?.type === 'experience:active') api.setActive(event.data.active);
    if (event.data?.type === 'experience:language') { language = event.data.language === 'en' ? 'en' : 'zh'; applyLanguage(); }
  });
  document.addEventListener('DOMContentLoaded',()=>{
    const root=document.documentElement;
    if(!root)return;
    root.dataset.active = String(active);
    const style = document.createElement('style');
    style.textContent = `html[data-active="false"] *,html[data-active="false"] *::before,html[data-active="false"] *::after,html[data-visual-paused] *,html[data-visual-paused] *::before,html[data-visual-paused] *::after{animation-play-state:paused!important}
      html[lang="en"] .next-entry-zh,html[lang="zh-CN"] .next-entry-en{display:none}
      .caption small,.brassTab small,.save-preference small,#gestureButton small{display:none!important}
      #gestureButton em{font-style:normal}`;
    document.head.append(style);
    applyLanguage();
    const observer = new MutationObserver(records=>{
      for (const record of records) {
        if (record.type === 'childList') for (const node of record.addedNodes) localize(node);
        else if (record.type === 'characterData') localize(record.target);
        else if (record.type === 'attributes') localize(record.target);
      }
    });
    observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-label','title','alt']});
    addEventListener('pagehide',()=>observer.disconnect(),{once:true});
  });
  addEventListener('pagehide',()=>{for(const video of document.querySelectorAll('video'))if(video.srcObject)for(const track of video.srcObject.getTracks())track.stop();});
})();
