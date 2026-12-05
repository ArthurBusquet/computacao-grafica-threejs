import * as THREE from 'three';
import { MTLLoader } from '../../../build/jsm/loaders/MTLLoader.js';
import { OBJLoader } from '../../../build/jsm/loaders/OBJLoader.js';
import { ENVIRONMENT } from '../config.js';

// Quaternius Ultimate Nature, CC0. Two broadleaf crowns (CommonTree_1 and
// CommonTree_2). Loaded as OBJ so the wood and leaf materials stay, instead
// of going through modelLoader, which would repaint both Lambert-flat.

const TREE_FILES = ['CommonTree_1', 'CommonTree_2'];
const WOOD = new THREE.Color('rgb(118, 78, 46)');
const LEAF = new THREE.Color('rgb(78, 145, 52)');

const DUMMY = new THREE.Object3D();

/**
 * Plants both tree types along the ring path, the south spur, and at random
 * across the grass of the 3x3 field. Instances share geometry. They are
 * marked noCollision: an InstancedMesh bounding box would otherwise become
 * one solid the size of the whole field and close the path.
 * @param {THREE.Object3D} parent
 */
export function spawnTreeLine(parent) {
   const slots = treeSlots();
   const byType = [slots.filter((_, index) => index % 2 === 0), slots.filter((_, index) => index % 2 === 1)];

   TREE_FILES.forEach((name, typeIndex) => {
      loadTree(name)
         .then((root) => addInstances(parent, prepare(root, ENVIRONMENT.treeHeight), byType[typeIndex]))
         .catch((error) => {
            console.warn(`[treeLine] could not load ${name}`, error);
         });
   });
}

function loadTree(name) {
   return new Promise((resolve, reject) => {
      const mtlLoader = new MTLLoader();
      mtlLoader.setPath('models/trees/');
      mtlLoader.load(
         `${name}.mtl`,
         (materials) => {
            materials.preload();
            const objLoader = new OBJLoader();
            objLoader.setMaterials(materials);
            objLoader.setPath('models/trees/');
            objLoader.load(`${name}.obj`, resolve, undefined, reject);
         },
         undefined,
         reject,
      );
   });
}

/** Bakes the model upright, with its base on y = 0 and its height in meters. */
function prepare(root, targetHeight) {
   root.updateMatrixWorld(true);
   const box = new THREE.Box3().setFromObject(root);
   const height = Math.max(box.max.y - box.min.y, 0.001);
   const scale = targetHeight / height;
   const parts = [];

   root.traverse((child) => {
      if (!child.isMesh) return;
      for (const piece of splitByMaterial(child)) {
         piece.geometry.applyMatrix4(child.matrixWorld);
         piece.geometry.translate(0, -box.min.y, 0);
         piece.geometry.scale(scale, scale, scale);
         piece.geometry.computeVertexNormals();
         parts.push({ geometry: piece.geometry, color: foliageColor(piece.material) });
      }
   });

   return parts;
}

/** OBJLoader gives one mesh with a material array. Each group becomes its own geometry so it can be instanced. */
function splitByMaterial(mesh) {
   const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
   const source = mesh.geometry;
   const groups = source.groups && source.groups.length > 0
      ? source.groups
      : [{ start: 0, count: source.index ? source.index.count : source.attributes.position.count, materialIndex: 0 }];

   return groups.map((group) => {
      const geometry = new THREE.BufferGeometry();
      if (source.index) {
         const sliced = source.index.array.slice(group.start, group.start + group.count);
         for (const name of Object.keys(source.attributes)) {
            geometry.setAttribute(name, source.attributes[name].clone());
         }
         geometry.setIndex(Array.from(sliced));
      } else {
         for (const name of Object.keys(source.attributes)) {
            const attribute = source.attributes[name];
            const itemSize = attribute.itemSize;
            const dst = new attribute.array.constructor(group.count * itemSize);
            dst.set(attribute.array.subarray(group.start * itemSize, (group.start + group.count) * itemSize));
            geometry.setAttribute(name, new THREE.BufferAttribute(dst, itemSize, attribute.normalized));
         }
      }
      return { geometry, material: materials[group.materialIndex] || materials[0] };
   });
}

function foliageColor(material) {
   const name = (material && material.name ? material.name : '').toLowerCase();
   if (name.includes('wood')) return WOOD;
   if (name.includes('green') || name.includes('leaf')) return LEAF;
   return LEAF;
}

function addInstances(parent, parts, slots) {
   if (slots.length === 0 || parts.length === 0) return;

   const matrices = slots.map((slot, index) => {
      DUMMY.position.set(slot.x, ENVIRONMENT.grassTopY, slot.z);
      DUMMY.rotation.set(0, hash(index + 3) * Math.PI * 2, 0);
      DUMMY.scale.setScalar(0.85 + hash(index + 11) * 0.3);
      DUMMY.updateMatrix();
      return DUMMY.matrix.clone();
   });

   for (const part of parts) {
      const material = new THREE.MeshLambertMaterial({ color: part.color });
      const mesh = new THREE.InstancedMesh(part.geometry, material, matrices.length);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.userData.noCollision = true;
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      parent.add(mesh);
   }
}

/** Path edges, south spur, and a loose scatter over the rest of the field. */
function treeSlots() {
   const {
      moatHalfX,
      moatMinZ,
      moatMaxZ,
      bankWidth,
      ringPathWidth,
      treeSpacing,
      treeShoulder,
      treeOuterGap,
      treeScatterSpacing,
      treeScatterClearance,
      cellCenterZ,
      cellSize,
      spurEndMargin,
      pathWidth,
   } = ENVIRONMENT;

   const inner = loopPoints(moatHalfX + treeShoulder, moatMinZ - treeShoulder, moatMaxZ + treeShoulder, treeSpacing);
   const outerReach = bankWidth + ringPathWidth + treeOuterGap;
   const outer = loopPoints(moatHalfX + outerReach, moatMinZ - outerReach, moatMaxZ + outerReach, treeSpacing);

   const spurStart = moatMaxZ + bankWidth + ringPathWidth + treeSpacing;
   const spurEnd = cellCenterZ + cellSize / 2 - spurEndMargin;
   const spurX = pathWidth / 2 + treeOuterGap;
   const spur = [];
   for (let z = spurStart; z < spurEnd; z += treeSpacing) {
      spur.push({ x: -spurX, z }, { x: spurX, z });
   }

   const scatter = scatterSlots({
      moatHalfX,
      moatMinZ,
      moatMaxZ,
      bankWidth,
      ringPathWidth,
      treeScatterSpacing,
      treeScatterClearance,
      cellCenterZ,
      cellSize,
      spurEndMargin,
      pathWidth,
   });

   return inner.concat(outer, spur, scatter);
}

/**
 * Irregular points on the grass, outside the ring, the moat and the spur.
 * Candidates are shaken off the grid, then dropped when another tree is
 * already closer than treeScatterSpacing.
 */
function scatterSlots(land) {
   const {
      moatHalfX,
      moatMinZ,
      moatMaxZ,
      bankWidth,
      ringPathWidth,
      treeScatterSpacing,
      treeScatterClearance,
      cellCenterZ,
      cellSize,
      spurEndMargin,
      pathWidth,
   } = land;

   const half = cellSize * 1.5;
   const edge = treeScatterClearance;
   const fieldMinX = -half + edge;
   const fieldMaxX = half - edge;
   const fieldMinZ = cellCenterZ - half + edge;
   const fieldMaxZ = cellCenterZ + half - edge;

   const blockedHalfX = moatHalfX + bankWidth + ringPathWidth + treeScatterClearance;
   const blockedMinZ = moatMinZ - bankWidth - ringPathWidth - treeScatterClearance;
   const blockedMaxZ = moatMaxZ + bankWidth + ringPathWidth + treeScatterClearance;
   const spurHalfX = pathWidth / 2 + treeScatterClearance;
   const spurEnd = cellCenterZ + cellSize / 2;
   const step = treeScatterSpacing * 0.62;
   const minGapSq = treeScatterSpacing * treeScatterSpacing;

   const points = [];
   let index = 0;
   for (let z = fieldMinZ; z <= fieldMaxZ; z += step) {
      for (let x = fieldMinX; x <= fieldMaxX; x += step) {
         const px = x + (hash(index * 2 + 40) - 0.5) * step;
         const pz = z + (hash(index * 2 + 41) - 0.5) * step;
         index += 1;
         if (px < fieldMinX || px > fieldMaxX || pz < fieldMinZ || pz > fieldMaxZ) continue;
         const onRing = Math.abs(px) < blockedHalfX && pz > blockedMinZ && pz < blockedMaxZ;
         const onSpur = Math.abs(px) < spurHalfX && pz >= blockedMaxZ && pz < spurEnd + spurEndMargin;
         if (onRing || onSpur) continue;
         const crowded = points.some((other) => {
            const dx = other.x - px;
            const dz = other.z - pz;
            return dx * dx + dz * dz < minGapSq;
         });
         if (crowded) continue;
         points.push({ x: px, z: pz });
      }
   }
   return points;
}

function loopPoints(halfX, minZ, maxZ, spacing) {
   const points = [];
   const width = halfX * 2;
   const depth = maxZ - minZ;
   const nx = Math.max(1, Math.round(width / spacing));
   const nz = Math.max(1, Math.round(depth / spacing));

   for (let i = 0; i < nx; i++) {
      const x = -halfX + (width * i) / nx;
      points.push({ x, z: minZ }, { x, z: maxZ });
   }
   for (let i = 1; i < nz; i++) {
      const z = minZ + (depth * i) / nz;
      points.push({ x: -halfX, z }, { x: halfX, z });
   }
   return points;
}

function hash(index) {
   const value = Math.sin(index * 127.1) * 43758.5453;
   return value - Math.floor(value);
}
