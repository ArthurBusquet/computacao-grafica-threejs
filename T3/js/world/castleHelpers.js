import * as THREE from 'three';
import { STAIR, DOOR } from '../config.js';

/**
 * Reusable primitive helpers for the castle blockout. All geometry is
 * created from THREE primitives and parented to the given group (typically
 * the castle root), which is already in the scene.
 *
 * @param {THREE.Object3D} parent
 */
export function createHelpers(parent) {
   /**
    * Box primitive. `y` is the mesh center, so ground-sitting blocks use y = height / 2.
    * @returns {THREE.Mesh}
    */
   function createBlock(width, height, depth, x, y, z, material) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
      mesh.position.set(x, y, z);
      return addMesh(mesh);
   }

   /**
    * Vertical cylinder sitting on the ground (center at height / 2).
    * @returns {THREE.Mesh}
    */
   function createCylinder(radius, height, x, z, material, radialSegments = 20) {
      const mesh = new THREE.Mesh(
         new THREE.CylinderGeometry(radius, radius, height, radialSegments),
         material,
      );
      mesh.position.set(x, height / 2, z);
      return addMesh(mesh);
   }

   /**
    * Cone whose center is at (x, y, z). Tip points +Y.
    * @returns {THREE.Mesh}
    */
   function createCone(radius, height, x, y, z, material, radialSegments = 16) {
      const mesh = new THREE.Mesh(new THREE.ConeGeometry(radius, height, radialSegments), material);
      mesh.position.set(x, y, z);
      return addMesh(mesh);
   }

   /**
    * Horizontal plane (XZ) used for courtyard floors.
    * @returns {THREE.Mesh}
    */
   function createPlane(width, depth, x, y, z, material) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, y, z);
      return addMesh(mesh);
   }

   /**
    * Stacked boxes standing in for a staircase. Each step is a taller block
    * sitting on the ground, advancing along `axis`.
    */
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

   /**
    * Straight stair using the shared STAIR rise/run, ending at `targetHeight`.
    * `x`/`z` is the start of the first tread, along `axis` in the `sign` direction.
    */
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

   /**
    * A pair of rectangular French-door leaves that swing inward around
    * their side hinges. Local +Z of the group is the outside (approach)
    * direction; the leaves swing into the interior of the castle/building.
    *
    * @param {{x: number, z: number, width: number, height: number, thickness?: number, facing: 'south'|'north'|'east'|'west', material: THREE.Material}} spec
    */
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
