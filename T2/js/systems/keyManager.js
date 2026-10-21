import * as THREE from 'three';
import { SecondaryBox } from '../../../libs/util/util.js';
import { KEY } from '../config.js';

/**
 * Owns every key dropped by a defeated enemy: spawning the glowing sphere,
 * picking it up when the player gets close, and tracking how many the
 * player is carrying (shown in a small HUD box). The portal/pedestals that
 * actually spend these keys are a later step owned by a different system.
 */
export class KeyManager {
   /**
    * @param {THREE.Scene} scene
    * @param {import('./collisionSystem.js').CollisionSystem} collisionSystem used to rest a dropped key on the actual surface below it
    */
   constructor(scene, collisionSystem) {
      this.scene = scene;
      this.collisionSystem = collisionSystem;

      /** @type {Array<{mesh: THREE.Mesh, baseY: number, phase: number}>} */
      this.droppedKeys = [];
      this.carriedCount = 0;

      // Non-null while the 'K' debug shortcut is active, holding the real
      // count to restore when it's pressed again.
      this.savedCount = null;

      this.elapsed = 0;
      this.hud = new SecondaryBox(this._hudText());
   }

   /**
    * Drops a pickup-able key sphere at a world position (an enemy's death
    * spot). Rather than trusting that position's own height - the enemy
    * could have died mid-air (a floater) or while patrolling close to a
    * wall - this rests the key on whatever actual surface is below it, so
    * it's always sitting above the ground/floor/wall-walk it landed on and
    * never floating in open space or clipped into geometry. High enough
    * above that even the bob animation's lowest point stays clear of it.
    */
   spawnKeyAt(position) {
      const groundY = this.collisionSystem.findGroundY(position.x, position.z, position.y + 0.5);
      const restY = (groundY === null ? position.y : groundY) + KEY.radius + KEY.bobAmplitude + 0.05;

      const geometry = new THREE.SphereGeometry(KEY.radius, 16, 16);
      const material = new THREE.MeshPhongMaterial({
         color: KEY.color,
         emissive: KEY.emissiveColor,
         emissiveIntensity: KEY.emissiveIntensity,
      });

      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(position.x, restY, position.z);
      this.scene.add(mesh);

      this.droppedKeys.push({ mesh, baseY: restY, phase: Math.random() * Math.PI * 2 });
   }

   /** @param {number} delta @param {THREE.Vector3} playerPosition */
   update(delta, playerPosition) {
      this.elapsed += delta;

      for (let i = this.droppedKeys.length - 1; i >= 0; i--) {
         const key = this.droppedKeys[i];
         key.mesh.position.y = key.baseY + Math.sin(this.elapsed * KEY.bobSpeed + key.phase) * KEY.bobAmplitude;

         if (playerPosition.distanceTo(key.mesh.position) <= KEY.pickupDistance) {
            this._collect(key, i);
         }
      }
   }

   _collect(key, index) {
      this.scene.remove(key.mesh);
      key.mesh.geometry.dispose();
      key.mesh.material.dispose();
      this.droppedKeys.splice(index, 1);

      this.carriedCount += 1;
      this._refreshHud();
   }

   /** 'K' shortcut: grants every key so the portal can be tested without finding/eliminating enemies. */
   toggleDebugKeys() {
      if (this.savedCount === null) {
         this.savedCount = this.carriedCount;
         this.carriedCount = KEY.totalCount;
      } else {
         this.carriedCount = this.savedCount;
         this.savedCount = null;
      }
      this._refreshHud();
   }

   _hudText() {
      return `Chaves: ${this.carriedCount}/${KEY.totalCount}`;
   }

   _refreshHud() {
      this.hud.changeMessage(this._hudText());
   }
}
