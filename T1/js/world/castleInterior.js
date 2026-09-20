import { CASTLE, STAIR } from '../config.js';

/**
 * Courtyard floor plus two interior buildings. Each has a door, an internal
 * staircase with the shared step proportion, and a walkable roof slab
 * (no pitched roof). The stairwell is a hole in the slab so the player
 * can emerge onto the laje.
 *
 * @param {THREE.Object3D} _parent
 * @param {ReturnType<import('./castleHelpers.js').createHelpers>} helpers
 * @param {Record<string, THREE.Material>} materials
 * @param {import('../systems/doorSystem.js').DoorSystem} doorSystem
 */
export function buildCastleInterior(_parent, helpers, materials, doorSystem) {
   createCourtyard(helpers, materials);
   createBuilding(helpers, materials, doorSystem, {
      x: -3,
      z: -14,
      width: 10,
      depth: 12,
      wallHeight: 5,
      wallThickness: 0.45,
      doorWall: 'south',
      stairWall: 'west',
      doorWidth: 1.8,
      doorHeight: 2.4,
   });
   createBuilding(helpers, materials, doorSystem, {
      x: 11,
      z: 4,
      width: 8,
      depth: 12,
      wallHeight: 5,
      wallThickness: 0.45,
      doorWall: 'west',
      stairWall: 'east',
      doorWidth: 1.8,
      doorHeight: 2.4,
   });
}

function createCourtyard(helpers, materials) {
   helpers.createPlane(CASTLE.width, CASTLE.depth, 0, 0.02, 0, materials.courtyard);
   const jogWidth = Math.abs(CASTLE.frontLeftX - CASTLE.rearLeftX);
   if (jogWidth > 0.05) {
      const jogX = (CASTLE.frontLeftX + CASTLE.rearLeftX) / 2;
      helpers.createPlane(jogWidth, CASTLE.leftFrontJogZ, jogX, 0.02, CASTLE.leftFrontJogZ / 2, materials.courtyard);
   }
}

function createBuilding(helpers, materials, doorSystem, spec) {
   const {
      x,
      z,
      width,
      depth,
      wallHeight,
      wallThickness,
      doorWall,
      stairWall,
      doorWidth,
      doorHeight,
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
   addDoor(helpers, materials.door, doorSystem, {
      x,
      z,
      width,
      depth,
      thickness: wallThickness,
      doorWall,
      doorWidth,
      doorHeight,
   });

   const slabT = CASTLE.buildingSlabThickness;
   const targetHeight = wallHeight + slabT;
   const steps = Math.max(1, Math.round(targetHeight / STAIR.rise));
   const stairLength = steps * STAIR.run;
   const stair = stairPlacement({ x, z, width, depth, wallThickness, stairWall, stairLength });

   helpers.createStairsToHeight({
      x: stair.x,
      z: stair.z,
      targetHeight,
      material: materials.platform,
      axis: stair.axis,
      sign: stair.sign,
   });

   addRoofSlab(helpers, materials.platform, {
      x,
      z,
      width,
      depth,
      wallHeight,
      hole: stair.hole,
   });
}

function stairPlacement({ x, z, width, depth, wallThickness, stairWall, stairLength }) {
   const hw = width / 2;
   const hd = depth / 2;
   const inset = wallThickness + STAIR.width / 2;
   const wellPad = 0.25;
   const holeW = STAIR.width + wellPad * 2;
   const holeD = stairLength + wellPad * 2;

   if (stairWall === 'east') {
      const sx = x + hw - inset;
      const sz = z + hd - wallThickness;
      return {
         x: sx,
         z: sz,
         axis: 'z',
         sign: -1,
         hole: {
            x: sx,
            z: sz - stairLength / 2,
            w: holeW,
            d: holeD,
         },
      };
   }

   const sx = x - hw + inset;
   const sz = z + hd - wallThickness;
   return {
      x: sx,
      z: sz,
      axis: 'z',
      sign: -1,
      hole: {
         x: sx,
         z: sz - stairLength / 2,
         w: holeW,
         d: holeD,
      },
   };
}

function addDoor(helpers, material, doorSystem, { x, z, width, depth, thickness, doorWall, doorWidth, doorHeight }) {
   const hw = width / 2;
   const hd = depth / 2;
   let dx = x;
   let dz = z;

   if (doorWall === 'south') dz = z + hd - thickness / 2;
   else if (doorWall === 'north') dz = z - hd + thickness / 2;
   else if (doorWall === 'east') dx = x + hw - thickness / 2;
   else dx = x - hw + thickness / 2;

   const doorway = helpers.createDoors({
      x: dx,
      z: dz,
      width: doorWidth,
      height: doorHeight,
      facing: doorWall,
      material,
   });
   doorSystem.registerDoor({
      triggerPoint: doorway.triggerPoint,
      leaves: doorway.leaves,
   });
}

function addRoofSlab(helpers, material, { x, z, width, depth, wallHeight, hole }) {
   const thickness = CASTLE.buildingSlabThickness;
   const y = wallHeight + thickness / 2;
   const parts = subtractRect(
      { x, z, w: width, d: depth },
      hole,
   );
   for (const part of parts) {
      helpers.createBlock(part.w, thickness, part.d, part.x, y, part.z, material);
   }
}

function subtractRect(outer, hole) {
   const oMinX = outer.x - outer.w / 2;
   const oMaxX = outer.x + outer.w / 2;
   const oMinZ = outer.z - outer.d / 2;
   const oMaxZ = outer.z + outer.d / 2;
   const hMinX = Math.max(oMinX, hole.x - hole.w / 2);
   const hMaxX = Math.min(oMaxX, hole.x + hole.w / 2);
   const hMinZ = Math.max(oMinZ, hole.z - hole.d / 2);
   const hMaxZ = Math.min(oMaxZ, hole.z + hole.d / 2);

   const parts = [];
   if (hMinX > oMinX + 0.05) {
      parts.push({
         x: (oMinX + hMinX) / 2,
         z: (oMinZ + oMaxZ) / 2,
         w: hMinX - oMinX,
         d: outer.d,
      });
   }
   if (oMaxX > hMaxX + 0.05) {
      parts.push({
         x: (hMaxX + oMaxX) / 2,
         z: (oMinZ + oMaxZ) / 2,
         w: oMaxX - hMaxX,
         d: outer.d,
      });
   }
   if (hMinZ > oMinZ + 0.05) {
      parts.push({
         x: (hMinX + hMaxX) / 2,
         z: (oMinZ + hMinZ) / 2,
         w: hMaxX - hMinX,
         d: hMinZ - oMinZ,
      });
   }
   if (oMaxZ > hMaxZ + 0.05) {
      parts.push({
         x: (hMinX + hMaxX) / 2,
         z: (hMaxZ + oMaxZ) / 2,
         w: hMaxX - hMinX,
         d: oMaxZ - hMaxZ,
      });
   }
   return parts;
}

function addWallsWithDoor(helpers, material, { x, z, width, depth, height, thickness, doorWall, doorWidth, doorHeight }) {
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
