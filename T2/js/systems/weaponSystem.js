import * as THREE from 'three';
import { setDefaultMaterial } from '../../../libs/util/util.js';
import { WEAPON } from '../config.js';
import { createDartMesh } from './dartFactory.js';

const MUZZLE_WORLD_POSITION = new THREE.Vector3();
const FIRE_DIRECTION = new THREE.Vector3();

/**
 * WeaponSystem owns the visual representation of the equipped weapon - a
 * medieval crossbow, built from primitives (no imported model) - and is
 * the single entry point the rest of the game calls to request a shot.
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
    * Creates the crossbow (a simple shape built from primitives - no
    * imported model) and the bolt resting visibly on it, and attaches both
    * to the bottom of the camera's view.
    */
   createWeaponMesh() {
      this.weaponGroup = new THREE.Group();
      this.weaponGroup.position.copy(WEAPON.crossbowOffset);
      this.camera.add(this.weaponGroup);

      this.weaponGroup.add(buildCrossbow());

      // Scaled down relative to the flying bolt (same createDartMesh()):
      // resting this close to the camera, a "real" sized bolt reads as
      // comically oversized once perspective magnifies it.
      this.loadedDart = createDartMesh();
      this.loadedDart.scale.setScalar(0.45);
      this.loadedDart.position.set(0, WEAPON.crossbowScale * 0.18, -WEAPON.crossbowScale * 0.15);
      this.weaponGroup.add(this.loadedDart);

      // The viewmodel sits on the camera. Letting it cast would paint a
      // shadow from inside the player's eyes; the bolt only casts once it
      // is a free projectile (createDartMesh turns casting on).
      this.weaponGroup.traverse((child) => {
         if (!child.isMesh) return;
         child.castShadow = false;
         child.receiveShadow = false;
      });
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

/** A simple crossbow silhouette, built entirely from primitives. */
function buildCrossbow() {
   const group = new THREE.Group();
   const bodyMaterial = setDefaultMaterial(WEAPON.crossbowColor);
   const barMaterial = setDefaultMaterial('rgb(70, 70, 75)');

   const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.5), bodyMaterial);
   group.add(stock);

   const bowHalfWidth = 0.23;
   const bowZ = -0.2;
   const bow = new THREE.Mesh(new THREE.BoxGeometry(bowHalfWidth * 2, 0.03, 0.03), barMaterial);
   bow.position.z = bowZ;
   group.add(bow);

   const nockPoint = new THREE.Vector3(0, 0.005, 0.035);
   group.add(buildBowstring(bowHalfWidth, bowZ, nockPoint));

   return group;
}

/** The two string segments - one bow tip to the nock point, and back out to the other tip. */
function buildBowstring(bowHalfWidth, bowZ, nockPoint) {
   const material = setDefaultMaterial('rgb(225, 220, 200)');
   const group = new THREE.Group();

   const leftTip = new THREE.Vector3(-bowHalfWidth, 0, bowZ);
   const rightTip = new THREE.Vector3(bowHalfWidth, 0, bowZ);

   group.add(buildStringSegment(leftTip, nockPoint, material));
   group.add(buildStringSegment(rightTip, nockPoint, material));

   return group;
}

/** A thin cylinder stretched and oriented from `from` to `to`. */
function buildStringSegment(from, to, material) {
   const direction = new THREE.Vector3().subVectors(to, from);
   const length = direction.length();

   const geometry = new THREE.CylinderGeometry(0.0035, 0.0035, length, 6);
   const segment = new THREE.Mesh(geometry, material);

   segment.position.copy(from).addScaledVector(direction, 0.5);
   segment.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());

   return segment;
}
