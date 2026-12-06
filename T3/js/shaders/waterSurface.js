import * as THREE from 'three';
import { Water } from '../../../build/jsm/objects/Water.js';
import { ENVIRONMENT, SHADERS } from '../config.js';

export class WaterSurface {
   constructor(scene, groundPlane) {
      this.scene = scene;
      this.groundPlane = groundPlane;

      const { water } = SHADERS;

      this.dayWater = new THREE.Color(water.day.waterColor);
      this.nightWater = new THREE.Color(water.night.waterColor);
      this.daySun = new THREE.Color(water.day.sunColor);
      this.nightSun = new THREE.Color(water.night.sunColor);

      const normals = new THREE.TextureLoader().load(water.normalMapUrl, (texture) => {
         texture.wrapS = THREE.RepeatWrapping;
         texture.wrapT = THREE.RepeatWrapping;
      });

      this.water = new Water(new THREE.PlaneGeometry(water.size, water.size), {
         textureWidth: water.textureSize,
         textureHeight: water.textureSize,
         waterNormals: normals,
         sunDirection: new THREE.Vector3(0, 1, 0),
         sunColor: water.day.sunColor,
         waterColor: water.day.waterColor,
         distortionScale: water.distortionScale,
         fog: false,
      });

      this.water.rotation.x = -Math.PI / 2;
      this.water.position.y = ENVIRONMENT.waterY;
      this.water.name = 'WaterSurface';

      this.water.receiveShadow = true;

      this.water.material.uniforms.size.value = water.rippleScale;

      scene.add(this.water);

      groundPlane.visible = false;
   }

   setPhase(nightFactor, sunPosition) {
      const night = Math.min(1, Math.max(0, nightFactor));
      const uniforms = this.water.material.uniforms;

      uniforms.sunDirection.value.copy(sunPosition).normalize();
      uniforms.waterColor.value.copy(this.dayWater).lerp(this.nightWater, night);
      uniforms.sunColor.value.copy(this.daySun).lerp(this.nightSun, night);
   }

   update(delta) {
      this.water.material.uniforms.time.value += delta * SHADERS.water.flowSpeed;
   }

   dispose() {
      this.scene.remove(this.water);
      this.water.geometry.dispose();
      this.water.material.dispose();
      this.groundPlane.visible = true;
   }
}
