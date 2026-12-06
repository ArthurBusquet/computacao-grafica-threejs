import * as THREE from 'three';
import { setDefaultMaterial } from '../../../libs/util/util.js';
import { DART } from '../config.js';

export function createDartMesh() {
   const dart = new THREE.Group();

   const shaftMaterial = setDefaultMaterial(DART.shaftColor);
   const headMaterial = setDefaultMaterial(DART.headColor);
   const fletchMaterial = setDefaultMaterial(DART.fletchColor);

   const shaftGeometry = new THREE.CylinderGeometry(DART.shaftRadius, DART.shaftRadius, DART.shaftLength, 8);
   shaftGeometry.rotateX(-Math.PI / 2);
   const shaft = new THREE.Mesh(shaftGeometry, shaftMaterial);
   dart.add(shaft);

   const headGeometry = new THREE.ConeGeometry(DART.headRadius, DART.headLength, 10);
   headGeometry.rotateX(-Math.PI / 2);
   const head = new THREE.Mesh(headGeometry, headMaterial);
   head.position.z = -(DART.shaftLength / 2 + DART.headLength / 2);
   dart.add(head);

   const fletchGeometry = new THREE.BoxGeometry(DART.fletchThickness, DART.fletchHeight, DART.fletchLength);
   const fletchZ = DART.shaftLength / 2 - DART.fletchLength / 2;
   for (let i = 0; i < DART.fletchCount; i++) {
      const fin = new THREE.Mesh(fletchGeometry, fletchMaterial);
      fin.position.set(DART.shaftRadius + DART.fletchThickness / 2, 0, fletchZ);

      const finGroup = new THREE.Group();
      finGroup.rotation.z = (i / DART.fletchCount) * Math.PI * 2;
      finGroup.add(fin);
      dart.add(finGroup);
   }

   dart.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
   });

   return dart;
}

export function disposeDartMesh(dart) {
   dart.traverse((child) => {
      if (!child.isMesh) return;
      child.geometry.dispose();
      child.material.dispose();
   });
}

const DEFAULT_FORWARD = new THREE.Vector3(0, 0, -1);

export function orientDartToDirection(dart, direction) {
   dart.quaternion.setFromUnitVectors(DEFAULT_FORWARD, direction);
}
