import * as THREE from 'three';
import { KEY, PORTAL, TEXTURES } from '../config.js';
import { createKeySphere } from './keyManager.js';
import { createTexturedMaterial } from '../world/textures.js';
import { projectWorldUVs } from '../world/uvProjection.js';

const PEDESTAL_ANCHOR = new THREE.Vector3();

export class PortalSystem {
   constructor(parent) {
      this.elapsed = 0;
      this.openAmount = 0;
      this.opening = false;

      this.group = new THREE.Group();
      this.group.name = 'Portal';
      this.group.position.copy(PORTAL.position);
      parent.add(this.group);

      const floor = createTexturedMaterial(TEXTURES.platform);
      const metal = createTexturedMaterial(TEXTURES.metal);
      const stone = createTexturedMaterial(TEXTURES.castleStone);
      const well = new THREE.MeshLambertMaterial({
         color: 'rgb(186, 120, 255)',
         transparent: true,
         opacity: 0.95,
      });
      this.columnMaterial = well.clone();
      this.columnMaterial.side = THREE.DoubleSide;
      this.columnMaterial.opacity = 0;

      this._addPad(floor, metal);
      this._addHatch(metal, well);
      this.pedestals = this._addPedestals(stone);
      projectWorldUVs(this.group);
   }

   update(delta, playerPosition, keyManager) {
      this.elapsed += delta;
      this._tryPlaceKey(playerPosition, keyManager);
      this._animate(delta);
   }

   playerReachedOpenHatch(playerPosition) {
      if (this.openAmount < 0.98) return false;
      this.group.getWorldPosition(PEDESTAL_ANCHOR);
      const dx = playerPosition.x - PEDESTAL_ANCHOR.x;
      const dz = playerPosition.z - PEDESTAL_ANCHOR.z;
      return dx * dx + dz * dz <= PORTAL.hatchRadius * PORTAL.hatchRadius;
   }

   _addPad(floor, metal) {
      const radius = PORTAL.pedestalDistance + 0.85;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.05, 32), floor);
      pad.position.y = 0.055;
      pad.receiveShadow = true;
      pad.castShadow = true;
      pad.userData.noCollision = true;
      this.group.add(pad);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(PORTAL.hatchRadius + 0.02, 0.07, 8, 28), metal);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.1;
      rim.castShadow = true;
      rim.receiveShadow = true;
      rim.userData.noCollision = true;
      rim.userData.keepUVs = true;
      this.group.add(rim);
   }

   _addHatch(metal, well) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(PORTAL.hatchRadius * 0.96, 28), well);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.07;
      disc.receiveShadow = true;
      disc.userData.noCollision = true;
      this.group.add(disc);

      this.column = new THREE.Mesh(
         new THREE.CylinderGeometry(PORTAL.hatchRadius * 0.72, PORTAL.hatchRadius * 0.9, 1, 20, 1, true),
         this.columnMaterial,
      );
      this.column.geometry.translate(0, 0.5, 0);
      this.column.position.y = 0.08;
      this.column.scale.y = 0.001;
      this.column.userData.noCollision = true;
      this.group.add(this.column);

      const leafGeometry = createHatchLeaf(PORTAL.hatchRadius * 0.98, 0.07);
      this.leafA = new THREE.Group();
      this.leafB = new THREE.Group();
      this.leafB.rotation.y = Math.PI;

      for (const hinge of [this.leafA, this.leafB]) {
         const leaf = new THREE.Mesh(leafGeometry, metal);
         leaf.castShadow = true;
         leaf.receiveShadow = true;
         leaf.userData.noCollision = true;
         hinge.add(leaf);
         hinge.position.y = 0.12;
         this.group.add(hinge);
      }
   }

   _addPedestals(stone) {
      const tile = TEXTURES.castleStone.tileSize;
      const side = createTexturedMaterial(TEXTURES.castleStone, PORTAL.baseWidth / tile, PORTAL.baseHeight / tile);
      const pedestals = [];
      for (let i = 0; i < KEY.colors.length; i++) {
         const panel = createTexturedMaterial(TEXTURES.pedestalPanels[i]);
         const angle = Math.PI / 4 + i * (Math.PI / 2);
         const pedestal = new THREE.Group();
         pedestal.position.set(
            Math.cos(angle) * PORTAL.pedestalDistance,
            0,
            Math.sin(angle) * PORTAL.pedestalDistance,
         );
         this.group.add(pedestal);
         this.group.getWorldPosition(PEDESTAL_ANCHOR);
         pedestal.lookAt(PEDESTAL_ANCHOR);

         const base = new THREE.Mesh(
            new THREE.BoxGeometry(PORTAL.baseWidth, PORTAL.baseHeight, PORTAL.baseDepth),
            [side, side, side, side, panel, panel],
         );
         base.position.y = PORTAL.baseHeight / 2;
         base.castShadow = true;
         base.receiveShadow = true;

         const wedge = new THREE.Mesh(
            createWedgeGeometry(PORTAL.baseWidth, PORTAL.baseDepth, PORTAL.wedgeRise),
            stone,
         );
         wedge.position.y = PORTAL.baseHeight;
         wedge.castShadow = true;
         wedge.receiveShadow = true;

         const outlines = [createGlowOutline(base), createGlowOutline(wedge)];
         pedestal.add(base, wedge);

         const light = new THREE.PointLight(KEY.colors[i].emissive, 0, PORTAL.placedLightDistance, 2);
         light.castShadow = false;
         pedestal.add(light);

         pedestals.push({
            group: pedestal,
            colorIndex: i,
            occupied: false,
            outlines,
            keyMesh: null,
            light,
            phase: i * 1.3,
            restY: 0,
         });
      }
      return pedestals;
   }

   _tryPlaceKey(playerPosition, keyManager) {
      let closest = null;
      let closestDistance = PORTAL.approachDistance;

      for (const pedestal of this.pedestals) {
         if (pedestal.occupied || !keyManager.hasCarriedKey(pedestal.colorIndex)) continue;
         pedestal.group.getWorldPosition(PEDESTAL_ANCHOR);
         const dx = playerPosition.x - PEDESTAL_ANCHOR.x;
         const dz = playerPosition.z - PEDESTAL_ANCHOR.z;
         const distance = Math.hypot(dx, dz);
         if (distance < closestDistance) {
            closest = pedestal;
            closestDistance = distance;
         }
      }

      if (!closest) return;

      const key = keyManager.takeCarriedKey(closest.colorIndex);
      if (!key) return;
      this._placeOn(closest, key);

      if (this.pedestals.every((pedestal) => pedestal.occupied) && !this.opening) {
         this.opening = true;
         this.sounds?.play('portal');
      }
   }

   _placeOn(pedestal, key) {
      pedestal.occupied = true;

      const spot = keySpotAboveHypotenuse();
      const mesh = createKeySphere(key.colorIndex);
      mesh.position.copy(spot);
      pedestal.group.add(mesh);
      pedestal.keyMesh = mesh;
      pedestal.restY = spot.y;

      pedestal.light.position.copy(spot);
      pedestal.light.intensity = PORTAL.placedLightIntensity;
      this.sounds?.play('keyPlace');

      for (const outline of pedestal.outlines) {
         outline.visible = true;
         outline.material.color.set(key.color);
         outline.halo.material.color.set(key.emissive);
      }
   }

   _animate(delta) {
      if (this.opening && this.openAmount < 1) {
         this.openAmount = Math.min(1, this.openAmount + delta / PORTAL.openDuration);
         const swung = 1.2 * smoothStep(this.openAmount);
         this.leafA.rotation.x = swung;
         this.leafB.rotation.x = swung;
         this.column.scale.y = 0.15 + 2.4 * smoothStep(this.openAmount);
         this.columnMaterial.opacity = 0.15 + 0.7 * this.openAmount;
      }

      for (const pedestal of this.pedestals) {
         if (!pedestal.occupied) continue;

         const pulse = 0.55 + 0.45 * Math.sin(this.elapsed * 3 + pedestal.phase);
         for (const outline of pedestal.outlines) {
            outline.material.opacity = 0.45 + 0.55 * pulse;
            outline.halo.material.opacity = 0.15 + 0.4 * pulse;
         }
         pedestal.keyMesh.position.y = pedestal.restY + Math.sin(this.elapsed * 2.2 + pedestal.phase) * 0.035;
         pedestal.light.position.y = pedestal.keyMesh.position.y;
         pedestal.light.intensity = PORTAL.placedLightIntensity * (0.75 + 0.25 * pulse);
      }
   }
}

function keySpotAboveHypotenuse() {
   const { baseHeight, baseDepth, wedgeRise, keyClearance } = PORTAL;
   const length = Math.hypot(baseDepth, wedgeRise);
   const lift = KEY.radius + keyClearance;
   return new THREE.Vector3(
      0,
      baseHeight + wedgeRise / 2 + (baseDepth / length) * lift,
      (wedgeRise / length) * lift,
   );
}

function createWedgeGeometry(width, depth, rise) {
   const shape = new THREE.Shape();
   shape.moveTo(0, 0);
   shape.lineTo(depth, 0);
   shape.lineTo(depth, rise);
   shape.closePath();

   const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
   geometry.translate(-depth / 2, 0, -width / 2);
   geometry.rotateY(Math.PI / 2);
   return geometry;
}

function createHatchLeaf(radius, thickness) {
   const shape = new THREE.Shape();
   shape.moveTo(0, 0);
   shape.absarc(0, 0, radius, 0, Math.PI, false);
   shape.lineTo(0, 0);

   const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
   geometry.translate(0, 0, -thickness / 2);
   geometry.rotateX(-Math.PI / 2);
   return geometry;
}

function createGlowOutline(mesh) {
   const edges = new THREE.EdgesGeometry(mesh.geometry, 20);
   const material = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      toneMapped: false,
   });
   const lines = new THREE.LineSegments(edges, material);
   lines.visible = false;
   lines.scale.setScalar(1.015);

   const haloMaterial = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
   });
   const halo = new THREE.LineSegments(edges, haloMaterial);
   halo.scale.setScalar(1.045);
   lines.add(halo);
   lines.halo = halo;

   mesh.add(lines);
   return lines;
}

function smoothStep(t) {
   return t * t * (3 - 2 * t);
}
