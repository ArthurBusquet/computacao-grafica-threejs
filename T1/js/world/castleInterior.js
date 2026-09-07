import { CASTLE } from '../config.js';

/**
 * Courtyard floor plus two distinct interior buildings, each with an upper
 * level and a stacked-box placeholder for a future staircase.
 *
 * @param {THREE.Object3D} parent
 * @param {ReturnType<import('./castleHelpers.js').createHelpers>} helpers
 * @param {Record<string, THREE.Material>} materials
 */
export function buildCastleInterior(_parent, helpers, materials) {
   createCourtyard(helpers, materials);
   createBuilding(helpers, materials, {
      x: 0,
      z: -7,
      width: 10,
      depth: 8,
      wallHeight: 7,
      wallThickness: 0.45,
      doorWall: 'south',
      doorWidth: 2,
      doorHeight: 2.6,
      upperFloorY: 3.6,
      roof: 'gable',
   });
   createBuilding(helpers, materials, {
      x: 10,
      z: 2,
      width: 8,
      depth: 8,
      wallHeight: 6,
      wallThickness: 0.45,
      doorWall: 'west',
      doorWidth: 1.8,
      doorHeight: 2.4,
      upperFloorY: 3.2,
      roof: 'cone',
   });
}

function createCourtyard(helpers, materials) {
   helpers.createPlane(CASTLE.width, CASTLE.depth, 0, 0.02, 0, materials.courtyard);
}

function createBuilding(helpers, materials, spec) {
   const {
      x,
      z,
      width,
      depth,
      wallHeight,
      wallThickness,
      doorWall,
      doorWidth,
      doorHeight,
      upperFloorY,
      roof,
   } = spec;

   helpers.createBlock(width, 0.2, depth, x, 0.1, z, materials.building);
   addWallsWithDoor(helpers, materials.building, {
      x,
      z,
      width,
      depth,
      height: wallHeight,
      thickness: wallThickness,
      doorWall,
      doorWidth,
      doorHeight,
   });

   const inset = wallThickness * 2;
   const stairGap = 2.2;
   helpers.createBlock(
      width - inset,
      0.28,
      depth - inset - stairGap,
      x,
      upperFloorY,
      z - stairGap / 2,
      materials.platform,
   );

   const stairX = x - width / 2 + wallThickness + 1.1;
   const stairZ = z + depth / 2 - wallThickness - 0.7;
   const stepRise = 0.6;
   const steps = Math.round(upperFloorY / stepRise);
   helpers.createSimpleStairs({
      x: stairX,
      z: stairZ,
      stepWidth: 1.6,
      stepRise,
      stepRun: 0.7,
      steps,
      material: materials.platform,
      axis: 'z',
      sign: -1,
   });

   if (roof === 'gable') {
      addGableRoof(helpers, materials.roof, { x, z, width, depth, wallHeight });
   } else {
      const coneHeight = 3.5;
      helpers.createCone(
         Math.max(width, depth) * 0.72,
         coneHeight,
         x,
         wallHeight + coneHeight / 2,
         z,
         materials.roof,
         16,
      );
   }
}

function addWallsWithDoor(helpers, material, { x, z, width, depth, height, thickness, doorWall, doorWidth, doorHeight }) {
   const y = height / 2;
   const hw = width / 2;
   const hd = depth / 2;
   const t = thickness;

   addDoorOrSolidWall(helpers, material, {
      isAlongX: true,
      centerX: x,
      centerZ: z - hd + t / 2,
      wallLength: width,
      height,
      thickness: t,
      doorWidth,
      doorHeight,
      hasDoor: doorWall === 'north',
   });
   addDoorOrSolidWall(helpers, material, {
      isAlongX: true,
      centerX: x,
      centerZ: z + hd - t / 2,
      wallLength: width,
      height,
      thickness: t,
      doorWidth,
      doorHeight,
      hasDoor: doorWall === 'south',
   });
   addDoorOrSolidWall(helpers, material, {
      isAlongX: false,
      centerX: x + hw - t / 2,
      centerZ: z,
      wallLength: depth,
      height,
      thickness: t,
      doorWidth,
      doorHeight,
      hasDoor: doorWall === 'east',
   });
   addDoorOrSolidWall(helpers, material, {
      isAlongX: false,
      centerX: x - hw + t / 2,
      centerZ: z,
      wallLength: depth,
      height,
      thickness: t,
      doorWidth,
      doorHeight,
      hasDoor: doorWall === 'west',
   });
}

function addDoorOrSolidWall(helpers, material, spec) {
   const { isAlongX, centerX, centerZ, wallLength, height, thickness, doorWidth, doorHeight, hasDoor } = spec;
   const y = height / 2;

   if (!hasDoor) {
      if (isAlongX) helpers.createBlock(wallLength, height, thickness, centerX, y, centerZ, material);
      else helpers.createBlock(thickness, height, wallLength, centerX, y, centerZ, material);
      return;
   }

   const side = (wallLength - doorWidth) / 2;
   const lintelH = height - doorHeight;
   const lintelY = doorHeight + lintelH / 2;

   if (isAlongX) {
      helpers.createBlock(side, height, thickness, centerX - doorWidth / 2 - side / 2, y, centerZ, material);
      helpers.createBlock(side, height, thickness, centerX + doorWidth / 2 + side / 2, y, centerZ, material);
      helpers.createBlock(doorWidth, lintelH, thickness, centerX, lintelY, centerZ, material);
   } else {
      helpers.createBlock(thickness, height, side, centerX, y, centerZ - doorWidth / 2 - side / 2, material);
      helpers.createBlock(thickness, height, side, centerX, y, centerZ + doorWidth / 2 + side / 2, material);
      helpers.createBlock(thickness, lintelH, doorWidth, centerX, lintelY, centerZ, material);
   }
}

function addGableRoof(helpers, material, { x, z, width, depth, wallHeight }) {
   const pitch = Math.PI / 5;
   const half = depth / 2;
   const slabDepth = half / Math.cos(pitch) + 0.2;
   const ridgeY = wallHeight + Math.tan(pitch) * half;
   const midY = (wallHeight + ridgeY) / 2;

   const south = helpers.createBlock(width + 0.5, 0.35, slabDepth, x, midY, z + half / 2, material);
   south.rotation.x = pitch;

   const north = helpers.createBlock(width + 0.5, 0.35, slabDepth, x, midY, z - half / 2, material);
   north.rotation.x = -pitch;
}
