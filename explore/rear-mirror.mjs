import * as THREE from 'three';
import { Reflector } from './vendor/Reflector.js';

// The imported oval has world-space vertices. Rebase them so Reflector's
// local +Z plane agrees with the actual glass, without moving its outline.
export function installRearMirror(source, scene, renderer, camera) {
  source.updateWorldMatrix(true, false);
  const geometry = source.geometry.clone().applyMatrix4(source.matrixWorld);
  geometry.computeBoundingBox();
  const center = geometry.boundingBox.getCenter(new THREE.Vector3());
  const normal = new THREE.Vector3();
  const normals = geometry.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < normals.count; i++) normal.add(v.fromBufferAttribute(normals, i));
  if (normal.lengthSq() < .01) normal.set(0, 0, 1);
  normal.normalize();
  if (normal.dot(camera.position.clone().sub(center)) < 0) normal.negate();
  const orientation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  geometry.translate(-center.x, -center.y, -center.z);
  geometry.applyQuaternion(orientation.clone().invert());

  const shader = {
    ...Reflector.ReflectorShader,
    name: 'ClearRearMirror',
    fragmentShader: Reflector.ReflectorShader.fragmentShader.replace(
      'blendOverlay( base.rgb, color )', 'base.rgb * vec3(0.96, 0.95, 0.93)'
    )
  };
  const resolution = Math.min(2048, renderer.capabilities.maxTextureSize);
  const mirror = new Reflector(geometry, {
    textureWidth: resolution, textureHeight: resolution,
    multisample: 2, clipBias: .003, shader
  });
  mirror.name = 'Rear mirror — live planar reflection';
  mirror.position.copy(center);
  mirror.quaternion.copy(orientation);
  mirror.material.side = THREE.DoubleSide;
  mirror.castShadow = false;
  mirror.receiveShadow = false;
  source.visible = false;
  scene.add(mirror);

  // Capture only when the visitor's view changes; retain full resolution
  // during walking and looking, and avoid rendering the room twice at rest.
  const capture = mirror.onBeforeRender;
  const previousPosition = new THREE.Vector3(Infinity, Infinity, Infinity);
  const previousRotation = new THREE.Quaternion();
  let previousAspect = 0, captures = 0,lastCaptureAt=-Infinity;
  mirror.onBeforeRender = function (r, s, c) {
    const now=performance.now();if(now-lastCaptureAt<1000/30)return;
    if (c.position.distanceToSquared(previousPosition) < 1e-10 &&
        1 - Math.abs(c.quaternion.dot(previousRotation)) < 1e-10 && c.aspect === previousAspect) return;
    capture.call(this, r, s, c);lastCaptureAt=now;
    previousPosition.copy(c.position);
    previousRotation.copy(c.quaternion);
    previousAspect = c.aspect;
    document.body.dataset.mirrorCaptures = String(++captures);
  };
  document.body.dataset.rearMirror = `planar-${resolution}`;
  return mirror;
}
