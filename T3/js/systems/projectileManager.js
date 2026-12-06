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

export class ProjectileManager {
   constructor(scene, collisionSystem, enemyManager) {
      this.scene = scene;
      this.collisionSystem = collisionSystem;
      this.enemyManager = enemyManager;
      this.onPlayerHit = null;
      this.activeProjectiles = [];
   }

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

   update(delta, camera) {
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

         const leftTheMuzzle = projectile.kind !== 'enemy' || projectile.travelDistance > 0.6;
         const hitSomething = leftTheMuzzle && this.collisionSystem.checkProjectileCollision(projectile.mesh);
         const exceededRange = projectile.travelDistance >= projectile.maxDistance;

         if (hitSomething || exceededRange) {
            this.removeProjectile(projectile);
         }
      }
   }

   _hitsPlayer(projectile, camera) {
      CHEST_OFFSET.set(camera.position.x, camera.position.y - PLAYER.height * 0.45, camera.position.z);
      const radius = PLAYER.radius + ENEMY.projectileRadius;
      return projectile.mesh.position.distanceToSquared(CHEST_OFFSET) <= radius * radius;
   }

   removeProjectile(projectile) {
      this.scene.remove(projectile.mesh);
      if (projectile.kind !== 'enemy') disposeDartMesh(projectile.mesh);

      const index = this.activeProjectiles.indexOf(projectile);
      if (index !== -1) this.activeProjectiles.splice(index, 1);
   }
}
