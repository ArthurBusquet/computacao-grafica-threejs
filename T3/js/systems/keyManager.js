import * as THREE from 'three';
import { SecondaryBox } from '../../../libs/util/util.js';
import { KEY } from '../config.js';

/**
 * Owns every key dropped by a defeated enemy: spawning the glowing sphere
 * (each one a different color), picking it up when the player gets close,
 * and tracking which colors the player is carrying. PortalSystem spends
 * them, one per pedestal, via takeCarriedKey().
 */
export class KeyManager {
   /**
    * @param {THREE.Scene} scene
    * @param {import('./collisionSystem.js').CollisionSystem} collisionSystem used to rest a dropped key on the actual surface below it
    */
   constructor(scene, collisionSystem) {
      this.scene = scene;
      this.collisionSystem = collisionSystem;

      /** @type {Array<{mesh: THREE.Mesh, baseY: number, phase: number, colorIndex: number}>} */
      this.droppedKeys = [];
      /** @type {number[]} color indexes currently in the player's inventory */
      this.carriedKeys = [];
      this.nextColor = 0;

      // Non-null while the 'K' debug shortcut is active, holding the real
      // inventory to restore when it's pressed again.
      this.savedKeys = null;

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
      const colorIndex = this.nextColor % KEY.colors.length;
      this.nextColor += 1;

      const groundY = this.collisionSystem.findGroundY(position.x, position.z, position.y + 0.5);
      const restY = (groundY === null ? position.y : groundY) + KEY.radius + KEY.bobAmplitude + 0.05;

      const mesh = createKeySphere(colorIndex);
      mesh.position.set(position.x, restY, position.z);
      this.scene.add(mesh);

      this.droppedKeys.push({ mesh, baseY: restY, phase: Math.random() * Math.PI * 2, colorIndex });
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

   /** @param {number} colorIndex @returns {boolean} */
   hasCarriedKey(colorIndex) {
      return this.carriedKeys.includes(colorIndex);
   }

   /**
    * @param {number} colorIndex
    * @returns {{colorIndex: number, color: string, emissive: string}|null}
    */
   takeCarriedKey(colorIndex) {
      const index = this.carriedKeys.indexOf(colorIndex);
      if (index === -1) return null;

      this.carriedKeys.splice(index, 1);
      this._refreshHud();
      return { colorIndex, ...KEY.colors[colorIndex] };
   }

   _collect(key, index) {
      this.scene.remove(key.mesh);
      key.mesh.geometry.dispose();
      key.mesh.material.dispose();
      this.droppedKeys.splice(index, 1);

      this.carriedKeys.push(key.colorIndex);
      this._refreshHud();
      this.sounds?.play('key');
   }

   /** 'K' shortcut: grants every key so the portal can be tested without finding/eliminating enemies. */
   toggleDebugKeys() {
      if (this.savedKeys === null) {
         this.savedKeys = this.carriedKeys.slice();
         this.carriedKeys = KEY.colors.map((_, colorIndex) => colorIndex);
      } else {
         this.carriedKeys = this.savedKeys;
         this.savedKeys = null;
      }
      this._refreshHud();
   }

   _hudText() {
      return `Chaves: ${this.carriedKeys.length}/${KEY.colors.length}`;
   }

   _refreshHud() {
      this.hud.changeMessage(this._hudText());
   }
}

/**
 * Phong + emissive, per the assignment: every other object in the scene is
 * Lambert, and only keys are Phong. Also casts and receives the main shadow.
 * @param {number} colorIndex
 * @returns {THREE.Mesh}
 */
export function createKeySphere(colorIndex) {
   const tint = KEY.colors[colorIndex % KEY.colors.length];
   const material = new THREE.MeshPhongMaterial({
      color: tint.color,
      emissive: tint.emissive,
      emissiveIntensity: KEY.emissiveIntensity,
      // `specular` has to be set explicitly: MeshPhongMaterial defaults it
      // to 0x111111, so a key with only `shininess` turned up has a
      // highlight running at 6.7% brightness - present, but invisible.
      // Setting both is what makes the bead look polished rather than matt.
      specular: KEY.specularColor,
      shininess: KEY.shininess,
   });
   const mesh = new THREE.Mesh(new THREE.SphereGeometry(KEY.radius, 20, 16), material);
   mesh.castShadow = true;
   mesh.receiveShadow = true;
   return mesh;
}
