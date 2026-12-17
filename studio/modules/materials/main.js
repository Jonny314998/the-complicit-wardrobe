import {NfcSession} from './nfc-session.mjs';
const RECORDS_KEY='public-wardrobe-material-records-v1';
const SESSION_KEY='public-wardrobe-material-session-v1';
const image=document.querySelector('#book-image');
const statusCard=document.querySelector('.status-card');
const statusZh=document.querySelector('#status-zh');
const statusEn=document.querySelector('#status-en');
const recordState=document.querySelector('#record-state');
const recordStateZh=document.querySelector('#record-state-zh');
const recordStateEn=document.querySelector('#record-state-en');
const pageButtons=[...document.querySelectorAll('[data-page]')];
let activeRoundId='',pendingConfirmation=null,confirmationTimer=0;
// Public visitors use swatches. Only exhibition URLs with ?nfc=1 contact the existing local Windows bridge.
const enabled=(()=>{try{return new URL(top.location.href).searchParams.get('nfc')==='1'}catch{return false}})();
const nfc=enabled?new NfcSession({consume:consumePhysicalScan,onState:readerState,fetcher:async(path,{signal})=>{
 const url=new URL(path,location.href);
 if(url.pathname==='/api/nfc/arm')return Response.json({cursor:0,streamId:url.searchParams.get('visit'),since:nfc.since});
 const response=await fetch('http://127.0.0.1:4294/api/nfc?after='+encodeURIComponent(url.searchParams.get('after')),{signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
 if(!response.ok)return response;
 const payload=await response.json();return Response.json({...payload,streamId:url.searchParams.get('stream')});
}}):{arm(){},stop(){},setActive(active){if(!active||pendingConfirmation||completed)return;document.body.dataset.nfcReader='manual';statusZh.textContent='翻页查看布料，点击布样即可选择';statusEn.textContent='TURN THE PAGES AND CLICK A SWATCH TO SELECT IT';}};
window.ExperienceLifecycle?.onDispose(()=>{nfc.stop();clearTimeout(confirmationTimer);});
let readerAnnounced=false;
let pollTimer=0,pollEpoch=0,completed=false,motionStart=0,motionFrame=0;
function fabricMotion(){
  cancelAnimationFrame(motionFrame);motionStart=performance.now();
  const tick=now=>{
    if(!Experience.active)return;
    const progress=Math.min(1,(now-motionStart)/220);
    parent.postMessage({type:'atelier:audio-motion',module:'materials',speed:.32*Math.sin(Math.PI*progress),pan:0},location.origin);
    if(progress<1)motionFrame=requestAnimationFrame(tick);
  };
  motionFrame=requestAnimationFrame(tick);
}

const fabrics=[
  {id:'FABRIC-01',tagId:'NFC-01',page:1,position:'left-top',rect:[26.3,32.2,16.8,14.8]},
  {id:'FABRIC-02',tagId:'NFC-02',page:1,position:'left-middle',rect:[25.3,47.0,17.3,16.1]},
  {id:'FABRIC-03',tagId:'NFC-03',page:1,position:'left-bottom',rect:[23.8,63.9,18.2,18.0]},
  {id:'FABRIC-04',tagId:'NFC-04',page:1,position:'right-top',rect:[59.4,32.2,16.8,14.8]},
  {id:'FABRIC-05',tagId:'NFC-05',page:1,position:'right-middle',rect:[59.8,47.2,17.7,16.1]},
  {id:'FABRIC-06',tagId:'NFC-06',page:1,position:'right-bottom',rect:[60.5,64.0,18.3,18.0]},
  {id:'FABRIC-07',tagId:'NFC-07',page:2,position:'left-top',rect:[25.3,32.1,17.0,15.2]},
  {id:'FABRIC-08',tagId:'NFC-08',page:2,position:'left-middle',rect:[24.9,47.6,17.7,16.5]},
  {id:'FABRIC-09',tagId:'NFC-09',page:2,position:'left-bottom',rect:[23.6,64.5,18.6,20.2]},
  {id:'FABRIC-10',tagId:'NFC-10',page:2,position:'right-top',rect:[59.0,32.2,16.0,15.2]},
  {id:'FABRIC-11',tagId:'NFC-11',page:2,position:'right-middle',rect:[59.8,47.6,17.6,16.5]},
  {id:'FABRIC-12',tagId:'NFC-12',page:2,position:'right-bottom',rect:[60.8,64.5,18.4,20.2]},
  {id:'FABRIC-13',tagId:'NFC-13',page:3,position:'left-top',rect:[27.2,32.7,15.5,14.1]},
  {id:'FABRIC-14',tagId:'NFC-14',page:3,position:'left-middle',rect:[26.3,48.1,16.5,14.5]},
  {id:'FABRIC-15',tagId:'NFC-15',page:3,position:'left-bottom',rect:[24.7,64.4,17.8,18.2]}
];

const normalize=value=>String(value||'').trim().toUpperCase();
const readRecords=()=>{try{return JSON.parse(localStorage.getItem(RECORDS_KEY)||'[]')}catch{return[]}};
const sessionId=(()=>{let value=sessionStorage.getItem(SESSION_KEY);if(!value){value=crypto.randomUUID?.()||`materials-${Date.now()}`;sessionStorage.setItem(SESSION_KEY,value)}return value})();
let currentPage=1;
let completionTimer=0;
const optionHost=document.querySelector('#fabric-options'),fabricButtons=fabrics.map(fabric=>{
 const button=document.createElement('button');button.type='button';button.className='fabric-option';button.dataset.fabric=fabric.id;
 const [x,y,w,h]=fabric.rect;button.style.cssText=`left:${x}%;top:${y}%;width:${w}%;height:${h}%`;button.innerHTML=`<span>${fabric.id.slice(-2)}</span>`;
 button.addEventListener('click',()=>scan(fabric.id,{source:'manual-fallback'}));optionHost.append(button);return button;
});
function syncOptions(){for(const [index,button] of fabricButtons.entries()){button.hidden=fabrics[index].page!==currentPage;button.disabled=completed||!!pendingConfirmation;button.setAttribute('aria-pressed',String(document.body.dataset.selectedFabric===fabrics[index].id));}}

function setPage(page,{quiet=false}={}){
  if(![1,2,3].includes(page))return;
  if(page!==currentPage)fabricMotion();
  currentPage=page;
  syncOptions();
  document.body.dataset.materialPage=String(page);
  image.classList.add('changing');
  const next=`assets/fabric-book-${page}.png`;
  if(image.getAttribute('src')!==next)image.setAttribute('src',next);
  image.alt=Experience.t(`打开的布料册第${['一','二','三'][page-1]}页`,`Open fabric book, page ${page}`);
  pageButtons.forEach(button=>button.classList.toggle('active',Number(button.dataset.page)===page));
  clearTimeout(setPage.timer);setPage.timer=setTimeout(()=>image.classList.remove('changing'),220);
  if(!quiet){statusZh.textContent=`布料册第 ${page} 页`;
    statusEn.textContent=`FABRIC BOOK · PAGE ${page}`;}
}

function recordSelection(fabric,scannedTag,source='nfc',metadata={}){
  const record={
    schemaVersion:1,recordId:metadata.sequence?'nfc-'+metadata.streamId+'-'+metadata.sequence:crypto.randomUUID(),roundId:activeRoundId,module:'materials',sessionId,
    selectedAt:new Date().toISOString(),fabricId:fabric.id,
    tagId:scannedTag,page:fabric.page,position:fabric.position,source,
    ...(metadata.uid?{uid:metadata.uid}:{}),
    ...(metadata.fabricName?{fabricName:metadata.fabricName,chipId:metadata.chipId}:{}),
  };
  const records=readRecords();records.push(record);
  try{localStorage.setItem(RECORDS_KEY,JSON.stringify(records.slice(-500)));}catch{document.body.dataset.archiveWarning='material-history';}
  document.body.dataset.materialSelection=JSON.stringify(record);
  dispatchEvent(new CustomEvent('materials:recorded',{detail:record}));
  return record;
}

function scan(tagId,{source='nfc',metadata={}}={}){
  if(!Experience.active||completed||pendingConfirmation)return null;
  const tag=normalize(tagId);
  const fabric=fabrics.find(item=>normalize(item.tagId)===tag||normalize(item.id)===tag);
  if(!fabric){statusCard.classList.remove('recorded');statusZh.textContent='未识别的布料标签';statusEn.textContent=`UNKNOWN FABRIC TAG · ${tag||'NO ID'}`;return null}
  clearTimeout(completionTimer);
  setPage(fabric.page,{quiet:true});
  let record;
  try{record=recordSelection(fabric,tag,source,metadata);}
  catch{statusZh.textContent='记录未能保存，请检查浏览器存储空间';statusEn.textContent='UNABLE TO SAVE · CHECK BROWSER STORAGE';return null;}
  recordState.classList.add('recorded');
  recordStateZh.textContent='已记录';
  recordStateEn.textContent='RECORDED';
  statusCard.classList.add('recorded');
  statusZh.textContent=`已记录布料 ${fabric.id.slice(-2)}`;
  statusEn.textContent=`FABRIC ${fabric.id.slice(-2)} RECORDED · PAGE ${fabric.page}`;
  if(parent===window){completed=true;document.body.dataset.materialAcknowledged=record.recordId;}
  else{pendingConfirmation={requestId:record.recordId,roundId:activeRoundId,selection:record};document.body.dataset.materialCommit='pending';recordStateZh.textContent='正在保存';recordStateEn.textContent='SAVING';statusZh.textContent=`正在保存布料 ${fabric.id.slice(-2)}`;statusEn.textContent=`SAVING FABRIC ${fabric.id.slice(-2)}`;sendConfirmation();}
  document.body.dataset.selectedFabric=fabric.id;syncOptions();return record;
}

pageButtons.forEach(button=>button.addEventListener('click',()=>setPage(Number(button.dataset.page))));
addEventListener('keydown',event=>{
  if(!Experience.active||event.repeat)return;
  if(event.code==='KeyM'){parent.postMessage({type:'atelier:audio-mute',module:'materials'},location.origin);return;}
  const shortcuts={'1':1,'2':2,'3':3,'4':4,'5':5,'6':6,'7':7,'8':8,'9':9,q:10,w:11,e:12,r:13,t:14,y:15};
  const index=shortcuts[event.key.toLowerCase()];
  if(index)scan(`NFC-${String(index).padStart(2,'0')}`,{source:'keyboard-simulation'});
  if(event.key==='ArrowLeft')setPage(currentPage===1?3:currentPage-1);
  if(event.key==='ArrowRight')setPage(currentPage===3?1:currentPage+1);
});
addEventListener('nfc-scan',event=>scan(event.detail?.uid||event.detail?.tagId));
addEventListener('message',event=>{if(event.origin===location.origin&&(event.source===parent||event.source===window)&&event.data?.type==='nfc-scan')scan(event.data.uid||event.data.tagId)});

function sendConfirmation(){
 clearTimeout(confirmationTimer);if(!pendingConfirmation||!Experience.active)return;
 parent.postMessage({type:'atelier:materials-confirm',module:'materials',...pendingConfirmation},location.origin);
 confirmationTimer=setTimeout(sendConfirmation,900);
}
function readerState(payload){
 document.body.dataset.nfcReader=payload.reader;
 if(payload.lastEvent){document.body.dataset.nfcLastUid=payload.lastEvent.uid;document.body.dataset.nfcLastKnown=String(payload.lastEvent.known);}
 if(payload.lastError||payload.error)document.body.dataset.nfcLastError=payload.lastError||payload.error;else delete document.body.dataset.nfcLastError;
 if(pendingConfirmation||completed)return;
 if(payload.reader==='ready'&&!readerAnnounced){readerAnnounced=true;statusZh.textContent='请扫描实体布样标签；也可点击册上布样备用选择';statusEn.textContent='SCAN A PHYSICAL FABRIC TAG, OR CLICK A SWATCH AS BACKUP';}
 if(payload.reader!=='ready'){readerAnnounced=false;statusZh.textContent='读卡器连接中，可直接点击册上布样选择';statusEn.textContent='READER CONNECTING · YOU CAN CLICK A SWATCH IN THE BOOK';}
 if(payload.lastError?.startsWith('UID_READ_FAILED')){statusZh.textContent='检测到卡片，但未读出识别码，请移开布样后重新贴近';statusEn.textContent='CARD DETECTED · REMOVE THE SAMPLE AND SCAN AGAIN';}
}
function consumePhysicalScan(event){
 if(pendingConfirmation||completed)return false;
 document.body.dataset.nfcLastUid=event.uid;document.body.dataset.nfcLastKnown=String(event.known);
 if(!event.known){statusZh.textContent='已读到标签，但未匹配布料：'+event.uid;statusEn.textContent='UNMAPPED FABRIC TAG · '+event.uid;document.body.dataset.nfcUnmappedUid=event.uid;return true;}
 const id=Number(String(event.fabricId).match(/\d+$/)?.[0]);
 if(!Number.isInteger(id)||id<1||id>15){statusZh.textContent='布料映射编号无效，请检查读卡器诊断';statusEn.textContent='INVALID FABRIC MAPPING · CHECK NFC DIAGNOSTICS';return true;}
 return !!scan('FABRIC-'+String(id).padStart(2,'0'),{source:'physical-nfc',metadata:event});
}
addEventListener('message',event=>{
 if(event.origin!==location.origin||event.source!==parent)return;
 const data=event.data;
 if(data?.type==='atelier:materials-arm'){
  activeRoundId=data.roundId||'';pendingConfirmation=null;completed=false;delete document.body.dataset.selectedFabric;syncOptions();clearTimeout(confirmationTimer);nfc.arm(data.since);
 }
 if(data?.type!=='atelier:materials-ack'||!pendingConfirmation||data.requestId!==pendingConfirmation.requestId)return;
 clearTimeout(confirmationTimer);
 if(!data.accepted){document.body.dataset.materialCommit='failed';statusZh.textContent='工作室未保存：'+(data.message||'请重新选择');statusEn.textContent='ATELIER SAVE FAILED · PLEASE CHOOSE AGAIN';pendingConfirmation=null;syncOptions();return;}
 document.body.dataset.materialAcknowledged=data.requestId;document.body.dataset.materialCommit='confirmed';completed=true;pendingConfirmation=null;nfc.stop();
 recordStateZh.textContent='已记录';recordStateEn.textContent='RECORDED';statusZh.textContent='布料已保存到本轮工作室';statusEn.textContent='FABRIC SAVED TO THIS ATELIER ROUND';
 syncOptions();
});

globalThis.fabricNfc={
  fabrics:Object.freeze(fabrics.map(item=>({...item}))),scan,
  select:fabricId=>scan(fabricId,{source:'api-simulation'}),
  getRecords:()=>readRecords().map(record=>({...record}))
};
setPage(1,{quiet:true});
function localize(){
  document.title=Experience.t('布料册 · 材料记忆','Fabric Library · Material Memory');
  document.querySelector('#fabric-stage').setAttribute('aria-label',Experience.t('布料 NFC 选择场景','NFC fabric selection'));
  document.querySelector('.page-indicator').setAttribute('aria-label',Experience.t('布料册页面','Fabric book pages'));
  pageButtons.forEach((button,index)=>button.setAttribute('aria-label',Experience.t(`${['第一','第二','第三'][index]}页`,`Page ${index+1}`)));
  image.alt=Experience.t(`打开的布料册第${['一','二','三'][currentPage-1]}页`,`Open fabric book, page ${currentPage}`);
  optionHost.setAttribute('aria-label',Experience.t('点击布样备用选择','Click a fabric swatch as backup'));fabricButtons.forEach((button,index)=>button.setAttribute('aria-label',Experience.t(`选择布料 ${fabrics[index].id.slice(-2)}（点击备用）`,`Choose fabric ${fabrics[index].id.slice(-2)} (click backup)`)));
}
addEventListener('experience:language',localize);localize();
Experience.onActive(active=>{
  pollEpoch++;clearTimeout(pollTimer);clearTimeout(completionTimer);cancelAnimationFrame(motionFrame);
  clearTimeout(confirmationTimer);
  if(active){completed=false;readerAnnounced=false;nfc.setActive(true);if(pendingConfirmation)sendConfirmation();}else nfc.stop();
});
addEventListener('pagehide',()=>{nfc.stop();clearTimeout(confirmationTimer);pollEpoch++;clearTimeout(pollTimer);clearTimeout(completionTimer);cancelAnimationFrame(motionFrame);},{once:true});
Promise.all([1,2,3].map(page=>new Promise((resolve,reject)=>{
  const preload=new Image();preload.onload=()=>preload.decode().then(resolve,reject);preload.onerror=reject;preload.src=`assets/fabric-book-${page}.png`;
}))).then(()=>Experience.ready()).catch(()=>{document.body.dataset.prepareError='fabric-images';parent.postMessage({type:'experience:error',reason:'materials'},location.origin);statusZh.textContent='布料册载入失败，请刷新';statusEn.textContent='FABRIC BOOK COULD NOT LOAD · PLEASE REFRESH';});

addEventListener('atelier:context',event=>{activeRoundId=event.detail.roundId||activeRoundId;const previous=event.detail.selections?.materials;if(!previous?.fabricId)return;const fabric=fabrics.find(item=>item.id===previous.fabricId);if(fabric){setPage(fabric.page,{quiet:true});document.body.dataset.previousFabric=previous.fabricId;recordStateZh.textContent='上次选择 '+previous.fabricId.slice(-2)+' · 可重新选择';recordStateEn.textContent='PREVIOUS '+previous.fabricId+' · SELECT AGAIN TO CHANGE'}});
