import * as THREE from 'three';

const points = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const normal = new THREE.Vector3();
const edgeA = new THREE.Vector3();
const edgeB = new THREE.Vector3();

export function projectWorldUVs(root) {
   root.updateMatrixWorld(true);
   root.traverse((child) => {
      if (!child.isMesh || Array.isArray(child.material) || !child.material.map) return;
      if (child.userData.keepUVs) return;
      projectMesh(child);
   });
}

function projectMesh(mesh) {
   if (mesh.geometry.index) mesh.geometry = mesh.geometry.toNonIndexed();

   const position = mesh.geometry.attributes.position;
   const uv = new Float32Array(position.count * 2);
   const axis = mesh.userData.uvAxis;

   for (let i = 0; i + 2 < position.count; i += 3) {
      for (let k = 0; k < 3; k++) points[k].fromBufferAttribute(position, i + k).applyMatrix4(mesh.matrixWorld);
      faceNormal();

      const coords = axis && isRadialFace(axis) ? cylindricalUVs(axis) : planarUVs();
      for (let k = 0; k < 3; k++) uv.set(coords[k], (i + k) * 2);
   }

   mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function faceNormal() {
   edgeA.subVectors(points[1], points[0]);
   edgeB.subVectors(points[2], points[0]);
   normal.crossVectors(edgeA, edgeB);
   if (normal.lengthSq() === 0) normal.set(0, 1, 0);
   else normal.normalize();
}

function planarUVs() {
   const ax = Math.abs(normal.x);
   const ay = Math.abs(normal.y);
   const az = Math.abs(normal.z);

   if (ay >= ax && ay >= az) return points.map((p) => [p.x, -Math.sign(normal.y) * p.z]);
   if (ax >= az) return points.map((p) => [-Math.sign(normal.x) * p.z, p.y]);
   return points.map((p) => [Math.sign(normal.z) * p.x, p.y]);
}

function isRadialFace(axis) {
   const cx = (points[0].x + points[1].x + points[2].x) / 3 - axis.x;
   const cz = (points[0].z + points[1].z + points[2].z) / 3 - axis.y;
   const length = Math.hypot(cx, cz);
   if (length === 0) return false;
   return Math.abs((normal.x * cx + normal.z * cz) / length) > 0.7;
}

function cylindricalUVs(axis) {
   const angles = points.map((p) => Math.atan2(p.x - axis.x, p.z - axis.y));
   if (Math.max(...angles) - Math.min(...angles) > Math.PI) {
      for (let k = 0; k < 3; k++) if (angles[k] < 0) angles[k] += 2 * Math.PI;
   }

   const radius =
      points.reduce((sum, p) => sum + Math.hypot(p.x - axis.x, p.z - axis.y), 0) / 3;
   return points.map((p, k) => [angles[k] * radius, p.y]);
}
