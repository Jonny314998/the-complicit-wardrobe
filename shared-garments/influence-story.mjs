const ease=value=>{const t=Math.max(0,Math.min(1,value));return t*t*(3-2*t)};
export function influenceStory(seconds){
 const enhance=ease((seconds-11)/3.5),reduce=ease((seconds-16)/3.5);
 const phase=seconds<9.5?'hanging':seconds<11?'new-garment':seconds<15.3?'enhanced-garment':seconds<20.3?'reduced-garment':seconds<23?'return-to-new':'complete';
 return{phase,enhance,reduce,toEnhanced:ease((seconds-10.5)/2),toReduced:ease((seconds-15.3)/2),toNew:ease((seconds-20.3)/2),complete:seconds>=23};
}
