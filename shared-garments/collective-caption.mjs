import {GARMENTS_KEY} from './selection.mjs';

export function contributorCount(records){
 const participants=new Set();
 for(const record of Array.isArray(records)?records:[]){
  if(!record?.id||!record.placement||record.synthetic===true||/demonstration/.test(record.source||''))continue;
  const round=Object.values(record.inputs||{}).find(input=>input?.roundId)?.roundId;
  participants.add(round||record.id);
 }
 return participants.size;
}

export function installCollectiveCaption(){
 if(new URLSearchParams(location.search).has('sharedArrival'))return;
 const caption=document.createElement('p');caption.className='wardrobe-history-caption';caption.setAttribute('role','status');caption.setAttribute('translate','no');
 caption.style.cssText='position:fixed;left:50%;bottom:5%;transform:translateX(-50%);z-index:12;margin:0;max-width:85vw;box-sizing:border-box;padding:10px 18px;border-left:2px solid #b69259;background:#24180ed4;color:#e5d0aa;font:14px/1.7 Georgia,Microsoft YaHei,serif;text-align:center;pointer-events:none;opacity:0;transition:opacity .6s';document.body.append(caption);
 function update(){let value=[];try{value=JSON.parse(sessionStorage.getItem(GARMENTS_KEY)||'[]')}catch{}const count=Array.isArray(value)?contributorCount(value):value?.format==='wardrobe-gzip-v1'&&Number.isInteger(value.contributors)?value.contributors:0;caption.textContent=Experience.t(`前面${count}位参与者共同塑造了你看到的形态。`,`${count} ${count===1?'participant':'participants'} before you ${count===1?'has':'have'} helped shape what you see.`);document.body.dataset.previousParticipants=String(count)}
 const storage=event=>{if(event.key===GARMENTS_KEY||event.key===null)update()};
 addEventListener('storage',storage);addEventListener('experience:language',update);addEventListener('shared-wardrobe:updated',update);
 const off=Experience.onActive(active=>{update();caption.style.opacity=active?'1':'0';caption.hidden=!active});update();
 addEventListener('pagehide',()=>{off();removeEventListener('storage',storage);removeEventListener('experience:language',update);removeEventListener('shared-wardrobe:updated',update)},{once:true});
 return caption;
}
