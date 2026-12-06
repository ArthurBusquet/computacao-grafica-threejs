import * as THREE from 'three';
import { PLAYER, WEAPON } from '../config.js';

const PLAYER_BOX = new THREE.Box3();
const PROJECTILE_BOX = new THREE.Box3();
const PROJECTILE_SIZE = new THREE.Vector3();
const ALLOWED_MOVEMENT = new THREE.Vector3();
const RAISED_POSITION = new THREE.Vector3();

export class CollisionSystem {
   constructor(scene) {
      this.scene = scene;

      this.solids = [];

      this.solidMeshes = [];

      this.movingSolids = [];
   }

   update() {
      for (let i = 0; i < this.movingSolids.length; i++) {
         const solid = this.movingSolids[i];
         solid.mesh.updateWorldMatrix(true, true, true);
         solid.box.setFromObject(solid.mesh);
      }
   }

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

   registerFloor(mesh) {
      this.registerSolid(mesh);
   }

   _updatePlayerBox(position, offsetX = 0, offsetZ = 0) {
      const x = position.x + offsetX;
      const z = position.z + offsetZ;
      const feetY = position.y - PLAYER.height;

      PLAYER_BOX.min.set(x - PLAYER.radius, feetY + PLAYER.stepHeight, z - PLAYER.radius);
      PLAYER_BOX.max.set(x + PLAYER.radius, position.y, z + PLAYER.radius);
   }

   _collidesAt(position, offsetX, offsetZ) {
      this._updatePlayerBox(position, offsetX, offsetZ);

      for (let i = 0; i < this.solids.length; i++) {
         if (this.solids[i].box.intersectsBox(PLAYER_BOX)) return true;
      }
      return false;
   }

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

   resolveFalling(player, delta) {
      const supportY = this._findSupportY(player.position);
      if (supportY === null) return;

      const targetY = supportY + PLAYER.height;
      const difference = targetY - player.position.y;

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

   isGrounded(position) {
      const supportY = this._findSupportY(position);
      if (supportY === null) return false;

      return Math.abs(position.y - (supportY + PLAYER.height)) < 0.05;
   }

   resolveJump(player, verticalVelocity, delta) {
      const velocity = verticalVelocity - PLAYER.gravity * delta;
      const nextY = player.position.y + velocity * delta;

      if (velocity > 0 && this._headBlockedAt(player.position, nextY)) {
         return { verticalVelocity: 0, landed: false };
      }

      player.position.y = nextY;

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

   checkProjectileCollision(projectileMesh) {
      const diameter = WEAPON.projectileRadius * 2;
      PROJECTILE_SIZE.set(diameter, diameter, diameter);
      PROJECTILE_BOX.setFromCenterAndSize(projectileMesh.position, PROJECTILE_SIZE);

      for (let i = 0; i < this.solids.length; i++) {
         if (this.solids[i].box.intersectsBox(PROJECTILE_BOX)) return true;
      }
      return false;
   }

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
