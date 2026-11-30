const AGGREGATE_KEY='public-wardrobe-layering-aggregate-v1';
const labels={close:'贴身 / CLOSE',structure:'结构 / STRUCTURE',volume:'体积 / VOLUME',drape:'垂坠 / DRAPE',cover:'覆盖 / COVER'};
const empty={totalSessions:0,layerStats:Object.fromEntries(Object.keys(labels).map(id=>[id,{selectionRate:0,removalRate:0,frontRate:0}])),topCombinations:[]};
let data;
try{data=JSON.parse(localStorage.getItem(AGGREGATE_KEY)||'null')||empty}catch{data=empty}
const percent=value=>`${Math.round((value||0)*100)}%`;
document.querySelector('#sessions').textContent=String(data.totalSessions||0);
const front=Object.entries(data.layerStats||{}).sort((a,b)=>(b[1].front||0)-(a[1].front||0))[0];
document.querySelector('#commonFront').textContent=data.totalSessions&&front?labels[front[0]]:'—';
const top=data.topCombinations?.[0];
document.querySelector('#commonSet').textContent=top?.layers?.length?top.layers.map(id=>labels[id].split(' / ')[0]).join(' · '):'—';
const rows=document.querySelector('#layerRows');
for(const [id,label] of Object.entries(labels)){
  const stats=data.layerStats?.[id]||{};
  const row=document.createElement('div');row.className='row';
  row.innerHTML=`<b>${label}</b><span class="bar"><i style="width:${percent(stats.selectionRate)}"></i></span><span class="numbers">保留 ${percent(stats.selectionRate)} · 前层 ${percent(stats.frontRate)}<br>KEPT · FRONT</span>`;
  rows.append(row);
}
const combinations=document.querySelector('#combinations');
for(const item of (data.topCombinations||[]).slice(0,8)){
  const chip=document.createElement('span');chip.className='combination';
  chip.textContent=`${item.layers.map(id=>labels[id]?.split(' / ')[0]||id).join(' + ')||'无 / NONE'} × ${item.count}`;
  combinations.append(chip);
}
if(!combinations.children.length)combinations.textContent='尚无完成记录 / NO COMPLETED RECORDS YET';
