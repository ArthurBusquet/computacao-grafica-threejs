import * as THREE from 'three';
import { setDefaultMaterial } from '../../../libs/util/util.js';
import { DART } from '../config.js';

/**
 * Builds one crossbow bolt from primitives (per the assignment: the dart
 * must be modeled, not imported) - a thin shaft, a conical head, and a fan
 * of fletching at the back. Shared by the weapon (the bolt resting
 * visibly on the crossbow before firing) and the projectile manager (the
 * same bolt in flight), so both look identical.
 *
 * Authored pointing down local -Z (the tip at the most negative Z), the
 * same "forward" convention the camera and its fire direction already use,
 * so a flying bolt's orientation can be set directly from its travel
 * direction with no extra bookkeeping.
 */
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

/** Disposes every geometry/material under a dart mesh (it's a Group, not a single Mesh). */
export function disposeDartMesh(dart) {
   dart.traverse((child) => {
      if (!child.isMesh) return;
      child.geometry.dispose();
      child.material.dispose();
   });
}

const DEFAULT_FORWARD = new THREE.Vector3(0, 0, -1);

/** Points a dart mesh along a world-space travel direction. */
export function orientDartToDirection(dart, direction) {
   dart.quaternion.setFromUnitVectors(DEFAULT_FORWARD, direction);
}
