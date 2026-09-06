/**
 * ProjectileManager owns the pool of active "shot" spheres: spawning them,
 * advancing them every frame, and removing them once they either collide
 * with the world (delegated to CollisionSystem) or exceed
 * WEAPON.maxTravelDistance without hitting anything.
 *
 * All behaviour is intentionally stubbed out in this structuring pass; see
 * the "Sistema de disparos" section of the assignment.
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
    * `direction`.
    * TODO (Etapa: Sistema de disparos)
    * @param {THREE.Vector3} origin
    * @param {THREE.Vector3} direction normalized direction vector
    */
   spawnProjectile(origin, direction) {
      // TODO: create a THREE.SphereGeometry mesh at `origin`, store its
      // direction/travelDistance, push it into this.activeProjectiles and
      // add it to this.scene.
   }

   /**
    * Advances every active projectile and removes the ones that collided
    * with the world or traveled past WEAPON.maxTravelDistance.
    * TODO (Etapa: Sistema de disparos / Sistema de colisao)
    * @param {number} delta seconds elapsed since the previous frame
    */
   update(delta) {
      // TODO: for each entry in this.activeProjectiles, move it forward by
      // WEAPON.projectileSpeed * delta, ask this.collisionSystem whether it
      // hit something, and call removeProjectile() when it did or when it
      // exceeded WEAPON.maxTravelDistance.
   }

   /**
    * Disposes of a projectile's resources and removes it from the scene
    * and from this.activeProjectiles.
    * TODO (Etapa: Sistema de disparos)
    * @param {{mesh: THREE.Mesh}} projectile
    */
   removeProjectile(projectile) {
      // TODO: this.scene.remove(projectile.mesh), dispose geometry/material
      // and splice it out of this.activeProjectiles.
   }
}
