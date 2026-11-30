import * as THREE from 'three';
import { Water } from '../../../build/jsm/objects/Water.js';
import { ENVIRONMENT, SHADERS } from '../config.js';

/**
 * The moat's water, required by the assignment ("vocês deverão incluir um
 * material de água em volta do castelo"). The criterion there is visual
 * quality, and the statement says explicitly that internal implementation
 * details of the shader will not be questioned - so this uses the
 * reflective Water from the three.js addons that already ships in this
 * repository (build/jsm/objects/Water.js), and the work goes into sizing
 * and integrating it rather than into reimplementing a water shader.
 *
 * How it works, in one paragraph, which IS the part the group has to be
 * able to explain: every frame, before the water itself is drawn, it
 * renders the whole scene a second time from a camera mirrored about the
 * water plane, into an off-screen 512x512 target. The fragment shader then
 * samples that reflection texture, offsetting the lookup by a surface
 * normal read from a scrolling normal map - which is what bends the
 * reflection into ripples - and blends it against a flat water colour using
 * a Fresnel term, so the surface is mostly reflective at grazing angles and
 * mostly its own colour when looked at straight down.
 *
 * Replaces, visually, the flat recoloured ground plane that
 * world/environment.js set up as a placeholder. That plane stays in the
 * scene as the invisible collision floor - see the constructor.
 */
export class WaterSurface {
   /**
    * @param {THREE.Scene} scene
    * @param {THREE.Mesh} groundPlane the placeholder plane from sceneSetup,
    *    which is also CollisionSystem's registered floor
    */
   constructor(scene, groundPlane) {
      this.scene = scene;
      this.groundPlane = groundPlane;

      const { water } = SHADERS;

      // Endpoints of the day/night colour ramp. The water gets its own pair
      // rather than reading LIGHTING's: the colour of water is an art
      // choice (a moat is darker and greener than the sky it reflects), and
      // keeping them separate means retuning the water never disturbs the
      // scene lighting, which is someone else's area.
      this.dayWater = new THREE.Color(water.day.waterColor);
      this.nightWater = new THREE.Color(water.night.waterColor);
      this.daySun = new THREE.Color(water.day.sunColor);
      this.nightSun = new THREE.Color(water.night.sunColor);

      // The normal map has to tile, and the flag can only be set once the
      // image has actually loaded - hence the callback rather than setting
      // it on the returned texture straight away.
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

      // PlaneGeometry is authored in XY; the water is a horizontal surface.
      this.water.rotation.x = -Math.PI / 2;
      this.water.position.y = ENVIRONMENT.waterY;
      this.water.name = 'WaterSurface';

      // The Water shader calls getShadowMask(), and includes the shadowmap
      // chunks to back it, so the castle's own shadow does fall on the
      // moat. Only within LIGHTING.shadowExtent of the origin, which is
      // exactly where the castle is.
      this.water.receiveShadow = true;

      // Not a constructor option, so it has to be poked in afterwards. This
      // is the single most important value to get right here - see the
      // comment on SHADERS.water.rippleScale.
      this.water.material.uniforms.size.value = water.rippleScale;

      // Straight onto the scene, not into the castle or environment group.
      // That is deliberate: CollisionSystem.registerGroup is only ever
      // called on those two, so a water plane added here can never be
      // registered as a solid and start blocking darts in mid-air.
      scene.add(this.water);

      // The placeholder plane keeps its job as the collision floor -
      // main.js still calls registerFloor on it, and rescuePlayerFromMoat
      // still depends on it - but it must stop being drawn, or it would
      // z-fight with the water at the same y. environment.js is left
      // untouched: its createWater() goes on recolouring a plane nobody
      // sees, which costs nothing and keeps a sane fallback if this module
      // is ever switched off.
      groundPlane.visible = false;
   }

   /**
    * Called by DayNightSystem whenever the hour changes, through the same
    * listener that drives the sky.
    *
    * Note which sun this one follows: SkyDome uses its own arcs, because
    * its sun is a *visible object* that has to set on the horizon. The
    * water instead takes the real directional light's position, because
    * its sun is a *lighting* phenomenon - the specular glint on the ripples
    * has to come from wherever the light actually is, which by design stays
    * high enough at 18:00 to keep cast shadows readable.
    *
    * @param {number} nightFactor 0 at 10:00, 1 at 18:00 (DayNightSystem's dusk)
    * @param {THREE.Vector3} sunPosition the directional light's position
    */
   setPhase(nightFactor, sunPosition) {
      const night = Math.min(1, Math.max(0, nightFactor));
      const uniforms = this.water.material.uniforms;

      uniforms.sunDirection.value.copy(sunPosition).normalize();
      uniforms.waterColor.value.copy(this.dayWater).lerp(this.nightWater, night);
      uniforms.sunColor.value.copy(this.daySun).lerp(this.nightSun, night);
   }

   /**
    * Advances the ripple animation.
    *
    * The example this is based on (examples/exampleShaderWater.js) does
    * `uniforms.time.value += 0.01` once per frame, which is frame-rate
    * dependent: the same water flows nearly two and a half times faster on
    * a 144 Hz monitor than on a 60 Hz one. Integrating the frame delta
    * instead makes the speed a real quantity in units per second.
    *
    * @param {number} delta seconds since the previous frame
    */
   update(delta) {
      this.water.material.uniforms.time.value += delta * SHADERS.water.flowSpeed;
   }

   /**
    * Releases what can be released and restores the placeholder plane.
    *
    * Note the gap: Water keeps its reflection WebGLRenderTarget in a
    * closure and never exposes it, so there is no way to dispose it from
    * out here. Nothing in the game calls this method today, so the leak is
    * theoretical, but it is worth knowing about before anyone starts
    * creating and destroying water at runtime.
    */
   dispose() {
      this.scene.remove(this.water);
      this.water.geometry.dispose();
      this.water.material.dispose();
      this.groundPlane.visible = true;
   }
}
