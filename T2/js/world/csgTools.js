import * as THREE from 'three';
import { CSG } from '../../../libs/other/CSGMesh.js';

function updateObject(mesh) {
   mesh.matrixAutoUpdate = false;
   mesh.updateMatrix();
}

export function toCsg(mesh) {
   updateObject(mesh);
   return CSG.fromMesh(mesh);
}

export function createCsgMesh(csg, material) {
   const mesh = CSG.toMesh(csg, new THREE.Matrix4(), material);
   mesh.castShadow = true;
   mesh.receiveShadow = true;
   return mesh;
}

export function carve(mesh, cutters) {
   let csg = toCsg(mesh);
   for (const cutter of cutters) {
      csg = csg.subtract(toCsg(cutter));
   }

   const carved = createCsgMesh(csg, mesh.material);
   if (mesh.parent) {
      mesh.parent.add(carved);
      mesh.parent.remove(mesh);
   }
   return carved;
}

export function createArchCutter(width, straightHeight, depth, x, baseY, z, rotationY = 0) {
   const body = new THREE.Mesh(new THREE.BoxGeometry(width, straightHeight, depth));
   body.position.y = straightHeight / 2;

   const top = new THREE.Mesh(new THREE.CylinderGeometry(width / 2, width / 2, depth, 24));
   top.rotation.x = Math.PI / 2;
   top.position.y = straightHeight;

   const cutter = createCsgMesh(toCsg(body).union(toCsg(top)));
   cutter.position.set(x, baseY, z);
   cutter.rotation.y = rotationY;
   return cutter;
}

export function createBoxCutter(width, height, depth, x, y, z, rotationY = 0) {
   const cutter = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth));
   cutter.position.set(x, y, z);
   cutter.rotation.y = rotationY;
   return cutter;
}

export function createCollider(parent, width, height, depth, x, y, z) {
   const collider = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth));
   collider.position.set(x, y, z);
   collider.visible = false;
   parent.add(collider);
   return collider;
}
