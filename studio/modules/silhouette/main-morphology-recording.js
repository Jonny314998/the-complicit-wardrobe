import {createContourGesture} from './contour-gesture.mjs?v=20261130-direct-3';
import {createContourSettle} from './contour-settle.mjs';
import {installWorkingPreview} from '../../working-preview.mjs';
import * as THREE from './vendor/three.module.js';
import {createRopeMotionProbe} from '../../rope-motion.mjs';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {prepareContourTracking} from './hand-tracker.mjs?v=20261130-direct';
import {loadThreadSamples,validThreadSamples} from './thread-surface-cache.mjs';
const reportFailure=()=>parent.postMessage({type:'experience:error',reason:'silhouette'},location.origin);
const preparedTracker=prepareContourTracking().catch(()=>{reportFailure();return null;});
const preparedSurfaceSamples=loadThreadSamples();

const FRAME_W=1672, FRAME_H=941;
const TARGET_HEIGHT=8.24;      // 原图人台约 824 px 高
const TARGET_BOTTOM=-4.14;     // 原图底座落点约 y=884 px
const frame=document.querySelector('#frame');
const viewport=document.querySelector('#viewport');
const canvas=document.querySelector('#modelCanvas');
const loading=document.querySelector('#loading');
const resetButton=document.querySelector('#reset');

function fitFrame(){
  const scale=Math.max(innerWidth/FRAME_W,innerHeight/FRAME_H);
  const x=(innerWidth-FRAME_W*scale)/2, y=(innerHeight-FRAME_H*scale)/2;
  frame.style.transform=`translate(${x}px,${y}px) scale(${scale})`;
}
addEventListener('resize',fitFrame);fitFrame();

const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});window.ExperienceLifecycle?.ownRenderer(renderer);
renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));
renderer.setSize(FRAME_W,FRAME_H,false);
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.05;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;

const scene=new THREE.Scene();
// 背景照片具有明确的桌面透视；使用接近中长焦摄影的透视相机，
// 并从人台中心上方轻微俯视，使底座上表面与桌面透视一致。
const camera=new THREE.PerspectiveCamera(33,FRAME_W/FRAME_H,.01,100);
camera.position.set(0,1.2,16);
camera.lookAt(0,-.1,0);

scene.add(new THREE.HemisphereLight(0xffe5bd,0x2d160c,2.15));
const key=new THREE.DirectionalLight(0xffd29b,4.2);key.position.set(-5,8,8);scene.add(key);
const fill=new THREE.DirectionalLight(0xb86632,1.5);fill.position.set(7,2,5);scene.add(fill);
const rim=new THREE.DirectionalLight(0xffbd68,2.0);rim.position.set(0,5,-7);scene.add(rim);

const pivot=new THREE.Group();scene.add(pivot);
let model=null,targetRotation=0,currentRotation=0;
let tensionSystem=null;
let gestureTarget=0;
const gestureControl={amount:0,regionY:.5,side:0,angle:0,active:false,frozen:false};
const gestureSmoothed={amount:0,regionY:.5,side:0,angle:0};
let frozenControl=null,geometryHeld=false,linkedContext={},lastSavedRecordId=null;
const debugGestureState=new URLSearchParams(location.search).get('state');
if(debugGestureState==='tight')gestureTarget=0;
if(debugGestureState==='open')gestureTarget=1;
const debugGestureAmount=Number.parseFloat(new URLSearchParams(location.search).get('gestureAmount'));
const debugGestureAngle=Number.parseFloat(new URLSearchParams(location.search).get('gestureAngle'));
if(Number.isFinite(debugGestureAmount)){
  gestureControl.amount=THREE.MathUtils.clamp(debugGestureAmount,0,1);
  gestureControl.angle=Number.isFinite(debugGestureAngle)?debugGestureAngle:0;
  gestureControl.regionY=THREE.MathUtils.clamp(.5+.38*Math.sin(gestureControl.angle),.10,.90);
  gestureControl.side=THREE.MathUtils.clamp(Math.cos(gestureControl.angle),-1,1);
  gestureControl.active=true;
}

const contourGesture=createContourGesture(gestureControl);
const contourSettle=createContourSettle();
Experience.onActive(active=>{contourGesture.setActive(active&&!document.hidden);if(!active)contourSettle.reset();});
document.addEventListener('visibilitychange',()=>contourGesture.setActive(Experience.active&&!document.hidden));
function makeFiberTexture(){
  const fiber=document.createElement('canvas');fiber.width=96;fiber.height=8;
  const context=fiber.getContext('2d');
  const gradient=context.createLinearGradient(0,0,96,0);
  gradient.addColorStop(0,'#6f3e1e');gradient.addColorStop(.32,'#b07a3a');
  gradient.addColorStop(.55,'#75431f');gradient.addColorStop(.8,'#c0914c');gradient.addColorStop(1,'#68401f');
  context.fillStyle=gradient;context.fillRect(0,0,96,8);
  for(let x=0;x<96;x+=3){
    context.fillStyle=x%6?'rgba(255,224,158,.10)':'rgba(45,20,7,.16)';
    context.fillRect(x,0,1,8);
  }
  const texture=new THREE.CanvasTexture(fiber);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(7,1);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

function createTensionSystem(target,box){
  target.updateMatrixWorld(true);
  const group=new THREE.Group();group.name='organic-tailoring-tension-lines';
  const center=box.getCenter(new THREE.Vector3());
  const size=box.getSize(new THREE.Vector3());
  const castRadius=Math.max(size.x,size.z)*1.35;
  const raycaster=new THREE.Raycaster();
  const outward=new THREE.Vector3(),origin=new THREE.Vector3(),direction=new THREE.Vector3();
  const normalMatrix=new THREE.Matrix3();
  const surfacePoint=(y,angle,lift=.012)=>{
    outward.set(Math.cos(angle),0,Math.sin(angle));
    origin.set(center.x+outward.x*castRadius,y,center.z+outward.z*castRadius);
    direction.copy(outward).multiplyScalar(-1);
    raycaster.set(origin,direction);
    const hit=raycaster.intersectObject(target,true)[0];
    if(!hit)return null;
    normalMatrix.getNormalMatrix(hit.object.matrixWorld);
    const normal=hit.face.normal.clone().applyMatrix3(normalMatrix).normalize();
    return hit.point.clone().addScaledVector(normal,lift);
  };

  let seed=0x5f3759df;
  const random=()=>{
    seed=(seed+0x6d2b79f5)|0;
    let value=seed;
    value=Math.imul(value^(value>>>15),value|1);
    value^=value+Math.imul(value^(value>>>7),value|61);
    return ((value^(value>>>14))>>>0)/4294967296;
  };
  const mix=(a,b,t)=>a+(b-a)*t;
  const lineCount=24;
  const sampleCount=64;
  const wires=[];
  const palette=[new THREE.Color(0x774321),new THREE.Color(0xa56b31),new THREE.Color(0xc08a43),new THREE.Color(0x875027)];
  const bandPairs=[
    [2.48,1.12],[2.34,.38],[2.16,-.16],[1.94,.72],
    [1.72,-.24],[1.48,2.30],[1.22,.12],[.94,2.02],
    [.66,1.62],[.34,1.28],[-.12,.82],[.18,2.18]
  ];

  for(let index=0;index<lineCount;index++){
    const controls=[];
    const controlCount=9+Math.floor(random()*3);
    const pair=bandPairs[index%bandPairs.length];
    const reverse=index%5===3;
    const startY=(reverse?pair[1]:pair[0])+mix(-.13,.13,random());
    const endY=(reverse?pair[0]:pair[1])+mix(-.13,.13,random());
    const backRoute=index%6===0;
    const startAngle=backRoute
      ?mix(-Math.PI*.82,-Math.PI*.18,random())
      :mix(Math.PI*.10,Math.PI*.90,random());
    const direction=random()>.47?1:-1;
    const angleTravel=direction*mix(Math.PI*.28,Math.PI*1.08,random());
    const phase=mix(0,Math.PI*2,random());
    for(let pointIndex=0;pointIndex<controlCount;pointIndex++){
      const t=pointIndex/(controlCount-1);
      const y=THREE.MathUtils.clamp(
        mix(startY,endY,t)+Math.sin(t*Math.PI*1.9+phase)*mix(.06,.24,random())*Math.sin(Math.PI*t),
        -.42,2.62
      );
      const angle=startAngle+angleTravel*t+
        Math.sin(t*Math.PI*2.4+phase)*mix(.16,.52,random())*Math.sin(Math.PI*t);
      const point=surfacePoint(y,angle,mix(.014,.028,random()));
      if(point)controls.push(point);
    }
    if(controls.length<6)continue;

    const tightCurve=new THREE.CatmullRomCurve3(controls,false,'centripetal',.38);
    const tight=tightCurve.getPoints(sampleCount-1);
    const looseControls=controls.map((point,controlIndex)=>{
      const t=controlIndex/(controls.length-1);
      const anchorFade=Math.pow(Math.sin(Math.PI*t),.72);
      const radial=new THREE.Vector3(point.x-center.x,0,point.z-center.z);
      if(radial.lengthSq()<.0001)radial.set(Math.cos(startAngle),0,Math.sin(startAngle));
      radial.normalize();
      const bulge=mix(.32,.82,random())*anchorFade*(.72+.28*Math.sin(t*Math.PI*2+phase));
      const lateral=(index%2?1:-1)*Math.sin(Math.PI*t)*mix(.14,.46,random());
      return point.clone()
        .addScaledVector(radial,bulge)
        .add(new THREE.Vector3(
          lateral+Math.sin(t*Math.PI*3.1+phase)*mix(.04,.20,random())*anchorFade,
          Math.sin(t*Math.PI*2.4+phase*.7)*mix(.05,.24,random())*anchorFade,
          Math.cos(t*Math.PI*2.7+phase)*mix(.02,.14,random())*anchorFade
        ));
    });
    const loose=new THREE.CatmullRomCurve3(looseControls,false,'centripetal',.38).getPoints(sampleCount-1);
    const positions=new Float32Array(sampleCount*3);
    const colors=new Float32Array(sampleCount*3);
    const baseColor=palette[index%palette.length];
    for(let sample=0;sample<sampleCount;sample++){
      const shimmer=.82+.22*Math.sin(sample*.73+phase);
      colors[sample*3]=baseColor.r*shimmer;
      colors[sample*3+1]=baseColor.g*shimmer;
      colors[sample*3+2]=baseColor.b*shimmer;
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
    geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    const material=new THREE.LineBasicMaterial({
      vertexColors:true,transparent:true,opacity:mix(.82,.98,random()),depthWrite:false
    });
    const line=new THREE.Line(geometry,material);
    line.renderOrder=2;
    group.add(line);
    wires.push({
      tight,loose,positions,geometry,
      amount:.52+random()*.15,
      velocity:0,
      stiffness:mix(.0046,.0082,random()),
      damping:mix(.86,.91,random()),
      delay:mix(-.055,.055,random()),
      phase,
      breath:mix(.006,.018,random())
    });
  }

  pivot.add(group);
  return {
    group,
    update(time,targetAmount){
      for(const wire of wires){
        const breathing=Math.sin(time*.00072+wire.phase)*wire.breath;
        const desired=THREE.MathUtils.clamp(targetAmount+wire.delay+breathing,0,1);
        wire.velocity+=(desired-wire.amount)*wire.stiffness;
        wire.velocity*=wire.damping;
        wire.amount=THREE.MathUtils.clamp(wire.amount+wire.velocity,0,1);
        for(let sample=0;sample<sampleCount;sample++){
          const tightPoint=wire.tight[sample];
          const loosePoint=wire.loose[sample];
          const offset=sample*3;
          wire.positions[offset]=mix(tightPoint.x,loosePoint.x,wire.amount);
          wire.positions[offset+1]=mix(tightPoint.y,loosePoint.y,wire.amount);
          wire.positions[offset+2]=mix(tightPoint.z,loosePoint.z,wire.amount);
        }
        wire.geometry.attributes.position.needsUpdate=true;
        wire.geometry.computeBoundingSphere();
      }
    }
  };
}

function createContinuousThreadSystem(target,box,surfaceSamples=null){
  target.updateMatrixWorld(true);
  const group=new THREE.Group();group.name='single-continuous-tailoring-thread';
  const center=box.getCenter(new THREE.Vector3());
  const size=box.getSize(new THREE.Vector3());
  const castRadius=Math.max(size.x,size.z)*1.38;
  const raycaster=new THREE.Raycaster();
  const outward=new THREE.Vector3(),origin=new THREE.Vector3(),direction=new THREE.Vector3();
  const normalMatrix=new THREE.Matrix3();
  const mix=(a,b,t)=>a+(b-a)*t;
  const smooth=(value,min,max)=>THREE.MathUtils.smoothstep(value,min,max);
  const surfaceHit=(y,angle,lift=.015)=>{
    const key=JSON.stringify([y,angle,lift]);
    if(surfaceSamples&&Object.hasOwn(surfaceSamples,key)){
      const hit=surfaceSamples[key];
      return hit?{point:new THREE.Vector3().fromArray(hit.point),normal:new THREE.Vector3().fromArray(hit.normal)}:null;
    }
    outward.set(Math.cos(angle),0,Math.sin(angle));
    origin.set(center.x+outward.x*castRadius,y,center.z+outward.z*castRadius);
    direction.copy(outward).multiplyScalar(-1);
    raycaster.set(origin,direction);
    const hit=raycaster.intersectObject(target,true)[0];
    if(!hit)return null;
    normalMatrix.getNormalMatrix(hit.object.matrixWorld);
    const normal=hit.face.normal.clone().applyMatrix3(normalMatrix).normalize();
    return {point:hit.point.clone().addScaledVector(normal,lift),normal};
  };

  const startHit=surfaceHit(2.17,Math.PI*.82,.023);
  const endHit=surfaceHit(.42,Math.PI*.30,.023);
  const tight=[];
  const profile=[
    [-.43,.74,.42],[.08,.90,.49],[.55,.91,.50],[.94,.66,.41],
    [1.28,.61,.39],[1.72,.78,.47],[2.08,.91,.52],[2.43,1.05,.54],[2.57,.57,.38]
  ];
  const angularSteps=12;
  for(const entry of profile){
    entry.push([]);
    for(let step=0;step<angularSteps;step++){
      const angle=step/angularSteps*Math.PI*2;
      const hit=surfaceHit(entry[0],angle,0);
      const fallback=1/Math.sqrt(
        Math.pow(Math.cos(angle)/entry[1],2)+Math.pow(Math.sin(angle)/entry[2],2)
      );
      entry[3].push(hit?Math.hypot(hit.point.x-center.x,hit.point.z-center.z):fallback);
    }
  }
  const radiusInRow=(entry,angle)=>{
    const wrapped=((angle%(Math.PI*2))+Math.PI*2)%(Math.PI*2);
    const position=wrapped/(Math.PI*2)*angularSteps;
    const first=Math.floor(position)%angularSteps;
    const second=(first+1)%angularSteps;
    const previous=(first-1+angularSteps)%angularSteps;
    const next=(second+1)%angularSteps;
    const t=position-Math.floor(position),t2=t*t,t3=t2*t;
    return .5*((2*entry[3][first])+
      (-entry[3][previous]+entry[3][second])*t+
      (2*entry[3][previous]-5*entry[3][first]+4*entry[3][second]-entry[3][next])*t2+
      (-entry[3][previous]+3*entry[3][first]-3*entry[3][second]+entry[3][next])*t3);
  };
  const radiusAt=(y,angle)=>{
    for(let index=1;index<profile.length;index++){
      if(y<=profile[index][0]){
        const a=profile[index-1],b=profile[index];
        const t=THREE.MathUtils.clamp((y-a[0])/(b[0]-a[0]),0,1);
        return mix(radiusInRow(a,angle),radiusInRow(b,angle),t);
      }
    }
    return radiusInRow(profile.at(-1),angle);
  };
  const appendSurface=(y,angle,lift=.015)=>{
    const radius=radiusAt(y,angle)+lift+.040;
    tight.push(new THREE.Vector3(
      center.x+Math.cos(angle)*radius,
      y,
      center.z+Math.sin(angle)*radius
    ));
  };
  tight.push(startHit.point.clone());

  // 一根连续的偏心游线。路径不是重复绕圈：它持续越过腰线，在肩、胸腹与对侧胯部
  // 之间上下折返，并以不等尺度的小回环打断任何束腰或裙摆式轮廓。
  // x 为展开后的环向角度（单位为 PI），y 为高度；结尾角度与右胯大头钉同向。
  const guideRoute=[
    [.82,2.17],[.58,2.48],[1.10,2.36],[1.42,1.88],[.94,2.18],
    [.72,1.16],[.80,.18],[1.08,-.27],[1.42,.34],[1.18,1.34],
    [1.62,2.42],[2.08,1.92],[1.76,1.56],[2.34,.72],[2.18,-.18],
    [2.72,.48],[2.46,1.84],[2.94,2.28],[3.32,1.38],[2.86,.94],
    [3.48,.22],[3.82,-.30],[4.12,.62],[3.76,1.62],[4.28,2.46],
    [4.72,1.72],[4.38,1.06],[4.96,.30],[5.34,.92],[4.88,1.48],
    [5.42,2.22],[5.84,1.34],[5.58,.42],[6.10,-.22],[6.46,.56],
    [6.18,1.88],[6.74,2.36],[7.12,1.52],[6.82,.84],[7.36,.14],
    [7.78,.68],[7.46,1.76],[8.02,2.48],[8.44,1.96],[8.10,1.18],
    [8.66,.44],[8.38,-.26],[8.92,.22],[9.34,1.28],[9.04,2.18],
    [9.58,1.62],[10.02,.76],[9.70,.18],[10.26,-.30],[10.68,.52],
    [10.34,1.46],[10.88,2.42],[11.32,1.74],[11.02,.96],[11.58,.28],
    [12.02,.88],[11.70,1.92],[12.28,2.30],[12.68,1.38],[12.36,.62],
    [12.92,-.22],[13.34,.42],[13.04,1.56],[13.62,2.46],[14.06,1.82],
    [13.72,1.04],[14.28,.20],[14.72,.72],[14.38,1.68],[14.94,2.28],
    [15.36,1.44],[15.04,.54],[15.62,-.28],[16.06,.36],[15.72,1.28],
    [16.30,2.38],[16.72,1.72],[16.42,.82],[16.96,.12],[17.40,.64],
    [17.08,1.54],[17.62,2.20],[18.04,1.30],[17.74,.52],[18.18,.18],
    [18.62,.94],[18.36,1.92],[18.88,2.50],[19.24,1.58],[18.96,.72],
    [19.52,-.24],[19.90,.44],[19.64,1.34],[20.18,2.24],[20.56,1.46],
    [20.28,.58],[20.82,.06],[21.18,.86],[20.92,1.82],[21.44,2.38],
    [21.82,1.18],[21.54,.36],[22.06,-.28],[22.42,.64],[22.16,1.56],
    [22.70,2.44],[23.08,1.70],[22.78,.88],[23.32,.20],[23.66,.76],
    [23.40,1.92],[23.94,2.30],[24.28,1.34],[24.02,.46],[24.54,-.26],
    [24.90,.54],[24.62,1.48],[25.16,2.48],[25.54,1.76],[25.24,.96],
    [25.80,.18],[26.16,.72],[25.88,1.66],[26.42,2.22],[26.78,1.26],
    [26.52,.38],[27.06,-.30],[27.44,.58],[27.14,1.54],[27.68,2.42],
    [28.06,1.64],[27.78,.82],[28.32,.10],[28.70,.92],[28.40,1.88],
    [28.94,2.34],[29.30,1.40],[29.04,.52],[29.58,-.22],[29.96,.48],
    [29.68,1.44],[30.22,2.46],[30.58,1.68],[30.30,.76],[30.84,.16],
    [31.20,.84],[30.94,1.78],[31.48,2.26],[31.84,1.30],[31.56,.40],
    [32.10,-.28],[32.48,.62],[32.18,1.58],[32.74,2.40],[33.10,1.52],
    [32.82,.66],[33.36,.08],[33.72,.90],[33.46,1.86],[34.00,2.32],
    [34.36,1.36],[34.08,.48],[34.62,-.24],[35.00,.56],[34.72,1.50],
    [35.26,2.42],[35.64,1.60],[35.36,.74],[35.90,.14],[36.18,.88],
    [35.96,1.72],[36.42,1.20],[36.12,.62],[36.30,.42]
  ];
  const routeNodes=[];
  guideRoute.forEach((point,index)=>{
    routeNodes.push(point);
    if(index===0||index===guideRoute.length-1)return;
    const next=guideRoute[index+1];
    if(!next)return;
    const pattern=index%7;
    const midAngle=(point[0]+next[0])*.5;
    const midY=(point[1]+next[1])*.5;
    const direction=pattern%2===0?1:-1;
    // 不均匀插入反向小结：有些突然收窄，有些向外偏转，有些保留空白。
    if(pattern!==3){
      const angleKick=direction*(pattern===0?.28:pattern===5?.18:.11);
      const heightKick=(pattern===1?-.20:pattern===4?.24:direction*.11);
      routeNodes.push([midAngle+angleKick,THREE.MathUtils.clamp(midY+heightKick,-.40,2.55)]);
    }
    if(pattern===0||pattern===5){
      routeNodes.push([
        point[0]+direction*(pattern===0?.16:.09),
        THREE.MathUtils.clamp(point[1]+(pattern===0?-.27:.19),-.40,2.55)
      ]);
    }
  });
  const route=routeNodes.map(([angle,y])=>new THREE.Vector3(angle*Math.PI,y,0));
  const routeCurve=new THREE.CatmullRomCurve3(route,false,'centripetal',.34);
  const routeSamples=routeCurve.getPoints(route.length*38);
  for(let index=1;index<routeSamples.length-1;index++){
    const point=routeSamples[index];
    appendSurface(THREE.MathUtils.clamp(point.y,-.43,2.57),point.x,.018);
  }
  tight.push(endHit.point.clone());

  // 固定松开形态：靠近两枚钉保持张力，中段形成非对称的大型空间回环。
  const loose=tight.map((point,index)=>{
    const t=index/(tight.length-1);
    if(index===0||index===tight.length-1)return point.clone();
    const anchorFade=smooth(t,.015,.16)*(1-smooth(t,.84,.985));
    const radial=new THREE.Vector3(point.x-center.x,0,point.z-center.z);
    if(radial.lengthSq()<.0001)radial.set(1,0,0);
    radial.normalize();
    const yNorm=THREE.MathUtils.clamp((point.y+.43)/3.0,0,1);
    const region=.88+
      .40*Math.exp(-Math.pow((yNorm-.78)/.17,2))+
      .48*Math.exp(-Math.pow((yNorm-.48)/.19,2))+
      .34*Math.exp(-Math.pow((yNorm-.18)/.17,2));
    const irregular=.78+.25*Math.sin(index*.163)+.16*Math.sin(index*.071+1.4);
    const amplitude=anchorFade*region*irregular;
    const sideBias=anchorFade*(.62*Math.sin(index*.087+1.1)+.28*Math.sin(index*.211));
    const vertical=anchorFade*(.24*Math.sin(index*.103+.8)+.13*Math.cos(index*.233));
    const depth=anchorFade*.25*Math.sin(index*.137+2.2);
    return point.clone().addScaledVector(radial,amplitude)
      .add(new THREE.Vector3(sideBias,vertical,depth));
  });

  const pointCount=tight.length;let lastAmount=-1,lastRegion=-1,lastSide=-2,lastAngle=-10;
  const positions=new Float32Array(pointCount*3);
  const colors=new Float32Array(pointCount*3);
  const amounts=new Float32Array(pointCount).fill(0);
  const velocities=new Float32Array(pointCount);
  const stiffness=new Float32Array(pointCount);
  const damping=new Float32Array(pointCount);
  const localHeights=new Float32Array(pointCount);
  const pointSides=new Float32Array(pointCount);
  const pointFronts=new Float32Array(pointCount);
  const anchorFades=new Float32Array(pointCount);
  const directionalNoise=new Float32Array(pointCount);
  const fixedWeights=new Float32Array(pointCount);
  const edgeLengthScales=new Float32Array(pointCount);
  const edgeBandOffsets=new Float32Array(pointCount);
  const arcLengths=new Float32Array(pointCount);
  const copperDark=new THREE.Color(0x54301c);
  const copperLight=new THREE.Color(0xb57a3a);
  let totalArcLength=0;
  for(let index=1;index<pointCount;index++){
    totalArcLength+=tight[index].distanceTo(tight[index-1]);
    arcLengths[index]=totalArcLength;
  }
  const seededRandom=(()=>{
    let state=0x41c6ce57;
    return ()=>{
      state=(state+0x6d2b79f5)|0;
      let value=Math.imul(state^(state>>>15),1|state);
      value=value+Math.imul(value^(value>>>7),61|value)^value;
      return ((value^(value>>>14))>>>0)/4294967296;
    };
  })();
  const knotCount=43;
  const lengthKnots=Array.from({length:knotCount},()=>.88+seededRandom()*.22);
  const bandKnots=Array.from({length:knotCount},()=>seededRandom()*2-1);
  const sampleSmoothField=(knots,t)=>{
    const scaled=THREE.MathUtils.clamp(t,0,1)*(knots.length-1);
    const left=Math.min(Math.floor(scaled),knots.length-2);
    const blend=THREE.MathUtils.smoothstep(scaled-left,0,1);
    return mix(knots[left],knots[left+1],blend);
  };
  for(let index=0;index<pointCount;index++){
    const point=tight[index];
    const localY=THREE.MathUtils.clamp((point.y+.43)/3.0,0,1);
    const pathT=index/(pointCount-1);
    localHeights[index]=localY;
    pointSides[index]=THREE.MathUtils.clamp((point.x-center.x)/(size.x*.48),-1,1);
    const front=THREE.MathUtils.clamp((point.z-center.z)/(size.z*.5),-1,1);
    pointFronts[index]=front;
    anchorFades[index]=smooth(pathT,.012,.12)*(1-smooth(pathT,.88,.992));
    directionalNoise[index]=.72+.28*Math.sin(index*.071+1.4)+.15*Math.sin(index*.193);
    // 每个周期中央40%的控制点完全贴身，周期边缘以连续权重过渡到可松弛区段。
    const cycle=(index%144)/144;
    const distributedAnchor=1-smooth(Math.abs(cycle-.5),.20,.29);
    // 右肩—右胸—右腰保持连续缠绕；正面各高度另外保留分散的贴身线迹。
    const rightCore=smooth(pointSides[index],.02,.62)*smooth(localY,.25,.40)*(1-smooth(localY,.91,.99));
    const frontTrace=smooth(front,-.08,.68)*(.28+.12*Math.sin(index*.026+localY*4.2));
    fixedWeights[index]=THREE.MathUtils.clamp(Math.max(distributedAnchor,rightCore*.60,frontTrace),0,1);
    const arcT=totalArcLength>0?arcLengths[index]/totalArcLength:pathT;
    edgeLengthScales[index]=sampleSmoothField(lengthKnots,arcT);
    edgeBandOffsets[index]=sampleSmoothField(bandKnots,arcT);
    stiffness[index]=.022+.010*(.5+.5*Math.sin(index*.19+localY*3));
    damping[index]=.815+.035*(.5+.5*Math.cos(index*.127));
    const visibility=.48+.52*smooth(front,-.45,.72);
    const fiber=.86+.14*Math.sin(index*.73);
    const color=copperDark.clone().lerp(copperLight,visibility*.72).multiplyScalar(fiber);
    colors[index*3]=color.r;colors[index*3+1]=color.g;colors[index*3+2]=color.b;
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  const threadMaterial=new THREE.LineBasicMaterial({
    vertexColors:true,transparent:true,opacity:.94,depthTest:true,depthWrite:false
  });
  const thread=new THREE.Line(geometry,threadMaterial);
  const ropeAudio=createRopeMotionProbe(pointCount,size.x);
  thread.frustumCulled=false;thread.renderOrder=2;group.add(thread);

  const agedBronze=new THREE.MeshStandardMaterial({
    color:0x76502d,metalness:.58,roughness:.43,bumpMap:makeFiberTexture(),bumpScale:.004
  });
  const contactMaterial=new THREE.MeshBasicMaterial({color:0x2e170d,transparent:true,opacity:.28,depthWrite:false});
  const pinHeadGeometry=new THREE.SphereGeometry(.019,18,12);
  const pinShaftGeometry=new THREE.CylinderGeometry(.0045,.0055,.038,12);
  const contactGeometry=new THREE.CircleGeometry(.024,20);
  const up=new THREE.Vector3(0,1,0);
  const addPin=hit=>{
    const pin=new THREE.Group();
    pin.position.copy(hit.point).addScaledVector(hit.normal,-.012);
    pin.quaternion.setFromUnitVectors(up,hit.normal);
    const contact=new THREE.Mesh(contactGeometry,contactMaterial);
    contact.rotation.x=-Math.PI/2;contact.position.y=.013;pin.add(contact);
    const shaft=new THREE.Mesh(pinShaftGeometry,agedBronze);shaft.position.y=.029;shaft.castShadow=true;pin.add(shaft);
    const head=new THREE.Mesh(pinHeadGeometry,agedBronze);head.scale.set(1.18,.82,1.18);head.position.y=.051;head.castShadow=true;pin.add(head);
    group.add(pin);
  };
  addPin(startHit);addPin(endHit);

  pivot.add(group);
  return {
    group,
    update(time,control){
      const targetAmount=control.amount;
      const focusY=THREE.MathUtils.clamp(control.regionY,.08,.92);
      const focusSide=THREE.MathUtils.clamp(control.side,-1,1);
      const angle=control.angle;
      const angleX=Math.cos(angle),angleY=Math.sin(angle);
      const perpendicularX=-angleY,perpendicularY=angleX;
      const maxExtension=size.x*.72;
      const bandHalfWidth=size.x*.22;
      const changed=Math.abs(targetAmount-lastAmount)+Math.abs(focusY-lastRegion)+Math.abs(focusSide-lastSide)+Math.abs(angle-lastAngle)>1e-6;
      if(!changed)return;lastAmount=targetAmount;lastRegion=focusY;lastSide=focusSide;lastAngle=angle;
      const amount=THREE.MathUtils.smoothstep(targetAmount,0,1);
      for(let index=0;index<pointCount;index++){
        const heightDelta=(localHeights[index]-focusY)/.205;
        const regionWeight=Math.exp(-heightDelta*heightDelta);
        const sideDelta=(pointSides[index]-focusSide)/.74;
        // 手势方向决定主扩张侧，但反侧始终保留少量可见回环，避免线壳整体漂向一边。
        const unilateralWeight=.28+.72*Math.exp(-sideDelta*sideDelta);
        const bilateralBlend=1-smooth(Math.abs(focusSide),.06,.44);
        const sideWeight=mix(unilateralWeight,.62+.38*Math.abs(pointSides[index]),bilateralBlend);
        const movableWeight=1-fixedWeights[index];
        const directional=amount*regionWeight*sideWeight*anchorFades[index]*directionalNoise[index]*movableWeight;
        const ambientAmount=amount*(.055+.055*(1-regionWeight))*movableWeight;
        // 所有可动区段都相对身体向外鼓起，手势侧仅改变幅度，不再整组横向平移。
        const widthDirection=Math.abs(pointSides[index])>.055?Math.sign(pointSides[index]):
          (Math.abs(focusSide)>.08?Math.sign(focusSide):1);
        const baselineSpread=amount*.34*anchorFades[index]*movableWeight*(.45+.55*Math.abs(pointSides[index]));
        const width=3.10*directional*(.70+.30*Math.abs(angleX))+baselineSpread;
        const lift=.72*directional*angleY;
        const depth=.58*directional*Math.sin(angle*1.37+index*.013);
        const offset=index*3;
        const originX=mix(tight[index].x,loose[index].x,ambientAmount);
        const originY=mix(tight[index].y,loose[index].y,ambientAmount);
        const originZ=mix(tight[index].z,loose[index].z,ambientAmount);
        const baseX=originX+widthDirection*width;
        const baseY=originY+lift;
        const baseZ=originZ+depth;
        // 仅摊开原本位于外缘、最容易形成尖端的控制点；贴身路径和普通回环保持上一版坐标。
        const outerMask=smooth(directional,.20,.48)*movableWeight;
        const baseDistance=Math.min(Math.hypot(baseX-originX,baseY-originY),maxExtension);
        const edgeDistance=Math.min(baseDistance*edgeLengthScales[index],maxExtension);
        const bandOffset=edgeBandOffsets[index]*bandHalfWidth;
        const dispersedX=originX+angleX*edgeDistance+perpendicularX*bandOffset;
        const dispersedY=originY+angleY*edgeDistance+perpendicularY*bandOffset;
        positions[offset]=mix(baseX,dispersedX,outerMask);
        positions[offset+1]=mix(baseY,dispersedY,outerMask);
        positions[offset+2]=baseZ;
      }
      geometry.attributes.position.needsUpdate=true;
      const audioMotion=ropeAudio.sample(positions,time);
      if(audioMotion&&Experience.active){
        document.body.dataset.ropeMotion=JSON.stringify(audioMotion);
        parent.postMessage({type:'atelier:audio-motion',module:'silhouette',...audioMotion},location.origin);
      }
    },
    hold(){velocities.fill(0);},
    snapshot(control){
      const points=[];
      const stride=Math.max(1,Math.floor(pointCount/520));
      for(let index=0;index<pointCount;index+=stride){
        const offset=index*3;
        points.push([
          Number(positions[offset].toFixed(4)),
          Number(positions[offset+1].toFixed(4)),
          Number(positions[offset+2].toFixed(4))
        ]);
      }
      const xs=points.map(point=>point[0]),ys=points.map(point=>point[1]),zs=points.map(point=>point[2]);
      const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys),minZ=Math.min(...zs),maxZ=Math.max(...zs);
      const width=Math.max(maxX-minX,.0001),height=Math.max(maxY-minY,.0001),depth=Math.max(maxZ-minZ,.0001);
      const centroid=points.reduce((sum,point)=>{
        sum[0]+=point[0];sum[1]+=point[1];sum[2]+=point[2];return sum;
      },[0,0,0]).map(value=>value/points.length);
      const quantile=(values,ratio)=>{
        const sorted=[...values].sort((a,b)=>a-b);
        const position=(sorted.length-1)*ratio;
        const lower=Math.floor(position),upper=Math.ceil(position),blend=position-lower;
        return sorted[lower]*(1-blend)+sorted[upper]*blend;
      };
      const bandDefinitions=[
        ['lower',0,.16],['hip',.16,.36],['waist',.36,.54],['chest',.54,.76],['shoulder',.76,1.001]
      ];
      const bands={};
      for(const [name,from,to] of bandDefinitions){
        const bandPoints=points.filter(point=>{
          const normalized=(point[1]-minY)/height;
          return normalized>=from&&normalized<to;
        });
        if(!bandPoints.length)continue;
        const bandXs=bandPoints.map(point=>point[0]);
        const left=quantile(bandXs,.05),right=quantile(bandXs,.95);
        bands[name]={
          width:Number((right-left).toFixed(4)),
          centerX:Number(((left+right)/2).toFixed(4)),
          left:Number(left.toFixed(4)),
          right:Number(right.toFixed(4)),
          density:Number((bandPoints.length/points.length).toFixed(4))
        };
      }
      const silhouette=[];
      const silhouetteBands=18;
      for(let bandIndex=0;bandIndex<silhouetteBands;bandIndex++){
        const from=bandIndex/silhouetteBands,to=(bandIndex+1)/silhouetteBands;
        const bandPoints=points.filter(point=>{
          const normalized=(point[1]-minY)/height;
          return normalized>=from&&(bandIndex===silhouetteBands-1?normalized<=to:normalized<to);
        });
        if(!bandPoints.length)continue;
        const bandXs=bandPoints.map(point=>point[0]);
        const left=quantile(bandXs,.05),right=quantile(bandXs,.95);
        silhouette.push({
          y:Number((minY+height*(from+to)/2).toFixed(4)),
          left:Number(left.toFixed(4)),
          right:Number(right.toFixed(4)),
          width:Number((right-left).toFixed(4))
        });
      }
      let pathLength=0;
      for(let index=1;index<points.length;index++){
        pathLength+=Math.hypot(
          points[index][0]-points[index-1][0],
          points[index][1]-points[index-1][1],
          points[index][2]-points[index-1][2]
        );
      }
      const leftReach=Math.max(centroid[0]-minX,0),rightReach=Math.max(maxX-centroid[0],0);
      const widestBand=Object.entries(bands).sort((a,b)=>b[1].width-a[1].width)[0]?.[0]||null;
      return {
        version:2,
        type:'preferred-contour-morphology',
        recordId:`preferred-contour-${Date.now().toString(36)}`,
        recordedAt:new Date().toISOString(),
        pointCount,
        sampleStride:stride,
        confirmation:{stableHoldMs:0,source:'current-visible-contour'},
        control:{
          amount:Number(control.amount.toFixed(4)),
          regionY:Number(control.regionY.toFixed(4)),
          side:Number(control.side.toFixed(4)),
          angle:Number(control.angle.toFixed(4))
        },
        morphology:{
          bounds:{
            min:[Number(minX.toFixed(4)),Number(minY.toFixed(4)),Number(minZ.toFixed(4))],
            max:[Number(maxX.toFixed(4)),Number(maxY.toFixed(4)),Number(maxZ.toFixed(4))],
            size:[Number(width.toFixed(4)),Number(height.toFixed(4)),Number(depth.toFixed(4))]
          },
          centroid:centroid.map(value=>Number(value.toFixed(4))),
          aspectRatio:Number((width/height).toFixed(4)),
          leftReach:Number(leftReach.toFixed(4)),
          rightReach:Number(rightReach.toFixed(4)),
          asymmetry:Number(((rightReach-leftReach)/(leftReach+rightReach||1)).toFixed(4)),
          pathLength:Number(pathLength.toFixed(4)),
          widestBand,
          bands,
          silhouette
        },
        points
      };
    }
  };
}

function holdVisibleShape(){
 geometryHeld=true;frozenControl={...gestureSmoothed,frozen:true};
 Object.assign(gestureControl,frozenControl);tensionSystem?.hold();
 parent.postMessage({type:'atelier:audio-motion',module:'silhouette',speed:0,stretch:0,tension:0,pan:0},location.origin);
}
function saveStructure(confirmation){
 if(contourGesture.state().phase==='saved')return true;
 if(!tensionSystem){parent.postMessage({type:'atelier:record-error',message:'轮廓模型正在载入，请稍候'},location.origin);return false;}
 const snapshot=tensionSystem.snapshot(frozenControl||gestureSmoothed);snapshot.confirmation=confirmation;
 try{
  for(const [key,limit,value] of [['mannequin-extension-structures-v1',30,snapshot],['mannequin-preferred-contours-v1',60,{recordId:snapshot.recordId,recordedAt:snapshot.recordedAt,confirmation:snapshot.confirmation,control:snapshot.control,morphology:snapshot.morphology}]]){
   let records;try{records=JSON.parse(localStorage.getItem(key)||'[]')}catch{records=[]}if(!Array.isArray(records))records=[];records.push(value);records=records.slice(-limit);
   while(records.length>1&&JSON.stringify(records).length>260000)records.shift();
   for(;;){try{localStorage.setItem(key,JSON.stringify(records));break}catch(error){if(records.length<=1)throw error;records.splice(0,Math.max(1,Math.floor(records.length/2)));}}
  }
 }catch{document.body.dataset.archiveWarning='contour-history';}
  lastSavedRecordId=snapshot.recordId;contourGesture.markSaved();holdVisibleShape();
  dispatchEvent(new CustomEvent('mannequin-structure-captured',{detail:snapshot}));
  dispatchEvent(new CustomEvent('mannequin-preferred-contour-analyzed',{detail:snapshot}));return true;
}
let pendingAutoConfirmation=null,lastAutoRetry=0;
// Keep the approved controller, exact two-second rule and held geometry. A slow
// inference result must not hold this clock hostage inside an awaited promise.
const captureClock=setInterval(()=>{
 if(!Experience.active||Experience.visualsPaused||document.hidden)return;
 const now=performance.now(),state=contourGesture.state(now);
 if(state.phase==='inactive')pendingAutoConfirmation=null;
 if(state.phase==='adjusting'&&pendingAutoConfirmation?.source==='hand-withdrawn')pendingAutoConfirmation=null;
 if(state.phase==='withdrawing'&&state.remainingMs<=1880&&!geometryHeld)holdVisibleShape();
 const confirmation=pendingAutoConfirmation||contourGesture.tick(now)||contourSettle.tick(now);
 if(confirmation&&!geometryHeld)holdVisibleShape();
 if(confirmation&&now-lastAutoRetry>=450){lastAutoRetry=now;pendingAutoConfirmation=saveStructure(confirmation)?null:confirmation;}
 markGestureStatus(now);
},40);
addEventListener('pagehide',()=>clearInterval(captureClock),{once:true});
window.ExperienceLifecycle?.onDispose(()=>clearInterval(captureClock));
let lastGestureLabel='';
function markGestureStatus(now){
 const state=contourGesture.state(now);document.body.dataset.contourGestureStatus=state.phase;
 document.body.dataset.contourControl=JSON.stringify(state.control);
 const stillRemaining=contourSettle.remaining(now);if(stillRemaining!==null)document.body.dataset.contourStillRemainingMs=String(Math.ceil(stillRemaining));else delete document.body.dataset.contourStillRemainingMs;
 if(state.remainingMs!==null)document.body.dataset.contourSaveRemainingMs=String(Math.ceil(state.remainingMs));else delete document.body.dataset.contourSaveRemainingMs;
 const label=state.phase+Experience.language+(document.body.dataset.contourCommit||'');
 if(label===lastGestureLabel)return;lastGestureLabel=label;
 const tip=document.querySelector('#tip');
 if(tip)tip.textContent=state.phase==='withdrawing'?Experience.t('当前轮廓已保留 · 收回手满2秒自动保存','Shape held · saving after 2 seconds without a hand'):state.phase==='saved'?(parent!==window&&document.body.dataset.contourCommit!=='confirmed'?Experience.t('轮廓已保留 · 正在保存到工作室','Shape held · saving to the atelier'):Experience.t('轮廓已保存','Silhouette saved')):Experience.t('轮廓跟随手势变化 · 停手或收手2秒保存 · 拖动换角度','Guide the shape with your hand · hold still or withdraw for 2 seconds to save · drag to inspect');
}
async function startHandTracking(){
 if(!Experience.active||!navigator.mediaDevices?.getUserMedia)return;
 try{
  const landmarker=await preparedTracker;if(!landmarker)throw Error('Gesture engine unavailable');
  const video=document.createElement('video');video.muted=true;video.playsInline=true;video.setAttribute('aria-hidden','true');Object.assign(video.style,{position:'fixed',width:'1px',height:'1px',left:'0',bottom:'0',opacity:'.001',pointerEvents:'none'});document.body.appendChild(video);
  video.srcObject=await window.ExperienceCamera.acquire();await video.play();
  let lastVideoTime=-1;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const detect=async()=>{
   if(!Experience.active||Experience.visualsPaused||document.hidden){requestAnimationFrame(detect);return;}
   const now=performance.now();
   if(video.readyState>=2&&video.currentTime!==lastVideoTime){
    lastVideoTime=video.currentTime;let detected;
    try{detected=await landmarker.detectForVideo(video,now);}catch(error){document.body.dataset.contourTrackingError=error.message;requestAnimationFrame(detect);return;}
    if(!Experience.active||Experience.visualsPaused||document.hidden){requestAnimationFrame(detect);return;}
    const landmarks=detected.landmarks?.[0];
    let input=null;
    if(landmarks){
     const palm=Math.max(distance(landmarks[0],landmarks[9]),.035),thumb=landmarks[4],finger=landmarks[8];
     const normalized=THREE.MathUtils.clamp((distance(thumb,finger)/palm-.12)/.78,0,1);
     const vx=finger.x-thumb.x,vy=finger.y-thumb.y,vectorLength=Math.max(Math.hypot(vx,vy),.0001);
     const palmPoints=[landmarks[0],landmarks[5],landmarks[9],landmarks[13],landmarks[17]],palmCenter=palmPoints.reduce((sum,point)=>({x:sum.x+point.x/palmPoints.length,y:sum.y+point.y/palmPoints.length}),{x:0,y:0});
     const fieldX=.5-palmCenter.x,fieldY=.5-palmCenter.y;
     input={amount:THREE.MathUtils.smoothstep(normalized,.08,.82),regionY:THREE.MathUtils.clamp(.5+.38*(-vy/vectorLength),.08,.92),side:THREE.MathUtils.clamp((.5-(finger.x+thumb.x)*.5)*1.25+(vx/vectorLength)*.34,-1,1),angle:Math.hypot(fieldX,fieldY)>.035?Math.atan2(fieldY,fieldX):gestureControl.angle};
    }
    const observedAt=performance.now();contourSettle.observe(input,observedAt);
    const result=contourGesture.observe(input,observedAt,gestureSmoothed);
    if(result.action==='hold')holdVisibleShape();
    if(result.moved){geometryHeld=false;frozenControl=null;Object.assign(gestureControl,result.control,{active:true,frozen:false});gestureTarget=gestureControl.amount;}
   }
   // Withdrawal timing is independent of inference delivery; see captureClock below.
   markGestureStatus(now);requestAnimationFrame(detect);
  };detect();
 }catch(error){console.info('Hand tracking unavailable; retaining the current contour.',error);}
}

new GLTFLoader().load('./assets/mannequin.glb',async gltf=>{
  model=gltf.scene;
  model.traverse(object=>{
    if(!object.isMesh)return;
    object.castShadow=true;object.receiveShadow=true;
    const materials=Array.isArray(object.material)?object.material:[object.material];
    materials.filter(Boolean).forEach(material=>{
      material.envMapIntensity=.55;
      if('roughness' in material)material.roughness=Math.min(1,material.roughness*1.08);
      material.needsUpdate=true;
    });
  });

  // 先按模型自身几何尺寸统一缩放，再把底座精准落回原图坐标。
  const initial=new THREE.Box3().setFromObject(model);
  const size=initial.getSize(new THREE.Vector3());
  const scale=TARGET_HEIGHT/Math.max(size.y,.0001);
  model.scale.setScalar(scale);
  model.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(model);
  const center=box.getCenter(new THREE.Vector3());
  model.position.x-=center.x;
  model.position.y+=TARGET_BOTTOM-box.min.y;
  model.position.z-=center.z;
  pivot.add(model);
  model.updateMatrixWorld(true);
  const surfaceBox=new THREE.Box3().setFromObject(model),surfaceSamples=validThreadSamples(await preparedSurfaceSamples,surfaceBox),surfaceStarted=performance.now();
  tensionSystem=createContinuousThreadSystem(model,surfaceBox,surfaceSamples);
  document.body.dataset.threadSurfacePreparation=surfaceSamples?'precomputed-110':'raycast-fallback';
  document.body.dataset.threadSurfaceMs=(performance.now()-surfaceStarted).toFixed(1);
  frame.classList.add('ready');
  loading.classList.add('done');
  renderer.render(scene,camera);document.body.dataset.ready='true';preparedTracker.then(tracker=>{if(tracker)Experience.ready()});
  Experience.whenActive(()=>{if(!Number.isFinite(debugGestureAmount))startHandTracking();});
},xhr=>{
  if(xhr.total){loading.querySelector('span').textContent=`正在载入人台模型 / Loading mannequin model ${Math.round(xhr.loaded/xhr.total*100)}%`;}
},error=>{
  reportFailure();loading.querySelector('span').textContent='人台模型载入失败 / Failed to load mannequin model';
});

let dragging=false,startX=0,startRotation=0;
viewport.addEventListener('pointerdown',event=>{
  if(event.target===resetButton)return;
  dragging=true;startX=event.clientX;startRotation=targetRotation;
  viewport.classList.add('dragging');viewport.setPointerCapture(event.pointerId);
});
viewport.addEventListener('pointermove',event=>{
  if(!dragging)return;
  targetRotation=THREE.MathUtils.clamp(startRotation+(event.clientX-startX)*.0045,-.48,.48);
});
function endDrag(){dragging=false;viewport.classList.remove('dragging')}
viewport.addEventListener('pointerup',endDrag);viewport.addEventListener('pointercancel',endDrag);
resetButton.addEventListener('click',()=>{targetRotation=0});

let lastRenderAt=0;
function render(){
  if(!Experience.active||Experience.visualsPaused){requestAnimationFrame(render);return;}
  const now=performance.now();
  currentRotation+=(targetRotation-currentRotation)*.085;
  pivot.rotation.y=currentRotation;
  if(!geometryHeld){
  const source=frozenControl||gestureControl;
  const dt=lastRenderAt?Math.min(.1,(now-lastRenderAt)/1000):1/60;
  const follow=1-Math.exp(-dt/.045);
  gestureSmoothed.amount+=(source.amount-gestureSmoothed.amount)*follow;
  gestureSmoothed.regionY+=(source.regionY-gestureSmoothed.regionY)*follow;
  gestureSmoothed.side+=(source.side-gestureSmoothed.side)*follow;
  const angleDelta=Math.atan2(Math.sin(source.angle-gestureSmoothed.angle),Math.cos(source.angle-gestureSmoothed.angle));
  gestureSmoothed.angle+=angleDelta*follow;
  tensionSystem?.update(now,gestureSmoothed);
  }
  lastRenderAt=now;renderer.render(scene,camera);requestAnimationFrame(render);
}
render();
addEventListener('atelier:capture-contour',()=>saveStructure({source:'personal-preference-button',stableHoldMs:0}));

installWorkingPreview({kind:'silhouette'});
addEventListener('atelier:context',event=>{linkedContext=event.detail;const selected=linkedContext.selections?.silhouette;if(selected?.recordId===lastSavedRecordId)return;const previous=selected?.control;if(previous&&Number.isFinite(previous.amount)){for(const key of ['amount','regionY','side','angle'])if(Number.isFinite(previous[key]))gestureControl[key]=gestureSmoothed[key]=previous[key];gestureControl.frozen=false;frozenControl=null;geometryHeld=false;contourGesture.restore(gestureSmoothed);document.body.dataset.restoredChoice='silhouette'}});
