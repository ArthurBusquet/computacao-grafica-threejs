/**
 * WeaponSystem owns the visual representation of the equipped weapon (a
 * cylinder standing in for a gun model, as requested for this first
 * prototype) and is the single entry point the rest of the game calls to
 * request a shot.
 *
 * Building the gun mesh and turning fire() into an actual projectile spawn
 * (positioned at the crosshair, aimed at the camera's look direction) is
 * left for the "Sistema de disparos" development step; only the class
 * shape and its collaborators are defined here.
 */
export class WeaponSystem {
   /**
    * @param {THREE.PerspectiveCamera} camera camera the gun is attached to and aims from
    * @param {import('./projectileManager.js').ProjectileManager} projectileManager receives spawned shots
    */
   constructor(camera, projectileManager) {
      this.camera = camera;
      this.projectileManager = projectileManager;
      /** @type {THREE.Mesh|null} */
      this.gunMesh = null;
      this.lastShotTime = -Infinity;
   }

   /**
    * Creates the placeholder cylinder "gun" and attaches it to the bottom
    * of the camera's view, so it moves together with the player's look
    * direction.
    * TODO (Etapa: Sistema de disparos)
    */
   createGunMesh() {
      // TODO: build a THREE.CylinderGeometry sized from WEAPON.gunLength/
      // gunRadius, position it at the bottom of the viewport and add it as
      // a child of this.camera.
   }

   /**
    * Attempts to fire a shot towards the direction the crosshair is
    * pointing at (i.e. the camera's forward vector).
    * TODO (Etapa: Sistema de disparos): respect WEAPON.fireCooldown and
    * delegate the actual sphere spawn to this.projectileManager.
    */
   fire() {
      // TODO: compute the muzzle origin (this.gunMesh's world position) and
      // the camera's forward direction, then call
      // this.projectileManager.spawnProjectile(origin, direction).
   }
}
