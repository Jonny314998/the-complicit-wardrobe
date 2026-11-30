import {latestConfirmed,colourFromSelection,materialFromSelection,silhouetteFromSelection,layeringFromSelection,TOILES} from '../shared-garments/selection.mjs';
export const STUDIES=['colour','silhouette','layering','materials'];
export function choiceContext(choices,history=[],since=0){
 const records=latestConfirmed(choices,history,since),context={version:1,present:[],selections:{}};
 for(const[name,convert]of [['colour',colourFromSelection],['silhouette',silhouetteFromSelection],['layering',layeringFromSelection],['materials',materialFromSelection]]){
  if(!records[name])continue;try{context[name]=convert(records[name].selection);context.selections[name]=structuredClone(records[name].selection);context.present.push(name)}catch{}
 }
 return context;
}
export function draftRecord(context={},liveLayers=null){
 const silhouette=context.silhouette||{family:'H',shoulder:.5,waist:.5,hem:.5},layering=liveLayers||context.layering||{layers:[],pieces:[],order:['base'],removed:[1,2,3,4,5]};
 return{id:'working-preview',draft:true,synthetic:true,source:'non-recorded-working-preview',base:{asset:'toile-'+TOILES[silhouette.family],family:silhouette.family},silhouette,colour:context.colour||{hex:'#d5c9af'},layering,materials:context.materials||{kind:'neutral-preview',roughness:.84,clearcoat:0,sheen:.18,drape:.54,thickness:.004}};
}
