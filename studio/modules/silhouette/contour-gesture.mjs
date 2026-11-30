const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const defaults={amount:0,regionY:.5,side:0,angle:0};
const axes={amount:{min:0,max:1},regionY:{min:.08,max:.92},side:{min:-1,max:1},angle:{}};
const wrap=n=>Math.atan2(Math.sin(n),Math.cos(n));
const copy=value=>Object.fromEntries(Object.keys(defaults).map(key=>[key,Number.isFinite(value?.[key])?value[key]:defaults[key]]));

// Hand coordinates are the target: there is no imposed movement speed.
// The renderer provides only short interpolation between camera samples.
export function createContourGesture(initial=defaults,{withdrawMs=2000,lossGraceMs=120}={}){
 let control=copy(initial),active=true,seen=false,present=false,missingAt=null,held=false,issued=false,saved=false;
 const phase=()=>saved?'saved':!active?'inactive':missingAt!==null?'withdrawing':present?'adjusting':'awaiting-hand';
 return {
  observe(input,now,visible=control){
   if(!active||saved)return {action:'none',moved:false,control:{...control}};
   if(!input){
    if(present){control=copy(visible);present=false;missingAt=now;issued=false;held=false;}
    if(missingAt!==null&&!held&&now-missingAt>=lossGraceMs){held=true;control=copy(visible);return {action:'hold',moved:false,control:{...control}};}
    return {action:'none',moved:false,control:{...control}};
   }
   const raw=copy(input);seen=true;present=true;missingAt=null;issued=false;held=false;let moved=false;
   for(const [key,axis] of Object.entries(axes)){
    const target=key==='angle'?wrap(raw[key]):clamp(raw[key],axis.min,axis.max);
    const delta=key==='angle'?wrap(target-control[key]):target-control[key];
    if(Math.abs(delta)>1e-9)moved=true;
    control[key]=target;
   }
   return {action:moved?'move':'none',moved,control:{...control}};
  },
  tick(now){
   if(!active||!seen||present||missingAt===null||saved||issued||now-missingAt<withdrawMs)return null;
   issued=true;
   return {source:'hand-withdrawn',handAbsentMs:withdrawMs,stableHoldMs:0};
  },
  setActive(value){active=!!value;if(!active){present=false;missingAt=null;seen=false;issued=false;held=false;}},
  markSaved(){saved=true;missingAt=null;held=true;},
  restore(value){control=copy(value);seen=false;present=false;missingAt=null;issued=false;saved=false;held=false;},
  state(now=0){return {phase:phase(),control:{...control},remainingMs:missingAt===null?null:Math.max(0,withdrawMs-(now-missingAt))};}
 };
}
