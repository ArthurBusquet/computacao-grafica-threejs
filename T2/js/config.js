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
  // Held to move at PLAYER.sprintMultiplier instead of PLAYER.walkSpeed.
  sprint: 'shift',
  // Edge-triggered (checked with keyboard.down, not .pressed) so one press
  // starts exactly one jump, instead of continuously requesting new jumps
  // for as long as the key is held.
  jump: 'space',
  // Debug aid so the portal can be tested without hunting down every
  // enemy first; pressing it again restores whatever the player actually
  // had collected.
  toggleDebugKeys: 'K',
  // Assignment shortcut: swaps 10:00 (sun) and 18:00 (moon). The switch is
  // animated as a time-lapse, not a cut - see DayNightSystem.
  toggleDayNight: 'H',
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
  // Multiplies walkSpeed while KEY_BINDINGS.sprint is held.
  sprintMultiplier: 1.8,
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
  // Jump is a simple gravity arc (see CollisionSystem.resolveJump), not the
  // climb/fall snapping used elsewhere - jumpSpeed is the initial upward
  // speed (m/s) and gravity accelerates it back down (m/s^2). Total airtime
  // is 2 * jumpSpeed / gravity, so horizontal distance covered during a
  // jump (airtime * current move speed) scales linearly with jumpSpeed -
  // this value is the base 6 m/s increased by 25% per request, which is
  // exactly what raises that distance by 25%. Apex height ~= jumpSpeed^2 /
  // (2 * gravity) ~= 1.4 m as a side effect (height scales with the square).
  jumpSpeed: 7.5,
  gravity: 20,
};

/** Weapon and projectile tuning for the shooting system. */
export const WEAPON = {
  fireCooldown: 0.5,
  projectileSpeed: 40,
  // Rough hit-test radius for both the flying bolt and the "is this close
  // enough to count as a hit" check against an enemy - the bolt's actual
  // geometry (see DART below) is a thin composite shape, too fiddly to
  // box-test exactly, so this stands in for it.
  projectileRadius: 0.12,
  maxTravelDistance: 100,
  // The crossbow is a simple shape built entirely from primitives (no
  // imported model) - see buildCrossbow() in weaponSystem.js. This is its
  // rough overall size (meters), used to position the bolt resting on it.
  crossbowScale: 0.55,
  // Offset, in the camera's local space, where the weapon sits - slightly
  // right, below and in front of the eye, like a held weapon.
  crossbowOffset: new THREE.Vector3(0.32, -0.32, -0.55),
  crossbowColor: 'rgb(90, 60, 30)',
};

/**
 * The bolt is always modeled in three.js (per the assignment), both as the
 * flying projectile and as the "loaded" bolt resting visibly on the
 * crossbow before it's fired. A thin shaft + conical head + fletching fan,
 * built from primitives in js/systems/dartFactory.js.
 */
export const DART = {
  shaftLength: 0.42,
  shaftRadius: 0.014,
  headLength: 0.09,
  headRadius: 0.028,
  fletchCount: 3,
  fletchLength: 0.1,
  fletchHeight: 0.05,
  fletchThickness: 0.006,
  shaftColor: 'rgb(90, 60, 30)',
  headColor: 'rgb(110, 110, 115)',
  fletchColor: 'rgb(180, 30, 30)',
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

export const WALL_WALK = {
  ledgeWidth: 1.3,
  ledgeThickness: 0.5,
  stairClearance: 0.65,
};

export const ARROW_SLIT = {
  width: 0.5,
  straightHeight: 1.5,
  wallBaseY: 4.2,
  towerBaseYs: [2.8, 6.2],
  towerCutterDepth: 1.6,
};

export const ROUND_TOWER = {
  wallThickness: 0.4,
  floorOffset: 0.04,
  stepCount: 12,
  stepRise: 0.25,
  stepRun: 0.36,
  stairWidth: 1.4,
  stairOffset: -0.5,
  wellStart: 1.5,
  wellMargin: 0.65,
  deckThickness: 0.2,
  parapetHeight: 1.25,
  crenelCount: 8,
  crenelWidth: 0.8,
  crenelHeight: 0.55,
  doorWidth: 1.4,
  doorStraightHeight: 1.5,
  cutterDepth: 1.6,
  slitAngles: [-0.9, 0, 0.9],
  lowerSlitY: 3.4,
  upperSlitOffset: 0.7,
  wallColliderCount: 36,
  wallColliderSize: 0.4,
  doorGapAngle: 0.35,
};

export const PORTICO = {
  width: 5.2,
  height: 9.9,
  depth: 1.2,
  centerZ: 29.2,
  openingWidth: 3.4,
  openingSpringY: 3.2,
  openingBaseY: -1,
  frameWidth: 4,
  frameDepth: 0.6,
  slitBaseY: 6.6,
};

export const ENVIRONMENT = {
  waterColor: 'rgb(22, 48, 58)',
  foundationColor: 'rgb(125, 115, 95)',
  stoneColor: 'rgb(150, 122, 88)',
  grassColor: 'rgb(86, 135, 48)',
  sandColor: 'rgb(210, 175, 125)',
  waterY: -1.5,
  rescueY: -1,
  foundationTopY: -0.05,
  pathBottomY: -0.1,
  stoneTopY: 0.18,
  grassTopY: 0.24,
  sandTopY: 0.3,
  stoneMargin: 0.3,
  foundationWidth: 52,
  foundationMinZ: -31,
  foundationMaxZ: 30,
  pathWidth: CASTLE.gateWidth,
  pathMinZ: 25,
  pathMaxZ: 75,
  embankmentWidth: 13,
  embankmentMinZ: 29.8,
  embankmentMaxZ: 47,
  neckWidth: 4.6,
  neckMaxZ: 52,
  islandCenterZ: 60,
  islandRadius: 11,
  islandBaseFlare: 0.8,
  islandRotation: Math.PI / 8,
  islandScaleX: 1.25,
  islandScaleZ: 0.85,
  ruin: {
    x: 8.6,
    z: 43,
    radius: 2.8,
    wallThickness: 0.7,
    height: 8.5,
    doorWidth: 1.2,
    doorStraightHeight: 1.8,
    breakY: 6,
    breakAngle: 0.35,
  },
};

/**
 * Enemies: two imported model types (one that floats, one that drags along
 * the ground), spread around the castle. Models drop in later at
 * T2/models/enemies/<file>.obj (+ optional sibling .mtl) - see
 * js/systems/modelLoader.js for the loading/placeholder logic. Until the
 * real files exist, a simple placeholder shape stands in so the rest of
 * the enemy/damage/key-drop logic can be built and tested now.
 */
// How far above a surface a floating-type enemy's spawn `y` (its resting/
// bobbing center) must sit so the vertical bob below never dips back into
// that surface. Kept outside the ENEMY object so the spawn list below can
// reference it while building that same object's literal.
const ENEMY_FLOAT_CLEARANCE = 0.55;

export const ENEMY = {
  pointLight: {
    color: 'rgb(150, 190, 255)',
    // Low intensity by design (per the assignment) - just enough to read as
    // a distinct colored glow around the enemy, not to light up the area.
    // (0.6 base, +20% per request.)
    intensity: 0.72,
    distance: 7,
  },
  hpBar: {
    width: 1.1,
    height: 0.14,
    // Height above the enemy's own base (y = 0 of its model) the bar floats at.
    yOffset: 2,
    backgroundColor: 'rgb(35, 35, 35)',
    fillColor: 'rgb(200, 40, 40)',
  },
  fadeOutDuration: 1,
  float: {
    amplitude: 0.25,
    speed: 1.4,
  },
  // Max turn speed (radians/second) when rotating to face the patrol
  // direction - without a cap, reversing direction mid-patrol (the 'line'
  // shape) snaps the facing 180 degrees in a single frame, which reads as
  // an unnatural instant spin rather than an actual turn.
  turnRate: Math.PI * 1.5,
  types: {
    floating: {
      modelPath: 'models/enemies/floating-ghost.obj',
      materialPath: 'models/enemies/floating-ghost.mtl',
      hitsToKill: 3,
      scale: 1.6,
      floats: true,
      // Applied to every material the model comes with (and to the
      // placeholder shape, if that's what ends up being used) so the
      // ghost always reads as purple regardless of its own texture/color.
      color: 'rgb(150, 70, 190)',
      // Extra rotation added on top of the computed heading, to correct
      // for whichever way the imported model itself was authored facing.
      // This model's front turned out to be authored facing -Z, the
      // opposite of the assumed default - without this it walks backwards.
      facingOffset: Math.PI,
    },
    dragging: {
      modelPath: 'models/enemies/dragging-monster.obj',
      materialPath: 'models/enemies/dragging-monster.mtl',
      hitsToKill: 5,
      scale: 1.9,
      floats: false,
      color: 'rgb(60, 170, 80)',
      // This model's front turned out to be authored facing -Z, the
      // opposite of the assumed default - without this it walks backwards.
      facingOffset: Math.PI,
    },
  },
  // Four enemies total, two of each type (per the assignment): one on the
  // walkable top of a wall, one inside an interior building, two anywhere
  // else in the courtyard. Positions are in world space; `y` is where the
  // model's own base (not its center) sits - for the floating type that's
  // already raised above the local surface (float.amplitude + clearance),
  // since its vertical bob would otherwise dip back into that surface at
  // the bottom of the bob.
  //
  // `patrol` is the movement pattern each one walks/hovers through:
  // - 'line' moves back and forth along a single world axis ('x' or 'z'),
  //   by up to `radius` on either side of the spawn point.
  // - 'circle' moves on a horizontal circle of `radius` around the spawn
  //   point.
  // `speed` is in radians/second of the underlying oscillation. Every
  // radius below was sized by hand against the castle's actual geometry
  // (wall-walk width, building interior, nearby towers/buildings) so the
  // patrol can't carry the enemy into a wall.
  spawns: [
    {
      type: 'floating',
      position: new THREE.Vector3(
        8,
        CASTLE.wallHeight + CASTLE.wallWalkThickness + ENEMY_FLOAT_CLEARANCE,
        CASTLE.rearZ + CASTLE.wallThickness / 2,
      ),
      // Paces along the back wall-walk (only ~1.5 m wide), so it patrols
      // along the wall's own run (X) and never drifts sideways off it.
      patrol: { shape: 'line', axis: 'x', radius: 1.5, speed: 0.5 },
    },
    {
      type: 'dragging',
      position: new THREE.Vector3(-3, 0.2, -16),
      // Building A's interior spans roughly x:[-7.5, 1.5] - paces across
      // it, away from the south-wall door.
      patrol: { shape: 'line', axis: 'x', radius: 2, speed: 0.4 },
    },
    {
      type: 'floating',
      position: new THREE.Vector3(6, 0.02 + ENEMY_FLOAT_CLEARANCE, 12),
      // A 'circle' patrol means continuously rotating for as long as it's
      // moving (it must keep re-aiming at the ever-changing tangent of the
      // curve) - even slowed down, that reads as never stopping, not as
      // patrolling a loop. 'line' only turns at the two ends of the sweep,
      // same as the other three enemies. Building B sits at x:[7,15],
      // z:[-2,10] - paces along Z, away from its nearest edge.
      patrol: { shape: 'line', axis: 'z', radius: 1.2, speed: 0.4 },
    },
    {
      type: 'dragging',
      position: new THREE.Vector3(-13, 0.2, 7),
      // Open courtyard here, several meters from anything - room for a wider pace.
      patrol: { shape: 'line', axis: 'z', radius: 2.5, speed: 0.35 },
    },
  ],
};

/**
 * Keys: dropped by a defeated enemy, picked up by proximity, then spent one
 * at a time on the portal pedestals. Each sphere has its own color so the
 * four can be told apart; that same color is reused for the pedestal
 * outline and the point light once the key is set down.
 */
export const KEY = {
  radius: 0.22,
  emissiveIntensity: 0.9,
  pickupDistance: 1.6,
  totalCount: 4,
  bobAmplitude: 0.15,
  bobSpeed: 2,
  colors: [
    { color: 'rgb(255, 64, 64)', emissive: 'rgb(255, 40, 40)' },
    { color: 'rgb(64, 140, 255)', emissive: 'rgb(40, 110, 255)' },
    { color: 'rgb(64, 220, 110)', emissive: 'rgb(30, 190, 70)' },
    { color: 'rgb(255, 196, 48)', emissive: 'rgb(255, 160, 20)' },
  ],
};

/**
 * Portal inside the courtyard: a circular floor hatch with four pedestals
 * around it. Each pedestal is a box with a right-triangular wedge on top;
 * the key hovers above that wedge's hypotenuse. All four keys open the hatch.
 */
export const PORTAL = {
  // Open stretch of courtyard, clear of both interior buildings and the
  // wall-walk stair (which climbs +Z along the west wall from the rear).
  position: new THREE.Vector3(-6, 0, 10),
  hatchRadius: 1.15,
  // Distance from the hatch center to each pedestal's center.
  pedestalDistance: 2.55,
  // How close the player must walk (horizontal) to set a carried key down.
  approachDistance: 1.75,
  baseWidth: 0.72,
  baseHeight: 1.2,
  baseDepth: 0.58,
  wedgeRise: 0.75,
  // Extra gap, along the slope normal, between the hypotenuse and the
  // sphere's surface - the key floats above the slope, it does not rest on it.
  keyClearance: 0.22,
  openDuration: 2.2,
  // Point light each placed key turns on. Colored copies of the sphere.
  placedLightIntensity: 2.4,
  placedLightDistance: 7,
};

/**
 * 10:00 sun and 18:00 moon. Elevations stay high enough that shadows are
 * not extremely long, per the assignment. The fill light sits roughly
 * opposite the main one and never casts shadows.
 */
export const LIGHTING = {
  transitionDuration: 4,
  shadowMapSize: 2048,
  shadowExtent: 60,
  day: {
    // Azimuth 0 is +X. ~50° puts the 10:00 sun in front of the gate (the
    // +Z approach) and a little to the east, so the entrance is lit and
    // shadows fall back into the courtyard instead of across the facade.
    elevation: 58,
    azimuth: 52,
    sunColor: 'rgb(255, 236, 210)',
    sunIntensity: 2.8,
    skyColor: 'rgb(135, 206, 235)',
    hemiSky: 'rgb(198, 220, 255)',
    hemiGround: 'rgb(140, 120, 95)',
    hemiIntensity: 0.85,
    fillColor: 'rgb(210, 220, 255)',
    fillIntensity: 0.55,
  },
  night: {
    elevation: 36,
    azimuth: 228,
    sunColor: 'rgb(170, 195, 255)',
    sunIntensity: 0.55,
    skyColor: 'rgb(8, 12, 28)',
    hemiSky: 'rgb(40, 55, 100)',
    hemiGround: 'rgb(12, 14, 22)',
    hemiIntensity: 0.28,
    fillColor: 'rgb(110, 130, 180)',
    fillIntensity: 0.14,
  },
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
