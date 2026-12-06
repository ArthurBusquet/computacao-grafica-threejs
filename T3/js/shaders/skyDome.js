import * as THREE from 'three';
import { SHADERS } from '../config.js';

const COMMON_GLSL = `
   varying vec3 vDirection;

   float body(vec3 direction, vec3 towards, float radius, float glow) {
      float chord = length(direction - towards);

      float disc = 1.0 - smoothstep(radius * 0.88, radius, chord);
      float halo = pow(max(1.0 - chord / (radius * 2.4), 0.0), 2.5) * glow;

      return disc + halo;
   }
`;

const VERTEX_SHADER = `
   varying vec3 vDirection;

   void main() {
      vDirection = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
   }
`;

const DAY_FRAGMENT_SHADER = `
   uniform vec3 uHorizonColor;
   uniform vec3 uZenithColor;
   uniform vec3 uSunDirection;
   uniform vec3 uSunColor;
   uniform float uSunRadius;
   uniform float uSunGlow;
   uniform float uSunOpacity;

   void main() {
      vec3 direction = normalize(vDirection);
      float height = clamp(direction.y, 0.0, 1.0);

      vec3 color = mix(uHorizonColor, uZenithColor, pow(height, 0.55));

      color += uSunColor * body(direction, uSunDirection, uSunRadius, uSunGlow) * uSunOpacity;

      float alignment = max(dot(direction, uSunDirection), 0.0);
      color += uSunColor * pow(alignment, 4.0) * 0.08;

      gl_FragColor = vec4(color, 1.0);

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
   }
`;

const NIGHT_FRAGMENT_SHADER = `
   uniform float uOpacity;
   uniform vec3 uHorizonColor;
   uniform vec3 uZenithColor;
   uniform vec3 uMoonDirection;
   uniform vec3 uMoonColor;
   uniform float uMoonRadius;
   uniform float uMoonGlow;
   uniform float uMoonOpacity;
   uniform float uStarDensity;
   uniform float uStarCoverage;
   uniform float uStarSize;

   float hash31(vec3 p) {
      vec3 p3 = fract(p * 0.1031);
      p3 += dot(p3, p3.zyx + 31.32);
      return fract((p3.x + p3.y) * p3.z);
   }

   float starField(vec3 direction) {
      vec3 p = direction * uStarDensity;

      float present = step(1.0 - uStarCoverage, hash31(floor(p)));

      float distanceToCentre = length(fract(p) - 0.5);
      float core = 1.0 - smoothstep(0.0, uStarSize, distanceToCentre);

      return present * core;
   }

   void main() {
      vec3 direction = normalize(vDirection);
      float height = clamp(direction.y, 0.0, 1.0);

      vec3 color = mix(uHorizonColor, uZenithColor, pow(height, 0.6));

      color += vec3(starField(direction) * smoothstep(0.02, 0.25, direction.y));

      color += uMoonColor * body(direction, uMoonDirection, uMoonRadius, uMoonGlow) * uMoonOpacity;

      gl_FragColor = vec4(color, uOpacity);

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
   }
`;

function chordRadius(angularRadius) {
   return 2 * Math.sin(angularRadius / 2);
}

function bodyDirection(arc, phase, target) {
   const elevation = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(arc.startElevation, arc.endElevation, phase));
   const azimuth = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(arc.startAzimuth, arc.endAzimuth, phase));

   return target.set(
      Math.cos(elevation) * Math.cos(azimuth),
      Math.sin(elevation),
      Math.cos(elevation) * Math.sin(azimuth),
   );
}

export class SkyDome {
   constructor(scene) {
      this.scene = scene;

      const { sky } = SHADERS;
      const { bodies } = sky;

      const dayGeometry = new THREE.SphereGeometry(sky.radius, sky.segments, sky.segments / 2);
      this.dayMaterial = new THREE.ShaderMaterial({
         uniforms: {
            uHorizonColor: { value: new THREE.Color(sky.day.horizonColor) },
            uZenithColor: { value: new THREE.Color(sky.day.zenithColor) },
            uSunDirection: { value: new THREE.Vector3() },
            uSunColor: { value: new THREE.Color(bodies.sun.color) },
            uSunRadius: { value: chordRadius(bodies.sun.angularRadius) },
            uSunGlow: { value: bodies.sun.glow },
            uSunOpacity: { value: 0 },
         },
         vertexShader: VERTEX_SHADER,
         fragmentShader: COMMON_GLSL + DAY_FRAGMENT_SHADER,
         side: THREE.BackSide,
         depthWrite: false,
      });

      this.day = new THREE.Mesh(dayGeometry, this.dayMaterial);
      this.day.name = 'SkyDomeDay';
      this.day.renderOrder = -2;
      this.day.frustumCulled = false;

      const nightGeometry = new THREE.SphereGeometry(sky.radius * 0.995, sky.segments, sky.segments / 2);
      this.nightMaterial = new THREE.ShaderMaterial({
         uniforms: {
            uOpacity: { value: 0 },
            uHorizonColor: { value: new THREE.Color(sky.night.horizonColor) },
            uZenithColor: { value: new THREE.Color(sky.night.zenithColor) },
            uMoonDirection: { value: new THREE.Vector3() },
            uMoonColor: { value: new THREE.Color(bodies.moon.color) },
            uMoonRadius: { value: chordRadius(bodies.moon.angularRadius) },
            uMoonGlow: { value: bodies.moon.glow },
            uMoonOpacity: { value: 0 },
            uStarDensity: { value: sky.night.starDensity },
            uStarCoverage: { value: sky.night.starCoverage },
            uStarSize: { value: sky.night.starSize },
         },
         vertexShader: VERTEX_SHADER,
         fragmentShader: COMMON_GLSL + NIGHT_FRAGMENT_SHADER,
         side: THREE.BackSide,
         depthWrite: false,
         transparent: true,
      });

      this.night = new THREE.Mesh(nightGeometry, this.nightMaterial);
      this.night.name = 'SkyDomeNight';
      this.night.renderOrder = -1;
      this.night.frustumCulled = false;
      this.night.visible = false;

      this.scene.add(this.day, this.night);
   }

   setPhase(nightFactor) {
      const night = THREE.MathUtils.clamp(nightFactor, 0, 1);
      const { bodies } = SHADERS.sky;

      const dayUniforms = this.dayMaterial.uniforms;
      const nightUniforms = this.nightMaterial.uniforms;

      const sun = bodyDirection(bodies.sun, night, dayUniforms.uSunDirection.value);
      dayUniforms.uSunOpacity.value = THREE.MathUtils.smoothstep(sun.y, bodies.fadeFrom, bodies.fadeTo);

      const moon = bodyDirection(bodies.moon, night, nightUniforms.uMoonDirection.value);
      nightUniforms.uOpacity.value = night;
      nightUniforms.uMoonOpacity.value = THREE.MathUtils.smoothstep(moon.y, bodies.fadeFrom, bodies.fadeTo);

      this.night.visible = night > 0.01;
      this.day.visible = night < 0.98;
   }

   update(camera) {
      camera.getWorldPosition(this.day.position);
      this.night.position.copy(this.day.position);
   }

   dispose() {
      this.scene.remove(this.day, this.night);

      for (const mesh of [this.day, this.night]) {
         mesh.geometry.dispose();
         mesh.material.dispose();
      }
   }
}
