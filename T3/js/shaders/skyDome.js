import * as THREE from 'three';
import { SHADERS } from '../config.js';

const COMMON_GLSL = `
   varying vec3 vDirection;

   float hash31(vec3 p) {
      vec3 p3 = fract(p * 0.1031);
      p3 += dot(p3, p3.zyx + 31.32);
      return fract((p3.x + p3.y) * p3.z);
   }

   float puff(vec3 direction, vec3 towards, float radius) {
      vec3 offset = direction - towards;
      float inner = radius * 0.35;
      return 1.0 - smoothstep(inner * inner, radius * radius, dot(offset, offset));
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
   uniform vec3 uCloudColor;
   uniform vec3 uSunDirection;
   uniform vec3 uSunColor;
   uniform float uCloudCover;

   uniform vec4 uCloudDiscs[CLOUD_DISCS];

   uniform vec2 uCloudBand;

   void main() {
      vec3 direction = normalize(vDirection);
      float height = clamp(direction.y, 0.0, 1.0);

      vec3 color = mix(uHorizonColor, uZenithColor, pow(height, 0.55));

      float clouds = 0.0;

      if (direction.y > uCloudBand.x && direction.y < uCloudBand.y) {
         for (int i = 0; i < CLOUD_DISCS; i++) {
            clouds += puff(direction, uCloudDiscs[i].xyz, uCloudDiscs[i].w);
         }

         clouds = smoothstep(uCloudCover, uCloudCover + 0.32, clouds);

         clouds *= smoothstep(0.0, 0.14, direction.y);
      }
      color = mix(color, uCloudColor, clouds * 0.92);

      float alignment = max(dot(direction, uSunDirection), 0.0);
      color += uSunColor * pow(alignment, 24.0) * 0.25;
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
   uniform float uStarDensity;
   uniform float uStarCoverage;
   uniform float uStarSize;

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

      float alignment = max(dot(direction, uMoonDirection), 0.0);
      color += uMoonColor * pow(alignment, 40.0) * 0.14;

      gl_FragColor = vec4(color, uOpacity);

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
   }
`;

const BODY_VERTEX_SHADER = `
   varying vec2 vUv;

   void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
   }
`;

const BODY_FRAGMENT_SHADER = `
   uniform vec3 uColor;
   uniform float uOpacity;
   uniform float uGlow;
   uniform float uDiscEdge;

   varying vec2 vUv;

   void main() {
      float d = length(vUv - 0.5) * 2.0;

      float disc = 1.0 - smoothstep(uDiscEdge * 0.92, uDiscEdge, d);

      float halo = pow(max(1.0 - d, 0.0), 2.5) * uGlow;

      gl_FragColor = vec4(uColor * (disc + halo) * uOpacity, 1.0);

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
   }
`;

const GOLDEN_ANGLE = 137.50776405003785;

const CLOUD_PROFILES = [
   [
      { u: -0.90, v: -0.28, r: 0.82 },
      { u: 0.00, v: -0.28, r: 0.82 },
      { u: 0.90, v: -0.28, r: 0.82 },
      { u: 0.30, v: 0.52, r: 0.74 },
      { u: -0.85, v: 0.32, r: 0.50 },
   ],
   [
      { u: -0.40, v: -0.32, r: 0.74 },
      { u: 0.40, v: -0.32, r: 0.74 },
      { u: -0.72, v: 0.28, r: 0.44 },
      { u: 0.00, v: 0.30, r: 0.46 },
      { u: 0.72, v: 0.28, r: 0.44 },
   ],
];

const CLOUD_CENTRE = new THREE.Vector3();
const CLOUD_UP = new THREE.Vector3();
const CLOUD_RIGHT = new THREE.Vector3();
const CLOUD_DISC = new THREE.Vector3();

function buildCloudDiscs(count) {
   const discs = [];
   let lowest = Infinity;
   let highest = -Infinity;

   for (let i = 0; i < count; i++) {
      const profile = CLOUD_PROFILES[i % CLOUD_PROFILES.length];
      const azimuth = THREE.MathUtils.degToRad((i * GOLDEN_ANGLE) % 360);
      const elevation = THREE.MathUtils.degToRad(18 + (((i * 7) % 11) / 10) * 32);
      const scale = 0.055 + (((i * 5) % 8) / 7) * 0.03;
      const mirror = i % 3 === 1 ? -1 : 1;

      CLOUD_CENTRE.set(
         Math.cos(elevation) * Math.cos(azimuth),
         Math.sin(elevation),
         Math.cos(elevation) * Math.sin(azimuth),
      );

      CLOUD_UP.set(0, 1, 0).addScaledVector(CLOUD_CENTRE, -CLOUD_CENTRE.y).normalize();
      CLOUD_RIGHT.crossVectors(CLOUD_UP, CLOUD_CENTRE).normalize();

      for (const disc of profile) {
         CLOUD_DISC.copy(CLOUD_CENTRE)
            .addScaledVector(CLOUD_RIGHT, disc.u * scale * mirror)
            .addScaledVector(CLOUD_UP, disc.v * scale)
            .normalize();

         const radius = disc.r * scale;
         discs.push(new THREE.Vector4(CLOUD_DISC.x, CLOUD_DISC.y, CLOUD_DISC.z, radius));
         lowest = Math.min(lowest, CLOUD_DISC.y - radius);
         highest = Math.max(highest, CLOUD_DISC.y + radius);
      }
   }

   return { discs, band: new THREE.Vector2(lowest - 0.02, highest + 0.02) };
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

      const cloud = buildCloudDiscs(sky.cloudCount);

      const dayGeometry = new THREE.SphereGeometry(sky.radius, sky.segments, sky.segments / 2);
      this.dayMaterial = new THREE.ShaderMaterial({
         defines: { CLOUD_DISCS: cloud.discs.length },
         uniforms: {
            uHorizonColor: { value: new THREE.Color(sky.day.horizonColor) },
            uZenithColor: { value: new THREE.Color(sky.day.zenithColor) },
            uCloudColor: { value: new THREE.Color(sky.day.cloudColor) },
            uSunDirection: { value: new THREE.Vector3(0, 1, 0) },
            uSunColor: { value: new THREE.Color(sky.day.sunColor) },
            uCloudCover: { value: sky.day.cloudCover },
            uCloudDiscs: { value: cloud.discs },
            uCloudBand: { value: cloud.band },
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
            uMoonDirection: { value: new THREE.Vector3(0, 1, 0) },
            uMoonColor: { value: new THREE.Color(sky.night.moonColor) },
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

      this.sunDirection = new THREE.Vector3(0, 1, 0);
      this.moonDirection = new THREE.Vector3(0, -1, 0);

      this.sun = this._createBody(sky.bodies, sky.bodies.sun, 'Sun');
      this.moon = this._createBody(sky.bodies, sky.bodies.moon, 'Moon');

      scene.add(this.day, this.night, this.sun, this.moon);
   }

   _createBody(bodies, body, name) {
      const discRadius = bodies.distance * Math.tan(body.angularRadius);
      const size = (2 * discRadius) / bodies.discEdge;

      const material = new THREE.ShaderMaterial({
         uniforms: {
            uColor: { value: new THREE.Color(body.color) },
            uOpacity: { value: 0 },
            uGlow: { value: body.glow },
            uDiscEdge: { value: bodies.discEdge },
         },
         vertexShader: BODY_VERTEX_SHADER,
         fragmentShader: BODY_FRAGMENT_SHADER,
         transparent: true,
         depthWrite: false,
         blending: THREE.AdditiveBlending,
      });

      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), material);
      mesh.name = `SkyDome${name}`;
      mesh.renderOrder = 0;
      mesh.frustumCulled = false;
      mesh.visible = false;

      return mesh;
   }

   setPhase(nightFactor) {
      const night = Math.min(1, Math.max(0, nightFactor));
      const { bodies } = SHADERS.sky;

      this.nightMaterial.uniforms.uOpacity.value = night;

      bodyDirection(bodies.sun, night, this.sunDirection);
      bodyDirection(bodies.moon, night, this.moonDirection);

      this._fadeBody(this.sun, this.sunDirection.y, bodies, 1);
      this._fadeBody(this.moon, this.moonDirection.y, bodies, night);

      this.dayMaterial.uniforms.uSunDirection.value.copy(this.sunDirection);
      this.nightMaterial.uniforms.uMoonDirection.value.copy(this.moonDirection);

      this.night.visible = night > 0.01;
      this.day.visible = night < 0.9;
   }

   _fadeBody(mesh, height, bodies, extraFade) {
      const opacity = THREE.MathUtils.smoothstep(height, bodies.fadeFrom, bodies.fadeTo) * extraFade;

      mesh.material.uniforms.uOpacity.value = opacity;
      mesh.visible = opacity > 0.002;
   }

   update(camera) {
      camera.getWorldPosition(this.day.position);
      this.night.position.copy(this.day.position);

      const { distance } = SHADERS.sky.bodies;
      this.sun.position.copy(this.day.position).addScaledVector(this.sunDirection, distance);
      this.moon.position.copy(this.day.position).addScaledVector(this.moonDirection, distance);
      this.sun.lookAt(this.day.position);
      this.moon.lookAt(this.day.position);
   }

   dispose() {
      this.scene.remove(this.day, this.night, this.sun, this.moon);

      for (const mesh of [this.day, this.night, this.sun, this.moon]) {
         mesh.geometry.dispose();
         mesh.material.dispose();
      }
   }
}
