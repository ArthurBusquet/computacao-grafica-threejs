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
  initialPosition: new THREE.Vector3(0, 2, 38),
  orbitTarget: new THREE.Vector3(0, 5, 0),
  orbitPosition: new THREE.Vector3(35, 28, 45),
  orbitMinDistance: 10,
  orbitMaxDistance: 150,
  orbitTargetDistance: 10,
};

/** Player capsule/collision dimensions and base movement speed. */
export const PLAYER = {
  height: 1.7,
  radius: 0.35,
  walkSpeed: 6,
  stepHeight: 1.05,
  // walkSpeed * (STAIR.rise / STAIR.run): climbing one step takes about as
  // long as crossing its run, so the rise tracks the walk continuously
  // instead of snapping - the "ramp" feel required by the assignment.
  climbSpeed: 3.5,
  fallSpeed: 12,
  // Small, close to the player's own footprint, so the detected support is
  // the step actually underfoot - not one a run or two further up the
  // flight, which made the camera anticipate height changes early and feel
  // like it was popping between steps instead of rising continuously.
  supportRadius: 0.25,
};

/** Weapon and projectile tuning for the shooting system. */
export const WEAPON = {
  fireCooldown: 0.3,
  projectileSpeed: 40,
  projectileRadius: 0.1,
  maxTravelDistance: 100,
  gunLength: 0.35,
  gunRadius: 0.08,
  // Offset, in the camera's local space, where the gun cylinder sits -
  // slightly right, below and in front of the eye, like a held weapon.
  gunOffset: new THREE.Vector3(0.35, -0.3, -0.6),
  gunColor: 'rgb(90, 85, 85)',
  projectileColor: 'rgb(255, 60, 60)',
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
  buildingStone: 'rgb(165, 150, 128)',
  roofTile: 'rgb(120, 65, 50)',
  courtyard: 'rgb(186, 175, 150)',
  platform: 'rgb(125, 115, 95)',
};

/**
 * Bodiam-inspired castle blockout (1 world unit = 1 meter).
 * Proportions are tuned for first-person play, not historical accuracy.
 */
export const CASTLE = {
  width: 40,
  depth: 50,
  wallHeight: 8,
  wallThickness: 1.5,
  towerDiameter: 6,
  towerHeight: 10,
  towerFloorThickness: 0.2,
  towerParapetHeight: 1.1,
  towerParapetThickness: 0.35,
  // How much of each tower sits inside the curtain wall (meters). The rest projects outward.
  towerOverlapCorners: 2,
  towerOverlapSide: 1.2,
  gateWidth: 4,
  gateHeight: 5,
  gateThickness: 0.4,
  wallWalkThickness: 0.12,
  buildingSlabThickness: 0.25,
  causewayLength: 12,
  causewayHeight: 0.3,
  causewayPadRadius: 4,
  // Outer edge of each side-curtain half (X = in/out, Z = how far along the depth).
  frontLeftX: -22,
  frontRightX: 20,
  frontLeftZ: 25,
  frontRightZ: 25,
  // Z of the left-side jog that steps out from the front tower's inner alignment.
  leftFrontJogZ: 18,
  rearLeftX: -20,
  rearRightX: 20,
  rearZ: -25,
  rearTowerWidth: 8,
  rearTowerDepth: 6,
  towerOverlapRear: 1.2,
  // Gatehouse: two L-shaped flanking towers + one rear tower over the gate (plan view).
  gateTowerHeight: 10,
  gateTowerBodyWidth: 6,
  gateTowerWingWidth: 4,
  gateTowerBodyDepth: 4,
  gateTowerWingDepth: 6,
  gateTowerRearWidth: 6,
  gateTowerRearDepth: 6,
};

/**
 * Shared stair proportion for every flight in the castle.
 * Rise 0.25 m / run 0.45 m ≈ 29°, walkable in first person.
 */
export const STAIR = {
  rise: 0.25,
  run: 0.45,
  width: 1.8,
};

/** Proximity trigger and swing of the French doors. */
export const DOOR = {
  triggerDistance: 4,
  gateTriggerDistance: 6,
  openSpeed: 6,
  leafThickness: 0.14,
  openAngle: Math.PI / 2,
};
