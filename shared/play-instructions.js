(()=>{
 const copy={
  explore:[['点击地面逐步前行，移动鼠标环视。','点击沙发坐下；走到绿色帘子前，点击光圈进入人偶空间。'],['Click the floor to walk; move the mouse to look around.','Select the sofa to sit, or the light by the green curtain to enter the mannequin room.']],
  '02-figures':[['将鼠标移向人偶，观察它的回应。','点击画面确认这一次的偏好，再看看转盘中的另一种排列。'],['Move the mouse over a figure and notice its response.','Click to confirm this first impression, then see the figures in a new arrangement.']],
  '03-carousel':[['同样的人偶会在转盘上轮流来到前方。','再观察一次，点击画面确认本轮选择并进入工作室。'],['The same figures take turns at the front of the carousel.','Look again, then click to confirm this round and enter the atelier.']],
  '04-studio':[['点击四处工具，选择色彩、轮廓、层叠和材料；顺序自由。','确认后仍可返回调整，生成前会一起回看这四项选择。'],['Use the four tools to choose colour, silhouette, layers and fabric, in any order.','You can revisit each tool and review all four choices before stitching.']],
  '05-layering':[['张掌展开，捏合抓取：上移置前、下移置后，移出两侧可移除。','握拳恢复；收回手确认。旁边的样衣沿用你已选的颜色和布料。'],['Open your palm to spread the layers. Pinch and move up/front, down/back, or sideways/remove.','Make a fist to restore; withdraw your hand to confirm. The working garment uses your colour and fabric.']],
  '06-colour':[['按住或拖动三圈：内圈选颜色，中圈调明暗，外圈调冷暖。','逐一调整三圈后松开可确认，也可点击“记录个人喜好”。'],['Hold or drag the rings: inner/colour, middle/lightness, outer/warmth.','Adjust all three and release to confirm, or select Save my preferences.']],
  '07-silhouette':[['开合并移动拇指与食指，轮廓随你的手势速度变化。','停手或收回手满2秒自动保存；保存前重新移动手势可继续调整。'],['Open, close and move your thumb and index finger; the silhouette follows your movement.','Hold still or withdraw your hand for 2 seconds to save. Move again before saving to keep adjusting.']],
  '08-material':[['翻开现场的实体布料册，触摸并选择一块布料。','取出布样扫描标签，或点击屏幕册上的对应布样；保存成功后自动确认。'],['Open the physical fabric book beside you; touch and choose a fabric sample.','Scan its tag, or click the matching swatch on screen. A successful save confirms it.']],
  '09-generate':[['四项选择正在缝合成同一件衣服。','看着颜色、布料、轮廓与外层衣片逐步结合。'],['Your four choices are being stitched into one garment.','Watch its colour, fabric, shape and outer layers come together.']],
  '10-shared':[['新衣服将挂入共享衣橱的空位。','随后请看镜头跟随的两件旧衣：一件更显眼，另一件逐渐退入阴影。'],['Your garment will hang in an empty place in the shared wardrobe.','Then follow the camera: one existing garment becomes more visible, while another recedes.']]
 };
 if((()=>{try{return new URL(top.location.href).searchParams.get('nfc')!=='1'}catch{return true}})()) copy['08-material']=[['点击页码翻看布料册。','点击喜欢的布样，保存后自动返回工作室。'],['Use the page numbers to browse the fabric book.','Click a swatch to save it and return to the atelier.']];
 window.AtelierInstructions={get(id,language){return copy[id]?.[language==='en'?1:0]||[]}};
 const role=document.currentScript?.dataset.role||'',map={characters:'02-figures',studio:'04-studio','studio:layering':'05-layering','studio:colour':'06-colour','studio:silhouette':'07-silhouette','studio:materials':'08-material',explore:'explore'};
 if(!map[role])return;
 function init(){
  const guide=document.createElement('aside');guide.className='play-instructions';guide.setAttribute('aria-label','操作方法 / How to play');guide.setAttribute('translate','no');document.body.append(guide);
  const style=document.createElement('style');style.textContent='.play-instructions{position:fixed;top:22px;left:24px;z-index:18;max-width:min(760px,calc(100vw - 280px));padding:10px 14px 11px;background:linear-gradient(100deg,#24190ee8,#24190eb0);border-left:2px solid #b3915b;color:#ead7b7;box-shadow:0 4px 16px #0002;font:15px/1.75 Georgia,"Microsoft YaHei",serif;pointer-events:none;transition:opacity .6s}.play-instructions p{margin:0}.play-instructions p+p{color:#c9b592;font-size:14px;margin-top:2px}.play-instructions[hidden]{display:none}body[data-module]:not([data-module="room"])>.play-instructions{display:none}body[data-shared-phase]>.play-instructions{display:none}body[data-module="room"]>.play-instructions{display:block}body[data-shared-phase="wardrobe"]>.play-instructions{display:none}@media(max-width:650px){.play-instructions{top:12px;left:12px;max-width:calc(100vw - 30px);font-size:13px;padding:7px 10px}.play-instructions p+p{font-size:12px}}';document.head.append(style);
  const update=()=>{const id=role==='characters'&&document.body.dataset.transition==='complete'?'03-carousel':map[role],language=window.Experience?.language||'zh',lines=window.AtelierInstructions.get(id,language);guide.replaceChildren(...lines.map(line=>{const p=document.createElement('p');p.textContent=line;return p}));guide.hidden=role==='explore'&&new URLSearchParams(location.search).has('sharedArrival')};
  addEventListener('experience:language',update);addEventListener('atelier:choices-updated',update);if(role==='characters')new MutationObserver(update).observe(document.body,{attributes:true,attributeFilter:['data-transition']});update();
  if(role==='explore'){let actions=0;const fade=()=>{if(++actions>=3)guide.style.opacity='0'};document.addEventListener('pointerdown',fade,{passive:true});}
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
