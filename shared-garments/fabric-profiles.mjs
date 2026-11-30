// Rendering profiles follow the fifteen numbered swatches in the supplied book.
// Dimensions are metres; these profiles describe appearance, not measured simulation data.
const rows=[
 ['coated',.27,.46,.06,.30,.0024,0,.24,.0010,.24,.20,110,0,'涂层亮面、细密平纹、略挺'],
 ['knit',.86,0,.72,.70,.0060,0,.08,.0020,.55,.38,75,0,'针织纵向线圈、蓬松、柔软'],
 ['suede',.98,0,.92,.48,.0055,0,.05,.0018,.60,.43,155,0,'压花短绒、哑光、绒面明暗'],
 ['crepe',.62,.02,.18,.87,.0015,0,.42,.0008,.28,.24,170,0,'细碎绉纹、柔软垂坠、柔和反光'],
 ['twill',.76,0,.25,.48,.0040,0,.18,.0012,.38,.32,110,0,'斜纹经纬、厚实、洗旧纹理'],
 ['jacquard',.38,.12,.18,.42,.0030,.18,.56,.0012,.70,.96,125,0,'提花图案、金属纱反光、织纹起伏'],
 ['wool',.98,0,.95,.25,.0080,0,.02,.0026,.55,.72,95,0,'毛呢厚度、人字组织、柔散绒光'],
 ['satin',.32,.04,.10,.96,.0012,0,.85,.00035,.18,.15,210,0,'缎面方向性亮带、光滑、强垂坠'],
 ['lace',.90,0,.78,.63,.0030,0,.06,.0019,.88,.95,105,.43,'雪尼尔花纹、绒感、镂空底网'],
 ['chiffon',.73,0,.12,.98,.0007,0,.16,.0009,.60,1.10,190,0,'印花、薄透、泡泡绉褶'],
 ['pattern-knit',.84,0,.70,.72,.0050,0,.12,.0018,.70,1.0,82,0,'双色织花、针织线圈、弹性蓬松'],
 ['embroidered-mesh',.79,0,.30,.91,.0010,0,.18,.0016,.86,.88,145,.68,'透明底网、凸起绣花、花纹密度变化'],
 ['check',.82,0,.28,.51,.0030,0,.12,.0011,.55,1.10,130,0,'格纹、细斜纹棉纱、适中挺度'],
 ['metal-mesh',.39,.10,.23,.76,.0018,.30,.65,.0007,.75,1.12,170,.18,'金属丝纵向亮纹、细密网眼、弹性'],
 ['flocked',.98,0,.90,.57,.0044,0,.06,.0023,.85,1.18,125,0,'植绒圆点、双皱起伏、哑光绒面']
];
export const FABRIC_PROFILES=Object.freeze(rows.map((r,index)=>Object.freeze({
 fabricId:'FABRIC-'+String(index+1).padStart(2,'0'),type:r[0],roughness:r[1],clearcoat:r[2],sheen:r[3],drape:r[4],thickness:r[5],metalness:r[6],anisotropy:r[7],microDepth:r[8],relief:r[9],patternContrast:r[10],fiberScale:r[11],openness:r[12],traits:r[13],
 repeat:index===12?[2.8,2.8]:index===14?[3.1,3.1]:index===5?[3.8,3.8]:[4.6,4.6],
 opacity:index===9?.70:index===11?.78:index===8?.88:1
})));
export function fabricProfile(id){return FABRIC_PROFILES.find(p=>p.fabricId===id)||null}
