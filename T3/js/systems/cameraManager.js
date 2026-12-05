import * as THREE from 'three';
import { PointerLockControls } from '../../../build/jsm/controls/PointerLockControls.js';
import { OrbitControls } from '../../../build/jsm/controls/OrbitControls.js';
import { CAMERA, PLAYER, KEY_BINDINGS } from '../config.js';

/**
 * CameraManager centralizes every camera-related concern of the game:
 *  - the first-person camera, driven by PointerLockControls. Mouse look is
 *    handled internally by the control once the pointer is locked; WASD/
 *    arrow-key translation is applied every frame from update(), based on
 *    the movement flags read from InputManager (sprinting while
 *    KEY_BINDINGS.sprint is held, jumping via jump() on KEY_BINDINGS.jump);
 *  - the orbital inspection camera, driven by OrbitControls and toggled
 *    on/off with the 'C' key, as required to freely inspect the modeled
 *    environment.
 *
 * Both controls share the same THREE.PerspectiveCamera instance, so
 * switching modes only means enabling one set of controls and disabling
 * the other. Toggling into orbit mode stores the player's exact
 * position/orientation, and toggling back restores it, so the player
 * always resumes first-person exactly where they left off.
 */
export class CameraManager {
   /**
    * @param {HTMLElement} domElement element PointerLockControls/OrbitControls should listen on (the renderer's canvas)
    * @param {THREE.Vector3} [initialPosition] starting position of the first-person camera
    * @param {import('./collisionSystem.js').CollisionSystem} [collisionSystem] resolves movement against the world; without it the player walks through everything
    */
   constructor(domElement, initialPosition = CAMERA.initialPosition, collisionSystem = null) {
      this.domElement = domElement;
      this.collisionSystem = collisionSystem;
      /** @type {import('./enemyManager.js').EnemyManager|null} set via setEnemyManager() once that system exists */
      this.enemyManager = null;

      this.previousPosition = new THREE.Vector3();
      this.desiredMovement = new THREE.Vector3();

      // Jump state: while isJumping is true, update() advances an active
      // gravity arc (CollisionSystem.resolveJump) instead of the passive
      // climb/fall snapping (CollisionSystem.resolveFalling) used the rest
      // of the time. See jump().
      this.isJumping = false;
      this.verticalVelocity = 0;
      
      this.camera = new THREE.PerspectiveCamera(
         CAMERA.fov,
         window.innerWidth / window.innerHeight,
         CAMERA.near,
         CAMERA.far,
      );
      this.camera.position.copy(initialPosition);

      // First-person look/move control: mouse look is handled internally
      // once locked, WASD/arrow translation is applied in update().
      this.firstPersonControls = new PointerLockControls(this.camera, domElement);

      // Free inspection control, only enabled while orbit mode is active.
      this.orbitControls = new OrbitControls(this.camera, domElement);
      this.orbitControls.enabled = false;
      this.orbitControls.enableDamping = false;
      this.orbitControls.enablePan = true;
      this.orbitControls.minDistance = CAMERA.orbitMinDistance;
      this.orbitControls.maxDistance = CAMERA.orbitMaxDistance;
      this.orbitControls.maxPolarAngle = Math.PI / 2;
      this.orbitControls.target.copy(CAMERA.orbitTarget);

      // OrbitControls.update() runs in its constructor and would otherwise
      // leave the FPS camera looking at the orbit target.
      this.camera.position.copy(initialPosition);
      this.camera.quaternion.identity();
      this.camera.up.set(0, 1, 0);

      // Snapshot of the first-person transform, used to restore the
      // player's exact position/orientation when leaving orbit mode.
      this.savedFirstPersonState = {
         position: new THREE.Vector3(),
         quaternion: new THREE.Quaternion(),
      };

      this.isOrbitMode = false;

      // The 'c' key is handled here (instead of through InputManager's
      // per-frame polling) so the pointer-lock request triggered when
      // returning to first-person happens synchronously inside the actual
      // key event, which browsers require for the Pointer Lock API.
      window.addEventListener('keyup', (event) => {
         if (document.body.classList.contains('menu')) return;
         if (event.key.toUpperCase() === KEY_BINDINGS.toggleOrbitCamera) this.toggleOrbitMode();
      });
   }

   /** Returns the camera currently used for rendering (same instance in both modes). */
   getActiveCamera() {
      return this.camera;
   }

   /**
    * Wires in the enemy system so the player also collides with enemies,
    * not just walls. Optional and settable after construction, since
    * EnemyManager is created after CameraManager in main.js.
    * @param {import('./enemyManager.js').EnemyManager} enemyManager
    */
   setEnemyManager(enemyManager) {
      this.enemyManager = enemyManager;
   }

   /** True while the pointer is currently locked (first-person controls active). */
   get isLocked() {
      return this.firstPersonControls.isLocked;
   }

   /** True while the player is actively playing in first-person (pointer locked, not orbiting). */
   isFirstPersonActive() {
      return !this.isOrbitMode && this.firstPersonControls.isLocked;
   }

   /** Requests the browser's pointer lock, starting first-person control. */
   lock() {
      if (this.isOrbitMode) return;
      this.firstPersonControls.lock();
   }

   /**
    * Starts a jump if the player is currently standing on solid ground -
    * refuses while already airborne (mid-jump, or mid-fall off a ledge) so
    * one press can't chain into a double jump, and silently does nothing
    * without a CollisionSystem to ask. The actual arc (gravity, landing) is
    * then advanced frame by frame from update() via
    * CollisionSystem.resolveJump().
    */
   jump() {
      if (!this.isFirstPersonActive() || this.isJumping || !this.collisionSystem) return;
      if (!this.collisionSystem.isGrounded(this.camera.position)) return;

      this.verticalVelocity = PLAYER.jumpSpeed;
      this.isJumping = true;
   }

   /**
    * Registers a callback invoked right after orbit mode is toggled, so
    * other systems (e.g. hiding the first-person weapon/crosshair while
    * inspecting the scene) can react without CameraManager needing to know
    * about them.
    * @param {(isOrbitMode: boolean) => void} callback
    */
   onOrbitModeChange(callback) {
      this._orbitModeChangeCallback = callback;
   }

   /**
    * Toggles between first-person and orbital camera modes, preserving the
    * player's first-person position/orientation across the switch.
    */
   toggleOrbitMode() {
      this.isOrbitMode = !this.isOrbitMode;

      if (this.isOrbitMode) {
         this._enterOrbitMode();
      } else {
         this._exitOrbitMode();
      }

      if (this._orbitModeChangeCallback) this._orbitModeChangeCallback(this.isOrbitMode);
   }

   /** Saves the current first-person transform and hands control over to OrbitControls. */
   _enterOrbitMode() {
      this.savedFirstPersonState.position.copy(this.camera.position);
      this.savedFirstPersonState.quaternion.copy(this.camera.quaternion);

      // Pointer lock and orbit dragging can't be active at the same time.
      if (this.firstPersonControls.isLocked) this.firstPersonControls.unlock();
      this.firstPersonControls.enabled = false;

      // Jump to a wide overview vantage point so the whole modeled castle
      // is visible while inspecting it, instead of orbiting tightly around
      // wherever the player happened to be standing/looking.
      this.camera.position.copy(CAMERA.orbitPosition);
      this.orbitControls.target.copy(CAMERA.orbitTarget);

      // Orbiting is driven by dragging the visible mouse cursor, unlike
      // first-person mode where it stays hidden (see css/T2.css).
      document.body.classList.add('orbit-mode');

      this.orbitControls.enabled = true;
      this.orbitControls.update();
   }

   /** Hands control back to PointerLockControls, restoring the saved first-person transform. */
   _exitOrbitMode() {
      this.orbitControls.enabled = false;
      document.body.classList.remove('orbit-mode');

      this.camera.position.copy(this.savedFirstPersonState.position);
      this.camera.quaternion.copy(this.savedFirstPersonState.quaternion);
      this.camera.updateMatrixWorld();

      this.firstPersonControls.enabled = true;
      this.firstPersonControls.lock();
   }

   /**
    * Per-frame update hook, called once per render loop tick from main.js.
    * While in first-person mode, applies WASD/arrow-key movement read from
    * `inputManager` along the camera's look direction (sprinting while
    * KEY_BINDINGS.sprint is held, jumping on KEY_BINDINGS.jump). While in
    * orbit mode, advances OrbitControls instead.
    * @param {number} delta seconds elapsed since the previous frame
    * @param {import('./inputManager.js').InputManager} inputManager
    */
   update(delta, inputManager) {
      if (this.isOrbitMode) {
         this.orbitControls.update();
         return;
      }

      if (!this.firstPersonControls.isLocked) return;

      if (inputManager.isJumpRequested()) this.jump();

      const speed = PLAYER.walkSpeed * (inputManager.isSprinting() ? PLAYER.sprintMultiplier : 1);
      const moveDistance = speed * delta;

      this.previousPosition.copy(this.camera.position);

      if (inputManager.isMovingForward()) this.firstPersonControls.moveForward(moveDistance);
      if (inputManager.isMovingBackward()) this.firstPersonControls.moveForward(-moveDistance);
      if (inputManager.isMovingRight()) this.firstPersonControls.moveRight(moveDistance);
      if (inputManager.isMovingLeft()) this.firstPersonControls.moveRight(-moveDistance);

      if (this.collisionSystem) {
         this.desiredMovement.subVectors(this.camera.position, this.previousPosition);
         this.camera.position.copy(this.previousPosition);

         let allowedMovement = this.collisionSystem.resolvePlayerMovement(this.camera, this.desiredMovement);
         // Second pass, same per-axis sliding, against enemies - so the
         // player can still slide along whatever a wall already allowed
         // while also being blocked by an enemy standing in the way.
         if (this.enemyManager) {
            allowedMovement = this.enemyManager.resolvePlayerMovement(this.camera.position, allowedMovement);
         }
         this.camera.position.add(allowedMovement);

         if (this.isJumping) {
            const result = this.collisionSystem.resolveJump(this.camera, this.verticalVelocity, delta);
            this.verticalVelocity = result.verticalVelocity;
            this.isJumping = !result.landed;
         } else {
            this.collisionSystem.resolveFalling(this.camera, delta);
         }
      }
   }
}
