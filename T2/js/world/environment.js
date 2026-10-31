import * as THREE from 'three';
import { CAMERA, ENVIRONMENT, PLAYER } from '../config.js';
import { carve, createArchCutter, createBoxCutter, createCsgMesh, toCsg } from './csgTools.js';

export function buildEnvironment(scene, groundPlane) {
   const environment = new THREE.Group();
   environment.name = 'Environment';

   const materials = {
      foundation: createStoneMaterial(ENVIRONMENT.foundationColor),
      stone: createStoneMaterial(ENVIRONMENT.stoneColor),
      grass: createStoneMaterial(ENVIRONMENT.grassColor),
      sand: createStoneMaterial(ENVIRONMENT.sandColor),
   };

   createWater(groundPlane);
   createFoundation(environment, materials);
   createEmbankment(environment, materials);
   createNeck(environment, materials);
   createIsland(environment, materials);
   createSandPath(environment, materials);
   createRuin(environment, materials);

   scene.add(environment);
   return environment;
}

export function rescuePlayerFromMoat(cameraManager) {
   if (cameraManager.isOrbitMode) return;

   const feetY = cameraManager.camera.position.y - PLAYER.height;
   if (feetY < ENVIRONMENT.rescueY) cameraManager.camera.position.copy(CAMERA.initialPosition);
}

function createStoneMaterial(color) {
   return new THREE.MeshLambertMaterial({ color, flatShading: true });
}

function createWater(groundPlane) {
   groundPlane.matrix.setPosition(0, ENVIRONMENT.waterY, 0);
   groundPlane.material.color.set(ENVIRONMENT.waterColor);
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

   const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, totalHeight, 8), materials.stone);
   body.position.set(x, waterY + totalHeight / 2, z);

   const innerRadius = radius - wallThickness;
   const interiorHeight = height - grassTopY + 1;
   const interior = new THREE.Mesh(new THREE.CylinderGeometry(innerRadius, innerRadius, interiorHeight, 8));
   interior.position.set(x, grassTopY + interiorHeight / 2, z);

   const door = createArchCutter(doorWidth, doorStraightHeight, 2 * wallThickness, x - radius, grassTopY, z, Math.PI / 2);

   const breach = createBoxCutter(4 * radius, height, 4 * radius, x, breakY + height / 2, z);
   breach.rotation.z = breakAngle;

   parent.add(carve(body, [interior, door, breach]));
}
