import * as THREE from 'three';
import { LIGHTING } from '../config.js';

const DAY_SUN = new THREE.Color(LIGHTING.day.sunColor);
const NIGHT_SUN = new THREE.Color(LIGHTING.night.sunColor);
const DAY_SKY = new THREE.Color(LIGHTING.day.skyColor);
const NIGHT_SKY = new THREE.Color(LIGHTING.night.skyColor);
const DAY_HEMI_SKY = new THREE.Color(LIGHTING.day.hemiSky);
const NIGHT_HEMI_SKY = new THREE.Color(LIGHTING.night.hemiSky);
const DAY_HEMI_GROUND = new THREE.Color(LIGHTING.day.hemiGround);
const NIGHT_HEMI_GROUND = new THREE.Color(LIGHTING.night.hemiGround);
const DAY_FILL = new THREE.Color(LIGHTING.day.fillColor);
const NIGHT_FILL = new THREE.Color(LIGHTING.night.fillColor);

const SUN_POSITION = new THREE.Vector3();
const SKY_COLOR = new THREE.Color();

/**
 * One shadow-casting directional light (the sun at 10:00, the moon at
 * 18:00), a hemisphere ambient, and a second directional from roughly the
 * opposite direction that does not cast shadows. 'H' eases between the two
 * over LIGHTING.transitionDuration seconds: the light travels along the
 * arc, the sky darkens, and enemies fade in only as night arrives.
 */
export class DayNightSystem {
   /**
    * @param {THREE.Scene} scene
    * @param {import('./enemyManager.js').EnemyManager} enemyManager
    */
   constructor(scene, enemyManager) {
      this.scene = scene;
      this.enemyManager = enemyManager;

      /** 0 = 10:00, 1 = 18:00. Starts at morning. */
      this.t = 0;
      this.target = 0;

      /**
       * Set via setPhaseListener(): called with (dusk, sunPosition) every
       * time the hour changes, so the animated sky can ride the same curve
       * this system already uses for the sun and the ambient colour instead
       * of interpolating its own. Null until something subscribes.
       * @type {((dusk: number, sunPosition: THREE.Vector3) => void)|null}
       */
      this.onPhaseChange = null;

      this.sun = new THREE.DirectionalLight(DAY_SUN, LIGHTING.day.sunIntensity);
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(LIGHTING.shadowMapSize, LIGHTING.shadowMapSize);
      this.sun.shadow.camera.near = 0.5;
      this.sun.shadow.camera.far = 140;
      this.sun.shadow.camera.left = -LIGHTING.shadowExtent;
      this.sun.shadow.camera.right = LIGHTING.shadowExtent;
      this.sun.shadow.camera.bottom = -LIGHTING.shadowExtent;
      this.sun.shadow.camera.top = LIGHTING.shadowExtent;
      this.sun.shadow.bias = -0.0004;
      this.sun.shadow.normalBias = 0.04;
      this.sun.target.position.set(0, 4, 0);

      this.hemi = new THREE.HemisphereLight(DAY_HEMI_SKY, DAY_HEMI_GROUND, LIGHTING.day.hemiIntensity);

      this.fill = new THREE.DirectionalLight(DAY_FILL, LIGHTING.day.fillIntensity);
      this.fill.castShadow = false;
      this.fill.target.position.set(0, 4, 0);

      scene.add(this.sun, this.sun.target, this.hemi, this.fill, this.fill.target);
      scene.background = SKY_COLOR;

      this.clockLabel = document.createElement('div');
      this.clockLabel.style.position = 'fixed';
      this.clockLabel.style.top = '12px';
      this.clockLabel.style.left = '12px';
      this.clockLabel.style.padding = '6px 12px';
      this.clockLabel.style.backgroundColor = 'rgba(0, 0, 0, 0.35)';
      this.clockLabel.style.color = 'white';
      this.clockLabel.style.fontFamily = 'sans-serif';
      this.clockLabel.style.fontSize = '18px';
      this.clockLabel.style.userSelect = 'none';
      document.body.appendChild(this.clockLabel);

      this._apply(this.t);
   }

   /** 'H': start the lapse toward whichever hour is not the current target. */
   toggle() {
      this.target = this.target < 0.5 ? 1 : 0;
   }

   /**
    * Subscribes to the day/night phase, and fires the listener once right
    * away with the current value. That immediate call matters: the
    * constructor runs _apply() before main.js has had a chance to wire
    * anything up, so a listener that only waited for the next change would
    * show the wrong sky until the player first pressed 'H'.
    * @param {(dusk: number, sunPosition: THREE.Vector3) => void} listener
    */
   setPhaseListener(listener) {
      this.onPhaseChange = listener;
      listener(this.t * this.t, this.sun.position);
   }

   /** @param {number} delta seconds */
   update(delta) {
      if (this.t !== this.target) {
         const step = delta / LIGHTING.transitionDuration;
         this.t = this.t < this.target ? Math.min(this.target, this.t + step) : Math.max(this.target, this.t - step);
         this._apply(this.t);
      }
   }

   /**
    * @param {number} t 0 at 10:00, 1 at 18:00
    */
   _apply(t) {
      const dusk = t * t;
      sunPosition(t, SUN_POSITION);
      this.sun.position.copy(SUN_POSITION);
      this.sun.color.copy(DAY_SUN).lerp(NIGHT_SUN, t);
      this.sun.intensity = THREE.MathUtils.lerp(LIGHTING.day.sunIntensity, LIGHTING.night.sunIntensity, dusk);

      this.fill.position.set(-SUN_POSITION.x * 0.65, Math.abs(SUN_POSITION.y) * 0.4 + 12, -SUN_POSITION.z * 0.65);
      this.fill.color.copy(DAY_FILL).lerp(NIGHT_FILL, t);
      this.fill.intensity = THREE.MathUtils.lerp(LIGHTING.day.fillIntensity, LIGHTING.night.fillIntensity, dusk);

      this.hemi.color.copy(DAY_HEMI_SKY).lerp(NIGHT_HEMI_SKY, dusk);
      this.hemi.groundColor.copy(DAY_HEMI_GROUND).lerp(NIGHT_HEMI_GROUND, dusk);
      this.hemi.intensity = THREE.MathUtils.lerp(LIGHTING.day.hemiIntensity, LIGHTING.night.hemiIntensity, dusk);

      this.scene.background.copy(SKY_COLOR.copy(DAY_SKY).lerp(NIGHT_SKY, dusk));

      // Enemies exist only in the night turn: they stay hidden through the
      // first part of the lapse and fade in as the sky actually darkens.
      const night = THREE.MathUtils.smoothstep(t, 0.42, 0.92);
      this.enemyManager.setNightFactor(night);

      this.clockLabel.textContent = `Horário: ${formatClock(t)}`;

      // `dusk` rather than `t`, so the sky holds its daylight through the
      // first part of the lapse and then darkens quickly - the same curve
      // the sun intensity and the ambient colour above already follow.
      if (this.onPhaseChange) this.onPhaseChange(dusk, this.sun.position);
   }
}

/**
 * Arc from the morning sun (east, high) to the evening moon (west, still
 * high enough that cast shadows stay readable).
 * @param {number} t
 * @param {THREE.Vector3} target
 */
function sunPosition(t, target) {
   const day = LIGHTING.day;
   const night = LIGHTING.night;
   const elevation = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(day.elevation, night.elevation, t));
   const azimuth = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(day.azimuth, night.azimuth, t));
   const radius = 48;
   target.set(
      Math.cos(elevation) * Math.cos(azimuth) * radius,
      Math.sin(elevation) * radius,
      Math.cos(elevation) * Math.sin(azimuth) * radius,
   );
}

/** @param {number} t @returns {string} */
function formatClock(t) {
   const minutes = Math.round((10 * 60 + t * 8 * 60) % (24 * 60));
   const hours = Math.floor(minutes / 60);
   const mins = minutes % 60;
   return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}
