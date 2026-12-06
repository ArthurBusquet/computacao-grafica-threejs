import * as THREE from 'three';
import { CASTLE, PORTAL, PORTICO, ROUND_TOWER } from '../config.js';

const PORTAL_CENTER = new THREE.Vector3();
const PEDESTAL_CENTER = new THREE.Vector3();
const OUTWARD = new THREE.Vector3();

const TOWER_RADIUS = CASTLE.towerDiameter / 2;
const TOWER_INNER_RADIUS = TOWER_RADIUS - ROUND_TOWER.wallThickness;
const TOWER_FLOOR_Y = CASTLE.wallHeight + CASTLE.wallWalkThickness + ROUND_TOWER.floorOffset;

const TOWER_SLIT_CLEARANCE = 0.45;

const TOWER_ROOF_Y = CASTLE.towerHeight + CASTLE.towerFloorThickness;

export function buildTorchPlacements(portalSystem) {
   return [
      ...interiorBuildingTorches(),
      ...roundTowerTorches(),
      ...centralTowerTorches(),
      ...porticoTorches(),
      ...wallWalkStairTorches(),
      ...pedestalTorches(portalSystem),
   ];
}

function wallWalkStairTorches() {
   const wallFaceX = CASTLE.rearLeftX + CASTLE.wallThickness;
   const stairStartZ = CASTLE.rearZ + CASTLE.wallThickness + 1.5;

   return [{ x: wallFaceX + 0.12, y: 1.95, z: stairStartZ + 1, rotationY: Math.PI / 2 }];
}

function interiorBuildingTorches() {
   return [
      { x: -3, y: 1.95, z: -19.3, rotationY: 0 },
      { x: 1.3, y: 1.95, z: -14, rotationY: -Math.PI / 2 },
      { x: 11, y: 1.95, z: -1.3, rotationY: 0 },
      { x: 14.3, y: 1.95, z: 4, rotationY: -Math.PI / 2 },
   ];
}

function roundTowerTorches() {
   const cornerOut = TOWER_RADIUS - CASTLE.towerOverlapCorners;
   const wallRadius = TOWER_INNER_RADIUS - 0.25;

   const centres = [
      { x: CASTLE.rearLeftX - cornerOut, z: CASTLE.frontLeftZ + cornerOut },
      { x: CASTLE.frontRightX + cornerOut, z: CASTLE.frontRightZ + cornerOut },
      { x: CASTLE.rearLeftX - cornerOut, z: CASTLE.rearZ - cornerOut },
      { x: CASTLE.rearRightX + cornerOut, z: CASTLE.rearZ - cornerOut },
   ];

   return centres.map(({ x, z }) => {
      const doorAngle = Math.atan2(-Math.sign(x), -Math.sign(z));
      const wallAngle = doorAngle + Math.PI + TOWER_SLIT_CLEARANCE;

      return {
         x: x + Math.sin(wallAngle) * wallRadius,
         y: TOWER_FLOOR_Y + 1.75,
         z: z + Math.cos(wallAngle) * wallRadius,
         rotationY: doorAngle + TOWER_SLIT_CLEARANCE,
      };
   });
}

function centralTowerTorches() {
   const sideOut = TOWER_RADIUS - CASTLE.towerOverlapSide;
   const rearOut = CASTLE.rearTowerDepth / 2 - CASTLE.towerOverlapRear;
   const y = TOWER_ROOF_Y;

   const squareInset = CASTLE.towerDiameter / 2 - CASTLE.towerParapetThickness;
   const rearInset = CASTLE.rearTowerDepth / 2 - CASTLE.towerParapetThickness;

   return [
      { x: CASTLE.rearLeftX - sideOut - squareInset, y, z: 0, rotationY: Math.PI / 2 },
      { x: CASTLE.rearRightX + sideOut + squareInset, y, z: 0, rotationY: -Math.PI / 2 },
      { x: 0, y, z: CASTLE.rearZ - rearOut - rearInset, rotationY: 0 },
   ];
}

function porticoTorches() {
   const x = PORTICO.openingWidth / 2 + 0.45;
   const z = PORTICO.centerZ + PORTICO.depth / 2 + 0.1;

   return [
      { x: -x, y: 2.15, z, rotationY: 0 },
      { x, y: 2.15, z, rotationY: 0 },
   ];
}

function pedestalTorches(portalSystem) {
   if (!portalSystem) return [];

   portalSystem.group.getWorldPosition(PORTAL_CENTER);

   return portalSystem.pedestals.map((pedestal) => {
      pedestal.group.getWorldPosition(PEDESTAL_CENTER);

      OUTWARD.subVectors(PEDESTAL_CENTER, PORTAL_CENTER).setY(0).normalize();

      const offset = PORTAL.baseDepth / 2 + 0.02;

      return {
         x: PEDESTAL_CENTER.x + OUTWARD.x * offset,
         y: PORTAL_CENTER.y + 0.48,
         z: PEDESTAL_CENTER.z + OUTWARD.z * offset,
         rotationY: Math.atan2(OUTWARD.x, OUTWARD.z),
      };
   });
}
