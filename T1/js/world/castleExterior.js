/**
 * Builds the exterior of the castle: the rectangular curtain walls, the
 * circular corner towers and the gatehouse with the animated main door,
 * modeled after the Castelo de Bodiam reference. Everything must be built
 * exclusively from THREE primitives (boxes and cylinders) - no imported
 * models are allowed for this assignment.
 *
 * TODO (Etapa: Modelagem do ambiente): implement the actual geometry.
 * Left as a stub for this first structuring pass so the project already
 * has the right place to grow the exterior modeling code into.
 *
 * @param {THREE.Scene} scene
 * @param {import('../systems/collisionSystem.js').CollisionSystem} collisionSystem walls/towers should be registered here as they are built
 * @param {import('../systems/doorSystem.js').DoorSystem} doorSystem the main gate should be registered here once modeled
 */
export function buildCastleExterior(scene, collisionSystem, doorSystem) {
}
