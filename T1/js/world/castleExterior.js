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
  createMainGate(helpers, materials, doorSystem);
  createCauseway(helpers, materials);
  createWallTopAccess(helpers, materials);
}

function createWalls(helpers, materials) {
  const { width, depth, wallHeight, wallThickness, gateWidth } = CASTLE;
  const halfW = width / 2;
  const halfD = depth / 2;
  const wallY = wallHeight / 2;
  const t = wallThickness;

  const sideLength = depth - 2 * t;
  const frontZ = halfD - t / 2;
  const backZ = -halfD + t / 2;
  const leftX = -halfW + t / 2;
  const rightX = halfW - t / 2;
  const sideWidth = (width - gateWidth) / 2;

  helpers.createBlock(
    sideWidth,
    wallHeight,
    t,
    -gateWidth / 2 - sideWidth / 2,
    wallY,
    frontZ,
    materials.wall,
  );
  helpers.createBlock(
    sideWidth,
    wallHeight,
    t,
    gateWidth / 2 + sideWidth / 2,
    wallY,
    frontZ,
    materials.wall,
  );

  const lintelHeight = wallHeight - CASTLE.gateHeight;
  helpers.createBlock(
    gateWidth,
    lintelHeight,
    t,
    0,
    CASTLE.gateHeight + lintelHeight / 2,
    frontZ,
    materials.wall,
  );

  helpers.createBlock(width, wallHeight, t, 0, wallY, backZ, materials.wall);
  helpers.createBlock(
    t,
    wallHeight,
    sideLength,
    leftX,
    wallY,
    0,
    materials.wall,
  );
  helpers.createBlock(
    t,
    wallHeight,
    sideLength,
    rightX,
    wallY,
    0,
    materials.wall,
  );
}

/**
 * Six towers sit outside the curtain walls: four round towers at the
 * corners and two parallelepiped towers at the midpoints of the sides.
 * Only a small overlap of each tower stays inside the walls.
 */
function createTowers(helpers, materials) {
  const radius = CASTLE.towerDiameter / 2;
  const halfW = CASTLE.width / 2;
  const halfD = CASTLE.depth / 2;
  const cornerOut = radius - CASTLE.towerOverlapCorners;
  const sideOut = radius - CASTLE.towerOverlapSide;
  const cornerX = halfW + cornerOut;
  const cornerZ = halfD + cornerOut;
  const sideX = halfW + sideOut;

  createRoundTower(helpers, materials, -cornerX, cornerZ);
  createRoundTower(helpers, materials, cornerX, cornerZ);
  createRoundTower(helpers, materials, -cornerX, -cornerZ);
  createRoundTower(helpers, materials, cornerX, -cornerZ);

  createSquareTower(helpers, materials, -sideX, 0);
  createSquareTower(helpers, materials, sideX, 0);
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
  addTowerFloor(helpers, materials, x, z, size / 2, true);
  addSquareParapet(helpers, materials, x, z, size);
}

function addTowerFloor(helpers, materials, x, z, radius, isSquare = false) {
  const thickness = CASTLE.towerFloorThickness;
  const y = CASTLE.towerHeight + thickness / 2;
  if (isSquare) {
    const size = radius * 2;
    helpers.createBlock(size, thickness, size, x, y, z, materials.platform);
    return;
  }
  const floor = helpers.createCylinder(
    radius,
    thickness,
    x,
    z,
    materials.platform,
  );
  floor.position.y = y;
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

function addSquareParapet(helpers, materials, x, z, size) {
  const { towerParapetHeight: height, towerParapetThickness: thickness } =
    CASTLE;
  const y = CASTLE.towerHeight + CASTLE.towerFloorThickness + height / 2;
  const half = size / 2;
  const innerLen = size - 2 * thickness;

  helpers.createBlock(
    size,
    height,
    thickness,
    x,
    y,
    z + half - thickness / 2,
    materials.tower,
  );
  helpers.createBlock(
    size,
    height,
    thickness,
    x,
    y,
    z - half + thickness / 2,
    materials.tower,
  );
  helpers.createBlock(
    thickness,
    height,
    innerLen,
    x + half - thickness / 2,
    y,
    z,
    materials.tower,
  );
  helpers.createBlock(
    thickness,
    height,
    innerLen,
    x - half + thickness / 2,
    y,
    z,
    materials.tower,
  );
}

function createMainGate(helpers, materials, doorSystem) {
  const z = CASTLE.depth / 2 - CASTLE.wallThickness / 2;
  const doorway = helpers.createFrenchDoors({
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
  const wallOuterZ = CASTLE.depth / 2;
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

  const wallInnerX = -CASTLE.width / 2 + CASTLE.wallThickness;
  const stairX = wallInnerX + STAIR.width / 2 - 0.4;
  const startZ = CASTLE.depth / 2 - CASTLE.wallThickness - 1.5;
  const targetHeight = CASTLE.wallHeight + CASTLE.wallWalkThickness;

  helpers.createStairsToHeight({
    x: stairX,
    z: startZ,
    targetHeight,
    material: materials.platform,
    axis: 'z',
    sign: -1,
  });
}

function addWallWalk(helpers, materials) {
  const capT = CASTLE.wallWalkThickness;
  const y = CASTLE.wallHeight + capT / 2;
  const { width, depth, wallThickness: t, gateWidth } = CASTLE;
  const halfW = width / 2;
  const halfD = depth / 2;
  const frontZ = halfD - t / 2;
  const backZ = -halfD + t / 2;
  const leftX = -halfW + t / 2;
  const rightX = halfW - t / 2;
  const sideLength = depth - 2 * t;
  const sideWidth = (width - gateWidth) / 2;
  const mat = materials.platform;

  helpers.createBlock(
    sideWidth,
    capT,
    t,
    -gateWidth / 2 - sideWidth / 2,
    y,
    frontZ,
    mat,
  );
  helpers.createBlock(
    sideWidth,
    capT,
    t,
    gateWidth / 2 + sideWidth / 2,
    y,
    frontZ,
    mat,
  );
  helpers.createBlock(width, capT, t, 0, y, backZ, mat);
  helpers.createBlock(t, capT, sideLength, leftX, y, 0, mat);
  helpers.createBlock(t, capT, sideLength, rightX, y, 0, mat);
}
