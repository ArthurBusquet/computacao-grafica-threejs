import * as THREE from 'three';
import { setDefaultMaterial } from '../../../libs/util/util.js';
import { WEAPON } from '../config.js';

const MUZZLE_WORLD_POSITION = new THREE.Vector3();
const FIRE_DIRECTION = new THREE.Vector3();

/**
 * WeaponSystem owns the visual representation of the equipped weapon - a
 * cylinder standing in for a gun model, as requested for this first
 * prototype - and is the single entry point the rest of the game calls to
 * request a shot.
 *
 * The gun is attached as a child of the camera, at the bottom of the
 * viewport, so it moves together with the player's look direction and
 * always appears to be held by the player. Every shot travels from the
 * gun's muzzle towards the exact direction the crosshair (the center of
 * the screen) is pointing at, i.e. the camera's forward vector.
 */
export class WeaponSystem {
   /**
    * @param {THREE.PerspectiveCamera} camera camera the gun is attached to and aims from
    * @param {import('./projectileManager.js').ProjectileManager} projectileManager receives spawned shots
    */
   constructor(camera, projectileManager) {
      this.camera = camera;
      this.projectileManager = projectileManager;
      /** @type {THREE.Mesh|null} */
      this.gunMesh = null;
      this.lastShotTime = -Infinity;
   }

   /**
    * Creates the placeholder cylinder "gun" and attaches it to the bottom
    * of the camera's view, so it moves together with the player's look
    * direction.
    */
   createGunMesh() {
      const geometry = new THREE.CylinderGeometry(WEAPON.gunRadius, WEAPON.gunRadius, WEAPON.gunLength, 16);
      const material = setDefaultMaterial(WEAPON.gunColor);

      this.gunMesh = new THREE.Mesh(geometry, material);
      // A cylinder's height runs along its local Y axis by default; rotate
      // it so its length instead runs along the camera's forward (-Z) axis.
      this.gunMesh.rotation.x = Math.PI / 2;
      this.gunMesh.position.copy(WEAPON.gunOffset);

      this.camera.add(this.gunMesh);
   }

   /**
    * Shows or hides the gun model, e.g. while the orbital inspection
    * camera is active, where there is no first-person weapon to display.
    * @param {boolean} visible
    */
   setVisible(visible) {
      if (this.gunMesh) this.gunMesh.visible = visible;
   }

   /**
    * Attempts to fire a shot towards the direction the crosshair is
    * pointing at (i.e. the camera's forward vector), respecting
    * WEAPON.fireCooldown so a single click can't be double-counted.
    */
   fire() {
      if (!this.gunMesh) return;

      const now = performance.now() / 1000;
      if (now - this.lastShotTime < WEAPON.fireCooldown) return;
      this.lastShotTime = now;

      this.gunMesh.getWorldPosition(MUZZLE_WORLD_POSITION);
      FIRE_DIRECTION.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();

      this.projectileManager.spawnProjectile(MUZZLE_WORLD_POSITION, FIRE_DIRECTION);
   }
}
