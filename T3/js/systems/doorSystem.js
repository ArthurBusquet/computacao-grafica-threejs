import { DOOR } from '../config.js';

/**
 * Opens each registered French doorway when the player is close enough
 * (`isNear`) and closes it again when they walk away. Each leaf rotates
 * around its hinge in a quarter-circle (semicircular arc) toward the
 * interior of the structure.
 *
 * Collision boxes of the leaves are refreshed by CollisionSystem because
 * those meshes are tagged `userData.isDoor` and registered as moving solids.
 */
export class DoorSystem {
   constructor() {
      /** @type {Array<{
       *   triggerPoint: THREE.Vector3,
       *   triggerDistance: number,
       *   isNear: boolean,
       *   isOpen: boolean,
       *   openAmount: number,
       *   leaves: Array<{hinge: THREE.Object3D, openAngle: number}>
       * }>} */
      this.doors = [];
   }

   /**
    * @param {{
    *   triggerPoint: THREE.Vector3,
    *   triggerDistance?: number,
    *   leaves: Array<{hinge: THREE.Object3D, openAngle: number}>
    * }} doorway
    */
   registerDoor(doorway) {
      this.doors.push({
         triggerPoint: doorway.triggerPoint,
         triggerDistance: doorway.triggerDistance ?? DOOR.triggerDistance,
         leaves: doorway.leaves,
         isNear: false,
         isOpen: false,
         openAmount: 0,
         heardOpen: false,
      });
   }

   /**
    * `isNear` is the boolean that decides whether the player is on the way
    * to (or standing at) this doorway.
    *
    * @param {THREE.Vector3} playerPosition
    * @param {number} delta
    */
   update(playerPosition, delta = 1 / 60) {
      for (let i = 0; i < this.doors.length; i++) {
         const door = this.doors[i];
         const dx = playerPosition.x - door.triggerPoint.x;
         const dz = playerPosition.z - door.triggerPoint.z;
         door.isNear = dx * dx + dz * dz <= door.triggerDistance * door.triggerDistance;
         door.isOpen = door.isNear;

         const target = door.isNear ? 1 : 0;
         if (door.isNear && !door.heardOpen) {
            door.heardOpen = true;
            this.sounds?.play('door');
         }
         if (!door.isNear && door.openAmount < 0.05) door.heardOpen = false;

         const t = 1 - Math.exp(-DOOR.openSpeed * delta);
         door.openAmount += (target - door.openAmount) * t;

         for (let j = 0; j < door.leaves.length; j++) {
            const leaf = door.leaves[j];
            leaf.hinge.rotation.y = leaf.openAngle * door.openAmount;
         }
      }
   }
}
