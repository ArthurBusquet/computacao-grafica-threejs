import * as THREE from 'three';
import {
   initRenderer,
   setDefaultMaterial,
   createGroundPlaneXZ,
} from '../../../libs/util/util.js';
import { WORLD } from '../config.js';

/**
 * Assembles the pieces every scene in this project needs: the WebGL
 * renderer, the scene graph root, the default material and the large
 * ground plane the castle will be built on top of. Day/night lighting is
 * not created here - DayNightSystem owns the sun, the fill and the ambient
 * light so the two don't stack.
 *
 * @returns {{scene: THREE.Scene, renderer: THREE.WebGLRenderer, defaultMaterial: THREE.Material, groundPlane: THREE.Mesh}}
 */
export function createScene() {
   const scene = new THREE.Scene();
   const renderer = initRenderer(WORLD.backgroundColor, THREE.PCFShadowMap);
   const defaultMaterial = setDefaultMaterial(WORLD.defaultMaterialColor);

   // Large plane the castle will be modeled on top of (Etapa: Modelagem do ambiente).
   const groundPlane = createGroundPlaneXZ(WORLD.groundSize, WORLD.groundSize);
   groundPlane.receiveShadow = true;
   groundPlane.castShadow = false;
   scene.add(groundPlane);

   return { scene, renderer, defaultMaterial, groundPlane };
}
