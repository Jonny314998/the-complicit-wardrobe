globalThis.__layeringIntroActive=true;

const intro=document.querySelector('#introScene');
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const previewStage=new URLSearchParams(location.search).get('intro');
const holdMs=reduceMotion?500:1500;
const liftMs=reduceMotion?320:2050;
const morphMs=reduceMotion?260:1050;

function beginTransition(){
  document.body.classList.add('intro-lifting');
  setTimeout(()=>{
    document.body.classList.add('intro-morphing');
    setTimeout(()=>{
      document.body.classList.remove('intro-active','intro-lifting','intro-morphing');
      globalThis.__layeringIntroActive=false;
      intro?.remove();
      dispatchEvent(new CustomEvent('layering:intro-complete'));
    },morphMs);
  },liftMs);
}

Experience.whenActive(()=>{
  if(previewStage==='hold')return;
  if(previewStage==='lift'){document.body.classList.add('intro-lifting');return}
  setTimeout(beginTransition,holdMs);
},{once:true});
