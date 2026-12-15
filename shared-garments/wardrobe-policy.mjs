// Only repeated supplied garments may be retired. Visitor garments are never candidates.
export const nameKey=name=>String(name).replace(/[\s.]+/g,'_');
export function originalKind(name){
 const key=nameKey(name);
 if(key==='RIGHT_bay3_original7')return 'original8';
 if(key==='RIGHT_bay4_original7')return 'original6';
 return key.match(/^(?:LEFT|RIGHT)_bay\d+_(original\d+)$/)?.[1]||null;
}
export function retiredOriginals(records){return new Set(records.flatMap(record=>record.placement?.replacedOriginals||[]).map(nameKey));}
export function displayedRecords(records){const stored=new Set(records.flatMap(record=>record.placement?.rotatedGarments||[]));return records.filter(record=>!stored.has(record.id));}
export function visibleLayout(layout,records){
 const retired=retiredOriginals(records),visible=item=>!retired.has(nameKey(item.name));
 return {...layout,obstacles:layout.obstacles.filter(visible),garments:layout.garments.filter(visible)};
}
export function replacementCandidates(layout,records){
 const active=visibleLayout(layout,records).garments,groups=new Map(),keepers=new Set();
 for(const item of active){const kind=originalKind(item.name);if(!kind)continue;if(!groups.has(kind))groups.set(kind,[]);groups.get(kind).push(item);}
 // Keep the nearest existing representative of each supplied style.
 for(const items of groups.values()){items.sort((a,b)=>(b.min[2]+b.max[2])-(a.min[2]+a.max[2])||a.name.localeCompare(b.name));keepers.add(items[0].name);}
 return active.filter(item=>originalKind(item.name)&&!keepers.has(item.name)).sort((a,b)=>(a.min[2]+a.max[2])-(b.min[2]+b.max[2])||a.name.localeCompare(b.name));
}
