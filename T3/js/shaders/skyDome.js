import * as THREE from 'three';
import { SHADERS } from '../config.js';

/**
 * GLSL shared by both domes: the hash/noise helpers and the projection that
 * turns a view direction into coordinates on a flat layer overhead.
 *
 * Kept as value noise rather than simplex on purpose. The assignment
 * requires the group to be able to explain this code, and value noise is
 * three short functions with an obvious story (one pseudo-random number per
 * lattice point, smoothly interpolated, then summed over octaves), where a
 * simplex implementation is ~40 lines of skewing constants nobody can
 * defend out loud.
 */
const COMMON_GLSL = /* glsl */ `
   varying vec3 vDirection;

   // Deterministic pseudo-random number in the 0..1 range from a 2D/3D key.
   // No state, no texture lookup, just arithmetic.
   //
   // These used to be the classic fract(sin(dot(p, k)) * 43758.5) one-liner,
   // and were swapped for two reasons.
   //
   // Speed: sin() runs on the transcendental unit, typically at a quarter
   // of plain ALU throughput, and the two domes together call these 50
   // times per fragment. Everything below is multiply, add and fract, all
   // full rate.
   //
   // Precision, which matters more than it sounds: layerUv divides by the
   // ray height, so near the horizon the coordinates reach the hundreds.
   // sin() of a large argument throws away most of its mantissa, which
   // showed up as banding and repetition along the skyline. The first
   // fract() here folds the input back into 0..1 before anything else
   // happens, so a big coordinate costs no precision at all.
   float hash21(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
   }

   float hash31(vec3 p) {
      vec3 p3 = fract(p * 0.1031);
      p3 += dot(p3, p3.zyx + 31.32);
      return fract((p3.x + p3.y) * p3.z);
   }

   // Value noise: hash the four corners of the cell this point falls in and
   // blend between them. The f * f * (3 - 2f) term is smoothstep, used so
   // the result has no visible creases at the cell boundaries (a plain mix
   // on the raw fraction would make the lattice grid obvious).
   float valueNoise(vec2 p) {
      vec2 cell = floor(p);
      vec2 f = fract(p);
      vec2 w = f * f * (3.0 - 2.0 * f);

      float a = hash21(cell);
      float b = hash21(cell + vec2(1.0, 0.0));
      float c = hash21(cell + vec2(0.0, 1.0));
      float d = hash21(cell + vec2(1.0, 1.0));

      return mix(mix(a, b, w.x), mix(c, d, w.x), w.y);
   }

   // Fractal Brownian motion: SKY_OCTAVES layers of value noise, each at
   // twice the frequency and half the amplitude of the one before. That is
   // what turns smooth blobs into something that reads as cloud or nebula.
   float fbm(vec2 p) {
      float total = 0.0;
      float amplitude = 0.5;

      for (int i = 0; i < SKY_OCTAVES; i++) {
         total += amplitude * valueNoise(p);
         p *= 2.0;
         amplitude *= 0.5;
      }

      return total;
   }

   // Where the view ray crosses a flat layer overhead. Dividing xz by the
   // ray's own height is a perspective divide: it makes the pattern stretch
   // out towards the horizon exactly the way a real cloud deck does,
   // instead of being painted uniformly on the inside of a ball. The max()
   // is what keeps the division from exploding to infinity as the ray
   // approaches the horizontal.
   vec2 layerUv(vec3 direction, float scale) {
      float height = max(direction.y, 0.06);
      return direction.xz / height * scale;
   }
`;

/**
 * Both domes use this. The dome is a sphere centred on the camera and never
 * rotated, so the object-space position of a vertex, normalised, already is
 * the direction the fragment is looking in - no normal matrix and no world
 * transform needed.
 */
const VERTEX_SHADER = /* glsl */ `
   varying vec3 vDirection;

   void main() {
      vDirection = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
   }
`;

/**
 * Daytime dome: vertical gradient, two drifting cloud layers, and the sun
 * disc. Opaque - it is the base the night dome fades in on top of.
 */
const DAY_FRAGMENT_SHADER = /* glsl */ `
   uniform float uTime;
   uniform vec3 uHorizonColor;
   uniform vec3 uZenithColor;
   uniform vec3 uCloudColor;
   uniform vec3 uSunDirection;
   uniform vec3 uSunColor;
   uniform float uCloudCover;
   uniform float uCloudScale;
   uniform float uCloudSpeed;

   void main() {
      vec3 direction = normalize(vDirection);
      float height = clamp(direction.y, 0.0, 1.0);

      // pow() biases the gradient downwards so most of the visible sky is
      // the zenith colour and the pale horizon band stays thin, which is
      // how a clear sky actually reads at eye level.
      vec3 color = mix(uHorizonColor, uZenithColor, pow(height, 0.55));

      // Two layers at different scales and opposite drift directions. The
      // mismatch is the whole point: one layer alone slides as a rigid
      // sheet and gives the movement away.
      vec2 uv = layerUv(direction, uCloudScale);
      float lower = fbm(uv + vec2(uTime * uCloudSpeed, uTime * uCloudSpeed * 0.35));
      float upper = fbm(uv * 2.3 + vec2(-uTime * uCloudSpeed * 1.7, uTime * uCloudSpeed * 0.2));

      // smoothstep turns the continuous noise field into cloud-with-gaps:
      // uCloudCover is the cutoff, and the width of the ramp is how soft
      // the cloud edges are.
      float density = lower * 0.65 + upper * 0.35;
      float clouds = smoothstep(uCloudCover, uCloudCover + 0.28, density);

      // Fade the deck out near the horizon. Without this the layerUv
      // divide smears the last cell into a hard streak along the skyline.
      clouds *= smoothstep(0.0, 0.18, direction.y);
      color = mix(color, uCloudColor, clouds * 0.9);

      // Atmospheric bloom around the sun - NOT the sun itself. The disc is
      // a separate billboard object (see SkyDome._createBody), because the
      // sun has to stay on screen while this dome is already fading out.
      // What belongs here is only the part that is genuinely sky: light
      // scattered by the air near the sun, which warms the whole region
      // around it and reddens the horizon as the sun drops into it.
      float alignment = max(dot(direction, uSunDirection), 0.0);
      color += uSunColor * pow(alignment, 24.0) * 0.25;
      color += uSunColor * pow(alignment, 4.0) * 0.08;

      gl_FragColor = vec4(color, 1.0);

      // A custom ShaderMaterial does NOT get these appended automatically -
      // they are part of every built-in material's own source. Without the
      // colorspace chunk this dome would stay in linear space while the
      // rest of the scene is converted to sRGB on output, and the sky would
      // render visibly darker and more saturated than everything around it.
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
   }
`;

/**
 * Night dome: darker gradient, twinkling stars and the moon. Transparent,
 * and its opacity is what cross-fades the two domes. It used to carry a
 * drifting nebula as well; see the note in main() for why it does not.
 */
const NIGHT_FRAGMENT_SHADER = /* glsl */ `
   uniform float uTime;
   uniform float uOpacity;
   uniform vec3 uHorizonColor;
   uniform vec3 uZenithColor;
   uniform vec3 uMoonDirection;
   uniform vec3 uMoonColor;
   uniform float uStarDensity;
   uniform float uStarCoverage;
   uniform float uStarSize;
   uniform float uTwinkleSpeed;

   // One candidate star per cubic cell of direction space. Hashing the cell
   // gives a stable answer for "is there a star here, where exactly, and at
   // what twinkle phase" without storing a single star anywhere: the field
   // is recomputed from the direction every frame and is still identical
   // frame to frame. That is what lets the dome have thousands of stars for
   // the cost of a few hashes.
   float starField(vec3 direction) {
      vec3 p = direction * uStarDensity;
      vec3 cell = floor(p);

      // step() instead of an if: only uStarCoverage of the cells get a
      // star, and branchless keeps every fragment on the same path.
      float present = step(1.0 - uStarCoverage, hash31(cell));

      // Each fragment only ever evaluates its own cell, so a star placed
      // near a cell wall would get its far side clipped off. Squeezing the
      // offset into the middle half of the cell (0.25 .. 0.75) guarantees
      // the whole core fits, which is cheaper than testing the 26
      // neighbouring cells to catch the overspill.
      vec3 offset = 0.25 + 0.5 * vec3(hash31(cell + 17.0), hash31(cell + 29.0), hash31(cell + 43.0));
      float distance = length(fract(p) - offset);
      float core = 1.0 - smoothstep(0.0, uStarSize, distance);

      // Per-star phase from the cell hash, so they do not all pulse
      // together - the same desynchronisation trick the torches will need.
      float phase = hash31(cell + 61.0) * 6.2831853;
      float twinkle = 0.55 + 0.45 * sin(uTime * uTwinkleSpeed + phase);

      return present * core * twinkle;
   }

   void main() {
      vec3 direction = normalize(vDirection);
      float height = clamp(direction.y, 0.0, 1.0);

      vec3 color = mix(uHorizonColor, uZenithColor, pow(height, 0.6));

      // There used to be a drifting nebula here: one fbm, three octaves,
      // twelve hashes per fragment - a quarter of the whole sky budget for
      // a tint that peaked at a 0.35 mix and was masked down further by a
      // smoothstep and a horizon fade. It was the cheapest 24% available
      // and the hardest to miss. The gradient and the stars carry the
      // night sky on their own.

      // Stars thin out towards the horizon, where real atmosphere would
      // extinguish them.
      color += vec3(starField(direction) * smoothstep(0.02, 0.25, direction.y));

      // Same split as the day dome: the glow is sky, the disc is its own
      // object. Tighter and dimmer than the sun's, because a moon scatters
      // far less light into the air around it.
      float alignment = max(dot(direction, uMoonDirection), 0.0);
      color += uMoonColor * pow(alignment, 40.0) * 0.14;

      gl_FragColor = vec4(color, uOpacity);

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
   }
`;

/**
 * The sun and the moon are billboard quads, not part of either dome's
 * shader. They have to be separate objects for a concrete reason: the sun
 * sets while the moon rises, which means both are on screen during exactly
 * the window where the two domes are cross-fading. A disc drawn inside the
 * day dome's shader would fade out along with that dome, so the sunset
 * would never be visible.
 *
 * Being real objects also buys occlusion for free: they sit at
 * bodies.distance from the camera, inside the dome radius, so a tower or a
 * wall between the player and the horizon correctly hides them.
 */
const BODY_VERTEX_SHADER = /* glsl */ `
   varying vec2 vUv;

   void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
   }
`;

/**
 * A soft disc with a halo, drawn additively so it reads as a light source
 * rather than as a sticker pasted on the sky.
 */
const BODY_FRAGMENT_SHADER = /* glsl */ `
   uniform vec3 uColor;
   uniform float uOpacity;
   uniform float uGlow;
   uniform float uDiscEdge;

   varying vec2 vUv;

   void main() {
      // 0 at the centre of the quad, 1 at the edge midpoint.
      float d = length(vUv - 0.5) * 2.0;

      // The solid body, with a short ramp so the rim antialiases instead of
      // showing the quad's own pixel stairs.
      float disc = 1.0 - smoothstep(uDiscEdge * 0.92, uDiscEdge, d);

      // Halo reaching out to the quad edge, where it must be 0 - otherwise
      // the quad's square outline becomes visible against the sky.
      float halo = pow(max(1.0 - d, 0.0), 2.5) * uGlow;

      // Additive blending, so alpha stays 1 and the intensity rides in the
      // colour. uOpacity is driven from the body's own elevation, which is
      // what makes it fade out as it meets the horizon.
      gl_FragColor = vec4(uColor * (disc + halo) * uOpacity, 1.0);

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
   }
`;

/**
 * Direction of a celestial body at a given point in the lapse, from the
 * elevation/azimuth arc in config. Same spherical convention as
 * DayNightSystem.sunPosition, so the numbers in SHADERS.sky.bodies are
 * directly comparable with the ones in LIGHTING.
 *
 * @param {{startElevation: number, endElevation: number, startAzimuth: number, endAzimuth: number}} arc
 * @param {number} phase 0 at 10:00, 1 at 18:00
 * @param {THREE.Vector3} target
 * @returns {THREE.Vector3} unit vector
 */
function bodyDirection(arc, phase, target) {
   const elevation = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(arc.startElevation, arc.endElevation, phase));
   const azimuth = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(arc.startAzimuth, arc.endAzimuth, phase));

   return target.set(
      Math.cos(elevation) * Math.cos(azimuth),
      Math.sin(elevation),
      Math.cos(elevation) * Math.sin(azimuth),
   );
}

/**
 * The animated sky required by the assignment: two skyspheres, one for the
 * 10:00 turn and one for the 18:00 turn, cross-faded by the same phase
 * DayNightSystem already uses to move the sun and darken the ambient light.
 *
 * Both are procedural - no panorama texture - so "animated" means the sky
 * itself is moving (clouds drifting, stars twinkling) rather than a static
 * image being scrolled.
 *
 * Deliberately two separate meshes with two separate shaders instead of one
 * shader with a blend uniform: each shader then stays small and
 * single-purpose, which is what makes it explainable, and a daytime
 * fragment never pays for the star field it cannot see.
 *
 * The sun and the moon are two further objects, independent of both domes
 * and of the scene's directional light, each on its own elevation/azimuth
 * arc: the sun sets in the west at the same moment the moon rises in the
 * east.
 *
 * Owns no lights and no materials belonging to anything else. The only
 * thing it reads from the rest of the game is the phase, handed to
 * setPhase() by DayNightSystem.
 */
export class SkyDome {
   /** @param {THREE.Scene} scene */
   constructor(scene) {
      this.scene = scene;

      // Its own time accumulator, fed from the frame delta. It deliberately
      // does NOT take main.js's shared THREE.Timer: Timer.update() moves
      // the timer's own previous-time marker, so a system that calls it
      // shortens the delta every other system reads that frame. (The Fire
      // shader in libs/ has exactly that bug built into its update().)
      this.elapsed = 0;

      const { sky } = SHADERS;

      // BackSide because the camera is inside the sphere. depthWrite false
      // so the dome can never occlude world geometry no matter how the
      // renderer ends up sorting it; depth testing stays on, so anything
      // closer simply draws over it.
      const dayGeometry = new THREE.SphereGeometry(sky.radius, sky.segments, sky.segments / 2);
      this.dayMaterial = new THREE.ShaderMaterial({
         defines: { SKY_OCTAVES: sky.cloudOctaves },
         uniforms: {
            uTime: { value: 0 },
            uHorizonColor: { value: new THREE.Color(sky.day.horizonColor) },
            uZenithColor: { value: new THREE.Color(sky.day.zenithColor) },
            uCloudColor: { value: new THREE.Color(sky.day.cloudColor) },
            uSunDirection: { value: new THREE.Vector3(0, 1, 0) },
            uSunColor: { value: new THREE.Color(sky.day.sunColor) },
            uCloudCover: { value: sky.day.cloudCover },
            uCloudScale: { value: sky.day.cloudScale },
            uCloudSpeed: { value: sky.day.cloudSpeed },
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

      // Slightly inside the day dome. With depthWrite off on both this is
      // belt-and-braces, but it removes any chance of a depth-test tie
      // between two spheres sitting at exactly the same radius.
      const nightGeometry = new THREE.SphereGeometry(sky.radius * 0.995, sky.segments, sky.segments / 2);
      this.nightMaterial = new THREE.ShaderMaterial({
         // The night shader no longer calls fbm (the nebula is gone), but
         // COMMON_GLSL still declares it, so SKY_OCTAVES has to be defined
         // for the shader to compile. The compiler strips the unused
         // function afterwards, so the value is irrelevant - sharing the
         // day's keeps one knob instead of two.
         defines: { SKY_OCTAVES: sky.cloudOctaves },
         uniforms: {
            uTime: { value: 0 },
            uOpacity: { value: 0 },
            uHorizonColor: { value: new THREE.Color(sky.night.horizonColor) },
            uZenithColor: { value: new THREE.Color(sky.night.zenithColor) },
            uMoonDirection: { value: new THREE.Vector3(0, 1, 0) },
            uMoonColor: { value: new THREE.Color(sky.night.moonColor) },
            uStarDensity: { value: sky.night.starDensity },
            uStarCoverage: { value: sky.night.starCoverage },
            uStarSize: { value: sky.night.starSize },
            uTwinkleSpeed: { value: sky.night.twinkleSpeed },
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

      // Current travel directions, written by setPhase and read every frame
      // by update(). Kept as fields rather than module scratch because
      // update() needs them on frames where the phase did not change.
      this.sunDirection = new THREE.Vector3(0, 1, 0);
      this.moonDirection = new THREE.Vector3(0, -1, 0);

      this.sun = this._createBody(sky.bodies, sky.bodies.sun, 'Sun');
      this.moon = this._createBody(sky.bodies, sky.bodies.moon, 'Moon');

      scene.add(this.day, this.night, this.sun, this.moon);
   }

   /**
    * One celestial body as a billboard quad.
    *
    * The quad is sized from an angular radius so the numbers in config stay
    * in radians and remain comparable with the real angular size of the sun
    * (~0.0047 rad; ours is deliberately much larger, or it would be a dot).
    * Solving for the quad: the shader's solid disc ends at `discEdge` of the
    * half-width, and that disc has to subtend `angularRadius` when seen
    * from `distance` away.
    *
    * @param {object} bodies the shared SHADERS.sky.bodies block
    * @param {object} body that body's own sub-block
    * @param {string} name suffix for the object's debug name
    * @returns {THREE.Mesh}
    */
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
      // renderOrder 0 against the domes' -2 and -1: within the transparent
      // pass the bodies are drawn after both of them, which is exactly what
      // lets the setting sun stay visible over the incoming night sky.
      mesh.renderOrder = 0;
      mesh.frustumCulled = false;
      mesh.visible = false;

      return mesh;
   }

   /**
    * Called by DayNightSystem whenever the hour changes. `nightFactor` is
    * that system's own `dusk` term (t * t, so the sky holds its daylight
    * through the first part of the lapse and then darkens quickly), which
    * is what keeps the dome, the sun light and the ambient colour all on
    * one curve instead of three.
    *
    * @param {number} nightFactor 0 at 10:00, 1 at 18:00
    */
   setPhase(nightFactor) {
      const night = Math.min(1, Math.max(0, nightFactor));
      const { bodies } = SHADERS.sky;

      this.nightMaterial.uniforms.uOpacity.value = night;

      // Sun and moon travel their own arcs, independent of the
      // shadow-casting light, because no single direction can both set in
      // the west and rise in the east at the same moment.
      //
      // Both arcs are parameterised by `night` - DayNightSystem's dusk
      // (t * t) - and not by t. That is deliberate: it locks the sunset to
      // the same curve as the sky colours, so the sun meets the horizon at
      // exactly the moment the night sky finishes arriving.
      bodyDirection(bodies.sun, night, this.sunDirection);
      bodyDirection(bodies.moon, night, this.moonDirection);

      // The sun fades on elevation alone, so it stays visible as it drops
      // into the horizon even though the day dome behind it is already
      // going. The moon is additionally gated on `night`, because a moon
      // should not be hanging in a bright morning sky.
      this._fadeBody(this.sun, this.sunDirection.y, bodies, 1);
      this._fadeBody(this.moon, this.moonDirection.y, bodies, night);

      // The glows stay inside the domes - they are scattered light, which
      // is sky - but each now follows its own body.
      this.dayMaterial.uniforms.uSunDirection.value.copy(this.sunDirection);
      this.nightMaterial.uniforms.uMoonDirection.value.copy(this.moonDirection);

      // Skip the dome that contributes nothing. Each one is a full-screen
      // fragment pass, and during the lapse BOTH are shading - the single
      // largest sustained cost of the transition - so these two
      // comparisons are worth real milliseconds.
      //
      // The day dome is dropped at 0.90 rather than 0.99: by then the night
      // dome is already 90% opaque over it, so the last tenth of its
      // contribution is 10% of a colour that is itself nearly covered. That
      // buys back the whole daytime shader for the final stretch of the
      // lapse. Pushing the threshold much below 0.9 does start to show as a
      // step, because then a visible fraction of the day sky disappears at
      // once instead of fading.
      this.night.visible = night > 0.01;
      this.day.visible = night < 0.9;
   }

   /**
    * Fades a body out as it approaches the horizon. The band starts just
    * below elevation 0 on purpose: out at bodies.distance there is no
    * terrain to hide a body, so one left at a negative elevation would hang
    * visibly *under* the skyline instead of having set.
    *
    * @param {THREE.Mesh} mesh
    * @param {number} height the body direction's y component
    * @param {object} bodies the shared SHADERS.sky.bodies block
    * @param {number} extraFade additional multiplier (1 to ignore)
    */
   _fadeBody(mesh, height, bodies, extraFade) {
      const opacity = THREE.MathUtils.smoothstep(height, bodies.fadeFrom, bodies.fadeTo) * extraFade;

      mesh.material.uniforms.uOpacity.value = opacity;
      mesh.visible = opacity > 0.002;
   }

   /**
    * @param {number} delta seconds since the previous frame
    * @param {THREE.Camera} camera the camera actually being rendered
    */
   update(delta, camera) {
      this.elapsed += delta;
      this.dayMaterial.uniforms.uTime.value = this.elapsed;
      this.nightMaterial.uniforms.uTime.value = this.elapsed;

      // Pinning the domes to the camera is what lets the radius stay modest
      // (it has to fit inside CAMERA.far) while the horizon never pulls
      // away: the player can walk the whole map and the sky stays put
      // around them. Harmless for the look, because the dome has no
      // parallax to lose - it is meant to read as infinitely far away.
      camera.getWorldPosition(this.day.position);
      this.night.position.copy(this.day.position);

      // The bodies ride along their own direction from the camera and turn
      // to face it. Both have to happen every frame, not just on a phase
      // change: the player walking is enough to invalidate the position,
      // and turning the head is enough to invalidate the billboard.
      const { distance } = SHADERS.sky.bodies;
      this.sun.position.copy(this.day.position).addScaledVector(this.sunDirection, distance);
      this.moon.position.copy(this.day.position).addScaledVector(this.moonDirection, distance);
      this.sun.lookAt(this.day.position);
      this.moon.lookAt(this.day.position);
   }

   /** Releases the GPU resources of both domes and both celestial bodies. */
   dispose() {
      this.scene.remove(this.day, this.night, this.sun, this.moon);

      for (const mesh of [this.day, this.night, this.sun, this.moon]) {
         mesh.geometry.dispose();
         mesh.material.dispose();
      }
   }
}
