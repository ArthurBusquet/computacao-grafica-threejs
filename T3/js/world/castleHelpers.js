import * as THREE from 'three';
import { STAIR, DOOR } from '../config.js';

export function createHelpers(parent) {
   function createBlock(width, height, depth, x, y, z, material) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
      mesh.position.set(x, y, z);
      return addMesh(mesh);
   }

   function createCylinder(radius, height, x, z, material, radialSegments = 20) {
      const mesh = new THREE.Mesh(
         new THREE.CylinderGeometry(radius, radius, height, radialSegments),
         material,
      );
      mesh.position.set(x, height / 2, z);
      return addMesh(mesh);
   }

   function createCone(radius, height, x, y, z, material, radialSegments = 16) {
      const mesh = new THREE.Mesh(new THREE.ConeGeometry(radius, height, radialSegments), material);
      mesh.position.set(x, y, z);
      return addMesh(mesh);
   }

   function createPlane(width, depth, x, y, z, material) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, y, z);
      return addMesh(mesh);
   }

   function createSimpleStairs({
      x,
      y = 0,
      z,
      stepWidth,
      stepRise,
      stepRun,
      steps,
      material,
      axis = 'z',
      sign = 1,
   }) {
      const meshes = [];
      for (let i = 0; i < steps; i++) {
         const height = (i + 1) * stepRise;
         const along = (i * stepRun + stepRun / 2) * sign;
         const cx = axis === 'x' ? x + along : x;
         const cz = axis === 'z' ? z + along : z;
         const sizeX = axis === 'x' ? stepRun : stepWidth;
         const sizeZ = axis === 'z' ? stepRun : stepWidth;
         meshes.push(createBlock(sizeX, height, sizeZ, cx, y + height / 2, cz, material));
      }
      return meshes;
   }

   function createStairsToHeight({
      x,
      y = 0,
      z,
      targetHeight,
      material,
      axis = 'z',
      sign = 1,
      width = STAIR.width,
   }) {
      const steps = Math.max(1, Math.round(targetHeight / STAIR.rise));
      return createSimpleStairs({
         x,
         y,
         z,
         stepWidth: width,
         stepRise: STAIR.rise,
         stepRun: STAIR.run,
         steps,
         material,
         axis,
         sign,
      });
   }

   function createDoors({ x, z, width, height, thickness = DOOR.leafThickness, facing, material }) {
      const yaw = {
         south: 0,
         west: -Math.PI / 2,
         north: Math.PI,
         east: Math.PI / 2,
      }[facing];

      const group = new THREE.Group();
      group.position.set(x, 0, z);
      group.rotation.y = yaw;
      parent.add(group);

      const leafWidth = width / 2 - 0.015;
      const openAngle = DOOR.openAngle;

      const leftHinge = new THREE.Group();
      leftHinge.position.set(-width / 2, 0, 0);
      group.add(leftHinge);
      const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(leafWidth, height, thickness), material);
      leftLeaf.position.set(leafWidth / 2, height / 2, 0);
      leftLeaf.userData.isDoor = true;
      addMesh(leftLeaf);
      leftHinge.add(leftLeaf);

      const rightHinge = new THREE.Group();
      rightHinge.position.set(width / 2, 0, 0);
      group.add(rightHinge);
      const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(leafWidth, height, thickness), material);
      rightLeaf.position.set(-leafWidth / 2, height / 2, 0);
      rightLeaf.userData.isDoor = true;
      addMesh(rightLeaf);
      rightHinge.add(rightLeaf);

      return {
         group,
         triggerPoint: new THREE.Vector3(x, height / 2, z),
         leaves: [
            { hinge: leftHinge, openAngle: openAngle },
            { hinge: rightHinge, openAngle: -openAngle },
         ],
      };
   }

   function addMesh(mesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
   }

   return {
      createBlock,
      createCylinder,
      createCone,
      createPlane,
      createSimpleStairs,
      createStairsToHeight,
      createDoors,
   };
}
