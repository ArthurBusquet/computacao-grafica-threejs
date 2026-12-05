import * as THREE from 'three';
import { CAMERA, ENVIRONMENT, PLAYER, TEXTURES } from '../config.js';
import { carve, createArchCutter, createBoxCutter, createCsgMesh, toCsg } from './csgTools.js';
import { spawnTreeLine } from './treeLine.js';
import { createTexturedMaterial } from './textures.js';
import { projectWorldUVs } from './uvProjection.js';

export function buildEnvironment(scene, groundPlane) {
   const environment = new THREE.Group();
   environment.name = 'Environment';

   const materials = {
      foundation: createTexturedMaterial(TEXTURES.castleStone),
      stone: createTexturedMaterial(TEXTURES.rubble),
      grass: createTexturedMaterial(TEXTURES.grass),
      sand: createTexturedMaterial(TEXTURES.path),
   };

   createWater(groundPlane);
   createFoundation(environment, materials);
   createEmbankment(environment, materials);
   createNeck(environment, materials);
   createIsland(environment, materials);
   createSandPath(environment, materials);
   createRuin(environment, materials);
   createOuterLand(environment, materials);
   projectWorldUVs(environment);
   spawnTreeLine(environment);

   scene.add(environment);
   return environment;
}

export function rescuePlayerFromMoat(cameraManager) {
   if (cameraManager.isOrbitMode) return;

   const feetY = cameraManager.camera.position.y - PLAYER.height;
   if (feetY < ENVIRONMENT.rescueY) cameraManager.camera.position.copy(CAMERA.initialPosition);
}

function createWater(groundPlane) {
   groundPlane.matrix.setPosition(0, ENVIRONMENT.waterY, 0);
   groundPlane.material.color.set(ENVIRONMENT.waterColor);
}

function createSlab(minX, maxX, minY, maxY, minZ, maxZ, material, castShadow) {
   const mesh = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ), material);
   mesh.position.set((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
   mesh.castShadow = castShadow;
   mesh.receiveShadow = true;
   return mesh;
}

function createBox(width, minY, maxY, minZ, maxZ, material) {
   const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, maxY - minY, maxZ - minZ), material);
   mesh.position.set(0, (minY + maxY) / 2, (minZ + maxZ) / 2);
   mesh.castShadow = true;
   mesh.receiveShadow = true;
   return mesh;
}

function createIslandPrism(topRadius, bottomRadius, minY, maxY, material) {
   const { islandCenterZ, islandRotation, islandScaleX, islandScaleZ } = ENVIRONMENT;
   const mesh = new THREE.Mesh(new THREE.CylinderGeometry(topRadius, bottomRadius, maxY - minY, 8), material);
   mesh.position.set(0, (minY + maxY) / 2, islandCenterZ);
   mesh.rotation.y = islandRotation;
   mesh.scale.set(islandScaleX, 1, islandScaleZ);
   mesh.userData.uvAxis = new THREE.Vector2(0, islandCenterZ);
   mesh.castShadow = true;
   mesh.receiveShadow = true;
   return mesh;
}

function createFoundation(parent, materials) {
   const { foundationWidth, waterY, foundationTopY, foundationMinZ, foundationMaxZ } = ENVIRONMENT;
   parent.add(createBox(foundationWidth, waterY, foundationTopY, foundationMinZ, foundationMaxZ, materials.foundation));
}

function createEmbankment(parent, materials) {
   const { embankmentWidth, embankmentMinZ, embankmentMaxZ, stoneMargin, waterY, stoneTopY, grassTopY } = ENVIRONMENT;

   parent.add(createBox(embankmentWidth, waterY, stoneTopY, embankmentMinZ, embankmentMaxZ, materials.stone));
   parent.add(
      createBox(
         embankmentWidth - 2 * stoneMargin,
         stoneTopY,
         grassTopY,
         embankmentMinZ,
         embankmentMaxZ - stoneMargin,
         materials.grass,
      ),
   );
}

function createNeck(parent, materials) {
   const { neckWidth, embankmentMaxZ, neckMaxZ, waterY, stoneTopY } = ENVIRONMENT;
   parent.add(createBox(neckWidth, waterY, stoneTopY, embankmentMaxZ, neckMaxZ, materials.stone));
}

function createIsland(parent, materials) {
   const { islandRadius, islandBaseFlare, stoneMargin, waterY, stoneTopY, grassTopY } = ENVIRONMENT;

   parent.add(createIslandPrism(islandRadius, islandRadius + islandBaseFlare, waterY, stoneTopY, materials.stone));
   parent.add(
      createIslandPrism(islandRadius - stoneMargin, islandRadius - stoneMargin, stoneTopY, grassTopY, materials.grass),
   );
}

function createSandPath(parent, materials) {
   const { pathWidth, pathMinZ, neckMaxZ, pathMaxZ, pathBottomY, sandTopY, islandRadius, stoneMargin } = ENVIRONMENT;

   const straight = createBox(pathWidth, pathBottomY, sandTopY, pathMinZ, neckMaxZ, materials.sand);
   const acrossIsland = createBox(pathWidth, pathBottomY, sandTopY, neckMaxZ - 1, pathMaxZ, materials.sand);
   const islandOutline = createIslandPrism(
      islandRadius - stoneMargin,
      islandRadius - stoneMargin,
      pathBottomY,
      sandTopY,
      materials.sand,
   );

   const clipped = toCsg(acrossIsland).intersect(toCsg(islandOutline));
   parent.add(createCsgMesh(toCsg(straight).union(clipped), materials.sand));
}

function createRuin(parent, materials) {
   const { x, z, radius, wallThickness, height, doorWidth, doorStraightHeight, breakY, breakAngle } = ENVIRONMENT.ruin;
   const { waterY, grassTopY } = ENVIRONMENT;
   const totalHeight = height - waterY;

   const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, totalHeight, 8), materials.foundation);
   body.position.set(x, waterY + totalHeight / 2, z);

   const innerRadius = radius - wallThickness;
   const interiorHeight = height - grassTopY + 1;
   const interior = new THREE.Mesh(new THREE.CylinderGeometry(innerRadius, innerRadius, interiorHeight, 8));
   interior.position.set(x, grassTopY + interiorHeight / 2, z);

   const door = createArchCutter(doorWidth, doorStraightHeight, 2 * wallThickness, x - radius, grassTopY, z, Math.PI / 2);

   const breach = createBoxCutter(4 * radius, height, 4 * radius, x, breakY + height / 2, z);
   breach.rotation.z = breakAngle;

   const ruin = carve(body, [interior, door, breach]);
   ruin.userData.uvAxis = new THREE.Vector2(x, z);
   parent.add(ruin);
}

/**
 * Grass for the 3x3 field, with a rectangular hole so the moat water stays
 * visible, plus the sand ring around that hole and the causeway that
 * joins the island to the south side of the ring.
 */
function createOuterLand(parent, materials) {
   const {
      moatHalfX,
      moatMinZ,
      moatMaxZ,
      bankWidth,
      ringPathWidth,
      cellSize,
      cellCenterZ,
      spurEndMargin,
      causewayMinZ,
      pathWidth,
      pathBottomY,
      sandTopY,
      grassTopY,
   } = ENVIRONMENT;

   const half = cellSize * 1.5;
   const fieldMinX = -half;
   const fieldMaxX = half;
   const fieldMinZ = cellCenterZ - half;
   const fieldMaxZ = cellCenterZ + half;

   parent.add(createSlab(fieldMinX, -moatHalfX, 0, grassTopY, fieldMinZ, fieldMaxZ, materials.grass, false));
   parent.add(createSlab(moatHalfX, fieldMaxX, 0, grassTopY, fieldMinZ, fieldMaxZ, materials.grass, false));
   parent.add(createSlab(-moatHalfX, moatHalfX, 0, grassTopY, fieldMinZ, moatMinZ, materials.grass, false));
   parent.add(createSlab(-moatHalfX, moatHalfX, 0, grassTopY, moatMaxZ, fieldMaxZ, materials.grass, false));

   const innerX = moatHalfX + bankWidth;
   const outerX = innerX + ringPathWidth;
   const innerMinZ = moatMinZ - bankWidth;
   const innerMaxZ = moatMaxZ + bankWidth;
   const outerMinZ = innerMinZ - ringPathWidth;
   const outerMaxZ = innerMaxZ + ringPathWidth;

   parent.add(createSlab(-outerX, -innerX, pathBottomY, sandTopY, outerMinZ, outerMaxZ, materials.sand, true));
   parent.add(createSlab(innerX, outerX, pathBottomY, sandTopY, outerMinZ, outerMaxZ, materials.sand, true));
   parent.add(createSlab(-innerX, innerX, pathBottomY, sandTopY, outerMinZ, innerMinZ, materials.sand, true));
   parent.add(createSlab(-innerX, innerX, pathBottomY, sandTopY, innerMaxZ, outerMaxZ, materials.sand, true));

   const halfPath = pathWidth / 2;
   parent.add(createSlab(-halfPath, halfPath, pathBottomY, sandTopY, causewayMinZ, innerMaxZ, materials.sand, true));

   const spurEnd = cellCenterZ + cellSize / 2 - spurEndMargin;
   parent.add(createSlab(-halfPath, halfPath, pathBottomY, sandTopY, outerMaxZ, spurEnd, materials.sand, true));
}
