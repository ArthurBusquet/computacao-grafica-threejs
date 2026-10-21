import * as THREE from 'three';
import { setDefaultMaterial } from '../../../libs/util/util.js';
import { WEAPON } from '../config.js';
import { loadObjModel } from './modelLoader.js';
import { createDartMesh } from './dartFactory.js';

const MUZZLE_WORLD_POSITION = new THREE.Vector3();
const FIRE_DIRECTION = new THREE.Vector3();

/**
 * WeaponSystem owns the visual representation of the equipped weapon - a
 * medieval crossbow - and is the single entry point the rest of the game
 * calls to request a shot.
 *
 * The crossbow is attached as a child of the camera, at the bottom of the
 * viewport, so it moves together with the player's look direction and
 * always appears to be held by the player. A bolt sits loaded and visible
 * on it until fired, then hides while the weapon reloads (WEAPON.fireCooldown)
 * and reappears once ready again. Every shot travels from the weapon's
 * muzzle towards the exact direction the crosshair (the center of the
 * screen) is pointing at, i.e. the camera's forward vector.
 */
export class WeaponSystem {
   /**
    * @param {THREE.PerspectiveCamera} camera camera the weapon is attached to and aims from
    * @param {import('./projectileManager.js').ProjectileManager} projectileManager receives spawned shots
    */
   constructor(camera, projectileManager) {
      this.camera = camera;
      this.projectileManager = projectileManager;
      /** @type {THREE.Group|null} */
      this.weaponGroup = null;
      /** @type {THREE.Object3D|null} the resting bolt, hidden while reloading */
      this.loadedDart = null;
      this.lastShotTime = -Infinity;
   }

   /**
    * Creates the crossbow (loaded from T2/models/weapon/crossbow.obj once
    * that file exists, a primitive placeholder until then - see
    * modelLoader.js) and the bolt resting visibly on it, and attaches both
    * to the bottom of the camera's view.
    * @returns {Promise<void>} resolves once the (real or placeholder) model is attached
    */
   async createWeaponMesh() {
      this.weaponGroup = new THREE.Group();
      this.weaponGroup.position.copy(WEAPON.crossbowOffset);
      this.camera.add(this.weaponGroup);

      const crossbow = await loadObjModel({
         objUrl: WEAPON.crossbowModelPath,
         mtlUrl: WEAPON.crossbowMaterialPath,
         desiredSize: WEAPON.crossbowScale,
         placeholderBuilder: buildCrossbowPlaceholder,
      });
      // The placeholder is authored pointing down -Z already; once the real
      // model is dropped in, adjust this rotation if it appears backwards.
      this.weaponGroup.add(crossbow);

      // Scaled down relative to the flying bolt (same createDartMesh()):
      // resting this close to the camera, a "real" sized bolt reads as
      // comically oversized once perspective magnifies it.
      this.loadedDart = createDartMesh();
      this.loadedDart.scale.setScalar(0.45);
      this.loadedDart.position.set(0, WEAPON.crossbowScale * 0.18, -WEAPON.crossbowScale * 0.15);
      this.weaponGroup.add(this.loadedDart);
   }

   /**
    * Shows or hides the whole weapon, e.g. while the orbital inspection
    * camera is active, where there is no first-person weapon to display.
    * @param {boolean} visible
    */
   setVisible(visible) {
      if (this.weaponGroup) this.weaponGroup.visible = visible;
   }

   /**
    * Attempts to fire a shot towards the direction the crosshair is
    * pointing at (i.e. the camera's forward vector), respecting
    * WEAPON.fireCooldown so a single click can't be double-counted. Hides
    * the loaded bolt until update() brings it back once reloaded.
    */
   fire() {
      if (!this.weaponGroup || !this.loadedDart?.visible) return;

      const now = performance.now() / 1000;
      if (now - this.lastShotTime < WEAPON.fireCooldown) return;
      this.lastShotTime = now;

      this.loadedDart.getWorldPosition(MUZZLE_WORLD_POSITION);
      FIRE_DIRECTION.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();

      this.loadedDart.visible = false;
      this.projectileManager.spawnProjectile(MUZZLE_WORLD_POSITION, FIRE_DIRECTION);
   }

   /** Brings the loaded bolt back once the reload cooldown has elapsed. */
   update() {
      if (!this.loadedDart || this.loadedDart.visible) return;

      const now = performance.now() / 1000;
      if (now - this.lastShotTime >= WEAPON.fireCooldown) this.loadedDart.visible = true;
   }
}

/** A recognizable crossbow silhouette from primitives, used until the real model is dropped in. */
function buildCrossbowPlaceholder() {
   const group = new THREE.Group();
   const bodyMaterial = setDefaultMaterial(WEAPON.crossbowPlaceholderColor);
   const barMaterial = setDefaultMaterial('rgb(70, 70, 75)');

   const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.5), bodyMaterial);
   group.add(stock);

   const bow = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.03), barMaterial);
   bow.position.z = -0.2;
   group.add(bow);

   return group;
}
