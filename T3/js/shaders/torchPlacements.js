import * as THREE from 'three';
import { CASTLE, PORTAL, PORTICO, ROUND_TOWER } from '../config.js';

const PORTAL_CENTER = new THREE.Vector3();
const PEDESTAL_CENTER = new THREE.Vector3();
const OUTWARD = new THREE.Vector3();

/**
 * Where every torch goes, and which way it faces.
 *
 * The assignment is specific about the list: "teremos tochas em todas as
 * partes internas (construções internas, torres cilíndricas, torres
 * centrais), no pórtico de entrada (duas) e em cada um dos pedestais".
 * This file is the single place that answers it, and it answers in data:
 * adding a torch is adding one entry, with no change to torchSystem.js.
 *
 * Most anchors are *derived* from the castle's own config rather than
 * typed in as world coordinates. That is deliberate - the castle's layout
 * is someone else's file, and a hard-coded torch would silently end up
 * inside a wall the first time a tower moved. Only the two interior
 * buildings are placed by hand, because "a nice spot on that wall" is a
 * judgement no formula makes for you.
 *
 * Convention: a torch is authored with its arm along local +Z, so
 * `rotationY` is the angle that turns +Z into the direction the arm should
 * stick out towards. Rotating by t maps +Z to (sin t, 0, cos t).
 *
 * Every `y` below is the BOTTOM of the bracket, not where it meets the
 * wall: loadObjModel leaves the imported model standing on its own local
 * y = 0. With SHADERS.torch.height at 0.6, the plate touches the wall
 * between y + 0.09 and y + 0.36, and the basket ends up at y + 0.56.
 */

/** Inner radius of a round tower's chamber, and the floor it stands on. */
const TOWER_RADIUS = CASTLE.towerDiameter / 2;
const TOWER_INNER_RADIUS = TOWER_RADIUS - ROUND_TOWER.wallThickness;
const TOWER_FLOOR_Y = CASTLE.wallHeight + CASTLE.wallWalkThickness + ROUND_TOWER.floorOffset;

/**
 * How far off the door axis a round tower torch is shifted, in radians.
 *
 * It cannot sit at doorAngle + PI, which is the obvious spot: that is
 * exactly where the middle arrow slit is. roundTower.js carves them at
 * doorAngle + PI + ROUND_TOWER.slitAngles, which is {-0.9, 0, +0.9}, and
 * the upper trio spans y 8.86 to 10.61 - so a torch there is mounted
 * inside the window, bracket and basket both, floating in the opening.
 *
 * 0.45 is halfway between the middle slit and the next one: 0.81 m of arc
 * clear of either, verified clear of the staircase in all four towers,
 * and still essentially facing whoever walks through the door.
 */
const TOWER_SLIT_CLEARANCE = 0.45;

/** Rooftop height shared by the square side towers and the rear tower. */
const TOWER_ROOF_Y = CASTLE.towerHeight + CASTLE.towerFloorThickness;

/**
 * Builds the whole list. Takes the portal because the four pedestal
 * torches are read from the pedestals' actual world positions instead of
 * being re-derived from PORTAL.position - that way they follow the portal
 * if anyone moves it.
 *
 * @param {import('../systems/portalSystem.js').PortalSystem} portalSystem
 * @returns {Array<{x: number, y: number, z: number, rotationY: number}>}
 */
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

/**
 * Two per interior building, on the inside faces of the north and east
 * walls. Both buildings are 5 m to the eaves, so 2.4 m puts the flame
 * above head height without touching the roof slab.
 *
 * Coordinates come from the two createBuilding() calls in
 * world/castleInterior.js: building A at (-3, -14), 10 x 12, and building
 * B at (11, 4), 8 x 12, both with 0.45 m walls. The numbers below are the
 * inner faces of those walls, pulled in far enough for the bracket.
 */
function interiorBuildingTorches() {
   return [
      // Building A - interior spans x [-7.55, 1.55], z [-19.55, -8.45].
      { x: -3, y: 1.95, z: -19.3, rotationY: 0 },
      { x: 1.3, y: 1.95, z: -14, rotationY: -Math.PI / 2 },
      // Building B - interior spans x [7.45, 14.55], z [-1.55, 9.55].
      { x: 11, y: 1.95, z: -1.3, rotationY: 0 },
      { x: 14.3, y: 1.95, z: 4, rotationY: -Math.PI / 2 },
   ];
}

/**
 * One inside each of the four corner towers, on the chamber wall directly
 * across from the door, so it is the first thing lit when the player walks
 * in rather than something behind them.
 *
 * Mirrors the placement maths in world/roundTower.js: the same four
 * centres, the same doorAngle derived from which corner the tower sits in.
 */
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
      // Opposite the door, nudged off the slit axis - see the comment on
      // TOWER_SLIT_CLEARANCE.
      const wallAngle = doorAngle + Math.PI + TOWER_SLIT_CLEARANCE;

      return {
         x: x + Math.sin(wallAngle) * wallRadius,
         y: TOWER_FLOOR_Y + 1.75,
         z: z + Math.cos(wallAngle) * wallRadius,
         // The arm points back at the tower's centre, which is the
         // opposite of the wall direction: wallAngle + PI. The two PIs
         // cancel, so what is left is the door angle plus the same
         // clearance the wall position was shifted by.
         rotationY: doorAngle + TOWER_SLIT_CLEARANCE,
      };
   });
}

/**
 * The three non-corner towers - two square ones halfway along the side
 * curtains and the rear tower. Those are solid blocks with no chamber, so
 * the only "inside" they have is their rooftop platform.
 *
 * Each one is bracketed against the INNER FACE OF THE ROOFTOP PARAPET,
 * not stood in the middle of the roof. The asset is a wall bracket, and
 * the parapet is the only real surface up here for its mounting plate:
 * addRectParapet in castleExterior.js builds it 0.35 thick around the
 * roof edge, spanning y 10.2 to 11.3, so a torch standing on the roof at
 * 10.2 mounts flush against it. In the middle of the roof the same
 * bracket would read as floating, plate against nothing.
 *
 * The chosen face is the outer one, so the arm reaches in over the
 * courtyard rather than out over the drop.
 */
function centralTowerTorches() {
   const sideOut = TOWER_RADIUS - CASTLE.towerOverlapSide;
   const rearOut = CASTLE.rearTowerDepth / 2 - CASTLE.towerOverlapRear;
   const y = TOWER_ROOF_Y;

   // Distance from a tower centre to the inner face of its parapet.
   const squareInset = CASTLE.towerDiameter / 2 - CASTLE.towerParapetThickness;
   const rearInset = CASTLE.rearTowerDepth / 2 - CASTLE.towerParapetThickness;

   return [
      // West side tower: plate on the -X parapet, arm reaching +X inwards.
      { x: CASTLE.rearLeftX - sideOut - squareInset, y, z: 0, rotationY: Math.PI / 2 },
      // East side tower: plate on the +X parapet, arm reaching -X inwards.
      { x: CASTLE.rearRightX + sideOut + squareInset, y, z: 0, rotationY: -Math.PI / 2 },
      // Rear tower: plate on the -Z parapet, arm reaching +Z inwards.
      { x: 0, y, z: CASTLE.rearZ - rearOut - rearInset, rotationY: 0 },
   ];
}

/**
 * The two the assignment asks for by name, flanking the entrance arch on
 * its outer face so they read on the approach across the causeway.
 */
function porticoTorches() {
   const x = PORTICO.openingWidth / 2 + 0.45;
   const z = PORTICO.centerZ + PORTICO.depth / 2 + 0.1;

   return [
      { x: -x, y: 2.15, z, rotationY: 0 },
      { x, y: 2.15, z, rotationY: 0 },
   ];
}

/**
 * One per pedestal. "Pensem no melhor posicionamento neste caso", says the
 * assignment, and the answer is bracketed onto each pedestal's own OUTER
 * face - the side pointing away from the hatch.
 *
 * Not on top of the wedge: that is where the key sits, and a flame there
 * would cover the one object the player needs to see. Not on the courtyard
 * side either, because that is where the player walks in from and
 * PORTAL.approachDistance is only 1.75 m. On the outer face the flame
 * backlights the key, blocks nothing, and the four of them draw the circle
 * of the portal on the ground.
 *
 * Mounted on the pedestal rather than on a free-standing post nearby,
 * because the asset is a wall bracket: its mounting plate needs a real
 * surface to sit against, and out here the pedestal box is the only one.
 *
 * @param {import('../systems/portalSystem.js').PortalSystem} portalSystem
 */
function pedestalTorches(portalSystem) {
   if (!portalSystem) return [];

   portalSystem.group.getWorldPosition(PORTAL_CENTER);

   return portalSystem.pedestals.map((pedestal) => {
      pedestal.group.getWorldPosition(PEDESTAL_CENTER);

      // Radially outwards from the hatch, flattened to the ground plane.
      OUTWARD.subVectors(PEDESTAL_CENTER, PORTAL_CENTER).setY(0).normalize();

      // Half the pedestal's depth plus a sliver puts the plate flat
      // against its outer face. The pedestal is turned to face the hatch
      // (portalSystem does a lookAt), so that face is exactly the outward
      // direction computed above.
      const offset = PORTAL.baseDepth / 2 + 0.02;

      return {
         x: PEDESTAL_CENTER.x + OUTWARD.x * offset,
         // Low on the 1.2 m base, so the basket sits below the key and
         // lights it from underneath instead of standing in front of it.
         y: PORTAL_CENTER.y + 0.48,
         z: PEDESTAL_CENTER.z + OUTWARD.z * offset,
         // Away from the mounting surface, like every other bracket here.
         rotationY: Math.atan2(OUTWARD.x, OUTWARD.z),
      };
   });
}
