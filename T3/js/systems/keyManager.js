import * as THREE from 'three';
import { SecondaryBox } from '../../../libs/util/util.js';
import { KEY } from '../config.js';

export class KeyManager {
   constructor(scene, collisionSystem) {
      this.scene = scene;
      this.collisionSystem = collisionSystem;

      this.droppedKeys = [];
      this.carriedKeys = [];
      this.nextColor = 0;

      this.savedKeys = null;

      this.elapsed = 0;
      this.hud = new SecondaryBox(this._hudText());
   }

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

   hasCarriedKey(colorIndex) {
      return this.carriedKeys.includes(colorIndex);
   }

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

export function createKeySphere(colorIndex) {
   const tint = KEY.colors[colorIndex % KEY.colors.length];
   const material = new THREE.MeshPhongMaterial({
      color: tint.color,
      emissive: tint.emissive,
      emissiveIntensity: KEY.emissiveIntensity,
      specular: KEY.specularColor,
      shininess: KEY.shininess,
   });
   const mesh = new THREE.Mesh(new THREE.SphereGeometry(KEY.radius, 20, 16), material);
   mesh.castShadow = true;
   mesh.receiveShadow = true;
   return mesh;
}
