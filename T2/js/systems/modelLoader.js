import * as THREE from 'three';
import { OBJLoader } from '../../../build/jsm/loaders/OBJLoader.js';
import { getMaxSize } from '../../../libs/util/util.js';

/**
 * Parsed models, keyed by url + requested size. Two enemies of the same
 * type ask for the same file, and parsing a multi-megabyte .obj twice (and
 * keeping two copies of its geometry on the GPU) buys nothing: the file is
 * loaded once and every caller gets a clone of that result instead.
 * @type {Map<string, Promise<THREE.Object3D>>}
 */
const templates = new Map();

/**
 * Loads an imported .obj model, paints every material with `color` as a
 * MeshLambertMaterial (the material the assignment requires for everything
 * except the keys), rescales it so its largest axis matches `desiredSize`,
 * and recenters it so it sits on its own local y = 0 with its horizontal
 * center at x = 0, z = 0. That lets every caller just set `.position` on
 * the result and get the model standing exactly there, the same way the
 * castle's own primitive-built meshes are authored.
 *
 * Each call resolves with its own clone: geometry is shared with the cached
 * template (that's the point), but materials are not, so one enemy fading
 * out on death can't drag every other copy of the same model with it.
 *
 * Resolves with a placeholder shape instead of rejecting when the file
 * can't be loaded, so a missing/renamed model degrades to something visible
 * rather than an enemy with no body - a console.warn marks the gap.
 *
 * @param {{objUrl: string, desiredSize?: number, color?: string}} spec
 * @returns {Promise<THREE.Object3D>}
 */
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

/** Shares the template's geometry (the memory win) but gives the copy its own materials. */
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

/** Every mesh gets a Lambert material in `color`, per the assignment's material rules. */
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

/** Rescales to `desiredSize` meters (largest axis) and drops/recenters the model onto its own y = 0, x = 0, z = 0. */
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
