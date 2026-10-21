import * as THREE from 'three';
import { OBJLoader } from '../../../build/jsm/loaders/OBJLoader.js';
import { MTLLoader } from '../../../build/jsm/loaders/MTLLoader.js';
import { getMaxSize } from '../../../libs/util/util.js';

/**
 * Loads an imported .obj model (with an optional sibling .mtl), normalizes
 * every material to MeshLambertMaterial - the convention used everywhere
 * else in this scene, since OBJ+MTL normally comes in as MeshPhongMaterial
 * - rescales it so its largest axis matches `desiredSize`, and recenters it
 * so it sits on its own local y = 0 with its horizontal center at x = 0,
 * z = 0. That lets every caller just set `.position` on the result and get
 * the model standing exactly there, the same way the castle's own
 * primitive-built meshes are authored.
 *
 * Resolves with a placeholder mesh instead of rejecting when the model
 * file isn't there yet, so the rest of the game (damage, HP bars, key
 * drops, the weapon) can be built and tested before the real asset exists:
 * drop the .obj (and .mtl) in at the configured path later and this starts
 * loading it with no code changes - a console.warn marks the gap in the
 * meantime so it isn't mistaken for the real thing.
 *
 * @param {{objUrl: string, mtlUrl?: string, desiredSize?: number, placeholderColor?: string, placeholderBuilder?: () => THREE.Object3D}} spec
 * @returns {Promise<THREE.Object3D>}
 */
export function loadObjModel({ objUrl, mtlUrl, desiredSize, placeholderColor, placeholderBuilder }) {
   const objLoader = new OBJLoader();

   const buildPlaceholder = () => {
      const placeholder = placeholderBuilder ? placeholderBuilder() : buildDefaultPlaceholder(desiredSize, placeholderColor);
      normalizeMaterials(placeholder);
      return placeholder;
   };

   const loadObjOnly = () =>
      new Promise((resolve) => {
         objLoader.load(
            objUrl,
            (object) => resolve(finishModel(object, desiredSize)),
            undefined,
            () => {
               console.warn(`[modelLoader] could not load "${objUrl}" - using a placeholder until the real model is added.`);
               resolve(buildPlaceholder());
            },
         );
      });

   if (!mtlUrl) return loadObjOnly();

   return new Promise((resolve) => {
      new MTLLoader().load(
         mtlUrl,
         (mtl) => {
            mtl.preload();
            objLoader.setMaterials(mtl);
            resolve(loadObjOnly());
         },
         undefined,
         () => resolve(loadObjOnly()), // no .mtl (yet) - try the .obj with its own default material
      );
   });
}

function finishModel(object, desiredSize) {
   normalizeMaterials(object);
   fitToSize(object, desiredSize);
   return object;
}

/** Every loaded (or placeholder) mesh gets a Lambert material, per the assignment's lighting rules. */
function normalizeMaterials(object) {
   object.traverse((child) => {
      if (!child.isMesh) return;

      const sourceMaterials = Array.isArray(child.material) ? child.material : [child.material];
      const lambertMaterials = sourceMaterials.map(
         (material) =>
            new THREE.MeshLambertMaterial({
               color: material && material.color ? material.color.clone() : new THREE.Color(0xffffff),
               map: material ? material.map ?? null : null,
            }),
      );
      child.material = lambertMaterials.length === 1 ? lambertMaterials[0] : lambertMaterials;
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

function buildDefaultPlaceholder(desiredSize, color) {
   const size = desiredSize || 1;
   const geometry = new THREE.OctahedronGeometry(size / 2, 0);
   const material = new THREE.MeshLambertMaterial({ color: color || 'rgb(170, 170, 170)' });
   const mesh = new THREE.Mesh(geometry, material);
   mesh.position.y = size / 2;
   return mesh;
}
