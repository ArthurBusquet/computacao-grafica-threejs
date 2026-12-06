import * as THREE from 'three';
import { ENEMY, PLAYER } from '../config.js';
import { loadObjModel } from './modelLoader.js';

const HIT_POINT = new THREE.Vector3();
const BAR_PARENT_CORRECTION = new THREE.Quaternion();
const ENEMY_ALLOWED_MOVEMENT = new THREE.Vector3();
const AIM_POINT = new THREE.Vector3();
const SHOT_ORIGIN = new THREE.Vector3();
const SHOT_DIRECTION = new THREE.Vector3();

// How far ahead (in simulated seconds) the patrol position is sampled a
// second time, just to find the direction of travel to face the enemy
// towards - cheap and shape-agnostic, so a new patrol shape never needs
// its own velocity formula written out by hand.
const HEADING_LOOKAHEAD = 0.05;

/**
 * Owns every enemy in the scene: loading (or placeholdering) their models,
 * their point light and floating HP bar, their idle float/drag animation,
 * taking damage from the weapon, and fading them out on death.
 *
 * Deliberately separate from CollisionSystem: enemies must be hit-testable
 * by projectiles without blocking the player's own movement (a floating
 * ghost has no business acting like a wall), so they're never registered
 * as solids - this class does its own, much simpler, distance-based hit
 * test instead.
 */
export class EnemyManager {
   /** @param {THREE.Scene} scene */
   constructor(scene) {
      this.scene = scene;

      /**
       * @type {Array<{
       *   group: THREE.Group, type: string, floats: boolean, baseY: number,
       *   center: {x: number, z: number}, patrol: object|null, phase: number,
       *   hp: number, maxHp: number, hitRadius: number,
       *   fading: boolean, fadeElapsed: number, materials: THREE.Material[],
       *   light: THREE.PointLight, barGroup: THREE.Group, barFill: THREE.Mesh,
       * }>}
       */
      this.enemies = [];
      this.elapsed = 0;
      // 0 = day (hidden), 1 = night (fully shown). The assignment only
      // shows enemies during the night turn.
      this.nightFactor = 0;

      /** Set by main.js: called with the death position so a key can be dropped there. */
      this.onEnemyDefeated = null;
      /** Set by main.js once ProjectileManager exists. */
      this.projectileManager = null;
      /** False while the death or victory overlay is up. */
      this.combatEnabled = true;

      for (const spawn of ENEMY.spawns) this._spawn(spawn);
   }

   _spawn(spawn) {
      const type = ENEMY.types[spawn.type];

      const group = new THREE.Group();
      group.position.copy(spawn.position);
      this.scene.add(group);

      // Added straight to the scene, NOT to the enemy group, and never
      // removed from it. That looks odd until you see what the group does:
      // _applyOpacity hides the whole group during the day, the renderer
      // collects lights with scene.traverseVisible, and so a light parented
      // here would vanish and reappear with the group. That changes the
      // scene's point-light COUNT, which bumps lights.state.version, which
      // makes the renderer recompile and relink every lit material in the
      // castle - in one frame, right as the day/night lapse begins. It was
      // the single worst stall in the transition.
      //
      // Keeping the light permanently present stops this manager from moving
      // the count. Together with TorchSystem's pool of 8 and the four
      // pedestal lights that PortalSystem now also creates up front, the
      // scene holds a constant 16 point lights and nothing recompiles in
      // play. The price is four extra lights evaluated per fragment during
      // the day, at intensity 0 - the same trade TorchSystem makes with its
      // light pool, and for the same reason.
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
         // The light is no longer a child, so it has to be carried along by
         // hand. Pure-Y, and the group only ever rotates about Y, so the
         // offset survives the rotation untouched.
         lightHeight: type.scale * ENEMY.pointLight.heightFactor,
         shot: type.shot,
         nextShot: 0,
         barGroup: null,
         barFill: null,
      };

      this._buildHealthBar(enemy);
      this._placeLight(enemy);

      // The loader already paints every material in this type's color (the
      // crawling enemy green, the ghost purple) and hands back a clone with
      // its own materials, so fading this one out on death never touches
      // the other copy of the same model.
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

      // Ordinary depth testing (the default) so a wall or building between
      // the camera and the enemy correctly hides the bar, instead of it
      // drawing on top of everything regardless of what's in the way.
      const background = new THREE.Mesh(
         new THREE.PlaneGeometry(width, height),
         new THREE.MeshBasicMaterial({ color: backgroundColor }),
      );
      background.renderOrder = 10;
      background.castShadow = false;
      background.receiveShadow = false;

      // Geometry translated so its pivot sits at its own left edge, then the
      // mesh is placed at the bar's left edge - scaling fill.scale.x then
      // shrinks it from the right, keeping the left edge (and the reading
      // direction of "how much HP is left") fixed. renderOrder (plus the
      // tiny z offset above) keeps it drawing in front of the background
      // despite both being at nearly the same depth.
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

   /**
    * How present enemies are this frame. 0 hides them completely (day);
    * 1 is the night turn. Values in between fade the body, the HP bar and
    * the point light together, so they appear as the sky darkens.
    * @param {number} factor
    */
   setNightFactor(factor) {
      this.nightFactor = Math.min(1, Math.max(0, factor));
      for (const enemy of this.enemies) this._applyOpacity(enemy);
   }

   /** @param {object} enemy */
   _displayedOpacity(enemy) {
      const death = enemy.fading ? Math.max(1 - enemy.fadeElapsed / ENEMY.fadeOutDuration, 0) : 1;
      return death * this.nightFactor;
   }

   /** @param {object} enemy */
   _applyOpacity(enemy) {
      const opacity = this._displayedOpacity(enemy);
      enemy.group.visible = opacity > 0.02;
      // Snaps off the moment the enemy starts dying, which is what removing
      // the light from the group used to do. Driving the intensity instead
      // of touching the scene graph is what keeps the light count fixed.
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

   /**
    * Returns the first alive, non-fading enemy within hit range of a
    * world-space point (a flying projectile's current position), or null.
    * First rather than closest on purpose: enemies can't overlap (they
    * block each other's patrol space), so at most one is ever in range.
    */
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

   /**
    * Resolves the player's intended movement against every alive enemy,
    * the same per-axis sliding CollisionSystem already does against walls
    * (resolvePlayerMovement there): each enemy blocks like a simple
    * horizontal circle, radius = its own hitRadius plus the player's own
    * PLAYER.radius. Meant to run as a second pass on whatever movement the
    * walls already allowed, so the player can still slide along a wall
    * while also being blocked by an enemy standing in the way.
    * @param {THREE.Vector3} playerPosition
    * @param {THREE.Vector3} desiredMovement movement already allowed by CollisionSystem
    * @returns {THREE.Vector3} movement actually allowed
    */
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

   /** True if the player, offset by (offsetX, offsetZ), would overlap an alive enemy. */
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

   /**
    * Horizontal (x, z) position of an enemy's movement pattern at a given
    * time: a back-and-forth pace along one world axis, up to `radius` on
    * either side of the spawn point. An enemy with no `patrol` stays put.
    */
   _patrolPosition(enemy, time) {
      if (!enemy.patrol) return enemy.center;

      const angle = time * enemy.patrol.speed + enemy.phase;
      const offset = Math.sin(angle) * enemy.patrol.radius;
      return {
         x: enemy.center.x + (enemy.patrol.axis === 'x' ? offset : 0),
         z: enemy.center.z + (enemy.patrol.axis === 'z' ? offset : 0),
      };
   }

   /**
    * Rotates an enemy towards `targetAngle` at most ENEMY.turnRate
    * radians/second, instead of snapping straight to it - without this, a
    * 'line' patrol reversing direction mid-sweep flips its facing 180
    * degrees in a single frame, which reads as an instant spin rather than
    * an actual turn.
    */
   _turnToward(enemy, targetAngle, delta) {
      const current = enemy.group.rotation.y;
      const diff = Math.atan2(Math.sin(targetAngle - current), Math.cos(targetAngle - current));
      const maxStep = ENEMY.turnRate * delta;
      enemy.group.rotation.y = current + Math.max(-maxStep, Math.min(maxStep, diff));
   }

   /** Applies one hit of damage; starts the death fade once HP runs out. */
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
      // No scene-graph change here on purpose - _applyOpacity takes the
      // light to zero on the next frame. See the note in _spawn.
      this._applyOpacity(enemy);

      if (this.onEnemyDefeated) this.onEnemyDefeated(enemy.group.position.clone());
   }

   /** @param {number} delta @param {THREE.Camera} camera used to billboard every HP bar towards it */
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

   /** Advances a dying enemy's fade; returns true once it's fully gone and should be dropped. */
   _advanceFade(enemy, delta) {
      enemy.fadeElapsed += delta;
      this._applyOpacity(enemy);

      if (enemy.fadeElapsed < ENEMY.fadeOutDuration) return false;
      // Only the body leaves. Its point light stays in the scene at zero
      // intensity, deliberately: removing it would change the light count
      // and trigger the very recompile this arrangement exists to avoid.
      // Four dead lights cost four multiply-by-zero per fragment; a
      // scene-wide relink costs hundreds of milliseconds.
      this.scene.remove(enemy.group);
      return true;
   }

   /** Moves the (scene-level) point light to sit above its enemy. */
   _placeLight(enemy) {
      enemy.light.position.set(
         enemy.group.position.x,
         enemy.group.position.y + enemy.lightHeight,
         enemy.group.position.z,
      );
   }

   /** Float bob, patrol movement + facing, and HP bar billboarding for a still-alive enemy. */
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

         // Faces the direction it's currently moving in, found by sampling
         // the patrol path a moment ahead rather than deriving each shape's
         // velocity by hand. `facingOffset` corrects for whichever way the
         // imported model itself was authored facing (the base formula
         // assumes +Z).
         const ahead = this._patrolPosition(enemy, this.elapsed + HEADING_LOOKAHEAD);
         const dx = ahead.x - here.x;
         const dz = ahead.z - here.z;
         if (Math.abs(dx) > 1e-5 || Math.abs(dz) > 1e-5) {
            this._turnToward(enemy, Math.atan2(dx, dz) + enemy.facingOffset, delta);
         }
      }

      // barGroup's quaternion is local to enemy.group, which now rotates to
      // face the patrol direction - copying the camera's quaternion
      // straight in would make the bar inherit that rotation too and no
      // longer actually face the camera. Cancelling out the parent's own
      // rotation first keeps the bar's *world* orientation equal to the
      // camera's regardless of which way the enemy itself is turned.
      // The light lives on the scene now, so it has to be dragged along with
      // the body every frame instead of inheriting the group's transform.
      this._placeLight(enemy);

      BAR_PARENT_CORRECTION.copy(enemy.group.quaternion).invert();
      enemy.barGroup.quaternion.copy(camera.quaternion).premultiply(BAR_PARENT_CORRECTION);
   }

   /** Fires one contextual projectile toward the player's chest, on cooldown. */
   _tryShoot(enemy, camera) {
      if (!this.projectileManager) return;
      if (this.elapsed < enemy.nextShot) return;
      enemy.nextShot = this.elapsed + ENEMY.fireCooldown;

      // Muzzle sits on the body, not on the feet. Aiming from the feet at the
      // eyes makes a steep upward shot that flies over the chest when the
      // player is standing next to the enemy.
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
