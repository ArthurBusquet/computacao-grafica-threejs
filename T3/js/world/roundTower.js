import * as THREE from 'three';
import { ARROW_SLIT, CASTLE, ROUND_TOWER } from '../config.js';
import { carve, createArchCutter, createBoxCutter, createCollider, createCsgMesh, toCsg } from './csgTools.js';

const RADIUS = CASTLE.towerDiameter / 2;
const INNER_RADIUS = RADIUS - ROUND_TOWER.wallThickness;
const FLOOR_Y = CASTLE.wallHeight + CASTLE.wallWalkThickness + ROUND_TOWER.floorOffset;
const DECK_Y = FLOOR_Y + ROUND_TOWER.stepCount * ROUND_TOWER.stepRise;
const TOP_Y = DECK_Y + ROUND_TOWER.parapetHeight;
const CUTTER_RADIUS = RADIUS - 0.2;
const STAIR_LENGTH = ROUND_TOWER.stepCount * ROUND_TOWER.stepRun;
const WELL_WIDTH = ROUND_TOWER.stairWidth + 2 * ROUND_TOWER.wellMargin;

export function createRoundTower(parent, helpers, materials, x, z) {
   const placement = {
      x,
      z,
      signX: -Math.sign(x),
      signZ: -Math.sign(z),
      doorAngle: Math.atan2(-Math.sign(x), -Math.sign(z)),
   };

   createShell(parent, materials, placement);
   createDeck(parent, materials, placement);
   createStairs(helpers, materials, placement);
   createColliders(parent, placement);
}

function radialCutterPosition({ x, z }, angle) {
   return {
      x: x + Math.sin(angle) * CUTTER_RADIUS,
      z: z + Math.cos(angle) * CUTTER_RADIUS,
   };
}

function createRadialSlit(placement, angle, baseY) {
   const { x, z } = radialCutterPosition(placement, angle);
   return createArchCutter(ARROW_SLIT.width, ARROW_SLIT.straightHeight, ROUND_TOWER.cutterDepth, x, baseY, z, angle);
}

function createCrenel(placement, angle) {
   const { x, z } = radialCutterPosition(placement, angle);
   return createBoxCutter(ROUND_TOWER.crenelWidth, 2 * ROUND_TOWER.crenelHeight, ROUND_TOWER.cutterDepth, x, TOP_Y, z, angle);
}

function createShell(parent, materials, placement) {
   const { x, z, doorAngle } = placement;

   const body = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS, RADIUS, TOP_Y, 32), materials.tower);
   body.position.set(x, TOP_Y / 2, z);

   const chamberHeight = TOP_Y - FLOOR_Y + 1;
   const chamber = new THREE.Mesh(new THREE.CylinderGeometry(INNER_RADIUS, INNER_RADIUS, chamberHeight, 32));
   chamber.position.set(x, FLOOR_Y + chamberHeight / 2, z);

   const doorPosition = radialCutterPosition(placement, doorAngle);
   const door = createArchCutter(
      ROUND_TOWER.doorWidth,
      ROUND_TOWER.doorStraightHeight,
      ROUND_TOWER.cutterDepth,
      doorPosition.x,
      FLOOR_Y,
      doorPosition.z,
      doorAngle,
   );

   const cutters = [chamber, door];

   for (const offset of ROUND_TOWER.slitAngles) {
      const angle = doorAngle + Math.PI + offset;
      cutters.push(createRadialSlit(placement, angle, ROUND_TOWER.lowerSlitY));
      cutters.push(createRadialSlit(placement, angle, FLOOR_Y + ROUND_TOWER.upperSlitOffset));
   }

   for (let i = 0; i < ROUND_TOWER.crenelCount; i++) {
      cutters.push(createCrenel(placement, doorAngle + (i * 2 * Math.PI) / ROUND_TOWER.crenelCount));
   }

   const shell = carve(body, cutters);
   shell.userData.noCollision = true;
   shell.userData.uvAxis = new THREE.Vector2(x, z);
   parent.add(shell);
}

function createDeck(parent, materials, { x, z, signX, signZ }) {
   const thickness = ROUND_TOWER.deckThickness;

   const slab = new THREE.Mesh(new THREE.CylinderGeometry(INNER_RADIUS + 0.05, INNER_RADIUS + 0.05, thickness, 32));
   slab.position.set(x, DECK_Y - thickness / 2, z);

   const wellLength = ROUND_TOWER.wellStart + RADIUS;
   const well = createBoxCutter(
      WELL_WIDTH,
      2 * thickness,
      wellLength,
      x + signX * ROUND_TOWER.stairOffset,
      DECK_Y - thickness / 2,
      z + signZ * (ROUND_TOWER.wellStart - wellLength / 2),
   );

   const deck = createCsgMesh(toCsg(slab).subtract(toCsg(well)), materials.platform);
   deck.userData.noCollision = true;
   parent.add(deck);
}

function createStairs(helpers, materials, { x, z, signX, signZ }) {
   const steps = helpers.createSimpleStairs({
      x: x + signX * ROUND_TOWER.stairOffset,
      y: FLOOR_Y,
      z: z + (signZ * STAIR_LENGTH) / 2,
      stepWidth: ROUND_TOWER.stairWidth,
      stepRise: ROUND_TOWER.stepRise,
      stepRun: ROUND_TOWER.stepRun,
      steps: ROUND_TOWER.stepCount,
      material: materials.platform,
      axis: 'z',
      sign: -signZ,
   });

   for (const step of steps) {
      step.castShadow = true;
      step.receiveShadow = true;
   }
}

function createColliders(parent, placement) {
   const { x, z } = placement;
   createCollider(parent, 2 * RADIUS, FLOOR_Y, 2 * RADIUS, x, FLOOR_Y / 2, z);
   createDeckColliders(parent, placement);
   createWallColliders(parent, placement);
}

function createDeckColliders(parent, { x, z, signX, signZ }) {
   const thickness = ROUND_TOWER.deckThickness;
   const y = DECK_Y - thickness / 2;
   const wellInner = ROUND_TOWER.stairOffset + WELL_WIDTH / 2;
   const wellOuter = WELL_WIDTH / 2 - ROUND_TOWER.stairOffset;

   const innerWidth = INNER_RADIUS - wellInner;
   createCollider(parent, innerWidth, thickness, 2 * INNER_RADIUS, x + signX * (wellInner + innerWidth / 2), y, z);

   const outerWidth = INNER_RADIUS - wellOuter;
   createCollider(parent, outerWidth, thickness, 2 * INNER_RADIUS, x - signX * (wellOuter + outerWidth / 2), y, z);

   const landingDepth = INNER_RADIUS - ROUND_TOWER.wellStart;
   createCollider(
      parent,
      WELL_WIDTH,
      thickness,
      landingDepth,
      x + signX * ROUND_TOWER.stairOffset,
      y,
      z + signZ * (ROUND_TOWER.wellStart + landingDepth / 2),
   );
}

function createWallColliders(parent, { x, z, doorAngle }) {
   const height = TOP_Y - FLOOR_Y;
   const size = ROUND_TOWER.wallColliderSize;
   const ringRadius = RADIUS - ROUND_TOWER.wallThickness / 2;

   for (let i = 0; i < ROUND_TOWER.wallColliderCount; i++) {
      const angle = doorAngle + (i * 2 * Math.PI) / ROUND_TOWER.wallColliderCount;
      const distanceToDoor = Math.abs(Math.atan2(Math.sin(angle - doorAngle), Math.cos(angle - doorAngle)));
      if (distanceToDoor < ROUND_TOWER.doorGapAngle) continue;

      createCollider(
         parent,
         size,
         height,
         size,
         x + Math.sin(angle) * ringRadius,
         FLOOR_Y + height / 2,
         z + Math.cos(angle) * ringRadius,
      );
   }
}
