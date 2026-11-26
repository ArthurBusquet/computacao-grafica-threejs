import { WEAPON } from '../config.js';
import { createDartMesh, disposeDartMesh, orientDartToDirection } from './dartFactory.js';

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
      /** @type {Array<{mesh: THREE.Object3D, direction: THREE.Vector3, travelDistance: number}>} */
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
      });
   }

   /**
    * Advances every active projectile and removes the ones that hit an
    * enemy, collided with the world, or traveled past
    * WEAPON.maxTravelDistance.
    * @param {number} delta seconds elapsed since the previous frame
    */
   update(delta) {
      const step = WEAPON.projectileSpeed * delta;

      // Iterate backwards so removing an entry doesn't skip the next one.
      for (let i = this.activeProjectiles.length - 1; i >= 0; i--) {
         const projectile = this.activeProjectiles[i];

         projectile.mesh.position.addScaledVector(projectile.direction, step);
         projectile.travelDistance += step;

         const hitEnemy = this.enemyManager ? this.enemyManager.checkHit(projectile.mesh.position) : null;
         if (hitEnemy) {
            this.enemyManager.damage(hitEnemy);
            this.removeProjectile(projectile);
            continue;
         }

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
    * @param {{mesh: THREE.Object3D}} projectile
    */
   removeProjectile(projectile) {
      this.scene.remove(projectile.mesh);
      disposeDartMesh(projectile.mesh);

      const index = this.activeProjectiles.indexOf(projectile);
      if (index !== -1) this.activeProjectiles.splice(index, 1);
   }
}
