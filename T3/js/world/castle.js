import * as THREE from 'three';
import { TEXTURES } from '../config.js';
import { createHelpers } from './castleHelpers.js';
import { buildCastleExterior } from './castleExterior.js';
import { buildCastleInterior } from './castleInterior.js';
import { createTexturedMaterial } from './textures.js';
import { projectWorldUVs } from './uvProjection.js';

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
