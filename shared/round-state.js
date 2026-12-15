(()=>{
 let owner=window;try{if(top.location.origin===location.origin)owner=top}catch{}
 if(owner!==window&&owner.AtelierRound){window.AtelierRound=owner.AtelierRound;return}
 if(window.AtelierRound)return;
 const KEY='atelier-current-round-v2',CHOICES='atelier-round-choices-v2';
 const parse=(key,fallback)=>{try{return JSON.parse(sessionStorage.getItem(key)||'null')||fallback}catch{return fallback}};
 function mark(round){if(document.body){document.body.dataset.roundId=round.id;document.body.dataset.roundStartedAt=String(round.startedAt)}}
 function mirror(value){try{localStorage.setItem('atelier-choices-v1',value);}catch{if(document.body)document.body.dataset.archiveWarning='local-choice-mirror';}}
 const api=window.AtelierRound={
  begin(){const round={id:crypto.randomUUID(),startedAt:Date.now()};sessionStorage.setItem(KEY,JSON.stringify(round));sessionStorage.setItem(CHOICES,'{}');sessionStorage.setItem('atelier-cycle-started-at',String(round.startedAt));mirror('{}');for(const key of ['moon-wheel-final-selection','pattern-layer-order-v4','pattern-layer-removed-v3'])localStorage.removeItem(key);sessionStorage.removeItem('public-wardrobe-material-session-v1');mark(round);return round},
  ensure(){const round=parse(KEY,null);if(!round?.id)return this.begin();mark(round);return round},
  get id(){return this.ensure().id},get startedAt(){return this.ensure().startedAt},
  read(expected=this.id){if(expected!==this.id)return{};const choices=parse(CHOICES,{});return Object.fromEntries(Object.entries(choices).filter(([,record])=>record?.roundId===expected))},
  confirm(module,selection,expected){if(expected!==this.id)throw Error('This visitor round has ended');const choices=this.read(expected),record={module,roundId:expected,recordedAt:new Date().toISOString(),selection:structuredClone(selection)};choices[module]=record;sessionStorage.setItem(CHOICES,JSON.stringify(choices));mirror(JSON.stringify(choices));return record}
 };
})();
