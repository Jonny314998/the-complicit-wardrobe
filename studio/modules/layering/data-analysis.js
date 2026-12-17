const RECORDS_KEY='public-wardrobe-layering-records-v1';
const AGGREGATE_KEY='public-wardrobe-layering-aggregate-v1';
const LAYERS=['close','structure','volume','drape','cover'];
const MAX_RECORDS=1000;

const readJson=(key,fallback)=>{
  try{return JSON.parse(localStorage.getItem(key)||'null')??fallback}catch{return fallback}
};
const createId=()=>globalThis.crypto?.randomUUID?.()||`layering-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const createSession=()=>({
  id:createId(),
  startedAt:null,
  actionCount:0,
  actions:{open_fan:0,pinch_start:0,remove:0,move_front:0,move_back:0,select_front:0},
  touchedLayers:new Set(),
});
let session=createSession();

function currentState(){
  const order=(document.body.dataset.order||LAYERS.join(',')).split(',').filter(Boolean);
  const removed=(document.body.dataset.removed||'').split(',').filter(Boolean);
  const visible=order.filter(id=>!removed.includes(id));
  return{order,visible,removed,front:visible.at(-1)||null};
}

function buildAggregate(records){
  const layerStats=Object.fromEntries(LAYERS.map(id=>[id,{kept:0,removed:0,front:0,rankTotal:0,rankSamples:0}]));
  const combinations={};
  const pairwisePrecedence={};
  for(const record of records){
    const {visible=[],removed=[],front=null}=record.final||{};
    const combination=LAYERS.filter(id=>visible.includes(id)).join('|')||'none';
    combinations[combination]=(combinations[combination]||0)+1;
    for(const id of LAYERS){
      if(visible.includes(id))layerStats[id].kept++;
      if(removed.includes(id))layerStats[id].removed++;
      if(front===id)layerStats[id].front++;
    }
    visible.forEach((id,index)=>{
      if(!layerStats[id])return;
      layerStats[id].rankTotal+=visible.length===1?1:index/(visible.length-1);
      layerStats[id].rankSamples++;
      for(let lower=0;lower<index;lower++){
        const key=`${id}>${visible[lower]}`;
        pairwisePrecedence[key]=(pairwisePrecedence[key]||0)+1;
      }
    });
  }
  const totalSessions=records.length;
  for(const stats of Object.values(layerStats)){
    stats.selectionRate=totalSessions?stats.kept/totalSessions:0;
    stats.removalRate=totalSessions?stats.removed/totalSessions:0;
    stats.frontRate=totalSessions?stats.front/totalSessions:0;
    stats.averageNormalizedRank=stats.rankSamples?stats.rankTotal/stats.rankSamples:0;
    delete stats.rankTotal;delete stats.rankSamples;
  }
  const topCombinations=Object.entries(combinations).sort((a,b)=>b[1]-a[1]).map(([layers,count])=>({layers:layers==='none'?[]:layers.split('|'),count}));
  return{schemaVersion:1,module:'layering',generatedAt:new Date().toISOString(),totalSessions,layerStats,topCombinations,pairwisePrecedence};
}

function writeRecords(records){
  const trimmed=records.slice(-MAX_RECORDS);
  const aggregate=buildAggregate(trimmed);
  try{
    localStorage.setItem(RECORDS_KEY,JSON.stringify(trimmed));
    localStorage.setItem(AGGREGATE_KEY,JSON.stringify(aggregate));
  }catch{document.body.dataset.historyWarning='archive-storage';}
  dispatchEvent(new CustomEvent('public-wardrobe:selection',{detail:trimmed.at(-1)}));
  dispatchEvent(new CustomEvent('public-wardrobe:data-saved',{detail:aggregate}));
  return aggregate;
}

function finalize(reason,stateOverride){
  if(!session.startedAt||session.actionCount===0)return null;
  const final=stateOverride||currentState();
  const completedAt=new Date();
  const record={
    schemaVersion:1,
    module:'layering',
    sessionId:session.id,
    startedAt:session.startedAt.toISOString(),
    completedAt:completedAt.toISOString(),
    durationMs:completedAt-session.startedAt,
    completionReason:reason,
    final,
    interactions:{...session.actions,total:session.actionCount,touchedLayers:[...session.touchedLayers]},
    privacy:{cameraFramesStored:false,handLandmarksStored:false,personalDataStored:false},
  };
  const records=readJson(RECORDS_KEY,[]);
  records.push(record);
  const aggregate=writeRecords(records);
  session=createSession();
  return{record,aggregate};
}

addEventListener('layering:action',event=>{
  const {type,layer}=event.detail||{};
  if(!session.startedAt)session.startedAt=new Date();
  session.actionCount++;
  if(type in session.actions)session.actions[type]++;
  if(layer)session.touchedLayers.add(layer);
});

addEventListener('layering:complete',event=>{
  finalize(event.detail?.reason||'complete',event.detail?.state||currentState());
});

addEventListener('pagehide',()=>{
  finalize('pagehide');
  dispatchEvent(new CustomEvent('layering:reset-request'));
});

globalThis.PublicWardrobeData=Object.freeze({
  getRecords:()=>readJson(RECORDS_KEY,[]),
  getAggregate:()=>readJson(AGGREGATE_KEY,buildAggregate([])),
  exportJSON:()=>JSON.stringify({records:readJson(RECORDS_KEY,[]),aggregate:readJson(AGGREGATE_KEY,buildAggregate([]))},null,2),
  clear:()=>{localStorage.removeItem(RECORDS_KEY);localStorage.removeItem(AGGREGATE_KEY);session=createSession()},
  finalize:reason=>finalize(reason||'manual'),
});
document.body.dataset.dataReady='true';
