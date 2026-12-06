import { DOOR } from '../config.js';

export class DoorSystem {
   constructor() {
      this.doors = [];
   }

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
