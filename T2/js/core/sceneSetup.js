import * as THREE from 'three';
import {
   initRenderer,
   initDefaultBasicLight,
   setDefaultMaterial,
   createGroundPlaneXZ,
} from '../../../libs/util/util.js';
import { WORLD } from '../config.js';

/**
 * Assembles the pieces every scene in this project needs: the WebGL
 * renderer, the scene graph root, the default basic light, the default
 * material and the large ground plane the castle will be built on top of.
 *
 * Mirrors the setup used across examples/basicScene.js (initRenderer,
 * initDefaultBasicLight, setDefaultMaterial), wrapped in a single function
 * so main.js can stay focused on orchestrating the game's systems instead
 * of repeating this boilerplate.
 *
 * @returns {{scene: THREE.Scene, renderer: THREE.WebGLRenderer, light: THREE.Light, defaultMaterial: THREE.Material, groundPlane: THREE.Mesh}}
 */
export function createScene() {
   const scene = new THREE.Scene();
   const renderer = initRenderer(WORLD.backgroundColor);
   const light = initDefaultBasicLight(scene);
   const defaultMaterial = setDefaultMaterial(WORLD.defaultMaterialColor);

   // Large plane the castle will be modeled on top of (Etapa: Modelagem do ambiente).
   const groundPlane = createGroundPlaneXZ(WORLD.groundSize, WORLD.groundSize);
   scene.add(groundPlane);

   return { scene, renderer, light, defaultMaterial, groundPlane };
}
