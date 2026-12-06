import * as THREE from 'three';
import {
   initRenderer,
   setDefaultMaterial,
   createGroundPlaneXZ,
} from '../../../libs/util/util.js';
import { WORLD } from '../config.js';

export function createScene() {
   const scene = new THREE.Scene();
   const renderer = initRenderer(WORLD.backgroundColor, THREE.PCFShadowMap);
   const defaultMaterial = setDefaultMaterial(WORLD.defaultMaterialColor);

   const groundPlane = createGroundPlaneXZ(WORLD.groundSize, WORLD.groundSize);
   groundPlane.receiveShadow = true;
   groundPlane.castShadow = false;
   scene.add(groundPlane);

   return { scene, renderer, defaultMaterial, groundPlane };
}
