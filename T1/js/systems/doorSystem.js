/**
 * DoorSystem tracks every animated door in the castle - the main gate and
 * the two interior building doors, at minimum - and opens each one with an
 * animation coherent with its purpose once the player gets close enough.
 *
 * Doors are registered once they are modeled (world/castleExterior.js and
 * world/castleInterior.js), and this system is polled once per frame from
 * main.js with the player's current position.
 *
 * TODO (future step, once doors are modeled): implement the proximity
 * check and the actual open/close animation (e.g. rotating doorMesh around
 * its hinge pivot).
 */
export class DoorSystem {
   constructor() {
      /** @type {Array<{doorMesh: THREE.Object3D, hinge: THREE.Object3D, triggerDistance: number, isOpen: boolean}>} */
      this.doors = [];
   }

   /**
    * @param {THREE.Object3D} doorMesh the door's visible geometry
    * @param {THREE.Object3D} hinge pivot the door should rotate around while opening/closing
    * @param {number} triggerDistance distance, in world units, within which the door opens
    */
   registerDoor(doorMesh, hinge, triggerDistance) {
      this.doors.push({ doorMesh, hinge, triggerDistance, isOpen: false });
   }

   /**
    * @param {THREE.Vector3} playerPosition current position of the player/camera
    */
   update(playerPosition) {
      // TODO: for each entry in this.doors, compare its distance to
      // playerPosition against triggerDistance and animate it open/closed
      // accordingly.
   }
}
