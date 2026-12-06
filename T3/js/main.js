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

enemyManager.onEnemyDefeated = (position) => keyManager.spawnKeyAt(position);

cameraManager.setEnemyManager(enemyManager);

const castle = buildCastle(scene, collisionSystem, doorSystem);
const environment = buildEnvironment(scene, groundPlane);
const waterSurface = new WaterSurface(scene, groundPlane);
const portalSystem = new PortalSystem(castle);
const torchSystem = new TorchSystem(scene, buildTorchPlacements(portalSystem));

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

window.addEventListener('keydown', () => {
   if (!started || playerHealth.hasEnded) return;
   if (!cameraManager.isLocked) cameraManager.lock();
});

cameraManager.onOrbitModeChange((isOrbitMode) => weaponSystem.setVisible(!isOrbitMode));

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

renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());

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

window.addEventListener('resize', () => onWindowResize(cameraManager.getActiveCamera(), renderer));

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
   skyDome.update(cameraManager.getActiveCamera());
   waterSurface.update(delta);
   torchSystem.update(delta, cameraManager.camera.position);

   renderer.render(scene, cameraManager.getActiveCamera());
}
