import * as THREE from 'three';
import { ARROW_SLIT, CASTLE, DOOR, PORTICO, STAIR, WALL_WALK } from '../config.js';
import { carve, createArchCutter, createCollider } from './csgTools.js';
import { createRoundTower } from './roundTower.js';

/**
 * Rectangular curtain walls with arrow slits, six outward-projecting towers,
 * arched portico, main gate and a climb up to the wall-walk.
 *
 * @param {THREE.Object3D} _parent castle group the helpers already add meshes to
 * @param {ReturnType<import('./castleHelpers.js').createHelpers>} helpers
 * @param {Record<string, THREE.Material>} materials
 */
export function buildCastleExterior(_parent, helpers, materials, doorSystem) {
  createWalls(helpers, materials);
  createTowers(_parent, helpers, materials);
  createGateTowers(_parent, helpers, materials);
  createPortico(_parent, materials);
  createMainGate(helpers, materials, doorSystem);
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

function carveWallSlitsAlongX(wall, xPositions) {
  const depth = CASTLE.wallThickness + 1;
  const cutters = xPositions.map((x) =>
    createArchCutter(
      ARROW_SLIT.width,
      ARROW_SLIT.straightHeight,
      depth,
      x,
      ARROW_SLIT.wallBaseY,
      wall.position.z,
    ),
  );
  return carve(wall, cutters);
}

function carveWallSlitsAlongZ(wall, zPositions) {
  const depth = CASTLE.wallThickness + 1;
  const cutters = zPositions.map((z) =>
    createArchCutter(
      ARROW_SLIT.width,
      ARROW_SLIT.straightHeight,
      depth,
      wall.position.x,
      ARROW_SLIT.wallBaseY,
      z,
      Math.PI / 2,
    ),
  );
  return carve(wall, cutters);
}

function createTowerSlits(x, z, rotationY) {
  return ARROW_SLIT.towerBaseYs.map((baseY) =>
    createArchCutter(
      ARROW_SLIT.width,
      ARROW_SLIT.straightHeight,
      ARROW_SLIT.towerCutterDepth,
      x,
      baseY,
      z,
      rotationY,
    ),
  );
}

function createWalls(helpers, materials) {
  const { wallHeight, wallThickness: t, gateWidth } = CASTLE;
  const layout = getCurtainLayout();
  const wallY = layout.wallY;

  carveWallSlitsAlongX(
    helpers.createBlock(
      layout.frontLeftSegW,
      wallHeight,
      t,
      layout.frontLeftSegX,
      wallY,
      layout.frontLeftWallZ,
      materials.wall,
    ),
    [-16, -12],
  );
  carveWallSlitsAlongX(
    helpers.createBlock(
      layout.frontRightSegW,
      wallHeight,
      t,
      layout.frontRightSegX,
      wallY,
      layout.frontRightWallZ,
      materials.wall,
    ),
    [12, 16],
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

  carveWallSlitsAlongX(
    helpers.createBlock(
      layout.backWidth,
      wallHeight,
      t,
      layout.backCenterX,
      wallY,
      layout.backZ,
      materials.wall,
    ),
    [-15, -9, 9, 15],
  );

  carveWallSlitsAlongZ(
    helpers.createBlock(
      t,
      wallHeight,
      layout.outerFrontLeftLength,
      layout.frontLeftX,
      wallY,
      layout.outerFrontLeftCenterZ,
      materials.wall,
    ),
    [7, 13],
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
  carveWallSlitsAlongZ(
    helpers.createBlock(
      t,
      wallHeight,
      layout.frontRightLength,
      layout.frontRightX,
      wallY,
      layout.frontRightCenterZ,
      materials.wall,
    ),
    [8, 16],
  );
  carveWallSlitsAlongZ(
    helpers.createBlock(
      t,
      wallHeight,
      layout.backLeftLength,
      layout.backLeftX,
      wallY,
      layout.backCenterZ,
      materials.wall,
    ),
    [-16, -8],
  );
  carveWallSlitsAlongZ(
    helpers.createBlock(
      t,
      wallHeight,
      layout.backRightLength,
      layout.backRightX,
      wallY,
      layout.backCenterZ,
      materials.wall,
    ),
    [-16, -8],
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
function createTowers(parent, helpers, materials) {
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
    parent,
    helpers,
    materials,
    rearLeftX - cornerOut,
    frontLeftZ + cornerOut,
  );
  createRoundTower(
    parent,
    helpers,
    materials,
    frontRightX + cornerOut,
    frontRightZ + cornerOut,
  );
  createRoundTower(
    parent,
    helpers,
    materials,
    rearLeftX - cornerOut,
    rearZ - cornerOut,
  );
  createRoundTower(
    parent,
    helpers,
    materials,
    rearRightX + cornerOut,
    rearZ - cornerOut,
  );

  createSquareTower(helpers, materials, rearLeftX - sideOut, 0);
  createSquareTower(helpers, materials, rearRightX + sideOut, 0);
  createRearTower(helpers, materials, 0, rearZ - rearOut);
}

function createSquareTower(helpers, materials, x, z) {
  const size = CASTLE.towerDiameter;
  const body = helpers.createBlock(
    size,
    CASTLE.towerHeight,
    size,
    x,
    CASTLE.towerHeight / 2,
    z,
    materials.tower,
  );
  carve(body, createTowerSlits(x + (Math.sign(x) * size) / 2, z, Math.PI / 2));
  addRectTowerFloor(helpers, materials, x, z, size, size);
  addRectParapet(helpers, materials, x, z, size, size);
}

function createRearTower(helpers, materials, x, z) {
  const sizeX = CASTLE.rearTowerWidth;
  const sizeZ = CASTLE.rearTowerDepth;
  const body = helpers.createBlock(
    sizeX,
    CASTLE.towerHeight,
    sizeZ,
    x,
    CASTLE.towerHeight / 2,
    z,
    materials.tower,
  );
  carve(body, createTowerSlits(x, z - sizeZ / 2, 0));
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
    createTowerSlits(wingX, wingZ + wingD / 2, 0),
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
  slits = [],
) {
  const body = carve(
    helpers.createBlock(
      sizeX,
      height,
      sizeZ,
      x,
      height / 2,
      z,
      materials.tower,
    ),
    slits,
  );
  const floor = addRectTowerFloor(helpers, materials, x, z, sizeX, sizeZ);
  const parapet = addRectParapet(helpers, materials, x, z, sizeX, sizeZ);
  group.add(body, floor, ...parapet);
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

function createPortico(parent, materials) {
  const {
    width,
    height,
    depth,
    centerZ,
    openingWidth,
    openingSpringY,
    openingBaseY,
    frameWidth,
    frameDepth,
    slitBaseY,
  } = PORTICO;

  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    materials.tower,
  );
  wall.position.set(0, height / 2, centerZ);

  const opening = createArchCutter(
    openingWidth,
    openingSpringY - openingBaseY,
    depth + 1,
    0,
    openingBaseY,
    centerZ,
  );
  const frame = createArchCutter(
    frameWidth,
    openingSpringY - openingBaseY,
    frameDepth,
    0,
    openingBaseY,
    centerZ + depth / 2,
  );
  const slit = createArchCutter(
    ARROW_SLIT.width,
    ARROW_SLIT.straightHeight,
    depth + 1,
    0,
    slitBaseY,
    centerZ,
  );

  const portico = carve(wall, [opening, frame, slit]);
  portico.userData.noCollision = true;
  parent.add(portico);

  const pierWidth = (width - openingWidth) / 2;
  const pierX = (width + openingWidth) / 4;
  const lintelHeight = height - openingSpringY;
  createCollider(parent, pierWidth, height, depth, -pierX, height / 2, centerZ);
  createCollider(parent, pierWidth, height, depth, pierX, height / 2, centerZ);
  createCollider(
    parent,
    openingWidth,
    lintelHeight,
    depth,
    0,
    openingSpringY + lintelHeight / 2,
    centerZ,
  );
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

function createWallTopAccess(helpers, materials) {
  addWallWalk(helpers, materials);
  addWallWalkLedges(helpers, materials);

  const ledgeInnerX =
    CASTLE.rearLeftX + CASTLE.wallThickness + WALL_WALK.ledgeWidth;
  const stairInnerX = ledgeInnerX + WALL_WALK.stairClearance;
  const stairX = stairInnerX + STAIR.width / 2;
  const startZ = CASTLE.rearZ + CASTLE.wallThickness + 1.5;
  const targetHeight = CASTLE.wallHeight + CASTLE.wallWalkThickness;

  const steps = helpers.createStairsToHeight({
    x: stairX,
    z: startZ,
    targetHeight,
    material: materials.platform,
    axis: 'z',
    sign: 1,
  });

  const landingDepth = 2 * STAIR.run;
  const stairEndZ = startZ + steps.length * STAIR.run;
  helpers.createBlock(
    WALL_WALK.stairClearance,
    CASTLE.wallWalkThickness,
    landingDepth,
    ledgeInnerX + WALL_WALK.stairClearance / 2,
    CASTLE.wallHeight + CASTLE.wallWalkThickness / 2,
    stairEndZ - landingDepth / 2,
    materials.platform,
  );
}

function addWallWalkLedges(helpers, materials) {
  const { wallThickness: t, leftFrontJogZ, gateTowerRearWidth } = CASTLE;
  const { ledgeWidth: width, ledgeThickness: thickness } = WALL_WALK;
  const layout = getCurtainLayout();

  const innerLeft = CASTLE.rearLeftX + t;
  const innerRight = CASTLE.rearRightX - t;
  const innerBack = CASTLE.rearZ + t;
  const innerFront = layout.frontOuterZ - t;
  const outerLeftInner = CASTLE.frontLeftX + t;
  const sideTowerEndZ = CASTLE.towerDiameter / 2;
  const gateTowerHalf = gateTowerRearWidth / 2;
  const gateTowerBackZ = layout.frontOuterZ - CASTLE.gateTowerRearDepth;
  const jogBackZ = leftFrontJogZ - t / 2;

  const ledges = [
    [innerLeft, innerRight, innerBack, innerBack + width],
    [innerLeft, innerLeft + width, innerBack + width, sideTowerEndZ],
    [outerLeftInner, innerLeft + width, sideTowerEndZ, sideTowerEndZ + width],
    [outerLeftInner, outerLeftInner + width, sideTowerEndZ + width, jogBackZ],
    [innerLeft - t, innerLeft + width, jogBackZ, leftFrontJogZ],
    [innerLeft, innerLeft + width, leftFrontJogZ, innerFront - width],
    [innerRight - width, innerRight, innerBack + width, innerFront - width],
    [innerLeft, -gateTowerHalf, innerFront - width, innerFront],
    [gateTowerHalf, innerRight, innerFront - width, innerFront],
    [-gateTowerHalf - width, -gateTowerHalf, gateTowerBackZ, innerFront - width],
    [gateTowerHalf, gateTowerHalf + width, gateTowerBackZ, innerFront - width],
    [-gateTowerHalf - width, gateTowerHalf + width, gateTowerBackZ - width, gateTowerBackZ],
  ];

  const y = CASTLE.wallHeight + CASTLE.wallWalkThickness - thickness / 2;

  for (const [minX, maxX, minZ, maxZ] of ledges) {
    helpers.createBlock(
      maxX - minX,
      thickness,
      maxZ - minZ,
      (minX + maxX) / 2,
      y,
      (minZ + maxZ) / 2,
      materials.platform,
    );
  }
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
