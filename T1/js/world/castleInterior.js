/**
 * Builds the interior of the castle: at least two buildings, each with its
 * own staircase leading to an upper floor, plus a separate staircase that
 * grants access to the top of the castle's outer walls. Interior layout is
 * intentionally free-form (unlike the exterior, it does not need to match
 * the real Bodiam Castle), but must still be built exclusively from THREE
 * primitives.
 *
 * TODO (Etapa: Modelagem do ambiente): implement the actual geometry, once
 * the interior layout sketches are validated. Left as a stub for this
 * first structuring pass.
 *
 * @param {THREE.Scene} scene
 * @param {import('../systems/collisionSystem.js').CollisionSystem} collisionSystem floors/walls/stairs should be registered here as they are built
 * @param {import('../systems/doorSystem.js').DoorSystem} doorSystem the two interior doors should be registered here once modeled
 */
export function buildCastleInterior(scene, collisionSystem, doorSystem) {
}
