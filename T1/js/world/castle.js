import { buildCastleExterior } from './castleExterior.js';
import { buildCastleInterior } from './castleInterior.js';

/**
 * Single entry point main.js uses to assemble the whole castle. Keeping
 * the exterior and interior modeling in separate files keeps each one
 * focused and easier to extend independently as the modeling work
 * progresses across the two areas.
 *
 * @param {THREE.Scene} scene
 * @param {import('../systems/collisionSystem.js').CollisionSystem} collisionSystem receives every wall/floor/stairs mesh as they are built
 * @param {import('../systems/doorSystem.js').DoorSystem} doorSystem receives every animated door as it is built
 */
export function buildCastle(scene, collisionSystem, doorSystem) {
   buildCastleExterior(scene, collisionSystem, doorSystem);
   buildCastleInterior(scene, collisionSystem, doorSystem);
}
