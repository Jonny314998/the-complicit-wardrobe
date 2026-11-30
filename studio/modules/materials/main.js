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
let nfcSequence=-1;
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

function setPage(page,{quiet=false}={}){
  if(![1,2,3].includes(page))return;
  if(page!==currentPage)fabricMotion();
  currentPage=page;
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
    schemaVersion:1,module:'materials',sessionId,
    selectedAt:new Date().toISOString(),fabricId:fabric.id,
    tagId:scannedTag,page:fabric.page,position:fabric.position,source,
    ...(metadata.uid?{uid:metadata.uid}:{}),
    ...(metadata.fabricName?{fabricName:metadata.fabricName,chipId:metadata.chipId}:{}),
  };
  const records=readRecords();records.push(record);
  localStorage.setItem(RECORDS_KEY,JSON.stringify(records.slice(-500)));
  document.body.dataset.materialSelection=JSON.stringify(record);
  dispatchEvent(new CustomEvent('materials:recorded',{detail:record}));
  return record;
}

function scan(tagId,{source='nfc',metadata={}}={}){
  if(!Experience.active||completed)return null;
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
  completionTimer=setTimeout(()=>{
    if(!Experience.active||completed)return;completed=true;
    if(parent!==window)parent.postMessage({type:'atelier:completed',module:'materials',selection:record},location.origin);
    statusCard.classList.remove('recorded');
  },1100);
  return record;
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

async function pollPhysicalReader(epoch){
  if(!Experience.active||completed||epoch!==pollEpoch)return;
  try{
    const response=await fetch(`${location.hostname.endsWith('.github.io')?'http://127.0.0.1:4294':''}/api/nfc?after=${nfcSequence}`,{cache:'no-store'});
    if(!response.ok)throw Error(`NFC bridge ${response.status}`);
    const payload=await response.json();
    if(!Experience.active||completed||epoch!==pollEpoch)return;
    document.body.dataset.nfcReader=payload.reader;
    // Each activation starts at the current sequence. Scans made in another
    // stage or during preloading must never become a visitor's selection.
    if(nfcSequence<0)nfcSequence=payload.sequence;
    if(payload.reader==='ready'&&!readerAnnounced){
      readerAnnounced=true;
      statusZh.textContent='读卡器已连接：请从实体布料册取出布样，扫描识别码标签';
      statusEn.textContent='READER READY · TAKE A SAMPLE FROM THE PHYSICAL BOOK AND SCAN ITS TAG';
    }
    if(payload.reader!=='ready'&&readerAnnounced){
      readerAnnounced=false;statusZh.textContent='正在连接读卡器；请先翻开现场实体布料册选择布样';statusEn.textContent='CONNECTING READER · CHOOSE A SAMPLE FROM THE PHYSICAL FABRIC BOOK';
    }
    for(const event of payload.events||[]){
      if(event.sequence<=nfcSequence)continue;
      nfcSequence=event.sequence;
      const eventAge=Date.now()-Date.parse(event.scannedAt||0);
      if(eventAge<2200){
        if(event.known)scan(`FABRIC-${String(event.fabricId).padStart(2,'0')}`,{source:'physical-nfc',metadata:event});
        else scan(event.uid,{source:'physical-nfc'});
      }
    }
  }catch{
    if(!Experience.active||epoch!==pollEpoch)return;
    if(!readerAnnounced){statusZh.textContent='正在连接 NFC 读卡器';statusEn.textContent='CONNECTING TO NFC READER';}
  }finally{if(Experience.active&&!completed&&epoch===pollEpoch)pollTimer=setTimeout(()=>pollPhysicalReader(epoch),320)}
}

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
}
addEventListener('experience:language',localize);localize();
Experience.onActive(active=>{
  pollEpoch++;clearTimeout(pollTimer);clearTimeout(completionTimer);cancelAnimationFrame(motionFrame);
  if(active){nfcSequence=-1;pollPhysicalReader(pollEpoch);}
});
addEventListener('pagehide',()=>{pollEpoch++;clearTimeout(pollTimer);clearTimeout(completionTimer);cancelAnimationFrame(motionFrame);},{once:true});
Promise.all([1,2,3].map(page=>new Promise((resolve,reject)=>{
  const preload=new Image();preload.onload=()=>preload.decode().then(resolve,reject);preload.onerror=reject;preload.src=`assets/fabric-book-${page}.png`;
}))).then(()=>Experience.ready()).catch(()=>{document.body.dataset.prepareError='fabric-images';statusZh.textContent='布料册载入失败，请刷新';statusEn.textContent='FABRIC BOOK COULD NOT LOAD · PLEASE REFRESH';});

addEventListener('atelier:context',event=>{const previous=event.detail.selections?.materials;if(!previous?.fabricId)return;const fabric=fabrics.find(item=>item.id===previous.fabricId);if(fabric){setPage(fabric.page,{quiet:true});document.body.dataset.previousFabric=previous.fabricId;recordStateZh.textContent='上次选择 '+previous.fabricId.slice(-2)+' · 可重新扫描';recordStateEn.textContent='PREVIOUS '+previous.fabricId+' · SCAN AGAIN TO CHANGE'}});
