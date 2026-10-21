import * as THREE from 'three';
import { setDefaultMaterial } from '../../../libs/util/util.js';
import { WEAPON } from '../config.js';

/**
 * ProjectileManager owns the pool of active "shot" spheres: spawning them,
 * advancing them every frame, and removing them once they either collide
 * with the world (delegated to CollisionSystem) or exceed
 * WEAPON.maxTravelDistance without hitting anything.
 *
 * Wall/floor collision detection itself belongs to CollisionSystem (a
 * separate development step); this manager only asks it, every frame,
 * whether a given projectile should be considered "hit" and removed.
 */
export class ProjectileManager {
   /**
    * @param {THREE.Scene} scene
    * @param {import('./collisionSystem.js').CollisionSystem} collisionSystem used to detect wall/floor hits
    */
   constructor(scene, collisionSystem) {
      this.scene = scene;
      this.collisionSystem = collisionSystem;
      /** @type {Array<{mesh: THREE.Mesh, direction: THREE.Vector3, travelDistance: number}>} */
      this.activeProjectiles = [];
   }

   /**
    * Spawns a new projectile sphere at `origin` traveling towards
    * `direction`, coming out of the weapon's cylinder as required by the
    * assignment.
    * @param {THREE.Vector3} origin muzzle position, in world space
    * @param {THREE.Vector3} direction normalized direction vector
    */
   spawnProjectile(origin, direction) {
      const geometry = new THREE.SphereGeometry(WEAPON.projectileRadius, 12, 12);
      const material = setDefaultMaterial(WEAPON.projectileColor);

      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.copy(origin);
      this.scene.add(mesh);

      this.activeProjectiles.push({
         mesh,
         direction: direction.clone(),
         travelDistance: 0,
      });
   }

   /**
    * Advances every active projectile and removes the ones that collided
    * with the world or traveled past WEAPON.maxTravelDistance.
    * @param {number} delta seconds elapsed since the previous frame
    */
   update(delta) {
      const step = WEAPON.projectileSpeed * delta;

      // Iterate backwards so removing an entry doesn't skip the next one.
      for (let i = this.activeProjectiles.length - 1; i >= 0; i--) {
         const projectile = this.activeProjectiles[i];

         projectile.mesh.position.addScaledVector(projectile.direction, step);
         projectile.travelDistance += step;

         const hitSomething = this.collisionSystem.checkProjectileCollision(projectile.mesh);
         const exceededRange = projectile.travelDistance >= WEAPON.maxTravelDistance;

         if (hitSomething || exceededRange) {
            this.removeProjectile(projectile);
         }
      }
   }

   /**
    * Disposes of a projectile's resources and removes it from the scene
    * and from this.activeProjectiles.
    * @param {{mesh: THREE.Mesh}} projectile
    */
   removeProjectile(projectile) {
      this.scene.remove(projectile.mesh);
      projectile.mesh.geometry.dispose();
      projectile.mesh.material.dispose();

      const index = this.activeProjectiles.indexOf(projectile);
      if (index !== -1) this.activeProjectiles.splice(index, 1);
   }
}
