import * as THREE from 'three';
import { TEXTURES } from '../config.js';
import { createHelpers } from './castleHelpers.js';
import { buildCastleExterior } from './castleExterior.js';
import { buildCastleInterior } from './castleInterior.js';
import { createTexturedMaterial } from './textures.js';
import { projectWorldUVs } from './uvProjection.js';

/**
 * Single entry point main.js uses to assemble the whole castle. Keeping
 * the exterior and interior modeling in separate files keeps each one
 * focused and easier to extend independently as the modeling work
 * progresses across the two areas.
 *
 * The large terrain plane already comes from createScene() in
 * core/sceneSetup.js. Day/night lights live in DayNightSystem. This
 * function only adds the castle blockout. Every primitive opts into the
 * shadow map (see castleHelpers).
 *
 * @param {THREE.Scene} scene
 * @param {import('../systems/collisionSystem.js').CollisionSystem} _collisionSystem reserved for a later step
 * @param {import('../systems/doorSystem.js').DoorSystem} doorSystem
 */
export function buildCastle(scene, _collisionSystem, doorSystem) {
   const castle = new THREE.Group();
   castle.name = 'Castle';

   const castleStone = createTexturedMaterial(TEXTURES.castleStone);
   const materials = {
      wall: castleStone,
      tower: castleStone,
      door: createTexturedMaterial(TEXTURES.door),
      building: createTexturedMaterial(TEXTURES.buildingStone),
      courtyard: createTexturedMaterial(TEXTURES.grass),
      platform: createTexturedMaterial(TEXTURES.platform),
   };

   const helpers = createHelpers(castle);
   buildCastleExterior(castle, helpers, materials, doorSystem);
   buildCastleInterior(castle, helpers, materials, doorSystem);
   projectWorldUVs(castle);

   scene.add(castle);
   return castle;
}
