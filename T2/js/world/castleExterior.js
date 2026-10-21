import * as THREE from 'three';
import { CASTLE, STAIR, DOOR } from '../config.js';

/**
 * Rectangular curtain walls, six outward-projecting towers, main gate and
 * a placeholder climb up to the wall-walk. Built only from THREE primitives.
 *
 * @param {THREE.Object3D} _parent castle group the helpers already add meshes to
 * @param {ReturnType<import('./castleHelpers.js').createHelpers>} helpers
 * @param {Record<string, THREE.Material>} materials
 */
export function buildCastleExterior(_parent, helpers, materials, doorSystem) {
  createWalls(helpers, materials);
  createTowers(helpers, materials);
  createGateTowers(_parent, helpers, materials);
  createMainGate(helpers, materials, doorSystem);
  createCauseway(helpers, materials);
  createWallTopAccess(helpers, materials);
}

function getCurtainLayout() {
  const t = CASTLE.wallThickness;
  const {
    frontLeftX,
    frontRightX,
    frontLeftZ,
    frontRightZ,
    rearLeftX,
    rearRightX,
    rearZ,
    gateWidth,
  } = CASTLE;

  return {
    t,
    wallY: CASTLE.wallHeight / 2,
    frontLeftWallZ: frontLeftZ - t / 2,
    frontRightWallZ: frontRightZ - t / 2,
    backZ: rearZ + t / 2,
    backWidth: rearRightX - rearLeftX,
    backCenterX: (rearLeftX + rearRightX) / 2,
    frontLeftX: frontLeftX + t / 2,
    frontRightX: frontRightX - t / 2,
    backLeftX: rearLeftX + t / 2,
    backRightX: rearRightX - t / 2,
    frontRightLength: frontRightZ - t,
    frontRightCenterZ: (frontRightZ - t) / 2,
    leftFrontJogZ: CASTLE.leftFrontJogZ,
    outerFrontLeftLength: CASTLE.leftFrontJogZ,
    outerFrontLeftCenterZ: CASTLE.leftFrontJogZ / 2,
    stubLeftLength: frontLeftZ - t - CASTLE.leftFrontJogZ,
    stubLeftCenterZ: (CASTLE.leftFrontJogZ + frontLeftZ - t) / 2,
    backLeftLength: -rearZ - t,
    backRightLength: -rearZ - t,
    backCenterZ: (rearZ + t) / 2,
    frontLeftSegW: -gateWidth / 2 - rearLeftX,
    frontRightSegW: frontRightX - gateWidth / 2,
    frontLeftSegX: (rearLeftX - gateWidth / 2) / 2,
    frontRightSegX: (frontRightX + gateWidth / 2) / 2,
    gateZ: (frontLeftZ + frontRightZ) / 2 - t / 2,
    frontOuterZ: (frontLeftZ + frontRightZ) / 2,
    leftJogW: Math.abs(frontLeftX - rearLeftX),
    leftJogX: (frontLeftX + rearLeftX) / 2,
    rightJogW: Math.abs(frontRightX - rearRightX),
    rightJogX: (frontRightX + rearRightX) / 2,
  };
}

function createWalls(helpers, materials) {
  const { wallHeight, wallThickness: t, gateWidth } = CASTLE;
  const layout = getCurtainLayout();
  const wallY = layout.wallY;

  helpers.createBlock(
    layout.frontLeftSegW,
    wallHeight,
    t,
    layout.frontLeftSegX,
    wallY,
    layout.frontLeftWallZ,
    materials.wall,
  );
  helpers.createBlock(
    layout.frontRightSegW,
    wallHeight,
    t,
    layout.frontRightSegX,
    wallY,
    layout.frontRightWallZ,
    materials.wall,
  );

  const lintelHeight = wallHeight - CASTLE.gateHeight;
  helpers.createBlock(
    gateWidth,
    lintelHeight,
    t,
    0,
    CASTLE.gateHeight + lintelHeight / 2,
    layout.gateZ,
    materials.wall,
  );

  helpers.createBlock(
    layout.backWidth,
    wallHeight,
    t,
    layout.backCenterX,
    wallY,
    layout.backZ,
    materials.wall,
  );

  helpers.createBlock(
    t,
    wallHeight,
    layout.outerFrontLeftLength,
    layout.frontLeftX,
    wallY,
    layout.outerFrontLeftCenterZ,
    materials.wall,
  );
  helpers.createBlock(
    t,
    wallHeight,
    layout.stubLeftLength,
    layout.backLeftX,
    wallY,
    layout.stubLeftCenterZ,
    materials.wall,
  );
  helpers.createBlock(
    t,
    wallHeight,
    layout.frontRightLength,
    layout.frontRightX,
    wallY,
    layout.frontRightCenterZ,
    materials.wall,
  );
  helpers.createBlock(
    t,
    wallHeight,
    layout.backLeftLength,
    layout.backLeftX,
    wallY,
    layout.backCenterZ,
    materials.wall,
  );
  helpers.createBlock(
    t,
    wallHeight,
    layout.backRightLength,
    layout.backRightX,
    wallY,
    layout.backCenterZ,
    materials.wall,
  );

  if (layout.leftJogW > 0.05) {
    helpers.createBlock(
      layout.leftJogW,
      wallHeight,
      t,
      layout.leftJogX,
      wallY,
      0,
      materials.wall,
    );
    helpers.createBlock(
      layout.leftJogW,
      wallHeight,
      t,
      layout.leftJogX,
      wallY,
      layout.leftFrontJogZ,
      materials.wall,
    );
  }
  if (layout.rightJogW > 0.05) {
    helpers.createBlock(
      layout.rightJogW,
      wallHeight,
      t,
      layout.rightJogX,
      wallY,
      0,
      materials.wall,
    );
  }
}

/**
 * Towers sit outside the curtain walls: four round towers at the corners,
 * two parallelepiped towers at the midpoints of the sides, and one
 * rectangular tower at the middle of the rear wall.
 */
function createTowers(helpers, materials) {
  const radius = CASTLE.towerDiameter / 2;
  const cornerOut = radius - CASTLE.towerOverlapCorners;
  const sideOut = radius - CASTLE.towerOverlapSide;
  const rearOut = CASTLE.rearTowerDepth / 2 - CASTLE.towerOverlapRear;
  const {
    frontLeftX,
    frontRightX,
    frontLeftZ,
    frontRightZ,
    rearLeftX,
    rearRightX,
    rearZ,
  } = CASTLE;

  createRoundTower(
    helpers,
    materials,
    rearLeftX - cornerOut,
    frontLeftZ + cornerOut,
  );
  createRoundTower(
    helpers,
    materials,
    frontRightX + cornerOut,
    frontRightZ + cornerOut,
  );
  createRoundTower(
    helpers,
    materials,
    rearLeftX - cornerOut,
    rearZ - cornerOut,
  );
  createRoundTower(
    helpers,
    materials,
    rearRightX + cornerOut,
    rearZ - cornerOut,
  );

  createSquareTower(helpers, materials, rearLeftX - sideOut, 0);
  createSquareTower(helpers, materials, rearRightX + sideOut, 0);
  createRearTower(helpers, materials, 0, rearZ - rearOut);
}

function createRoundTower(helpers, materials, x, z) {
  const radius = CASTLE.towerDiameter / 2;
  helpers.createCylinder(radius, CASTLE.towerHeight, x, z, materials.tower);
  addTowerFloor(helpers, materials, x, z, radius);
  addRoundParapet(helpers, materials, x, z, radius);
}

function createSquareTower(helpers, materials, x, z) {
  const size = CASTLE.towerDiameter;
  helpers.createBlock(
    size,
    CASTLE.towerHeight,
    size,
    x,
    CASTLE.towerHeight / 2,
    z,
    materials.tower,
  );
  addRectTowerFloor(helpers, materials, x, z, size, size);
  addRectParapet(helpers, materials, x, z, size, size);
}

function createRearTower(helpers, materials, x, z) {
  const sizeX = CASTLE.rearTowerWidth;
  const sizeZ = CASTLE.rearTowerDepth;
  helpers.createBlock(
    sizeX,
    CASTLE.towerHeight,
    sizeZ,
    x,
    CASTLE.towerHeight / 2,
    z,
    materials.tower,
  );
  addRectTowerFloor(helpers, materials, x, z, sizeX, sizeZ);
  addRectParapet(helpers, materials, x, z, sizeX, sizeZ);
}

/**
 * Three separate gatehouse objects: L-shaped towers flanking the gate
 * (cutout on the outer-front corner) and a rear tower on the courtyard
 * side that overlaps them in plan so they read as one block.
 */
function createGateTowers(parent, helpers, materials) {
  const left = new THREE.Group();
  left.name = 'GateTowerLeft';
  parent.add(left);
  createFlankingGateTower(helpers, materials, left, -1);

  const right = new THREE.Group();
  right.name = 'GateTowerRight';
  parent.add(right);
  createFlankingGateTower(helpers, materials, right, 1);

  const rear = new THREE.Group();
  rear.name = 'GateTowerRear';
  parent.add(rear);
  createGateTowerRear(helpers, materials, rear);
}

function createFlankingGateTower(helpers, materials, group, side) {
  const {
    gateWidth,
    gateTowerHeight: height,
    gateTowerBodyWidth: bodyW,
    gateTowerWingWidth: wingW,
    gateTowerBodyDepth: bodyD,
    gateTowerWingDepth: wingD,
  } = CASTLE;
  const layout = getCurtainLayout();
  const wallBackZ = layout.frontOuterZ - layout.t;
  const bodyX = side * (gateWidth / 2 + bodyW / 2);
  const bodyZ = wallBackZ + bodyD / 2;
  const wingX = side * (gateWidth / 2 + wingW / 2);
  const wingZ = wallBackZ + wingD / 2;

  addGateTowerBlock(
    helpers,
    materials,
    group,
    bodyX,
    bodyZ,
    bodyW,
    bodyD,
    height,
  );
  addGateTowerBlock(
    helpers,
    materials,
    group,
    wingX,
    wingZ,
    wingW,
    wingD,
    height,
  );
}

function createGateTowerRear(helpers, materials, group) {
  const {
    gateWidth,
    gateHeight,
    gateTowerHeight: height,
    gateTowerRearWidth: width,
    gateTowerRearDepth: depth,
  } = CASTLE;
  const curtainZ = getCurtainLayout().frontOuterZ;
  const z = curtainZ - depth / 2;
  const pierW = (width - gateWidth) / 2;
  const pierX = gateWidth / 2 + pierW / 2;
  const lintelH = height - gateHeight;

  const left = helpers.createBlock(
    pierW,
    height,
    depth,
    -pierX,
    height / 2,
    z,
    materials.tower,
  );
  const right = helpers.createBlock(
    pierW,
    height,
    depth,
    pierX,
    height / 2,
    z,
    materials.tower,
  );
  const lintel = helpers.createBlock(
    gateWidth,
    lintelH,
    depth,
    0,
    gateHeight + lintelH / 2,
    z,
    materials.tower,
  );
  const floor = addRectTowerFloor(helpers, materials, 0, z, width, depth);
  const parapet = addRectParapet(helpers, materials, 0, z, width, depth);
  group.add(left, right, lintel, floor, ...parapet);
}

function addGateTowerBlock(
  helpers,
  materials,
  group,
  x,
  z,
  sizeX,
  sizeZ,
  height,
) {
  const body = helpers.createBlock(
    sizeX,
    height,
    sizeZ,
    x,
    height / 2,
    z,
    materials.tower,
  );
  const floor = addRectTowerFloor(helpers, materials, x, z, sizeX, sizeZ);
  const parapet = addRectParapet(helpers, materials, x, z, sizeX, sizeZ);
  group.add(body, floor, ...parapet);
}

function addTowerFloor(helpers, materials, x, z, radius) {
  const thickness = CASTLE.towerFloorThickness;
  const y = CASTLE.towerHeight + thickness / 2;
  const floor = helpers.createCylinder(
    radius,
    thickness,
    x,
    z,
    materials.platform,
  );
  floor.position.y = y;
}

function addRectTowerFloor(helpers, materials, x, z, sizeX, sizeZ) {
  const thickness = CASTLE.towerFloorThickness;
  return helpers.createBlock(
    sizeX,
    thickness,
    sizeZ,
    x,
    CASTLE.towerHeight + thickness / 2,
    z,
    materials.platform,
  );
}

function addRoundParapet(helpers, materials, x, z, radius) {
  const { towerParapetHeight: height, towerParapetThickness: thickness } =
    CASTLE;
  const y = CASTLE.towerHeight + CASTLE.towerFloorThickness;
  const segments = 16;
  const ringR = radius - thickness / 2;
  const chord = 2 * ringR * Math.tan(Math.PI / segments) + 0.04;

  for (let i = 0; i < segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    const bx = x + Math.cos(angle) * ringR;
    const bz = z + Math.sin(angle) * ringR;
    const segment = helpers.createBlock(
      thickness,
      height,
      chord,
      bx,
      y + height / 2,
      bz,
      materials.tower,
    );
    segment.rotation.y = -angle;
  }
}

function addRectParapet(helpers, materials, x, z, sizeX, sizeZ) {
  const { towerParapetHeight: height, towerParapetThickness: thickness } =
    CASTLE;
  const y = CASTLE.towerHeight + CASTLE.towerFloorThickness + height / 2;
  const halfX = sizeX / 2;
  const halfZ = sizeZ / 2;
  const innerZ = sizeZ - 2 * thickness;

  return [
    helpers.createBlock(
      sizeX,
      height,
      thickness,
      x,
      y,
      z + halfZ - thickness / 2,
      materials.tower,
    ),
    helpers.createBlock(
      sizeX,
      height,
      thickness,
      x,
      y,
      z - halfZ + thickness / 2,
      materials.tower,
    ),
    helpers.createBlock(
      thickness,
      height,
      innerZ,
      x + halfX - thickness / 2,
      y,
      z,
      materials.tower,
    ),
    helpers.createBlock(
      thickness,
      height,
      innerZ,
      x - halfX + thickness / 2,
      y,
      z,
      materials.tower,
    ),
  ];
}

function createMainGate(helpers, materials, doorSystem) {
  const z = getCurtainLayout().gateZ;
  const doorway = helpers.createDoors({
    x: 0,
    z,
    width: CASTLE.gateWidth,
    height: CASTLE.gateHeight,
    thickness: CASTLE.gateThickness,
    facing: 'south',
    material: materials.door,
  });
  doorSystem.registerDoor({
    triggerPoint: doorway.triggerPoint,
    triggerDistance: DOOR.gateTriggerDistance,
    leaves: doorway.leaves,
  });
  return doorway;
}

function createCauseway(helpers, materials) {
  const height = CASTLE.causewayHeight;
  const length = CASTLE.causewayLength;
  const width = CASTLE.gateWidth;
  const wallOuterZ = getCurtainLayout().frontOuterZ;
  const walkY = height / 2;
  const walkZ = wallOuterZ + length / 2;

  helpers.createBlock(
    width,
    height,
    length,
    0,
    walkY,
    walkZ,
    materials.platform,
  );

  const padRadius = CASTLE.causewayPadRadius;
  const padZ = wallOuterZ + length + padRadius - 2;
  helpers.createCylinder(padRadius, height, 0, padZ, materials.platform);
}

function createWallTopAccess(helpers, materials) {
  addWallWalk(helpers, materials);

  const stairX =
    CASTLE.rearLeftX + CASTLE.wallThickness + STAIR.width / 2 - 0.4;
  const startZ = CASTLE.rearZ + CASTLE.wallThickness + 1.5;
  const targetHeight = CASTLE.wallHeight + CASTLE.wallWalkThickness;

  helpers.createStairsToHeight({
    x: stairX,
    z: startZ,
    targetHeight,
    material: materials.platform,
    axis: 'z',
    sign: 1,
  });
}

function addWallWalk(helpers, materials) {
  const capT = CASTLE.wallWalkThickness;
  const y = CASTLE.wallHeight + capT / 2;
  const t = CASTLE.wallThickness;
  const layout = getCurtainLayout();
  const mat = materials.platform;

  helpers.createBlock(
    layout.frontLeftSegW,
    capT,
    t,
    layout.frontLeftSegX,
    y,
    layout.frontLeftWallZ,
    mat,
  );
  helpers.createBlock(
    layout.frontRightSegW,
    capT,
    t,
    layout.frontRightSegX,
    y,
    layout.frontRightWallZ,
    mat,
  );
  helpers.createBlock(
    layout.backWidth,
    capT,
    t,
    layout.backCenterX,
    y,
    layout.backZ,
    mat,
  );
  helpers.createBlock(
    t,
    capT,
    layout.outerFrontLeftLength,
    layout.frontLeftX,
    y,
    layout.outerFrontLeftCenterZ,
    mat,
  );
  helpers.createBlock(
    t,
    capT,
    layout.stubLeftLength,
    layout.backLeftX,
    y,
    layout.stubLeftCenterZ,
    mat,
  );
  helpers.createBlock(
    t,
    capT,
    layout.frontRightLength,
    layout.frontRightX,
    y,
    layout.frontRightCenterZ,
    mat,
  );
  helpers.createBlock(
    t,
    capT,
    layout.backLeftLength,
    layout.backLeftX,
    y,
    layout.backCenterZ,
    mat,
  );
  helpers.createBlock(
    t,
    capT,
    layout.backRightLength,
    layout.backRightX,
    y,
    layout.backCenterZ,
    mat,
  );
  if (layout.leftJogW > 0.05) {
    helpers.createBlock(layout.leftJogW, capT, t, layout.leftJogX, y, 0, mat);
    helpers.createBlock(
      layout.leftJogW,
      capT,
      t,
      layout.leftJogX,
      y,
      layout.leftFrontJogZ,
      mat,
    );
  }
  if (layout.rightJogW > 0.05) {
    helpers.createBlock(layout.rightJogW, capT, t, layout.rightJogX, y, 0, mat);
  }
}
