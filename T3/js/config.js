import * as THREE from 'three';

export const KEY_BINDINGS = {
  moveForward: ['W', 'up'],
  moveBackward: ['S', 'down'],
  moveLeft: ['A', 'left'],
  moveRight: ['D', 'right'],
  toggleOrbitCamera: 'C',
  sprint: 'shift',
  jump: 'space',
  toggleDebugKeys: 'K',
  toggleDayNight: 'H',
  toggleInvulnerability: 'G',
  toggleMusic: 'Q',
  musicQuieter: '-',
  musicLouder: '+',
};

export const MOUSE_BUTTONS = {
  left: 0,
  right: 2,
};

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

export const PLAYER = {
  height: 1.7,
  radius: 0.35,
  walkSpeed: 6,
  sprintMultiplier: 1.8,
  stepHeight: 1.05,
  climbSpeed: 3.5,
  fallSpeed: 12,
  supportRadius: 0.25,
  jumpSpeed: 7.5,
  gravity: 20,
};

export const WEAPON = {
  fireCooldown: 0.5,
  projectileSpeed: 40,
  projectileRadius: 0.12,
  maxTravelDistance: 100,
  crossbowOffset: new THREE.Vector3(0.32, -0.32, -0.55),
  dartRestOffset: new THREE.Vector3(0, 0.099, -0.0825),
  swapDuration: 0.25,
  crossbowHiddenOffset: new THREE.Vector3(0.55, -0.75, -0.3),
  shieldLoweredOffset: new THREE.Vector3(-0.55, -0.85, -0.35),
  shieldRaisedOffset: new THREE.Vector3(-0.42, -0.34, -0.55),
  shieldLoweredRoll: 0.7,
  shieldRaisedRoll: 0.22,
};

export const PLAYER_HEALTH = {
  hitDamage: 0.1,
  shieldDamage: 0.01,
};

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
  towerOverlapCorners: 2,
  towerOverlapSide: 1.2,
  gateWidth: 4,
  gateHeight: 5,
  gateThickness: 0.4,
  wallWalkThickness: 0.12,
  buildingSlabThickness: 0.25,
  frontLeftX: -22,
  frontRightX: 20,
  frontLeftZ: 25,
  frontRightZ: 25,
  leftFrontJogZ: 18,
  rearLeftX: -20,
  rearRightX: 20,
  rearZ: -25,
  rearTowerWidth: 8,
  rearTowerDepth: 6,
  towerOverlapRear: 1.2,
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
  moatHalfX: 42,
  moatMinZ: -47,
  moatMaxZ: 86,
  bankWidth: 3.2,
  ringPathWidth: 4,
  cellSize: 180,
  cellCenterZ: 30,
  spurEndMargin: 6,
  causewayMinZ: 66,
  treeSpacing: 8,
  treeShoulder: 1.6,
  treeOuterGap: 2.4,
  treeHeight: 8,
  treeScatterSpacing: 48,
  treeScatterClearance: 8,
};

const ENEMY_FLOAT_CLEARANCE = 0.55;

export const ENEMY = {
  pointLight: {
    color: 'rgb(150, 190, 255)',
    intensity: 2.5,
    distance: 10,
    heightFactor: 1.05,
  },
  hpBar: {
    width: 1.1,
    height: 0.14,
    yOffset: 2,
    backgroundColor: 'rgb(35, 35, 35)',
    fillColor: 'rgb(200, 40, 40)',
  },
  fadeOutDuration: 1,
  float: {
    amplitude: 0.25,
    speed: 1.4,
  },
  turnRate: Math.PI * 1.5,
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
      color: 'rgb(150, 70, 190)',
      facingOffset: Math.PI,
      shot: 'orb',
    },
    dragging: {
      modelPath: 'models/enemies/dragging-monster.obj',
      hitsToKill: 5,
      scale: 1.9,
      floats: false,
      color: 'rgb(60, 170, 80)',
      facingOffset: Math.PI,
      shot: 'spit',
    },
  },
  spawns: [
    {
      type: 'floating',
      position: new THREE.Vector3(
        8,
        CASTLE.wallHeight + CASTLE.wallWalkThickness + ENEMY_FLOAT_CLEARANCE,
        CASTLE.rearZ + CASTLE.wallThickness / 2,
      ),
      patrol: { axis: 'x', radius: 1.5, speed: 0.5 },
    },
    {
      type: 'dragging',
      position: new THREE.Vector3(-3, 0.2, -16),
      patrol: { axis: 'x', radius: 2, speed: 0.4 },
    },
    {
      type: 'floating',
      position: new THREE.Vector3(6, 0.02 + ENEMY_FLOAT_CLEARANCE, 12),
      patrol: { axis: 'z', radius: 1.2, speed: 0.4 },
    },
    {
      type: 'dragging',
      position: new THREE.Vector3(-13, 0.2, 7),
      patrol: { axis: 'z', radius: 2.5, speed: 0.35 },
    },
  ],
};

export const KEY = {
  radius: 0.22,
  emissiveIntensity: 0.6,
  specularColor: 'rgb(255, 255, 255)',
  shininess: 180,
  pickupDistance: 1.6,
  bobAmplitude: 0.15,
  bobSpeed: 2,
  colors: [
    { color: 'rgb(255, 64, 64)', emissive: 'rgb(255, 40, 40)' },
    { color: 'rgb(64, 140, 255)', emissive: 'rgb(40, 110, 255)' },
    { color: 'rgb(64, 220, 110)', emissive: 'rgb(30, 190, 70)' },
    { color: 'rgb(255, 196, 48)', emissive: 'rgb(255, 160, 20)' },
  ],
};

export const PORTAL = {
  position: new THREE.Vector3(-6, 0, 10),
  hatchRadius: 1.15,
  pedestalDistance: 2.55,
  approachDistance: 1.75,
  baseWidth: 0.72,
  baseHeight: 1.2,
  baseDepth: 0.58,
  wedgeRise: 0.75,
  keyClearance: 0.22,
  openDuration: 2.2,
  placedLightIntensity: 2.4,
  placedLightDistance: 7,
};

export const LIGHTING = {
  transitionDuration: 4,
  shadowMapSize: 2048,
  shadowExtent: 60,
  day: {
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

export const STAIR = {
  rise: 0.25,
  run: 0.45,
  width: 1.8,
};

export const DOOR = {
  triggerDistance: 4,
  gateTriggerDistance: 6,
  openSpeed: 6,
  leafThickness: 0.14,
  openAngle: Math.PI / 2,
};

export const SHADERS = {
  sky: {
    radius: 900,
    segments: 48,
    day: {
      horizonColor: 'rgb(188, 214, 238)',
      zenithColor: 'rgb(74, 142, 214)',
    },
    night: {
      horizonColor: 'rgb(14, 20, 44)',
      zenithColor: 'rgb(4, 6, 18)',
      starDensity: 110,
      starCoverage: 0.055,
      starSize: 0.18,
    },
    bodies: {
      fadeFrom: -0.05,
      fadeTo: 0.1,
      sun: {
        startElevation: 58,
        endElevation: -5,
        startAzimuth: 52,
        endAzimuth: 232,
        color: 'rgb(255, 246, 220)',
        angularRadius: 0.045,
        glow: 0.55,
      },
      moon: {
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
    size: 1500,
    textureSize: 512,
    normalMapUrl: '../assets/textures/NormalMapping/waternormals.jpg',
    rippleScale: 28,
    flowSpeed: 0.6,
    distortionScale: 1.8,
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

    flameHeight: 0.36,
    flameWidthFactor: 0.42,
    rayScaleRatio: 0.866,
    flameMagnitude: 1.1,
    flameSink: 0.03,
    flameTint: 'rgb(255, 170, 80)',

    modelPath: 'models/enemies/torch/torch.obj',
    height: 0.6,
    modelColor: 'rgb(92, 76, 58)',
    textureUrl: null,
    basketHeightFactor: 0.93,
    basketDepthFactor: 0.103,

    light: {
      color: 'rgb(255, 160, 70)',
      intensity: 2.2,
      distance: 7,
      maxActive: 8,
      fadeStart: 13,
      fadeEnd: 19,
      updateInterval: 0.2,
    },
  },
};
