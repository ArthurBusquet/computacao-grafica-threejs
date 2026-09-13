import * as THREE from 'three';
import { onWindowResize } from '../../libs/util/util.js';
import { createScene } from './core/sceneSetup.js';
import { CameraManager } from './systems/cameraManager.js';
import { InputManager } from './systems/inputManager.js';
import { WeaponSystem } from './systems/weaponSystem.js';
import { ProjectileManager } from './systems/projectileManager.js';
import { CollisionSystem } from './systems/collisionSystem.js';
import { DoorSystem } from './systems/doorSystem.js';
import { buildCastle } from './world/castle.js';
import { CAMERA, MOUSE_BUTTONS } from './config.js';

/**
 * Entry point of the FPAA prototype. Its only responsibility is to create
 * the scene and every game system, wire them together and drive the
 * render loop - the systems themselves (imported above) own all the actual
 * gameplay logic, which will be filled in over the next development steps.
 */

// ---------------------------------------------------------------------------
// Scene and systems bootstrap
// ---------------------------------------------------------------------------
const { scene, renderer, groundPlane } = createScene();

const collisionSystem = new CollisionSystem(scene);

const cameraManager = new CameraManager(renderer.domElement, CAMERA.initialPosition, collisionSystem);
scene.add(cameraManager.camera);

const inputManager = new InputManager();
const projectileManager = new ProjectileManager(scene, collisionSystem);
const weaponSystem = new WeaponSystem(cameraManager.camera, projectileManager);
const doorSystem = new DoorSystem();

const castle = buildCastle(scene, collisionSystem, doorSystem);

collisionSystem.registerFloor(groundPlane);
collisionSystem.registerGroup(castle);

weaponSystem.createGunMesh();

// ---------------------------------------------------------------------------
// Pointer lock UX: click the instructions overlay to enter first-person
// mode, matching the #blocker/#instructions pattern used in
// examples/exampleFirstPerson.js.
// ---------------------------------------------------------------------------
const blocker = document.getElementById('blocker');
const instructions = document.getElementById('instructions');

instructions.addEventListener('click', () => cameraManager.lock());

// Any key also starts/resumes first-person play, not just clicking the
// overlay. Guarded on the overlay actually being shown so it doesn't keep
// re-requesting pointer lock on every keystroke during normal gameplay.
window.addEventListener('keydown', () => {
   if (blocker.style.display !== 'none') cameraManager.lock();
});

cameraManager.onLockChange({
   onLock: () => {
      instructions.style.display = 'none';
      blocker.style.display = 'none';
   },
   onUnlock: () => {
      // Leaving pointer lock also happens when the player toggles into
      // orbit mode (see CameraManager); the overlay should only reappear
      // when the player actually left first-person play (e.g. pressed Esc).
      if (cameraManager.isOrbitMode) return;
      blocker.style.display = 'block';
      instructions.style.display = '';
   },
});

// The gun (crosshair is hidden purely via CSS, see css/T1.css) only makes
// sense while actually playing in first-person, not while inspecting the
// scene from the orbital camera.
cameraManager.onOrbitModeChange((isOrbitMode) => weaponSystem.setVisible(!isOrbitMode));

// ---------------------------------------------------------------------------
// Shooting input: every left/right mouse click fires one shot, but only
// while actively playing in first-person (not while orbiting the scene or
// before the pointer is locked).
// ---------------------------------------------------------------------------
renderer.domElement.addEventListener('mousedown', (event) => {
   const isFireButton = event.button === MOUSE_BUTTONS.left || event.button === MOUSE_BUTTONS.right;
   if (isFireButton && cameraManager.isFirstPersonActive()) weaponSystem.fire();
});

// The right mouse button also fires, so its default context menu must not
// pop up while playing.
renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());

// Listen window size changes
window.addEventListener('resize', () => onWindowResize(cameraManager.getActiveCamera(), renderer));

// ---------------------------------------------------------------------------
// Render loop
// ---------------------------------------------------------------------------
const clock = new THREE.Timer();

render();
function render() {
   requestAnimationFrame(render);

   clock.update();
   const delta = clock.getDelta();

   inputManager.update();

   doorSystem.update(cameraManager.camera.position, delta);
   collisionSystem.update();

   cameraManager.update(delta, inputManager);
   projectileManager.update(delta);

   renderer.render(scene, cameraManager.getActiveCamera());
}
