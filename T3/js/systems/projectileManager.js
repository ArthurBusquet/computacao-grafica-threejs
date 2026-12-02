import * as THREE from 'three';
import { ENEMY, PLAYER, WEAPON } from '../config.js';
import { createDartMesh, disposeDartMesh, orientDartToDirection } from './dartFactory.js';

const CHEST_OFFSET = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

const ORB_GEOMETRY = new THREE.SphereGeometry(0.16, 14, 12);
const ORB_MATERIAL = new THREE.MeshPhongMaterial({
   color: 'rgb(176, 90, 230)',
   emissive: 'rgb(150, 60, 210)',
   emissiveIntensity: 0.95,
   shininess: 40,
});
const SPIT_GEOMETRY = new THREE.ConeGeometry(0.09, 0.28, 10);
const SPIT_MATERIAL = new THREE.MeshPhongMaterial({
   color: 'rgb(90, 210, 70)',
   emissive: 'rgb(40, 170, 50)',
   emissiveIntensity: 0.9,
   shininess: 20,
});

/**
 * ProjectileManager owns the pool of active flying bolts: spawning them,
 * advancing them every frame, and removing them once they either hit an
 * enemy, collide with the world (delegated to CollisionSystem), or exceed
 * WEAPON.maxTravelDistance without hitting anything.
 *
 * Enemy hits are checked first and take priority over wall/floor hits -
 * both are delegated to the systems that actually own that logic
 * (EnemyManager / CollisionSystem), this manager only asks them, every
 * frame, whether a given projectile should be considered "hit" and removed.
 */
export class ProjectileManager {
   /**
    * @param {THREE.Scene} scene
    * @param {import('./collisionSystem.js').CollisionSystem} collisionSystem used to detect wall/floor hits
    * @param {import('./enemyManager.js').EnemyManager} [enemyManager] used to detect/apply enemy hits
    */
   constructor(scene, collisionSystem, enemyManager) {
      this.scene = scene;
      this.collisionSystem = collisionSystem;
      this.enemyManager = enemyManager;
      /** Called with no args when an enemy projectile reaches the player. */
      this.onPlayerHit = null;
      /** @type {Array<{mesh: THREE.Object3D, direction: THREE.Vector3, travelDistance: number, speed: number, maxDistance: number, kind: string}>} */
      this.activeProjectiles = [];
   }

   /**
    * Spawns a new bolt at `origin` traveling towards `direction`, coming
    * out of the crossbow's muzzle.
    * @param {THREE.Vector3} origin muzzle position, in world space
    * @param {THREE.Vector3} direction normalized direction vector
    */
   spawnProjectile(origin, direction) {
      const mesh = createDartMesh();
      mesh.position.copy(origin);
      orientDartToDirection(mesh, direction);
      this.scene.add(mesh);

      this.activeProjectiles.push({
         mesh,
         direction: direction.clone(),
         travelDistance: 0,
         speed: WEAPON.projectileSpeed,
         maxDistance: WEAPON.maxTravelDistance,
         kind: 'player',
      });
   }

   /**
    * Enemy shot. Much slower than the player's bolt. `kind` is 'orb' (ghost)
    * or 'spit' (crawler); both materials are emissive.
    * @param {THREE.Vector3} origin
    * @param {THREE.Vector3} direction normalized
    * @param {'orb'|'spit'} kind
    */
   spawnEnemyProjectile(origin, direction, kind) {
      const mesh = kind === 'spit' ? new THREE.Mesh(SPIT_GEOMETRY, SPIT_MATERIAL) : new THREE.Mesh(ORB_GEOMETRY, ORB_MATERIAL);
      mesh.position.copy(origin);
      if (kind === 'spit') mesh.quaternion.setFromUnitVectors(UP, direction.clone().normalize());
      this.scene.add(mesh);

      this.activeProjectiles.push({
         mesh,
         direction: direction.clone(),
         travelDistance: 0,
         speed: ENEMY.projectileSpeed,
         maxDistance: ENEMY.projectileRange,
         kind: 'enemy',
      });
   }

   /**
    * Advances every active projectile and removes the ones that hit an
    * enemy, collided with the world, or traveled past
    * WEAPON.maxTravelDistance.
    * @param {number} delta seconds elapsed since the previous frame
    * @param {THREE.Camera} camera the player's eyes, for enemy shots
    */
   update(delta, camera) {
      // Iterate backwards so removing an entry doesn't skip the next one.
      for (let i = this.activeProjectiles.length - 1; i >= 0; i--) {
         const projectile = this.activeProjectiles[i];
         const step = projectile.speed * delta;

         projectile.mesh.position.addScaledVector(projectile.direction, step);
         projectile.travelDistance += step;

         if (projectile.kind === 'enemy') {
            if (camera && this._hitsPlayer(projectile, camera)) {
               if (this.onPlayerHit) this.onPlayerHit();
               this.removeProjectile(projectile);
               continue;
            }
         } else {
            const hitEnemy = this.enemyManager ? this.enemyManager.checkHit(projectile.mesh.position) : null;
            if (hitEnemy) {
               this.enemyManager.damage(hitEnemy);
               this.removeProjectile(projectile);
               continue;
            }
         }

         // Enemy shots spawn against the body that fired them. Ignore the world
         // for the first half meter so a parapet doesn't eat the projectile.
         const leftTheMuzzle = projectile.kind !== 'enemy' || projectile.travelDistance > 0.6;
         const hitSomething = leftTheMuzzle && this.collisionSystem.checkProjectileCollision(projectile.mesh);
         const exceededRange = projectile.travelDistance >= projectile.maxDistance;

         if (hitSomething || exceededRange) {
            this.removeProjectile(projectile);
         }
      }
   }

   /** @param {{mesh: THREE.Object3D}} projectile @param {THREE.Camera} camera */
   _hitsPlayer(projectile, camera) {
      CHEST_OFFSET.set(camera.position.x, camera.position.y - PLAYER.height * 0.45, camera.position.z);
      const radius = PLAYER.radius + ENEMY.projectileRadius;
      return projectile.mesh.position.distanceToSquared(CHEST_OFFSET) <= radius * radius;
   }

   /**
    * Disposes of a projectile's resources and removes it from the scene
    * and from this.activeProjectiles.
    * @param {{mesh: THREE.Object3D}} projectile
    */
   removeProjectile(projectile) {
      this.scene.remove(projectile.mesh);
      if (projectile.kind !== 'enemy') disposeDartMesh(projectile.mesh);

      const index = this.activeProjectiles.indexOf(projectile);
      if (index !== -1) this.activeProjectiles.splice(index, 1);
   }
}
