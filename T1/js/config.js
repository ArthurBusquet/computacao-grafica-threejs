import * as THREE from 'three';

/**
 * Central configuration for the FPAA prototype.
 *
 * Every tunable number and key binding used across the game lives in this
 * single file. This way, tuning gameplay during the next development steps
 * (movement, camera, shooting, collision, castle modeling) only requires
 * editing values here, instead of hunting through each system's logic.
 */

/**
 * Keyboard bindings. Names must match the key names produced by
 * libs/util/KeyboardState.js (letters in uppercase, arrows as
 * "left"/"right"/"up"/"down").
 */
export const KEY_BINDINGS = {
   moveForward: ['W', 'up'],
   moveBackward: ['S', 'down'],
   moveLeft: ['A', 'left'],
   moveRight: ['D', 'right'],
   toggleOrbitCamera: 'C',
};

/**
 * DOM MouseEvent.button values. Left and right click are equivalent and
 * both trigger a shot, per the assignment.
 */
export const MOUSE_BUTTONS = {
   left: 0,
   right: 2,
};

/** First-person / orbital camera settings. */
export const CAMERA = {
   fov: 60,
   near: 0.1,
   far: 1000,
   initialPosition: new THREE.Vector3(0, 1.7, 12),
   // How far, in front of the player, the orbital camera's pivot is placed
   // when entering orbit mode (so orbiting rotates around the area the
   // player was looking at, instead of spinning around its own position).
   orbitTargetDistance: 10,
};

/** Player capsule/collision dimensions and base movement speed. */
export const PLAYER = {
   height: 1.7,
   radius: 0.35,
   walkSpeed: 6,
};

/** Weapon and projectile tuning for the shooting system. */
export const WEAPON = {
   fireCooldown: 0.3,
   projectileSpeed: 40,
   projectileRadius: 0.1,
   maxTravelDistance: 100,
   gunLength: 0.6,
   gunRadius: 0.08,
   // Offset, in the camera's local space, where the gun cylinder sits -
   // slightly right, below and in front of the eye, like a held weapon.
   gunOffset: new THREE.Vector3(0.35, -0.3, -0.6),
   gunColor: 'rgb(40, 40, 40)',
   projectileColor: 'rgb(255, 210, 60)',
};

/** General world/scene setup values. */
export const WORLD = {
   backgroundColor: 'rgb(135, 206, 235)',
   defaultMaterialColor: 'rgb(180, 170, 150)',
   groundSize: 400,
};

/** Colors reserved for the different parts of the castle, passed to setDefaultMaterial. */
export const WORLD_COLORS = {
   wallStone: 'rgb(150, 140, 120)',
   towerStone: 'rgb(140, 130, 110)',
   woodDoor: 'rgb(90, 60, 30)',
};
