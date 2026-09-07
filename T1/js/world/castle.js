import * as THREE from 'three';
import { setDefaultMaterial } from '../../../libs/util/util.js';
import { WORLD_COLORS } from '../config.js';
import { createHelpers } from './castleHelpers.js';
import { buildCastleExterior } from './castleExterior.js';
import { buildCastleInterior } from './castleInterior.js';

/**
 * Single entry point main.js uses to assemble the whole castle. Keeping
 * the exterior and interior modeling in separate files keeps each one
 * focused and easier to extend independently as the modeling work
 * progresses across the two areas.
 *
 * The large terrain plane and default lighting already come from
 * createScene() in core/sceneSetup.js (createGroundPlaneXZ +
 * initDefaultBasicLight); this function only adds the castle blockout.
 *
 * @param {THREE.Scene} scene
 * @param {import('../systems/collisionSystem.js').CollisionSystem} _collisionSystem reserved for a later step
 * @param {import('../systems/doorSystem.js').DoorSystem} _doorSystem reserved for a later step
 */
export function buildCastle(scene, _collisionSystem, _doorSystem) {
   const castle = new THREE.Group();
   castle.name = 'Castle';

   const materials = {
      wall: setDefaultMaterial(WORLD_COLORS.wallStone),
      tower: setDefaultMaterial(WORLD_COLORS.towerStone),
      door: setDefaultMaterial(WORLD_COLORS.woodDoor),
      building: setDefaultMaterial(WORLD_COLORS.buildingStone),
      roof: setDefaultMaterial(WORLD_COLORS.roofTile),
      courtyard: setDefaultMaterial(WORLD_COLORS.courtyard),
      platform: setDefaultMaterial(WORLD_COLORS.platform),
   };

   const helpers = createHelpers(castle);
   buildCastleExterior(castle, helpers, materials);
   buildCastleInterior(castle, helpers, materials);

   scene.add(castle);
   return castle;
}
