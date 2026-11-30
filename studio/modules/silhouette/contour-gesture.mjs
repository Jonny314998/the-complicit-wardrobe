const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const defaults={amount:0,regionY:.5,side:0,angle:0};
const axes={amount:{dead:.002,rate:.42,min:0,max:1},regionY:{dead:.002,rate:.30,min:.08,max:.92},side:{dead:.004,rate:.75,min:-1,max:1},angle:{dead:.006,rate:1.15}};
const wrap=n=>Math.atan2(Math.sin(n),Math.cos(n));
const copy=value=>Object.fromEntries(Object.keys(defaults).map(key=>[key,Number.isFinite(value?.[key])?value[key]:defaults[key]]));

// Retain the original full-range targets and approach them at a bounded speed.
// A held hand guides the shape; withdrawal immediately freezes the visible result.
export function createContourGesture(initial=defaults,{withdrawMs=2000}={}){
 let control=copy(initial),lastAt=null,active=true,seen=false,present=false,missingAt=null,issued=false,saved=false;
 const phase=()=>saved?'saved':!active?'inactive':missingAt!==null?'withdrawing':present?'adjusting':'awaiting-hand';
 return {
  observe(input,now,visible=control){
   if(!active||saved)return {action:'none',moved:false,control:{...control}};
   if(!input){
    if(!present)return {action:'none',moved:false,control:{...control}};
    control=copy(visible);lastAt=null;present=false;missingAt=now;issued=false;
    return {action:'hold',moved:false,control:{...control}};
   }
   const raw=copy(input);seen=true;present=true;missingAt=null;issued=false;
   const dt=lastAt===null?1/30:clamp((now-lastAt)/1000,0,.12);lastAt=now;let moved=false;
   for(const [key,axis] of Object.entries(axes)){
    const target=key==='angle'?wrap(raw[key]):clamp(raw[key],axis.min,axis.max);
    const delta=key==='angle'?wrap(target-control[key]):target-control[key];
    if(Math.abs(delta)<=axis.dead)continue;
    const step=clamp(delta,-axis.rate*dt,axis.rate*dt);
    const next=key==='angle'?wrap(control[key]+step):clamp(control[key]+step,axis.min,axis.max);
    if(Math.abs(next-control[key])>1e-9)moved=true;
    control[key]=next;
   }
   return {action:moved?'move':'none',moved,control:{...control}};
  },
  tick(now){
   if(!active||!seen||present||missingAt===null||saved||issued||now-missingAt<withdrawMs)return null;
   issued=true;
   return {source:'hand-withdrawn',handAbsentMs:withdrawMs,stableHoldMs:0};
  },
  setActive(value){active=!!value;if(!active){lastAt=null;present=false;missingAt=null;seen=false;issued=false;}},
  markSaved(){saved=true;missingAt=null;},
  restore(value){control=copy(value);lastAt=null;seen=false;present=false;missingAt=null;issued=false;saved=false;},
  state(now=0){return {phase:phase(),control:{...control},remainingMs:missingAt===null?null:Math.max(0,withdrawMs-(now-missingAt))};}
 };
}
