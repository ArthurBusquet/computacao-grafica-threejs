import * as THREE from 'three';
import { onWindowResize } from '../../libs/util/util.js';
import { createScene } from './core/sceneSetup.js';
import { CameraManager } from './systems/cameraManager.js';
import { InputManager } from './systems/inputManager.js';
import { WeaponSystem } from './systems/weaponSystem.js';
import { ProjectileManager } from './systems/projectileManager.js';
import { CollisionSystem } from './systems/collisionSystem.js';
import { DoorSystem } from './systems/doorSystem.js';
import { EnemyManager } from './systems/enemyManager.js';
import { KeyManager } from './systems/keyManager.js';
import { PortalSystem } from './systems/portalSystem.js';
import { DayNightSystem } from './systems/dayNightSystem.js';
import { SkyDome } from './shaders/skyDome.js';
import { WaterSurface } from './shaders/waterSurface.js';
import { TorchSystem } from './shaders/torchSystem.js';
import { buildTorchPlacements } from './shaders/torchPlacements.js';
import { buildCastle } from './world/castle.js';
import { buildEnvironment, rescuePlayerFromMoat } from './world/environment.js';
import { PlayerHealth } from './systems/playerHealth.js';
import { AudioSystem } from './systems/audioSystem.js';
import { CAMERA, MOUSE_BUTTONS, KEY_BINDINGS, PLAYER_HEALTH } from './config.js';

/**
 * Entry point of the FPAA prototype. Its only responsibility is to create
 * the scene and every game system, wire them together and drive the
 * render loop - the systems themselves (imported above) own all the actual
 * gameplay logic, which will be filled in over the next development steps.
 */

// ---------------------------------------------------------------------------
// Title screen. These handlers are installed before any system is built,
// because TextureLoader, OBJLoader and MTLLoader all report to
// DefaultLoadingManager, and the first load() must already be counted.
// ---------------------------------------------------------------------------
const titleScreen = document.getElementById('title-screen');
const loadFill = document.getElementById('load-fill');
const loadStatus = document.getElementById('load-status');
const loadError = document.getElementById('load-error');
const startBtn = document.getElementById('start-btn');
const helpBtn = document.getElementById('help-btn');
const helpPanel = document.getElementById('help-panel');

let started = false;

function assetName(url) {
   const clean = decodeURIComponent(String(url).split('?')[0]);
   const parts = clean.split('/');
   return parts[parts.length - 1] || clean;
}

function showProgress(url, loaded, total) {
   const fraction = total > 0 ? loaded / total : 0;
   loadFill.style.width = `${Math.round(fraction * 100)}%`;
   const name = url ? assetName(url) : '';
   loadStatus.textContent = total > 0 ? `${loaded}/${total} — ${name}` : 'Carregando';
}

THREE.DefaultLoadingManager.onProgress = (url, loaded, total) => showProgress(url, loaded, total);
THREE.DefaultLoadingManager.onError = (url) => {
   loadError.hidden = false;
   loadError.textContent = `Falha ao carregar ${assetName(url)}`;
};
THREE.DefaultLoadingManager.onLoad = () => {
   loadFill.style.width = '100%';
   loadStatus.textContent = 'Pronto';
   startBtn.disabled = false;
   startBtn.textContent = 'Iniciar';
};

helpBtn.addEventListener('click', () => {
   const open = helpPanel.hidden;
   helpPanel.hidden = !open;
   helpBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
});

// ---------------------------------------------------------------------------
// Scene and systems bootstrap
// ---------------------------------------------------------------------------
const { scene, renderer, groundPlane } = createScene();

const collisionSystem = new CollisionSystem(scene);

const cameraManager = new CameraManager(renderer.domElement, CAMERA.initialPosition, collisionSystem);
scene.add(cameraManager.camera);

const inputManager = new InputManager();
const doorSystem = new DoorSystem();
const enemyManager = new EnemyManager(scene);
const dayNightSystem = new DayNightSystem(scene, enemyManager);
const keyManager = new KeyManager(scene, collisionSystem);
const projectileManager = new ProjectileManager(scene, collisionSystem, enemyManager);
const weaponSystem = new WeaponSystem(cameraManager.camera, projectileManager);
const playerHealth = new PlayerHealth();
enemyManager.projectileManager = projectileManager;
projectileManager.onPlayerHit = () => {
   playerHealth.damage(weaponSystem.isShieldRaised() ? PLAYER_HEALTH.shieldDamage : PLAYER_HEALTH.hitDamage);
};
const skyDome = new SkyDome(scene);

// A key only exists once the enemy that was carrying it is gone.
enemyManager.onEnemyDefeated = (position) => keyManager.spawnKeyAt(position);

// Enemies physically block the player, the same way walls do.
cameraManager.setEnemyManager(enemyManager);

const castle = buildCastle(scene, collisionSystem, doorSystem);
const environment = buildEnvironment(scene, groundPlane);
// Second on purpose: buildEnvironment sets up the flat recoloured plane
// that the water shader replaces, and WaterSurface hides it.
const waterSurface = new WaterSurface(scene, groundPlane);
const portalSystem = new PortalSystem(castle);
// After the portal, because four of the seventeen torches are placed from
// the pedestals' actual world positions rather than from hard-coded
// coordinates - see shaders/torchPlacements.js.
const torchSystem = new TorchSystem(scene, buildTorchPlacements(portalSystem));

// The sky (its two domes, plus the sun and moon objects travelling over
// them) and the water both ride DayNightSystem's own phase curve, so
// nothing in the scene can drift out of step with the light. Fires
// immediately on subscribing, so the morning sky and a morning-coloured
// moat are already correct on frame one.
dayNightSystem.setPhaseListener((dusk, sunPosition) => {
   skyDome.setPhase(dusk);
   waterSurface.setPhase(dusk, sunPosition);
});

collisionSystem.registerFloor(groundPlane);
collisionSystem.registerGroup(castle);
collisionSystem.registerGroup(environment);

weaponSystem.createWeaponMesh();

const audioSystem = new AudioSystem(cameraManager.camera);
const musicLevel = document.getElementById('music-level');
const refreshMusicLevel = () => {
   musicLevel.textContent = `${Math.round(audioSystem.musicVolume * 100)}%`;
};
document.getElementById('music-down').addEventListener('click', () => {
   audioSystem.changeMusicVolume(-1);
   refreshMusicLevel();
});
document.getElementById('music-up').addEventListener('click', () => {
   audioSystem.changeMusicVolume(1);
   refreshMusicLevel();
});
refreshMusicLevel();
weaponSystem.sounds = audioSystem;
playerHealth.sounds = audioSystem;
keyManager.sounds = audioSystem;
enemyManager.sounds = audioSystem;
doorSystem.sounds = audioSystem;
portalSystem.sounds = audioSystem;

startBtn.addEventListener('click', () => {
   if (startBtn.disabled || started) return;
   started = true;
   audioSystem.unlock();
   document.body.classList.remove('menu');
   titleScreen.classList.add('fade-out');
   titleScreen.addEventListener('transitionend', (event) => {
      if (event.target === titleScreen) titleScreen.remove();
   });
   cameraManager.lock();
});

// ---------------------------------------------------------------------------
// Pointer lock UX: any key, or a click on the game itself, requests the
// pointer lock and starts/resumes first-person play. Guarded on not being
// locked already so it doesn't keep re-requesting it every keystroke
// during normal gameplay; lock() itself already guards against orbit mode.
// Neither fires while the title screen is still up.
// ---------------------------------------------------------------------------
window.addEventListener('keydown', () => {
   if (!started || playerHealth.hasEnded) return;
   if (!cameraManager.isLocked) cameraManager.lock();
});

// The weapon (crosshair is hidden purely via CSS, see css/T1.css) only
// makes sense while actually playing in first-person, not while inspecting
// the scene from the orbital camera.
cameraManager.onOrbitModeChange((isOrbitMode) => weaponSystem.setVisible(!isOrbitMode));

// ---------------------------------------------------------------------------
// Left click fires the crossbow. Holding the right button raises the
// shield; releasing it (anywhere, so a mouseup off the canvas still counts)
// brings the crossbow back. The first click only locks the pointer.
// ---------------------------------------------------------------------------
renderer.domElement.addEventListener('mousedown', (event) => {
   if (!started) return;

   if (!cameraManager.isLocked) {
      cameraManager.lock();
      return;
   }

   if (playerHealth.hasEnded || !cameraManager.isFirstPersonActive()) return;

   if (event.button === MOUSE_BUTTONS.right) {
      weaponSystem.setShieldHeld(true);
      return;
   }

   if (event.button === MOUSE_BUTTONS.left) weaponSystem.fire();
});

window.addEventListener('mouseup', (event) => {
   if (event.button === MOUSE_BUTTONS.right) weaponSystem.setShieldHeld(false);
});

// The right button is held for the shield, so the browser menu must stay down.
renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());

// ---------------------------------------------------------------------------
// Debug key shortcut: grants every key so the portal can be tested without
// finding/eliminating every enemy first; pressing it again restores
// whatever the player had actually collected. Handled the same way as the
// 'C' orbit toggle (a raw keyup listener) rather than through InputManager's
// per-frame polling, since this is a discrete toggle, not held movement.
// ---------------------------------------------------------------------------
window.addEventListener('keyup', (event) => {
   const key = event.key.toUpperCase();
   if (key === KEY_BINDINGS.toggleMusic) {
      audioSystem.toggleMusic();
      return;
   }
   if (event.key === KEY_BINDINGS.musicQuieter) {
      audioSystem.changeMusicVolume(-1);
      refreshMusicLevel();
      return;
   }
   if (event.key === KEY_BINDINGS.musicLouder || event.key === '=') {
      audioSystem.changeMusicVolume(1);
      refreshMusicLevel();
      return;
   }
   if (!started) return;
   if (key === KEY_BINDINGS.toggleDebugKeys) keyManager.toggleDebugKeys();
   if (key === KEY_BINDINGS.toggleDayNight) dayNightSystem.toggle();
   if (key === KEY_BINDINGS.toggleInvulnerability) playerHealth.toggleInvulnerability();
});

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
   rescuePlayerFromMoat(cameraManager);
   weaponSystem.update(delta);
   projectileManager.update(delta, cameraManager.camera);
   enemyManager.combatEnabled = !playerHealth.hasEnded;
   enemyManager.update(delta, cameraManager.camera);
   keyManager.update(delta, cameraManager.camera.position);
   portalSystem.update(delta, cameraManager.camera.position, keyManager);
   if (portalSystem.playerReachedOpenHatch(cameraManager.camera.position)) playerHealth.complete();
   dayNightSystem.update(delta);
   // Last, and after cameraManager: the dome re-centres on wherever the
   // active camera ended up this frame, and animates off its own
   // accumulator rather than touching the shared clock.
   // No delta: the domes are static now, only their position follows the
   // camera.
   skyDome.update(cameraManager.getActiveCamera());
   // Integrates the frame delta rather than adding a fixed step, so the
   // ripples run at the same speed whatever the frame rate.
   waterSurface.update(delta);
   // Deliberately NOT handed the shared clock above: Fire.update() in
   // libs/ calls clock.update() itself, which would shorten the delta every
   // other system reads. The camera position is what decides which torches
   // currently hold one of the pooled point lights.
   torchSystem.update(delta, cameraManager.camera.position);

   renderer.render(scene, cameraManager.getActiveCamera());
}
