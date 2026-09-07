import * as THREE from 'three';
import { PointerLockControls } from '../../../build/jsm/controls/PointerLockControls.js';
import { OrbitControls } from '../../../build/jsm/controls/OrbitControls.js';
import { CAMERA, PLAYER, KEY_BINDINGS } from '../config.js';

const FORWARD_DIRECTION = new THREE.Vector3();

/**
 * CameraManager centralizes every camera-related concern of the game:
 *  - the first-person camera, driven by PointerLockControls. Mouse look is
 *    handled internally by the control once the pointer is locked; WASD/
 *    arrow-key translation is applied every frame from update(), based on
 *    the movement flags read from InputManager;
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
    */
   constructor(domElement, initialPosition = CAMERA.initialPosition) {
      this.domElement = domElement;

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
         if (event.key.toUpperCase() === KEY_BINDINGS.toggleOrbitCamera) this.toggleOrbitMode();
      });
   }

   /** Returns the camera currently used for rendering (same instance in both modes). */
   getActiveCamera() {
      return this.camera;
   }

   /** True while the player is actively playing in first-person (pointer locked, not orbiting). */
   isFirstPersonActive() {
      return !this.isOrbitMode && this.firstPersonControls.isLocked;
   }

   /** Requests the browser's pointer lock, starting first-person control. */
   lock() {
      this.firstPersonControls.lock();
   }

   /**
    * Registers callbacks for pointer lock engage/release, so main.js can
    * show/hide the instructions overlay without knowing about
    * PointerLockControls directly.
    * @param {{onLock: Function, onUnlock: Function}} handlers
    */
   onLockChange({ onLock, onUnlock }) {
      this.firstPersonControls.addEventListener('lock', onLock);
      this.firstPersonControls.addEventListener('unlock', onUnlock);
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
   }

   /** Saves the current first-person transform and hands control over to OrbitControls. */
   _enterOrbitMode() {
      this.savedFirstPersonState.position.copy(this.camera.position);
      this.savedFirstPersonState.quaternion.copy(this.camera.quaternion);

      // Pointer lock and orbit dragging can't be active at the same time.
      if (this.firstPersonControls.isLocked) this.firstPersonControls.unlock();
      this.firstPersonControls.enabled = false;

      // Orbit around the point the player was looking at, not around the
      // camera's own position, otherwise there would be nothing to orbit.
      this.firstPersonControls.getDirection(FORWARD_DIRECTION);
      this.orbitControls.target
         .copy(this.camera.position)
         .addScaledVector(FORWARD_DIRECTION, CAMERA.orbitTargetDistance);

      this.orbitControls.enabled = true;
      this.orbitControls.update();
   }

   /** Hands control back to PointerLockControls, restoring the saved first-person transform. */
   _exitOrbitMode() {
      this.orbitControls.enabled = false;

      this.camera.position.copy(this.savedFirstPersonState.position);
      this.camera.quaternion.copy(this.savedFirstPersonState.quaternion);

      this.firstPersonControls.enabled = true;
      this.firstPersonControls.lock();
   }

   /**
    * Per-frame update hook, called once per render loop tick from main.js.
    * While in first-person mode, applies WASD/arrow-key movement read from
    * `inputManager` along the camera's look direction. While in orbit
    * mode, advances OrbitControls instead.
    * @param {number} delta seconds elapsed since the previous frame
    * @param {import('./inputManager.js').InputManager} inputManager
    */
   update(delta, inputManager) {
      if (this.isOrbitMode) {
         this.orbitControls.update();
         return;
      }

      if (!this.firstPersonControls.isLocked) return;

      const moveDistance = PLAYER.walkSpeed * delta;

      if (inputManager.isMovingForward()) this.firstPersonControls.moveForward(moveDistance);
      if (inputManager.isMovingBackward()) this.firstPersonControls.moveForward(-moveDistance);
      if (inputManager.isMovingRight()) this.firstPersonControls.moveRight(moveDistance);
      if (inputManager.isMovingLeft()) this.firstPersonControls.moveRight(-moveDistance);
   }
}
