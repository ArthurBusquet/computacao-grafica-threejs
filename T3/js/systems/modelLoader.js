import * as THREE from 'three';
import { OBJLoader } from '../../../build/jsm/loaders/OBJLoader.js';
import { getMaxSize } from '../../../libs/util/util.js';

const templates = new Map();

export function loadObjModel({ objUrl, desiredSize, color }) {
   const cacheKey = `${objUrl}|${desiredSize ?? ''}|${color ?? ''}`;

   let template = templates.get(cacheKey);
   if (!template) {
      template = loadTemplate(objUrl, desiredSize, color);
      templates.set(cacheKey, template);
   }

   return template.then(cloneWithOwnMaterials);
}

function loadTemplate(objUrl, desiredSize, color) {
   return new Promise((resolve) => {
      new OBJLoader().load(
         objUrl,
         (object) => {
            paintLambert(object, color);
            fitToSize(object, desiredSize);
            resolve(object);
         },
         undefined,
         () => {
            console.warn(`[modelLoader] could not load "${objUrl}" - using a placeholder shape instead.`);
            resolve(buildPlaceholder(desiredSize, color));
         },
      );
   });
}

function cloneWithOwnMaterials(template) {
   const copy = template.clone();

   copy.traverse((child) => {
      if (!child.isMesh) return;
      child.material = Array.isArray(child.material)
         ? child.material.map((material) => material.clone())
         : child.material.clone();
   });

   return copy;
}

function paintLambert(object, color) {
   object.traverse((child) => {
      if (!child.isMesh) return;

      const groupCount = Array.isArray(child.material) ? child.material.length : 1;
      const build = () => new THREE.MeshLambertMaterial({ color: color || 'rgb(170, 170, 170)' });

      child.material = groupCount === 1 ? build() : Array.from({ length: groupCount }, build);
      child.castShadow = true;
      child.receiveShadow = true;
   });
}

function fitToSize(object, desiredSize) {
   if (desiredSize) {
      const maxSize = getMaxSize(object);
      if (maxSize > 0) object.scale.multiplyScalar(desiredSize / maxSize);
   }

   const box = new THREE.Box3().setFromObject(object);
   const center = box.getCenter(new THREE.Vector3());
   object.position.x -= center.x;
   object.position.z -= center.z;
   object.position.y -= box.min.y;
}

function buildPlaceholder(desiredSize, color) {
   const size = desiredSize || 1;
   const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(size / 2, 0),
      new THREE.MeshLambertMaterial({ color: color || 'rgb(170, 170, 170)' }),
   );
   mesh.position.y = size / 2;
   mesh.castShadow = true;
   mesh.receiveShadow = true;
   return mesh;
}
