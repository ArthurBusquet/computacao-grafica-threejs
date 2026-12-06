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
  // God mode. Pressing again restores the HP bar to the value it had
  // when the mode was turned on.
  toggleInvulnerability: 'G',
  // Background music. Starts on; the press only pauses or resumes that track.
  toggleMusic: 'Q',
  musicQuieter: '-',
  musicLouder: '+',
};

/**
 * DOM MouseEvent.button values. Left click fires the crossbow. Right
 * click is held to raise the shield.
 */
export const MOUSE_BUTTONS = {
  left: 0,
  right: 2,
};

/**
 * Sounds from the assignment: the player, the enemies, and the system.
 * The music file is one already shipped with the course. The effects live
 * in T3/assets/sounds and are loaded through AudioLoader, so the title
 * screen counts them with the other assets.
 */
export const AUDIO = {
  music: '../assets/sounds/sampleMusic.mp3',
  musicVolume: 0.22,
  musicVolumeStep: 0.05,
  musicVolumeMax: 1,
  effects: {
    playerHit: 'assets/sounds/player-hit.wav',
    dart: 'assets/sounds/dart.wav',
    key: 'assets/sounds/key.wav',
    enemyHit: 'assets/sounds/enemy-hit.wav',
    enemyShot: 'assets/sounds/enemy-shot.wav',
    enemyDeath: 'assets/sounds/enemy-death.wav',
    door: 'assets/sounds/door.wav',
    portal: 'assets/sounds/portal.wav',
    keyPlace: 'assets/sounds/key-place.wav',
  },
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
  // Offset, in the camera's local space, where the weapon sits - slightly
  // right, below and in front of the eye, like a held weapon.
  crossbowOffset: new THREE.Vector3(0.32, -0.32, -0.55),
  // Where the loaded bolt rests, relative to the crossbow itself: on top of
  // the stock, a little ahead of the string's nock point.
  dartRestOffset: new THREE.Vector3(0, 0.099, -0.0825),
  // How long the crossbow/shield swap takes, in seconds.
  swapDuration: 0.25,
  // Where the crossbow rests, and where it tucks while the shield is up.
  crossbowHiddenOffset: new THREE.Vector3(0.55, -0.75, -0.3),
  // Shield poses in camera space. Raised stays low and to the left, like a
  // Minecraft block, so the center of the view stays clear.
  shieldLoweredOffset: new THREE.Vector3(-0.55, -0.85, -0.35),
  shieldRaisedOffset: new THREE.Vector3(-0.42, -0.34, -0.55),
  shieldLoweredRoll: 0.7,
  shieldRaisedRoll: 0.22,
};

/** Fractions of max HP removed by one enemy projectile. */
export const PLAYER_HEALTH = {
  hitDamage: 0.1,
  shieldDamage: 0.01,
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

export const TEXTURES = {
  castleStone: {
    map: 'assets/textures/castle_wall_varriation_diff.jpg',
    normalMap: 'assets/textures/castle_wall_varriation_nor.jpg',
    tileSize: 2,
    normalScale: 1.4,
    color: 'rgb(255, 244, 222)',
  },
  buildingStone: {
    map: 'assets/textures/medieval_blocks_05_diff.jpg',
    normalMap: 'assets/textures/medieval_blocks_05_nor.jpg',
    tileSize: 2,
    normalScale: 1.2,
  },
  platform: {
    map: 'assets/textures/seaworn_sandstone_brick_diff.jpg',
    normalMap: 'assets/textures/seaworn_sandstone_brick_nor.jpg',
    tileSize: 1.7,
    normalScale: 1,
  },
  door: {
    map: 'assets/textures/wooden_gate_diff.jpg',
    normalMap: 'assets/textures/wooden_gate_nor.jpg',
    tileSize: 1.9,
    normalScale: 1.2,
  },
  grass: {
    map: 'assets/textures/leafy_grass_diff.jpg',
    normalMap: 'assets/textures/leafy_grass_nor.jpg',
    tileSize: 2.5,
    normalScale: 1,
    color: 'rgb(200, 235, 165)',
    specular: 'rgb(0, 0, 0)',
  },
  path: {
    map: 'assets/textures/gravel_floor_diff.jpg',
    normalMap: 'assets/textures/gravel_floor_nor.jpg',
    tileSize: 2.25,
    normalScale: 1.2,
    specular: 'rgb(0, 0, 0)',
  },
  rubble: {
    map: 'assets/textures/medieval_blocks_02_diff.jpg',
    normalMap: 'assets/textures/medieval_blocks_02_nor.jpg',
    tileSize: 1.5,
    normalScale: 1.4,
    color: 'rgb(175, 170, 165)',
  },
  crossbowWood: {
    map: 'assets/textures/rough_wood_diff.jpg',
    normalMap: 'assets/textures/rough_wood_nor.jpg',
    tileSize: 1,
    normalScale: 1,
    color: 'rgb(196, 140, 92)',
  },
  metal: {
    map: 'assets/textures/metal_plate_02_diff.jpg',
    normalMap: 'assets/textures/metal_plate_02_nor.jpg',
    tileSize: 2,
    normalScale: 1,
    specular: 'rgb(90, 90, 90)',
    shininess: 40,
  },
  shieldWood: {
    map: 'assets/textures/weathered_brown_planks_diff.jpg',
    normalMap: 'assets/textures/weathered_brown_planks_nor.jpg',
    tileSize: 1,
    normalScale: 1.5,
  },
  pedestalPanels: [
    {
      map: 'assets/textures/pedestal_red_diff.jpg',
      normalMap: 'assets/textures/pedestal_red_nor.jpg',
      tileSize: 1,
      normalScale: 1.5,
    },
    {
      map: 'assets/textures/pedestal_blue_diff.jpg',
      normalMap: 'assets/textures/pedestal_blue_nor.jpg',
      tileSize: 1,
      normalScale: 1.5,
    },
    {
      map: 'assets/textures/pedestal_green_diff.jpg',
      normalMap: 'assets/textures/pedestal_green_nor.jpg',
      tileSize: 1,
      normalScale: 1.5,
    },
    {
      map: 'assets/textures/pedestal_yellow_diff.jpg',
      normalMap: 'assets/textures/pedestal_yellow_nor.jpg',
      tileSize: 1,
      normalScale: 1.5,
    },
  ],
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
  // The moat rectangle is the hole in the outer grass. A bank, then a sand
  // ring, sit just outside it. The center cell of the 3x3 field is the
  // square that contains the castle, that moat and the ring; the grass
  // plane is three cells on a side and fills the other eight.
  moatHalfX: 42,
  moatMinZ: -47,
  moatMaxZ: 86,
  bankWidth: 3.2,
  ringPathWidth: 4,
  cellSize: 180,
  cellCenterZ: 30,
  spurEndMargin: 6,
  // Where the south causeway leaves the island and meets the ring.
  causewayMinZ: 66,
  treeSpacing: 8,
  treeShoulder: 1.6,
  treeOuterGap: 2.4,
  treeHeight: 8,
  // Extra trees on the grass around the moat. Farther apart than the path
  // rows, and jittered so they do not form another line.
  treeScatterSpacing: 48,
  treeScatterClearance: 8,
};

/**
 * Enemies: two imported model types (one that floats, one that drags along
 * the ground), two of each spread around the castle. The .obj files live in
 * T2/models/enemies/ and are loaded by js/systems/modelLoader.js, which
 * paints each one in its type's color.
 */
// How far above a surface a floating-type enemy's spawn `y` (its resting/
// bobbing center) must sit so the vertical bob below never dips back into
// that surface. Kept outside the ENEMY object so the spawn list below can
// reference it while building that same object's literal.
const ENEMY_FLOAT_CLEARANCE = 0.55;

export const ENEMY = {
  pointLight: {
    color: 'rgb(150, 190, 255)',
    // The assignment asks for a *low intensity* light that is nonetheless
    // *easily identifiable*. At 0.72/7 the pool on the ground was barely
    // readable against the night lighting; this is the smallest setting
    // where the glow around each enemy reads at a few meters without
    // turning into a floodlight that lights the whole courtyard.
    intensity: 2.5,
    distance: 10,
    // Sits just above the model instead of buried inside it: a light
    // inside the body leaves every outward-facing surface unlit (their
    // normals point away from it), which is why the enemy itself used to
    // stay dark while only the floor caught the glow.
    heightFactor: 1.05,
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
  // How close the player must be before an enemy stops patrolling and
  // turns to face them. Shots only leave once that turn has finished
  // and the player is still inside fireRange.
  aggroRadius: 18,
  fireRange: 14,
  fireAngle: 0.4,
  fireCooldown: 1.7,
  projectileSpeed: 10,
  projectileRange: 26,
  projectileRadius: 0.28,
  types: {
    floating: {
      modelPath: 'models/enemies/floating-ghost.obj',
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
      // Slow violet bolt. Emissive, so it reads at night without a light of its own.
      shot: 'orb',
    },
    dragging: {
      modelPath: 'models/enemies/dragging-monster.obj',
      hitsToKill: 5,
      scale: 1.9,
      floats: false,
      color: 'rgb(60, 170, 80)',
      // This model's front turned out to be authored facing -Z, the
      // opposite of the assumed default - without this it walks backwards.
      facingOffset: Math.PI,
      // Short green spit, same speed budget as the ghost's bolt.
      shot: 'spit',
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
  // `patrol` is the movement pattern each one walks/hovers through: a
  // back-and-forth pace along a single world axis ('x' or 'z'), up to
  // `radius` on either side of the spawn point, at `speed` radians/second
  // of the underlying oscillation. Every radius below was sized by hand
  // against the castle's actual geometry (wall-walk width, building
  // interior, nearby towers/buildings) so the patrol can't carry the enemy
  // into a wall.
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
      patrol: { axis: 'x', radius: 1.5, speed: 0.5 },
    },
    {
      type: 'dragging',
      position: new THREE.Vector3(-3, 0.2, -16),
      // Building A's interior spans roughly x:[-7.5, 1.5] - paces across
      // it, away from the south-wall door.
      patrol: { axis: 'x', radius: 2, speed: 0.4 },
    },
    {
      type: 'floating',
      position: new THREE.Vector3(6, 0.02 + ENEMY_FLOAT_CLEARANCE, 12),
      // Building B sits at x:[7,15], z:[-2,10] - paces along Z, away from
      // its nearest edge.
      patrol: { axis: 'z', radius: 1.2, speed: 0.4 },
    },
    {
      type: 'dragging',
      position: new THREE.Vector3(-13, 0.2, 7),
      // Open courtyard here, several meters from anything - room for a wider pace.
      patrol: { axis: 'z', radius: 2.5, speed: 0.35 },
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
  emissiveIntensity: 0.6,
  // Colour of the specular highlight. This is the value that actually makes
  // the keys look polished, and leaving it out is why they used to look
  // flat: MeshPhongMaterial defaults `specular` to 0x111111 - "very dark
  // grey", 6.7% - so the highlight was there all along at a brightness
  // nobody could see, and raising `shininess` only made that invisible
  // highlight tighter. White, not the key's own colour, because a glassy
  // bead highlights white while a tinted one would read as metal.
  specularColor: 'rgb(255, 255, 255)',
  // Blinn-Phong exponent. It does two things at once in three's BRDF, which
  // normalises by (shininess / 2 + 1): raising it both tightens the
  // highlight and makes its peak brighter. At 180 the peak lands around 7x
  // full white (so the core blows out, which is what "polished" looks like)
  // and the spot spans about 10 degrees of reflected angle - against a key
  // that subtends 8.4 degrees at 3 m, that is a clear glint up close and a
  // bright dot from across the courtyard.
  shininess: 180,
  pickupDistance: 1.6,
  bobAmplitude: 0.15,
  bobSpeed: 2,
  // One color per key, so the four can be told apart - and, since there is
  // one key per enemy and one pedestal per key, this list's length is also
  // how many keys exist in the game.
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

// ---------------------------------------------------------------------------
// Shader-based materials (Etapa 3). One block per shader, so the modules in
// js/shaders/ hold no loose constants of their own.
// ---------------------------------------------------------------------------
export const SHADERS = {
  sky: {
    // Radius of both skyspheres. Two hard constraints:
    //  - it must stay below CAMERA.far (1000) or the dome gets clipped away;
    //  - it must stay above half the water plane's extent, otherwise the
    //    far edge of the water pokes out past the horizon.
    // The dome follows the camera every frame (see SkyDome.update), so this
    // is a radius around the player, not around the origin.
    radius: 900,
    // How many clouds the daytime sky holds. buildCloudDiscs lays them out
    // at startup, five discs each, and the shader loops over the result - so
    // this is also the performance dial of the day shader: each cloud is
    // about 90 scalar operations per sky fragment that falls inside the
    // cloud band. Raising it far also eats fragment uniform vectors, which
    // WebGL2 only guarantees 224 of.
    cloudCount: 10,
    // Sphere tessellation. Low on purpose: every bit of visible detail is
    // produced by the fragment shader, so extra triangles buy nothing.
    // Used as widthSegments, and halved for heightSegments.
    segments: 48,
    day: {
      horizonColor: 'rgb(188, 214, 238)',
      zenithColor: 'rgb(74, 142, 214)',
      cloudColor: 'rgb(252, 252, 255)',
      sunColor: 'rgb(255, 244, 214)',
      // Cutoff on the summed disc field that separates cloud from clear
      // sky. A lone puff peaks at 1.0 in its middle and overlapping ones
      // stack well past that, so raising this shrinks and tightens every
      // cloud; lowering it swells them until the puffs merge into one
      // mass, losing the notch between the bumps. There are ten clouds of
      // five discs each, hard-coded in the day shader - that profile is sky
      // geometry, not tuning, and the comment there explains its shape.
      cloudCover: 0.28,
    },
    night: {
      horizonColor: 'rgb(14, 20, 44)',
      zenithColor: 'rgb(4, 6, 18)',
      moonColor: 'rgb(198, 214, 255)',
      // Star cells per unit of direction space. The visible sky crosses
      // about 4 * PI * density^2 cells, so 110 gives ~152k candidate cells.
      starDensity: 110,
      // Fraction of those cells that actually hold a star: ~8000 stars.
      starCoverage: 0.055,
      // Star radius, measured from the centre of its cell in cell-local
      // units. One cell spans 1/density radians (~0.52 degrees here), so
      // 0.18 is about 1.7 pixels at 1080p and a 60-degree FOV - small
      // enough to read as a star, large enough not to alias into flicker.
      starSize: 0.18,
    },
    // The visible sun and moon are separate billboard objects, not discs
    // inside either dome's shader. They have to be: the sun sets while the
    // moon rises, so both are on screen during exactly the window where the
    // two domes are cross-fading, and a disc drawn inside the day dome's
    // shader would fade out together with that dome.
    bodies: {
      // Distance from the camera. Comfortably inside sky.radius so the domes
      // never cover them, and far enough out that a tower or a wall between
      // the player and the horizon still occludes them.
      distance: 850,
      // Fraction of the quad's half-width taken by the solid disc; the rest
      // is halo. Also the term that converts an angular radius into a quad
      // size - see SkyDome._createBody.
      discEdge: 0.42,
      // Elevation band, as the direction's y component, over which a body
      // fades as it meets the horizon (-0.05 .. 0.10 is about -2.9 to 5.7
      // degrees). It reaches just *below* 0 because there is no terrain out
      // at `distance` to hide a body, so the fade has to be what removes
      // it; letting it dip slightly under the skyline while already dim
      // reads as atmospheric extinction rather than as a disc switching
      // off. Widening this band is what makes the sunset longer, up to the
      // ceiling set by LIGHTING.transitionDuration (4 s for the whole
      // lapse, so the sun has only a fraction of a second at the horizon).
      fadeFrom: -0.05,
      fadeTo: 0.1,
      sun: {
        // Starts on LIGHTING.day's own elevation and azimuth, so at 10:00
        // the disc sits exactly where the shadow-casting light is. The
        // azimuth then tracks that light's sweep (52 -> 228, so 232 is
        // within a few degrees of it) and only the elevation parts company,
        // because the light deliberately stays high to keep cast shadows
        // readable while the sun has to genuinely set. Azimuth 232 is the
        // west, opposite the ~52 the comment on LIGHTING.day calls east.
        startElevation: 58,
        endElevation: -5,
        startAzimuth: 52,
        endAzimuth: 232,
        color: 'rgb(255, 246, 220)',
        // Angular radius in radians (~2.6 degrees). Far larger than the real
        // 0.0047, which would render as a single dim pixel.
        angularRadius: 0.045,
        glow: 0.55,
      },
      moon: {
        // Rises in the east - the same side the sun came up on - clearing
        // the horizon just as the sun drops below it on the opposite side.
        // The azimuth barely moves: over a 4 s lapse the motion that reads
        // is the climb, not a sweep across the sky.
        startElevation: -6,
        endElevation: 14,
        startAzimuth: 48,
        endAzimuth: 48,
        color: 'rgb(214, 226, 255)',
        angularRadius: 0.05,
        glow: 0.35,
      },
    },
  },
  water: {
    // Side of the square water plane. Has to stay below 2 * sky.radius
    // (1800) or its far edge pokes out past the horizon; 1500 keeps the
    // skyline clean from anywhere on the map.
    size: 1500,
    // Resolution of the off-screen reflection target. This is the cost
    // knob of the whole shader: the entire scene - castle, both sky domes,
    // enemies - is rendered a second time at this size every frame.
    textureSize: 512,
    // Document-relative, the same way ENEMY.types.*.modelPath is:
    // TextureLoader resolves against T3.html, not against the module.
    normalMapUrl: '../assets/textures/NormalMapping/waternormals.jpg',
    // The shader's `size` uniform: how often the normal map tiles. It is
    // sampled as worldXZ * size / 103, so the pattern repeats every
    // 103 / size metres. The repo's ocean example leaves this at 1.0 - one
    // wave every 103 m, which across a moat a few metres wide is a single
    // flat normal and reads as glass. 28 repeats every ~3.7 m, which is
    // ripple-sized at the distance the player actually stands.
    rippleScale: 28,
    // Units of shader `time` per second. With rippleScale above, the
    // dominant noise layer drifts at ~0.13 m/s: a moat is standing water,
    // not a river.
    flowSpeed: 0.6,
    // How far the ripple normal bends the reflection lookup. The shader
    // term is normal.xz * (0.001 + 1 / distance) * distortionScale, so it
    // grows sharply up close - the example's 3.7 is tuned for an ocean seen
    // from far away and dissolves into noise at the 2-5 m a player stands
    // from a moat.
    distortionScale: 1.8,
    // Water has its own colour ramp instead of reading LIGHTING's: the
    // colour of water is an art choice, and keeping it separate means
    // retuning the moat never disturbs the scene lighting.
    day: {
      waterColor: 'rgb(18, 54, 62)',
      sunColor: 'rgb(255, 246, 225)',
    },
    night: {
      waterColor: 'rgb(6, 14, 26)',
      sunColor: 'rgb(150, 178, 235)',
    },
  },
  torch: {
    flameTextureUrl: '../assets/textures/fire.png',

    // --- The flame -------------------------------------------------------
    // World height of the flame volume, and its width/depth as a fraction
    // of that height. A hand torch, not the example's 3 m bonfire.
    flameHeight: 0.36,
    flameWidthFactor: 0.42,
    // THE critical value of this whole block. Fire's `fireScale` is not the
    // flame's size - it is the ray-march step length, in WORLD units, used
    // as rayLen = 0.0288 * length(fireScale) and taken 20 times. Keeping it
    // at this ratio of the mesh scale reproduces the example's own
    // proportion, which holds the marched distance at 0.50x the box
    // diagonal no matter how small the flame gets. Leaving the library
    // default (1, 2.5, 1) instead would march 1.65 m through a 0.36 m
    // flame - four times past it - and the flame would barely render.
    // 0.866 is |(1, 2.5, 1)| / |(1, 3, 1)|, straight from the example.
    rayScaleRatio: 0.866,
    // Turbulence: how far the noise displaces the flame sideways. The
    // shader's own default is 1.3, tuned for a bonfire; a torch licks less.
    flameMagnitude: 1.1,
    // Pushes the flame box down into the cup so its base is hidden by the
    // rim instead of floating a centimetre above it.
    flameSink: 0.03,
    // Only exists to give the shader's `color` uniform a value instead of
    // the null it ships with. It has no visible effect: `color` is declared
    // in the fragment shader and never read, so the flame's colour comes
    // entirely from fire.png. See TorchSystem._createFlame.
    flameTint: 'rgb(255, 170, 80)',

    // --- The asset -------------------------------------------------------
    // Imported wall-bracket torch. Measured off the file: 0.63 units along
    // Y (its longest axis), 0.09 across X, 0.22 across Z, with the mounting
    // plate at the back (Z ~ -0.11, spanning the lower middle of the model)
    // and the basket at the top front. It is already authored with the arm
    // reaching towards +Z, which is exactly the direction
    // torchPlacements.js assumes, so it needs no corrective rotation.
    modelPath: 'models/enemies/torch/torch.obj',
    // Total world height. loadObjModel rescales the longest axis to this
    // and leaves the model standing on its own local y = 0, so a
    // placement's `y` is where the bottom of the bracket sits - the plate
    // meets the wall between y + 0.09 and y + 0.36, and the basket ends up
    // at y + 0.56.
    height: 0.6,
    // Flat colour painted over the model by loadObjModel. Only visible
    // while textureUrl is null; with a texture the colour is reset to white
    // so it does not tint the image.
    modelColor: 'rgb(92, 76, 58)',
    // The model carries 2966 UVs and references a torch.mtl that is not in
    // the repository. Point this at the texture image to put them to use;
    // null keeps the flat colour above. See TorchSystem._applyTexture.
    textureUrl: null,
    // Where the flame sits, as fractions of `height`, measured off the
    // model: the basket rim is the very top of the bounding box, and the
    // basket's centre sits 0.103 of the height forward of the plate. These
    // are config rather than read from the geometry because the flame has
    // to be placed before the asynchronous load delivers anything.
    basketHeightFactor: 0.93,
    basketDepthFactor: 0.103,

    // --- The point light -------------------------------------------------
    light: {
      color: 'rgb(255, 160, 70)',
      intensity: 2.2,
      // The light's own physical reach, in metres.
      distance: 7,
      // Size of the light pool. The assignment wants a light per torch and
      // there are 17 of them, but three.js evaluates every point light in
      // the scene per fragment on every Lambert surface - and the enemies
      // already contribute 4 and the portal up to 4 more. So a fixed pool
      // this size is reassigned to whichever torches are nearest. This is
      // the performance knob of the fire: raising it costs every lit
      // surface in the castle, lowering it means fewer torches cast a pool
      // of light at once (their flames are unaffected either way, being
      // self-lit). It must stay constant at runtime - see the comment on
      // TorchSystem._createLightPool for why toggling would be worse.
      maxActive: 8,
      // Camera distances over which a pooled light fades out, so a light
      // is already dark by the time it gets handed to a different torch.
      // Both are much larger than `distance` above on purpose: a torch's
      // pool of light is still visible from far beyond the torch itself.
      fadeStart: 13,
      fadeEnd: 19,
      // Seconds between light-assignment passes. Ranking 17 torches a few
      // times a second is plenty, and it keeps the sort off the frame path.
      updateInterval: 0.2,
    },
  },
};
