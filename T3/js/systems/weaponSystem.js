import * as THREE from 'three';
import { setDefaultMaterial } from '../../../libs/util/util.js';
import { TEXTURES, WEAPON } from '../config.js';
import { createDartMesh } from './dartFactory.js';
import { createTexturedMaterial } from '../world/textures.js';

const MUZZLE_WORLD_POSITION = new THREE.Vector3();
const FIRE_DIRECTION = new THREE.Vector3();

export class WeaponSystem {
   constructor(camera, projectileManager) {
      this.camera = camera;
      this.projectileManager = projectileManager;
      this.weaponGroup = null;
      this.crossbowPivot = null;
      this.shieldPivot = null;
      this.loadedDart = null;
      this.lastShotTime = -Infinity;
      this.shieldHeld = false;
      this.shieldAmount = 0;
   }

   createWeaponMesh() {
      this.weaponGroup = new THREE.Group();
      this.camera.add(this.weaponGroup);

      this.crossbowPivot = new THREE.Group();
      this.crossbowPivot.position.copy(WEAPON.crossbowOffset);
      this.weaponGroup.add(this.crossbowPivot);
      this.crossbowPivot.add(buildCrossbow());

      this.loadedDart = createDartMesh();
      this.loadedDart.scale.setScalar(0.45);
      this.loadedDart.position.copy(WEAPON.dartRestOffset);
      this.crossbowPivot.add(this.loadedDart);

      this.shieldPivot = new THREE.Group();
      this.shieldPivot.position.copy(WEAPON.shieldLoweredOffset);
      this.shieldPivot.rotation.z = WEAPON.shieldLoweredRoll;
      this.weaponGroup.add(this.shieldPivot);
      this.shieldPivot.add(buildShield());

      this.weaponGroup.traverse((child) => {
         if (!child.isMesh) return;
         child.castShadow = false;
         child.receiveShadow = false;
      });
   }

   setShieldHeld(held) {
      this.shieldHeld = held;
   }

   isShieldRaised() {
      return this.shieldHeld;
   }

   setVisible(visible) {
      if (this.weaponGroup) this.weaponGroup.visible = visible;
   }

   fire() {
      if (this.shieldHeld) return;
      if (!this.weaponGroup || !this.loadedDart?.visible) return;

      const now = performance.now() / 1000;
      if (now - this.lastShotTime < WEAPON.fireCooldown) return;
      this.lastShotTime = now;

      this.loadedDart.getWorldPosition(MUZZLE_WORLD_POSITION);
      FIRE_DIRECTION.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();

      this.loadedDart.visible = false;
      this.projectileManager.spawnProjectile(MUZZLE_WORLD_POSITION, FIRE_DIRECTION);
      this.sounds?.play('dart');
   }

   update(delta) {
      if (this.loadedDart && !this.loadedDart.visible) {
         const now = performance.now() / 1000;
         if (now - this.lastShotTime >= WEAPON.fireCooldown) this.loadedDart.visible = true;
      }

      if (!this.crossbowPivot || !this.shieldPivot) return;

      const target = this.shieldHeld ? 1 : 0;
      const step = delta / WEAPON.swapDuration;
      if (this.shieldAmount < target) this.shieldAmount = Math.min(target, this.shieldAmount + step);
      else if (this.shieldAmount > target) this.shieldAmount = Math.max(target, this.shieldAmount - step);

      const t = this.shieldAmount;
      this.crossbowPivot.position.lerpVectors(WEAPON.crossbowOffset, WEAPON.crossbowHiddenOffset, t);
      this.shieldPivot.position.lerpVectors(WEAPON.shieldLoweredOffset, WEAPON.shieldRaisedOffset, t);
      this.shieldPivot.rotation.z = THREE.MathUtils.lerp(WEAPON.shieldLoweredRoll, WEAPON.shieldRaisedRoll, t);
   }
}

function buildShield() {
   const group = new THREE.Group();

   const woodTile = TEXTURES.shieldWood.tileSize;
   const wood = createTexturedMaterial(TEXTURES.shieldWood, 0.26 / woodTile, 0.38 / woodTile);
   const metalTile = TEXTURES.metal.tileSize;
   const metal = createTexturedMaterial(TEXTURES.metal, 0.32 / metalTile, 0.46 / metalTile);

   const rim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.028), metal);
   const face = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.38, 0.012), wood);
   face.position.z = 0.016;

   group.add(rim, face);
   return group;
}

function buildCrossbow() {
   const group = new THREE.Group();
   const woodTile = TEXTURES.crossbowWood.tileSize;
   const woodSide = createTexturedMaterial(TEXTURES.crossbowWood, 0.07 / woodTile, 0.5 / woodTile);
   woodSide.map.rotation = woodSide.normalMap.rotation = Math.PI / 2;
   const woodTop = createTexturedMaterial(TEXTURES.crossbowWood, 0.06 / woodTile, 0.5 / woodTile);

   const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.5), [
      woodSide,
      woodSide,
      woodTop,
      woodTop,
      woodTop,
      woodTop,
   ]);
   group.add(stock);

   const bowHalfWidth = 0.23;
   const bowZ = -0.2;
   const metalTile = TEXTURES.metal.tileSize;
   const barMaterial = createTexturedMaterial(TEXTURES.metal, (bowHalfWidth * 2) / metalTile, 0.03 / metalTile);
   const bow = new THREE.Mesh(new THREE.BoxGeometry(bowHalfWidth * 2, 0.03, 0.03), barMaterial);
   bow.position.z = bowZ;
   group.add(bow);

   const nockPoint = new THREE.Vector3(0, 0.005, 0.035);
   group.add(buildBowstring(bowHalfWidth, bowZ, nockPoint));

   return group;
}

function buildBowstring(bowHalfWidth, bowZ, nockPoint) {
   const material = setDefaultMaterial('rgb(225, 220, 200)');
   const group = new THREE.Group();

   const leftTip = new THREE.Vector3(-bowHalfWidth, 0, bowZ);
   const rightTip = new THREE.Vector3(bowHalfWidth, 0, bowZ);

   group.add(buildStringSegment(leftTip, nockPoint, material));
   group.add(buildStringSegment(rightTip, nockPoint, material));

   return group;
}

function buildStringSegment(from, to, material) {
   const direction = new THREE.Vector3().subVectors(to, from);
   const length = direction.length();

   const geometry = new THREE.CylinderGeometry(0.0035, 0.0035, length, 6);
   const segment = new THREE.Mesh(geometry, material);

   segment.position.copy(from).addScaledVector(direction, 0.5);
   segment.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());

   return segment;
}
