import * as THREE from 'three';
import { PointerLockControls } from '../../../build/jsm/controls/PointerLockControls.js';
import { OrbitControls } from '../../../build/jsm/controls/OrbitControls.js';
import { CAMERA, PLAYER, KEY_BINDINGS } from '../config.js';

export class CameraManager {
   constructor(domElement, initialPosition = CAMERA.initialPosition, collisionSystem = null) {
      this.domElement = domElement;
      this.collisionSystem = collisionSystem;
      this.enemyManager = null;

      this.previousPosition = new THREE.Vector3();
      this.desiredMovement = new THREE.Vector3();

      this.isJumping = false;
      this.verticalVelocity = 0;
      
      this.camera = new THREE.PerspectiveCamera(
         CAMERA.fov,
         window.innerWidth / window.innerHeight,
         CAMERA.near,
         CAMERA.far,
      );
      this.camera.position.copy(initialPosition);

      this.firstPersonControls = new PointerLockControls(this.camera, domElement);

      this.orbitControls = new OrbitControls(this.camera, domElement);
      this.orbitControls.enabled = false;
      this.orbitControls.enableDamping = false;
      this.orbitControls.enablePan = true;
      this.orbitControls.minDistance = CAMERA.orbitMinDistance;
      this.orbitControls.maxDistance = CAMERA.orbitMaxDistance;
      this.orbitControls.maxPolarAngle = Math.PI / 2;
      this.orbitControls.target.copy(CAMERA.orbitTarget);

      this.camera.position.copy(initialPosition);
      this.camera.quaternion.identity();
      this.camera.up.set(0, 1, 0);

      this.savedFirstPersonState = {
         position: new THREE.Vector3(),
         quaternion: new THREE.Quaternion(),
      };

      this.isOrbitMode = false;

      window.addEventListener('keyup', (event) => {
         if (document.body.classList.contains('menu')) return;
         if (event.key.toUpperCase() === KEY_BINDINGS.toggleOrbitCamera) this.toggleOrbitMode();
      });
   }

   getActiveCamera() {
      return this.camera;
   }

   setEnemyManager(enemyManager) {
      this.enemyManager = enemyManager;
   }

   get isLocked() {
      return this.firstPersonControls.isLocked;
   }

   isFirstPersonActive() {
      return !this.isOrbitMode && this.firstPersonControls.isLocked;
   }

   lock() {
      if (this.isOrbitMode) return;
      this.firstPersonControls.lock();
   }

   jump() {
      if (!this.isFirstPersonActive() || this.isJumping || !this.collisionSystem) return;
      if (!this.collisionSystem.isGrounded(this.camera.position)) return;

      this.verticalVelocity = PLAYER.jumpSpeed;
      this.isJumping = true;
   }

   onOrbitModeChange(callback) {
      this._orbitModeChangeCallback = callback;
   }

   toggleOrbitMode() {
      this.isOrbitMode = !this.isOrbitMode;

      if (this.isOrbitMode) {
         this._enterOrbitMode();
      } else {
         this._exitOrbitMode();
      }

      if (this._orbitModeChangeCallback) this._orbitModeChangeCallback(this.isOrbitMode);
   }

   _enterOrbitMode() {
      this.savedFirstPersonState.position.copy(this.camera.position);
      this.savedFirstPersonState.quaternion.copy(this.camera.quaternion);

      if (this.firstPersonControls.isLocked) this.firstPersonControls.unlock();
      this.firstPersonControls.enabled = false;

      this.camera.position.copy(CAMERA.orbitPosition);
      this.orbitControls.target.copy(CAMERA.orbitTarget);

      document.body.classList.add('orbit-mode');

      this.orbitControls.enabled = true;
      this.orbitControls.update();
   }

   _exitOrbitMode() {
      this.orbitControls.enabled = false;
      document.body.classList.remove('orbit-mode');

      this.camera.position.copy(this.savedFirstPersonState.position);
      this.camera.quaternion.copy(this.savedFirstPersonState.quaternion);
      this.camera.updateMatrixWorld();

      this.firstPersonControls.enabled = true;
      this.firstPersonControls.lock();
   }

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
