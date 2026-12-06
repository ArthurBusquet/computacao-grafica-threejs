import * as THREE from 'three';
import { ENEMY, PLAYER } from '../config.js';
import { loadObjModel } from './modelLoader.js';

const HIT_POINT = new THREE.Vector3();
const BAR_PARENT_CORRECTION = new THREE.Quaternion();
const ENEMY_ALLOWED_MOVEMENT = new THREE.Vector3();
const AIM_POINT = new THREE.Vector3();
const SHOT_ORIGIN = new THREE.Vector3();
const SHOT_DIRECTION = new THREE.Vector3();

const HEADING_LOOKAHEAD = 0.05;

export class EnemyManager {
   constructor(scene) {
      this.scene = scene;

      this.enemies = [];
      this.elapsed = 0;
      this.nightFactor = 0;

      this.onEnemyDefeated = null;
      this.projectileManager = null;
      this.combatEnabled = true;

      for (const spawn of ENEMY.spawns) this._spawn(spawn);
   }

   _spawn(spawn) {
      const type = ENEMY.types[spawn.type];

      const group = new THREE.Group();
      group.position.copy(spawn.position);
      this.scene.add(group);

      const light = new THREE.PointLight(ENEMY.pointLight.color, ENEMY.pointLight.intensity, ENEMY.pointLight.distance);
      light.castShadow = false;
      this.scene.add(light);

      const enemy = {
         group,
         type: spawn.type,
         floats: type.floats,
         facingOffset: type.facingOffset || 0,
         baseY: spawn.position.y,
         center: { x: spawn.position.x, z: spawn.position.z },
         patrol: spawn.patrol || null,
         phase: Math.random() * Math.PI * 2,
         hp: type.hitsToKill,
         maxHp: type.hitsToKill,
         hitRadius: type.scale * 0.5,
         fading: false,
         fadeElapsed: 0,
         materials: [],
         light,
         lightHeight: type.scale * ENEMY.pointLight.heightFactor,
         shot: type.shot,
         nextShot: 0,
         barGroup: null,
         barFill: null,
      };

      this._buildHealthBar(enemy);
      this._placeLight(enemy);

      void loadObjModel({
         objUrl: type.modelPath,
         desiredSize: type.scale,
         color: type.color,
      }).then((model) => {
         group.add(model);
         model.traverse((child) => {
            if (!child.isMesh) return;
            enemy.materials.push(...(Array.isArray(child.material) ? child.material : [child.material]));
         });
         this._applyOpacity(enemy);
      });

      this.enemies.push(enemy);
      this._applyOpacity(enemy);
   }

   _buildHealthBar(enemy) {
      const { width, height, yOffset, backgroundColor, fillColor } = ENEMY.hpBar;

      const barGroup = new THREE.Group();
      barGroup.position.y = yOffset;

      const background = new THREE.Mesh(
         new THREE.PlaneGeometry(width, height),
         new THREE.MeshBasicMaterial({ color: backgroundColor }),
      );
      background.renderOrder = 10;
      background.castShadow = false;
      background.receiveShadow = false;

      const fillGeometry = new THREE.PlaneGeometry(width, height * 0.72);
      fillGeometry.translate(width / 2, 0, 0.001);
      const fill = new THREE.Mesh(fillGeometry, new THREE.MeshBasicMaterial({ color: fillColor }));
      fill.position.x = -width / 2;
      fill.renderOrder = 11;
      fill.castShadow = false;
      fill.receiveShadow = false;

      barGroup.add(background, fill);
      enemy.group.add(barGroup);
      enemy.barGroup = barGroup;
      enemy.barFill = fill;
   }

   setNightFactor(factor) {
      this.nightFactor = Math.min(1, Math.max(0, factor));
      for (const enemy of this.enemies) this._applyOpacity(enemy);
   }

   _displayedOpacity(enemy) {
      const death = enemy.fading ? Math.max(1 - enemy.fadeElapsed / ENEMY.fadeOutDuration, 0) : 1;
      return death * this.nightFactor;
   }

   _applyOpacity(enemy) {
      const opacity = this._displayedOpacity(enemy);
      enemy.group.visible = opacity > 0.02;
      enemy.light.intensity = enemy.fading ? 0 : ENEMY.pointLight.intensity * opacity;

      for (const material of enemy.materials) {
         material.transparent = opacity < 0.99;
         material.opacity = opacity;
      }

      enemy.barGroup.traverse((child) => {
         if (!child.isMesh) return;
         child.material.transparent = opacity < 0.99;
         child.material.opacity = opacity;
      });
   }

   checkHit(point) {
      if (this.nightFactor < 0.5) return null;

      for (const enemy of this.enemies) {
         if (enemy.fading) continue;

         HIT_POINT.copy(enemy.group.position);
         HIT_POINT.y += enemy.hitRadius;
         if (point.distanceTo(HIT_POINT) <= enemy.hitRadius) return enemy;
      }
      return null;
   }

   resolvePlayerMovement(playerPosition, desiredMovement) {
      ENEMY_ALLOWED_MOVEMENT.set(0, 0, 0);

      if (desiredMovement.x !== 0 && !this._blocksPlayerAt(playerPosition, desiredMovement.x, 0)) {
         ENEMY_ALLOWED_MOVEMENT.x = desiredMovement.x;
      }

      if (
         desiredMovement.z !== 0 &&
         !this._blocksPlayerAt(playerPosition, ENEMY_ALLOWED_MOVEMENT.x, desiredMovement.z)
      ) {
         ENEMY_ALLOWED_MOVEMENT.z = desiredMovement.z;
      }

      return ENEMY_ALLOWED_MOVEMENT;
   }

   _blocksPlayerAt(playerPosition, offsetX, offsetZ) {
      const x = playerPosition.x + offsetX;
      const z = playerPosition.z + offsetZ;

      if (this.nightFactor < 0.5) return false;

      for (const enemy of this.enemies) {
         if (enemy.fading) continue;

         const dx = x - enemy.group.position.x;
         const dz = z - enemy.group.position.z;
         const minDistance = enemy.hitRadius + PLAYER.radius;
         if (dx * dx + dz * dz < minDistance * minDistance) return true;
      }
      return false;
   }

   _patrolPosition(enemy, time) {
      if (!enemy.patrol) return enemy.center;

      const angle = time * enemy.patrol.speed + enemy.phase;
      const offset = Math.sin(angle) * enemy.patrol.radius;
      return {
         x: enemy.center.x + (enemy.patrol.axis === 'x' ? offset : 0),
         z: enemy.center.z + (enemy.patrol.axis === 'z' ? offset : 0),
      };
   }

   _turnToward(enemy, targetAngle, delta) {
      const current = enemy.group.rotation.y;
      const diff = Math.atan2(Math.sin(targetAngle - current), Math.cos(targetAngle - current));
      const maxStep = ENEMY.turnRate * delta;
      enemy.group.rotation.y = current + Math.max(-maxStep, Math.min(maxStep, diff));
   }

   damage(enemy) {
      if (enemy.fading) return;

      enemy.hp -= 1;
      enemy.barFill.scale.x = Math.max(enemy.hp, 0) / enemy.maxHp;

      if (enemy.hp <= 0) {
         this.sounds?.play('enemyDeath');
         this._startDeath(enemy);
      } else {
         this.sounds?.play('enemyHit');
      }
   }

   _startDeath(enemy) {
      enemy.fading = true;
      this._applyOpacity(enemy);

      if (this.onEnemyDefeated) this.onEnemyDefeated(enemy.group.position.clone());
   }

   update(delta, camera) {
      this.elapsed += delta;

      for (let i = this.enemies.length - 1; i >= 0; i--) {
         const enemy = this.enemies[i];

         if (enemy.fading) {
            if (this._advanceFade(enemy, delta)) this.enemies.splice(i, 1);
            continue;
         }

         this._animateLiving(enemy, camera, delta);
      }
   }

   _advanceFade(enemy, delta) {
      enemy.fadeElapsed += delta;
      this._applyOpacity(enemy);

      if (enemy.fadeElapsed < ENEMY.fadeOutDuration) return false;
      this.scene.remove(enemy.group);
      return true;
   }

   _placeLight(enemy) {
      enemy.light.position.set(
         enemy.group.position.x,
         enemy.group.position.y + enemy.lightHeight,
         enemy.group.position.z,
      );
   }

   _animateLiving(enemy, camera, delta) {
      if (enemy.floats) {
         enemy.group.position.y = enemy.baseY + Math.sin(this.elapsed * ENEMY.float.speed + enemy.phase) * ENEMY.float.amplitude;
      }

      const dx = camera.position.x - enemy.group.position.x;
      const dz = camera.position.z - enemy.group.position.z;
      const distance = Math.hypot(dx, dz);
      const engaged = this.combatEnabled && this.nightFactor >= 0.5 && distance <= ENEMY.aggroRadius;

      if (engaged) {
         const faceYaw = Math.atan2(dx, dz) + enemy.facingOffset;
         this._turnToward(enemy, faceYaw, delta);
         const turned = Math.atan2(Math.sin(faceYaw - enemy.group.rotation.y), Math.cos(faceYaw - enemy.group.rotation.y));
         if (Math.abs(turned) < ENEMY.fireAngle && distance <= ENEMY.fireRange) this._tryShoot(enemy, camera);
      } else if (enemy.patrol) {
         const here = this._patrolPosition(enemy, this.elapsed);
         enemy.group.position.x = here.x;
         enemy.group.position.z = here.z;

         const ahead = this._patrolPosition(enemy, this.elapsed + HEADING_LOOKAHEAD);
         const dx = ahead.x - here.x;
         const dz = ahead.z - here.z;
         if (Math.abs(dx) > 1e-5 || Math.abs(dz) > 1e-5) {
            this._turnToward(enemy, Math.atan2(dx, dz) + enemy.facingOffset, delta);
         }
      }

      this._placeLight(enemy);

      BAR_PARENT_CORRECTION.copy(enemy.group.quaternion).invert();
      enemy.barGroup.quaternion.copy(camera.quaternion).premultiply(BAR_PARENT_CORRECTION);
   }

   _tryShoot(enemy, camera) {
      if (!this.projectileManager) return;
      if (this.elapsed < enemy.nextShot) return;
      enemy.nextShot = this.elapsed + ENEMY.fireCooldown;

      SHOT_ORIGIN.copy(enemy.group.position);
      SHOT_ORIGIN.y += Math.max(0.85, enemy.hitRadius * 0.9);

      AIM_POINT.copy(camera.position);
      AIM_POINT.y -= PLAYER.height * 0.45;

      SHOT_DIRECTION.subVectors(AIM_POINT, SHOT_ORIGIN);
      if (SHOT_DIRECTION.lengthSq() < 1e-6) return;
      SHOT_DIRECTION.normalize();

      SHOT_ORIGIN.addScaledVector(SHOT_DIRECTION, 0.45);
      this.projectileManager.spawnEnemyProjectile(SHOT_ORIGIN, SHOT_DIRECTION, enemy.shot);
      this.sounds?.play('enemyShot');
   }
}
