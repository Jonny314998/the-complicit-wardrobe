import * as THREE from 'three';
import { CONFIG } from './config.js';
export function createMotion(model, light, shadeMaterials, reduced) {
  const swing=model.getObjectByName('SwingPivot');
  const drawer=model.getObjectByName('DrawerSlide');
  if(!swing||!drawer)throw new Error('模型缺少交互节点');
  const neutral=swing.quaternion.clone(),closed=drawer.position.clone();
  const axis=new THREE.Vector3(...swing.userData.axis).normalize();
  const slide=new THREE.Vector3(...drawer.userData.slide);
  let amplitude=0,opening=0,lamp=0,phase=0;
  const rotation=new THREE.Quaternion();
  const baseLight=light.intensity;
  return {
    update(dt,time,active){
      amplitude=THREE.MathUtils.damp(amplitude,active.has('swing')&&!reduced.matches?1:0,CONFIG.swingResponse,dt);
      if(amplitude>.0001)phase+=dt*Math.PI*2/CONFIG.swingPeriod;
      else phase=0;
      swing.quaternion.copy(neutral).multiply(rotation.setFromAxisAngle(axis,CONFIG.swingDirection*Math.sin(phase)*CONFIG.swingAngle*amplitude));
      opening=reduced.matches?(active.has('drawer')?1:0):THREE.MathUtils.damp(opening,active.has('drawer')?1:0,CONFIG.drawerResponse,dt);
      drawer.position.copy(closed).addScaledVector(slide,opening*drawer.userData.travel);
      lamp=THREE.MathUtils.damp(lamp,active.has('lamp')?1:0,4,dt);
      const flicker=reduced.matches?0:(Math.sin(time*4.1)+.35*Math.sin(time*7.3))/1.35;
      const intensity=1+lamp*(.04+flicker*CONFIG.lampVariation);
      light.intensity=baseLight*intensity;
      for(const mat of shadeMaterials)mat.emissiveIntensity=.12*intensity;
      document.body.dataset.swing=amplitude>.02?'moving':'rest';
      document.body.dataset.drawer=opening>.95?'open':opening<.01?'closed':'moving';
      document.body.dataset.lamp=lamp>.1?'active':'rest';
    },
  };
}

