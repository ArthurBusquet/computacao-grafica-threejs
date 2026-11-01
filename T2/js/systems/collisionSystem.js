import * as THREE from 'three';
import { PLAYER, WEAPON } from '../config.js';

// Reused every query so no garbage is created per frame.
const PLAYER_BOX = new THREE.Box3();
const PROJECTILE_BOX = new THREE.Box3();
const PROJECTILE_SIZE = new THREE.Vector3();
const ALLOWED_MOVEMENT = new THREE.Vector3();
const RAISED_POSITION = new THREE.Vector3();

/**
 * CollisionSystem is the single place responsible for every collision query
 * in the game: the player sliding along walls, climbing stairs like a ramp,
 * falling smoothly to lower ground, jumping (a gravity arc that still lands
 * on the same ground), and projectiles disappearing on impact.
 *
 * Everything is done with bounding boxes (THREE.Box3 + intersectsBox), as in
 * examples/exampleCollision.js. The castle doesn't move, so each mesh's box is
 * computed once at registration; only the doors are refreshed every frame.
 */
export class CollisionSystem {
   /** @param {THREE.Scene} scene */
   constructor(scene) {
      this.scene = scene;

      /**
       * Walls, floors and stairs share this list: a box blocks horizontally
       * and supports vertically in exactly the same way. What makes a step
       * different from a wall is only its height, handled by PLAYER.stepHeight.
       * @type {Array<{mesh: THREE.Object3D, box: THREE.Box3}>}
       */
      this.solids = [];

      this.solidMeshes = [];

      /**
       * Subset of this.solids whose meshes move (the doors). Their boxes are
       * recomputed every frame in update(), like the moving asset in
       * examples/exampleCollision.js.
       * @type {Array<{mesh: THREE.Object3D, box: THREE.Box3}>}
       */
      this.movingSolids = [];
   }

   /** Call once per frame, before the player and projectiles are updated. */
   update() {
      for (let i = 0; i < this.movingSolids.length; i++) {
         const solid = this.movingSolids[i];
         solid.mesh.updateWorldMatrix(true, true, true);
         solid.box.setFromObject(solid.mesh);
      }
   }

   // ------------------------------------------------------------------
   // World registration
   // ------------------------------------------------------------------

   /**
    * Registers a mesh the player slides along, can stand on, and shots hit.
    * Its box is computed once, so use registerMovingSolid for meshes that
    * will be animated.
    */
   registerSolid(mesh) {
      if (!mesh || this.solidMeshes.includes(mesh)) return;

      mesh.updateWorldMatrix(true, true, true);
      this.solids.push({ mesh, box: new THREE.Box3().setFromObject(mesh) });
      this.solidMeshes.push(mesh);
   }

   registerMovingSolid(mesh) {
      if (!mesh || this.solidMeshes.includes(mesh)) return;

      this.registerSolid(mesh);
      this.movingSolids.push(this.solids[this.solids.length - 1]);
   }

   registerGroup(group) {
      if (!group) return;

      group.updateWorldMatrix(true, true, true);
      group.traverse((child) => {
         if (!child.isMesh || child.userData.noCollision) return;
         if (child.userData.isDoor) this.registerMovingSolid(child);
         else this.registerSolid(child);
      });
   }

   /** Removes a mesh from the system entirely. */
   unregisterSolid(mesh) {
      const index = this.solidMeshes.indexOf(mesh);
      if (index === -1) return;

      const [solid] = this.solids.splice(index, 1);
      this.solidMeshes.splice(index, 1);

      const movingIndex = this.movingSolids.indexOf(solid);
      if (movingIndex !== -1) this.movingSolids.splice(movingIndex, 1);
   }

   registerWall(mesh) {
      this.registerSolid(mesh);
   }

   registerFloor(mesh) {
      this.registerSolid(mesh);
   }

   registerStairs(mesh) {
      this.registerSolid(mesh);
   }

   // ------------------------------------------------------------------
   // Player collision
   // ------------------------------------------------------------------

   /**
    * Builds the player box in PLAYER_BOX, offset by (offsetX, offsetZ).
    *
    * Its bottom sits PLAYER.stepHeight above the feet, not at them, so
    * anything shorter than a step passes underneath and doesn't block -
    * climbing onto it is resolveFalling()'s job.
    *
    * @param {THREE.Vector3} position camera (eye) position
    */
   _updatePlayerBox(position, offsetX = 0, offsetZ = 0) {
      const x = position.x + offsetX;
      const z = position.z + offsetZ;
      const feetY = position.y - PLAYER.height;

      PLAYER_BOX.min.set(x - PLAYER.radius, feetY + PLAYER.stepHeight, z - PLAYER.radius);
      PLAYER_BOX.max.set(x + PLAYER.radius, position.y, z + PLAYER.radius);
   }

   /** True if the offset player box touches any solid. */
   _collidesAt(position, offsetX, offsetZ) {
      this._updatePlayerBox(position, offsetX, offsetZ);

      for (let i = 0; i < this.solids.length; i++) {
         if (this.solids[i].box.intersectsBox(PLAYER_BOX)) return true;
      }
      return false;
   }

   /**
    * Resolves the player's intended movement against the walls.
    *
    * X and Z are tested separately: the axis that would hit is dropped and
    * the other one is kept, which is what makes the player slide along a wall
    * instead of stopping. Z is tested with the approved X already applied, so
    * corners don't let the player through.
    *
    * @param {THREE.Object3D} player
    * @param {THREE.Vector3} desiredMovement movement requested this frame, in world space
    * @returns {THREE.Vector3} movement actually allowed
    */
   resolvePlayerMovement(player, desiredMovement) {
      ALLOWED_MOVEMENT.set(0, 0, 0);

      if (desiredMovement.x !== 0 && !this._collidesAt(player.position, desiredMovement.x, 0)) {
         ALLOWED_MOVEMENT.x = desiredMovement.x;
      }

      if (
         desiredMovement.z !== 0 &&
         !this._collidesAt(player.position, ALLOWED_MOVEMENT.x, desiredMovement.z)
      ) {
         ALLOWED_MOVEMENT.z = desiredMovement.z;
      }

      return ALLOWED_MOVEMENT;
   }

   /**
    * Height of the surface holding the player up: the highest box top under
    * their footprint that is still within one step of their feet, or null if
    * there is none.
    *
    * Reusing the boxes of the horizontal test, instead of a downward ray,
    * keeps the two tests from contradicting each other: a box low enough to
    * stand on is also too low to block. A single ray would slip through the
    * seam between two neighbouring steps and drop the player.
    *
    * @param {THREE.Vector3} position camera (eye) position
    * @returns {number|null}
    */
   _findSupportY(position) {
      const feetY = position.y - PLAYER.height;
      const highestReachableY = feetY + PLAYER.stepHeight;
      const r = PLAYER.supportRadius;
      const minX = position.x - r;
      const maxX = position.x + r;
      const minZ = position.z - r;
      const maxZ = position.z + r;

      let supportY = null;

      for (let i = 0; i < this.solids.length; i++) {
         const box = this.solids[i].box;

         if (box.max.y > highestReachableY) continue;
         if (box.max.x < minX || box.min.x > maxX) continue;
         if (box.max.z < minZ || box.min.z > maxZ) continue;

         if (supportY === null || box.max.y > supportY) supportY = box.max.y;
      }

      return supportY;
   }

   /**
    * Moves the player's height towards the surface underneath them.
    *
    * Both climbing and descending a step happen at the same gentle
    * climbSpeed, so stairs feel like a ramp in both directions - a true
    * fall (the surface found is more than one step below, i.e. there was
    * nothing to walk down onto) uses the faster fallSpeed instead, and
    * neither ever happens in one go: that is what makes falls interpolate
    * over time instead of teleport.
    *
    * @param {THREE.Object3D} player
    * @param {number} delta seconds elapsed since the previous frame
    */
   resolveFalling(player, delta) {
      const supportY = this._findSupportY(player.position);
      if (supportY === null) return;

      const targetY = supportY + PLAYER.height;
      const difference = targetY - player.position.y;

      // Already resting: snap exactly, so it doesn't jitter around the target.
      if (Math.abs(difference) < 0.001) {
         player.position.y = targetY;
         return;
      }

      const speed = Math.abs(difference) <= PLAYER.stepHeight ? PLAYER.climbSpeed : PLAYER.fallSpeed;
      const stepAmount = speed * delta;
      const nextY = Math.abs(difference) <= stepAmount ? targetY : player.position.y + Math.sign(difference) * stepAmount;

      if (difference > 0 && this._headBlockedAt(player.position, nextY)) return;

      player.position.y = nextY;
   }

   _headBlockedAt(position, eyeY) {
      RAISED_POSITION.copy(position);
      RAISED_POSITION.y = eyeY;
      return this._collidesAt(RAISED_POSITION, 0, 0);
   }

   /**
    * Whether the player is currently resting on a support surface, as
    * opposed to airborne (mid-jump, or falling off a ledge via
    * resolveFalling). This is the precondition CameraManager.jump() checks
    * before starting a jump - reuses the same support query resolveFalling()
    * is built on, so "grounded" means exactly what resolveFalling() would
    * already consider "arrived".
    * @param {THREE.Vector3} position camera (eye) position
    * @returns {boolean}
    */
   isGrounded(position) {
      const supportY = this._findSupportY(position);
      if (supportY === null) return false;

      return Math.abs(position.y - (supportY + PLAYER.height)) < 0.05;
   }

   /**
    * Advances an active jump by one frame: integrates gravity into
    * `verticalVelocity`, moves the player's height accordingly, and
    * reports whether the jump has just ended.
    *
    * Deliberately separate from resolveFalling(): a jump is an active
    * physics arc the player initiated (it must be able to rise above
    * stepHeight, which resolveFalling's climb/fall snapping never does),
    * while resolveFalling is a passive "settle onto whatever is below"
    * correction. CameraManager calls exactly one of the two per frame,
    * never both, picking based on whether a jump is currently in progress.
    *
    * @param {THREE.Object3D} player
    * @param {number} verticalVelocity current vertical speed in m/s (positive = up)
    * @param {number} delta seconds elapsed since the previous frame
    * @returns {{verticalVelocity: number, landed: boolean}} the velocity to
    *   keep for next frame, and whether the jump just ended by landing
    */
   resolveJump(player, verticalVelocity, delta) {
      const velocity = verticalVelocity - PLAYER.gravity * delta;
      const nextY = player.position.y + velocity * delta;

      // Rising into a ceiling: stop the ascent here, same guard
      // resolveFalling() uses when climbing a step into one.
      if (velocity > 0 && this._headBlockedAt(player.position, nextY)) {
         return { verticalVelocity: 0, landed: false };
      }

      player.position.y = nextY;

      // Only test for landing on the way down - while still rising there is
      // nothing to land on yet (the player just left whatever they jumped
      // from, which would otherwise immediately "catch" them at liftoff).
      if (velocity <= 0) {
         const groundY = this.findGroundY(player.position.x, player.position.z, player.position.y);
         const feetY = player.position.y - PLAYER.height;

         if (groundY !== null && feetY <= groundY) {
            player.position.y = groundY + PLAYER.height;
            return { verticalVelocity: 0, landed: true };
         }
      }

      return { verticalVelocity: velocity, landed: false };
   }

   // ------------------------------------------------------------------
   // Projectile collision
   // ------------------------------------------------------------------

   /**
    * Whether a projectile hit a wall or the floor and should be removed.
    * @param {THREE.Object3D} projectileMesh
    * @returns {boolean}
    */
   checkProjectileCollision(projectileMesh) {
      const diameter = WEAPON.projectileRadius * 2;
      PROJECTILE_SIZE.set(diameter, diameter, diameter);
      PROJECTILE_BOX.setFromCenterAndSize(projectileMesh.position, PROJECTILE_SIZE);

      for (let i = 0; i < this.solids.length; i++) {
         if (this.solids[i].box.intersectsBox(PROJECTILE_BOX)) return true;
      }
      return false;
   }

   // ------------------------------------------------------------------
   // Dropped-item placement
   // ------------------------------------------------------------------

   /**
    * Height of the highest registered surface directly below (x, z), at or
    * below `maxY` - used to rest a dropped item (e.g. a key) on whatever
    * floor, wall-walk or roof is actually there, instead of wherever it
    * happened to be when dropped (which could be mid-air, or - for an
    * enemy patrolling close to one - inside a wall). Unlike
    * _findSupportY(), this isn't limited to PLAYER.stepHeight above
    * anything: it's a plain "what's the nearest surface below this point"
    * query, not a walking-support one.
    * @param {number} x
    * @param {number} z
    * @param {number} [maxY] ignores any surface above this height
    * @returns {number|null}
    */
   findGroundY(x, z, maxY = Infinity) {
      let groundY = null;

      for (let i = 0; i < this.solids.length; i++) {
         const box = this.solids[i].box;

         if (box.max.y > maxY) continue;
         if (x < box.min.x || x > box.max.x) continue;
         if (z < box.min.z || z > box.max.z) continue;

         if (groundY === null || box.max.y > groundY) groundY = box.max.y;
      }

      return groundY;
   }
}
