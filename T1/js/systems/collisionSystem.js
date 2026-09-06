/**
 * CollisionSystem is the single place responsible for every collision
 * query in the game:
 *  - the player sliding smoothly along straight walls instead of stopping
 *    or clipping through them;
 *  - climbing stairs feeling like walking up a ramp, without any vertical
 *    snapping/jitter;
 *  - falling from a higher block to a lower one being interpolated over
 *    time instead of teleporting instantly;
 *  - projectiles disappearing when they hit a wall or the floor.
 *
 * Other systems register their meshes here (registerWall/registerFloor/
 * registerStairs) once the castle is modeled, and later query this system
 * every frame instead of doing raycasts/bounding-box checks themselves.
 *
 * Only the registration API and method signatures are defined in this
 * structuring pass; the actual collision math is implemented in the
 * dedicated "Sistema de colisao" development step.
 */
export class CollisionSystem {
   /** @param {THREE.Scene} scene */
   constructor(scene) {
      this.scene = scene;
      /** @type {THREE.Object3D[]} */
      this.walls = [];
      /** @type {THREE.Object3D[]} */
      this.floors = [];
      /** @type {THREE.Object3D[]} */
      this.stairs = [];
   }

   /** Registers a mesh the player should slide along instead of crossing. */
   registerWall(mesh) {
      this.walls.push(mesh);
   }

   /** Registers a mesh that supports the player's/projectiles' vertical position. */
   registerFloor(mesh) {
      this.floors.push(mesh);
   }

   /** Registers a mesh that should be climbed smoothly, like a ramp. */
   registerStairs(mesh) {
      this.stairs.push(mesh);
   }

   /**
    * Resolves the player's intended movement against the registered walls,
    * sliding along them instead of stopping or clipping through when the
    * desired movement isn't perfectly parallel to a wall.
    * TODO (Etapa: Sistema de colisao)
    * @param {THREE.Object3D} player
    * @param {THREE.Vector3} desiredMovement movement requested this frame, in world space
    * @param {number} delta seconds elapsed since the previous frame
    * @returns {THREE.Vector3} movement actually allowed after collision resolution
    */
   resolvePlayerMovement(player, desiredMovement, delta) {
      return desiredMovement;
   }

   /**
    * Smoothly interpolates the player's height when walking off a ledge
    * onto lower ground, instead of snapping down instantly.
    * TODO (Etapa: Sistema de colisao)
    * @param {THREE.Object3D} player
    * @param {number} delta seconds elapsed since the previous frame
    */
   resolveFalling(player, delta) {
      // TODO: detect when the player is above empty space (no floor/stairs
      // directly beneath) and interpolate its Y position towards the
      // ground below over time, rather than assigning it immediately.
   }

   /**
    * Checks whether a projectile has hit a registered wall or floor and
    * should therefore be removed.
    * TODO (Etapa: Sistema de colisao)
    * @param {THREE.Object3D} projectileMesh
    * @returns {boolean}
    */
   checkProjectileCollision(projectileMesh) {
      return false;
   }
}
