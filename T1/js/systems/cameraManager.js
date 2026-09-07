import * as THREE from 'three';
import { PointerLockControls } from '../../../build/jsm/controls/PointerLockControls.js';
import { OrbitControls } from '../../../build/jsm/controls/OrbitControls.js';
import { CAMERA } from '../config.js';

/**
 * CameraManager centralizes every camera-related concern of the game:
 *  - the first-person camera, driven by PointerLockControls (WASD + mouse
 *    look, wired up in the render loop by main.js);
 *  - the orbital inspection camera, driven by OrbitControls and toggled
 *    on/off with the 'C' key.
 *
 * Both controls share the same THREE.PerspectiveCamera instance, so
 * switching modes only means enabling one set of controls and disabling
 * the other, while preserving the first-person transform in between.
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

      // First-person look/move control. Movement (moveForward/moveRight)
      // will be driven from CameraManager.update() using InputManager.
      this.firstPersonControls = new PointerLockControls(this.camera, domElement);

      // Free inspection control, only enabled while orbit mode is active.
      this.orbitControls = new OrbitControls(this.camera, domElement);
      this.orbitControls.enabled = false;
      this.orbitControls.enableDamping = false;
      this.orbitControls.enablePan = true;
      this.orbitControls.minDistance = CAMERA.orbitMinDistance;
      this.orbitControls.maxDistance = CAMERA.orbitMaxDistance;
      this.orbitControls.maxPolarAngle = Math.PI / 2 - 0.05;
      this.orbitControls.target.copy(CAMERA.orbitTarget);

      // OrbitControls.update() runs in its constructor and would otherwise
      // leave the FPS camera looking at the orbit target.
      this.camera.position.copy(initialPosition);
      this.camera.quaternion.identity();
      this.camera.up.set(0, 1, 0);

      // Snapshot of the first-person transform, used to restore the player's
      // exact position/orientation when leaving orbit mode.
      this.savedFirstPersonState = {
         position: new THREE.Vector3(),
         quaternion: new THREE.Quaternion(),
      };

      this.isOrbitMode = false;
   }

   /** Returns the camera currently used for rendering (same instance in both modes). */
   getActiveCamera() {
      return this.camera;
   }

   /** Requests the browser's pointer lock, starting first-person control. */
   lock() {
      if (this.isOrbitMode) return;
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
    * Only one control is enabled at a time.
    */
   toggleOrbitMode() {
      if (this.isOrbitMode) {
         this._exitOrbitMode();
      } else {
         this._enterOrbitMode();
      }
   }

   _enterOrbitMode() {
      this.savedFirstPersonState.position.copy(this.camera.position);
      this.savedFirstPersonState.quaternion.copy(this.camera.quaternion);

      this.isOrbitMode = true;
      this.firstPersonControls.enabled = false;
      if (this.firstPersonControls.isLocked) {
         this.firstPersonControls.unlock();
      }

      this.camera.position.copy(CAMERA.orbitPosition);
      this.orbitControls.target.copy(CAMERA.orbitTarget);
      this.orbitControls.enabled = true;
      this.orbitControls.update();
   }

   _exitOrbitMode() {
      this.orbitControls.enabled = false;

      this.camera.position.copy(this.savedFirstPersonState.position);
      this.camera.quaternion.copy(this.savedFirstPersonState.quaternion);
      this.camera.updateMatrixWorld();

      this.isOrbitMode = false;
      this.firstPersonControls.enabled = true;
      this.firstPersonControls.lock();
   }

   /**
    * Per-frame update hook, called once per render loop tick from main.js.
    *
    * TODO (Etapa: Movimentacao / Controle de camera): while in first-person
    * mode, read movement intent from InputManager and apply it through
    * this.firstPersonControls.moveForward/moveRight.
    * @param {number} delta seconds elapsed since the previous frame
    */
   update(delta) {
      if (this.isOrbitMode) {
         this.orbitControls.update();
      }
   }
}
