import {fabricProfile} from './fabric-profiles.mjs';
export const GARMENTS_KEY='shared-wardrobe-garments-v2';
export const MODULES=['colour','silhouette','layering','materials'];
export const LAYER_PIECES=Object.freeze({close:4,structure:2,volume:1,drape:5,cover:3});
export const TOILES=Object.freeze({Y:1,X:2,O:3,asymmetric:4,H:5,A:6});
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const copy=v=>JSON.parse(JSON.stringify(v));
const hex=v=>typeof v==='string'&&/^#[\da-f]{6}$/i.test(v);
const isReal=r=>r?.selection&&r.synthetic!==true&&r.selection.synthetic!==true&&!/demonstration/.test(r.source||'');
export class IncompleteChoices extends Error{constructor(modules){super('Confirm the missing studies');this.modules=modules;}}
export function latestConfirmed(choices,history=[],since=0){
 const result={};
 for(const name of MODULES){
  const records=[...(Array.isArray(history)?history:[]).filter(r=>r.module===name),choices?.[name]].filter(r=>isReal(r)&&(!since||Date.parse(r.recordedAt)>=since));
  // The old demo overwrote the current choices. Recover the latest real
  // confirmation from the existing journal without modifying either store.
  records.sort((a,b)=>(Date.parse(a.recordedAt)||0)-(Date.parse(b.recordedAt)||0));
  if(records.length)result[name]=copy(records.at(-1));
 }
 return result;
}
export function rgbToHsl(value){
 const rgb=value.slice(1).match(/../g).map(v=>parseInt(v,16)/255),[r,g,b]=rgb,max=Math.max(...rgb),min=Math.min(...rgb),d=max-min,l=(max+min)/2;
 const s=d===0?0:d/(1-Math.abs(2*l-1));
 let h=d===0?0:max===r?((g-b)/d)%6:max===g?(b-r)/d+2:(r-g)/d+4;
 return{hue:(h*60+360)%360,saturation:s,lightness:l};
}
export function hslToHex(h,s,l){
 const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2;
 const rgb=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
 return '#'+rgb.map(v=>Math.round(clamp(v+m)*255).toString(16).padStart(2,'0')).join('');
}
export function colourFromSelection(value){
 // Actual wheel schema: inner=colour, middle=lightness, outer=temperature.
 if(!hex(value?.inner)||!hex(value?.middle)||!hex(value?.outer))throw new IncompleteChoices(['colour']);
 const hue=rgbToHsl(value.inner),middle=rgbToHsl(value.middle),outer=rgbToHsl(value.outer);
 // Enamel and photographic illumination are not a second dye hue. The outer
 // ring controls a small warm/cool shift, while preserving the chosen hue family.
 const temperature=outer.saturation<.08?0:clamp(Math.cos((outer.hue-35)*Math.PI/180)*outer.saturation,-1,1);
 const shiftedHue=(hue.hue+temperature*5+360)%360;
 const saturation=clamp(hue.saturation,0,1),lightness=clamp(middle.lightness,.08,.92);
 return{hue:shiftedHue,selectedHue:hue.hue,saturation,lightness,temperature,hex:hslToHex(shiftedHue,saturation,lightness),samples:{inner:value.inner,middle:value.middle,outer:value.outer},roles:{inner:'colour',middle:'lightness',outer:'temperature'}};
}
export function silhouetteFromSelection(value){
 if(value?.family&&TOILES[value.family]&&['shoulder','waist','hem'].every(k=>finite(value[k])))return {...copy(value),shoulder:clamp(value.shoulder),waist:clamp(value.waist),hem:clamp(value.hem)};
 const m=value?.morphology,b=m?.bands;
 if(!b||!['shoulder','waist','lower','chest','hip'].every(k=>finite(b[k]?.width)&&b[k].width>0))throw new IncompleteChoices(['silhouette']);
 const shoulder=b.shoulder.width,waist=b.waist.width,hem=b.lower.width,hip=b.hip.width,chest=b.chest.width;
 const ratios={shoulder:shoulder/chest,waist:waist/chest,hem:hem/chest,hip:hip/chest};
 const asymmetry=clamp(finite(m.asymmetry)?m.asymmetry:0,-1,1);
 const family=Math.abs(asymmetry)>.14?'asymmetric':waist<Math.min(shoulder,hem)*.78?'X':hip>Math.max(shoulder,hem)*1.12?'O':shoulder>hem*1.18?'Y':hem>shoulder*1.18?'A':'H';
 return{family,shoulder:clamp((ratios.shoulder-.55)/.9),waist:clamp((ratios.waist-.35)/.95),hem:clamp((ratios.hem-.5)/1.0),asymmetry,ratios,recordId:value.recordId,control:copy(value.control||{}),profile:copy(m.silhouette||[])};
}
export function layeringFromSelection(value){
 const final=value?.final;
 if(!final||!Array.isArray(final.order)||!Array.isArray(final.removed)||!final.order.length)throw new IncompleteChoices(['layering']);
 const ids=Object.keys(LAYER_PIECES);
 if(final.order.some(id=>!ids.includes(id))||final.removed.some(id=>!ids.includes(id)))throw new IncompleteChoices(['layering']);
 const removed=new Set(final.removed),visible=Array.isArray(final.visible)?new Set(final.visible):null;
 const layers=[...new Set(final.order)].filter(id=>!removed.has(id)&&(!visible||visible.has(id)));
 const pieces=layers.map(id=>LAYER_PIECES[id]);
 return{layers,pieces,order:['base',...pieces.map(id=>'piece-'+id)],removed:[1,2,3,4,5].filter(id=>!pieces.includes(id)),sourceOrder:copy(final.order),sourceRemoved:copy(final.removed),layerPieceMap:LAYER_PIECES};
}
const NAMES=['春亚纺涂层','针织肌理布','轧花仿鹿皮','人丝绉绸','天丝纺斜纹牛仔布','提花金属丝布','羊毛大衣呢','铜氨缎','雪尼尔蕾丝','印花泡泡雪纺','双色花纹针织布','机绣网纱','纯棉格纹斜纹布','弹力针织金属丝密网','植绒弹力双皱布'];
const RECTS=[[26.3,32.2,16.8,14.8],[25.3,47,17.3,16.1],[23.8,63.9,18.2,18],[59.4,32.2,16.8,14.8],[59.8,47.2,17.7,16.1],[60.5,64,18.3,18],[25.3,32.1,17,15.2],[24.9,47.6,17.7,16.5],[23.6,64.5,18.6,20.2],[59,32.2,16,15.2],[59.8,47.6,17.6,16.5],[60.8,64.5,18.4,20.2],[27.2,32.7,15.5,14.1],[26.3,48.1,16.5,14.5],[24.7,64.4,17.8,18.2]];
export function materialFromSelection(value){
 if(!/^FABRIC-\d{2}$/.test(value?.fabricId||''))throw new IncompleteChoices(['materials']);
 const id=Number(value.fabricId.slice(-2));if(id<1||id>15)throw new IncompleteChoices(['materials']);
 const profile=fabricProfile(value.fabricId),rect=RECTS[id-1],page=Math.ceil(id/6);
 // Sample inside the supplied swatch, excluding seams, paper and shadows.
 const crop=[(rect[0]+rect[2]*.12)/100,1-(rect[1]+rect[3]*.88)/100,rect[2]*.76/100,rect[3]*.76/100];
 return{...profile,kind:'selected-fabric',fabricId:value.fabricId,fabricName:NAMES[id-1],page,swatchUV:crop,book:`/the-complicit-wardrobe/studio/modules/materials/assets/fabric-book-${page}.png`,source:'confirmed-material-selection',tagId:value.tagId||null};
}
export function buildGarmentRecord(choices,history=[],{id,createdAt,since=0}={}){
 const records=latestConfirmed(choices,history,since),missing=MODULES.filter(name=>!records[name]);
 if(missing.length)throw new IncompleteChoices(missing);
 const invalid=[],mapped={};
 for(const [name,convert] of [['colour',colourFromSelection],['silhouette',silhouetteFromSelection],['layering',layeringFromSelection],['materials',materialFromSelection]]){
  try{mapped[name]=convert(records[name].selection);}catch(error){if(!(error instanceof IncompleteChoices))throw error;invalid.push(name);}
 }
 if(invalid.length)throw new IncompleteChoices(invalid);
 return{schemaVersion:2,id:id||'garment-'+crypto.randomUUID(),createdAt:createdAt||new Date().toISOString(),synthetic:false,source:'confirmed-visitor-choices',base:{asset:'toile-'+TOILES[mapped.silhouette.family],family:mapped.silhouette.family},...mapped,inputs:records,presentation:{hanger:'original-hanger-v2.glb',insertion:'lower-slide-lift-settle',construction:'Supplied garment images fitted to procedural cloth volumes; bounded shape and drape approximation, not cloth simulation'}};
}
