import * as THREE from 'three';
import Fire from '../../../libs/util/shaders/fire.js';
import { loadObjModel } from '../systems/modelLoader.js';
import { SHADERS } from '../config.js';

/**
 * Every torch in the castle: the asset that represents it, the volumetric
 * flame on top of it, and the point light that goes with it, as the
 * assignment requires ("Associado a cada tocha teremos uma fonte de
 * iluminação pontual").
 *
 * Where the torches go is not decided here - that is shaders/torchPlacements.js,
 * which answers the assignment's list of locations in data. This class only
 * knows how to build one and how to run them all.
 *
 * ---------------------------------------------------------------------
 * The flame comes from libs/util/shaders/fire.js, the implementation the
 * course supplies. The statement warns that it "deve ser aplicado com
 * cautela para que o fogo tenha diferentes dimensões (tochas, por exemplo,
 * são bem menores que o bloco do exemplo disponibilizado)", and that
 * warning is load-bearing: the supplied Fire has four traps that all fail
 * silently. Each is handled below and each is marked DEFECT, with the fix
 * applied from out here so that libs/ - course template code shared with
 * every other assignment - is never edited.
 * ---------------------------------------------------------------------
 */
export class TorchSystem {
   /**
    * @param {THREE.Scene} scene
    * @param {Array<{x: number, y: number, z: number, rotationY: number}>} placements
    */
   constructor(scene, placements) {
      this.scene = scene;

      // Own accumulator. See DEFECT 4 in update().
      this.elapsed = 0;
      this.sinceLightPass = Infinity;

      this.group = new THREE.Group();
      this.group.name = 'Torches';
      scene.add(this.group);

      // One texture for every flame. Fire only reads it, so sharing is free.
      this.flameTexture = new THREE.TextureLoader().load(SHADERS.torch.flameTextureUrl);

      /** @type {THREE.Object3D|null} set once the .obj arrives. */
      this.bodyTemplate = null;

      this.torches = placements.map((placement) => this._createTorch(placement));

      // Everything is parented and positioned, so the world matrices can be
      // baked once here instead of every frame - see DEFECT 3.
      this.group.updateMatrixWorld(true);
      for (const torch of this.torches) {
         torch.flame.material.uniforms.invModelMatrix.value.copy(torch.flame.matrixWorld).invert();
         torch.flame.getWorldPosition(torch.lightPosition);
      }

      this.lights = this._createLightPool();

      // Last, because it is asynchronous: the bodies arrive after the
      // constructor has already finished and the first frames have been
      // drawn. Nothing above depends on them.
      this._loadBodies();
   }

   /**
    * Loads the torch asset and hands a copy to every torch.
    *
    * The model is a wall bracket: a mounting plate at the back, an arm
    * rising forward, and a basket at the top front. Measured from the file,
    * it is authored 0.63 units along +Y with the arm reaching towards +Z -
    * which is already the convention torchPlacements.js writes its
    * rotationY against, so it needs no corrective rotation.
    *
    * Asynchronous, and that is why the flame is positioned from config
    * fractions rather than from the model's own geometry: the constructor
    * finishes, bakes its matrices and starts rendering long before the .obj
    * arrives. Each torch is simply a flame burning in the right spot until
    * its body shows up.
    *
    * Goes through the project's existing loadObjModel, with no change to
    * that file: it parses once and caches by url, paints every material
    * MeshLambertMaterial (what the assignment requires everywhere but the
    * keys), and rescales so the longest axis - Y here - matches
    * `desiredSize`, leaving the model standing on its own local y = 0.
    */
   _loadBodies() {
      const { torch } = SHADERS;

      void loadObjModel({
         objUrl: torch.modelPath,
         desiredSize: torch.height,
         color: torch.modelColor,
      }).then((template) => {
         if (torch.textureUrl) this._applyTexture(template, torch.textureUrl);

         template.traverse((child) => {
            if (!child.isMesh) return;
            child.castShadow = true;
            child.receiveShadow = true;
         });

         // One parse, one set of materials, 17 clones. Object3D.clone()
         // shares geometry and material, which is right here: unlike an
         // enemy, no torch ever has to change colour on its own, so
         // loadObjModel's per-instance material clone is paid once rather
         // than seventeen times.
         this.bodyTemplate = template;
         // Named `entry`, not `torch`: `torch` up there is the config block,
         // and shadowing it inside the loop would be an easy way for a
         // later edit to silently read the wrong object.
         for (const entry of this.torches) entry.group.add(template.clone());
      });
   }

   /**
    * Puts the model's own texture back on.
    *
    * loadObjModel deliberately replaces every material with a flat Lambert
    * colour, which throws away the 2966 UVs this model ships with. The map
    * is re-attached here instead, with the colour reset to white so it does
    * not tint the image. Still a MeshLambertMaterial, so the assignment's
    * material rule holds. A no-op while SHADERS.torch.textureUrl is null.
    *
    * @param {THREE.Object3D} model
    * @param {string} url
    */
   _applyTexture(model, url) {
      const texture = new THREE.TextureLoader().load(url);
      texture.colorSpace = THREE.SRGBColorSpace;

      model.traverse((child) => {
         if (!child.isMesh) return;

         for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
            material.map = texture;
            material.color.set('rgb(255, 255, 255)');
            material.needsUpdate = true;
         }
      });
   }
   /**
    * One torch: a cloned body, a flame above its cup, and the bookkeeping
    * the light pass needs.
    *
    * @param {{x: number, y: number, z: number, rotationY: number}} placement
    */
   _createTorch(placement) {
      const { torch } = SHADERS;

      const group = new THREE.Group();
      group.position.set(placement.x, placement.y, placement.z);
      group.rotation.y = placement.rotationY;

      // Only the flame goes in now; _loadBodies adds the body to this same
      // group once the .obj has been parsed.
      const flame = this._createFlame();
      group.add(flame);

      // Decoration, never geometry the player or a bolt can hit. Adding the
      // whole system straight to the scene already keeps it out of
      // CollisionSystem (registerGroup only ever runs on the castle and the
      // environment groups), and the flag is the belt to that pair of
      // braces: without it, a transparent box would become an invisible
      // wall and bolts would die in mid-air in front of every torch.
      group.userData.noCollision = true;

      this.group.add(group);

      return { group, flame, lightPosition: new THREE.Vector3(), distance: Infinity };
   }

   /**
    * The flame, and the three fixes the supplied shader needs.
    *
    * @returns {Fire}
    */
   _createFlame() {
      const { torch } = SHADERS;
      const flame = new Fire(this.flameTexture);

      const height = torch.flameHeight;
      const width = height * torch.flameWidthFactor;

      // The world size of the flame volume. Fire is a 1x1x1 box that the
      // shader ray-marches through, so this is simply how big that box is.
      flame.scale.set(width, height, width);

      // DEFECT 1: `fireScale` is NOT the size of the flame. It is used in
      // exactly one place in the shader - `rayLen = 0.0288 * length(scale.xyz)`
      // - and the march happens in WORLD space, 20 steps of that length.
      // The example's default (1, 2.5, 1) marches 1.65 m, which is right
      // for its 1x3x1 block (half the box diagonal) and catastrophic for a
      // torch: the 20 steps would overshoot a 0.36 m flame four times over,
      // sampling almost entirely outside the volume, and the flame would
      // render as nearly nothing. Keeping fireScale proportional to the
      // mesh scale by the example's own ratio holds the marched distance at
      // 0.50x the box diagonal at every size.
      const rayScale = new THREE.Vector3(width, height, width).multiplyScalar(torch.rayScaleRatio);
      flame.setFileScale(rayScale);

      // ...and the part of DEFECT 1 that actually bites. setFileScale only
      // stores the vector on the mesh: the *uniform* is written inside
      // Fire.update(), which this system deliberately never calls (see
      // DEFECT 4). Left alone, uniforms.scale keeps its library default of
      // `null`, and because `scale` IS read by the shader the renderer has
      // a live setter for it - so three throws reading `value.x` on every
      // frame, inside renderer.render(), for every flame. The render loop
      // keeps rescheduling and the canvas simply never updates.
      flame.material.uniforms.scale.value = rayScale;

      // Same trap, defused pre-emptively: `color` is also null by default.
      // It is dead in the shader body, so the GLSL compiler normally strips
      // it and the renderer never builds a setter - but that depends on the
      // driver, and a value costs one line.
      flame.material.uniforms.color.value = new THREE.Color(torch.flameTint);

      // DEFECT 2: the fragment shader declares `uniform float seed;` and
      // uses it in `p.y -= (seed + time) * scale.w`, but `seed` is missing
      // from FireShader.uniforms. Every instance therefore gets 0 and all
      // the torches flicker in perfect lockstep - immediately artificial
      // with this many flames on screen. Adding the uniform here fixes it
      // without touching the shared template in libs/.
      flame.material.uniforms.seed = { value: Math.random() * 100 };

      // Turbulence. The template's 1.3 is tuned for a bonfire; a torch
      // licks less. (`lacunarity` and `gain` are the other two noise knobs,
      // left at their defaults.)
      flame.material.uniforms.magnitude.value = torch.flameMagnitude;

      // NOT a defect, just a trap worth knowing: `color` is in the uniform
      // block but is never read anywhere in the shader body. Flame colour
      // comes entirely from fire.png, so tinting means swapping the
      // texture, not setting a uniform.

      // Sits in the model's basket. Both offsets are fractions of the
      // torch height measured off the .obj (see the config comments), not
      // read from the loaded geometry - the flame has to be placed before
      // the asynchronous load has delivered anything to measure.
      // Fire's box is centred, so half a height is added to put its *base*
      // at the basket instead of its middle.
      flame.position.y = torch.height * torch.basketHeightFactor + height / 2 - torch.flameSink;
      flame.position.z = torch.height * torch.basketDepthFactor;

      // A transparent ray-marched box makes a meaningless shadow.
      flame.castShadow = false;
      flame.receiveShadow = false;
      flame.userData.noCollision = true;

      return flame;
   }

   /**
    * A fixed pool of point lights, reassigned to whichever torches are
    * nearest - rather than one light per torch.
    *
    * This is the single most important performance decision in the file.
    * There are 17 torches; with the enemies' four and the portal's four,
    * one light each would mean ~25 point lights, and three.js evaluates
    * every one of them per fragment on every Lambert surface in the scene.
    *
    * The obvious fix - switching distant lights off - is worse than it
    * looks: the renderer collects lights with scene.traverseVisible, so
    * `visible = false` really does drop a light from the shader, which
    * means the light *count* changes, which means every material in the
    * scene gets recompiled. Walking through the castle would stutter
    * constantly.
    *
    * A pool keeps the count fixed forever. The lights are simply moved and
    * dimmed, so the program is compiled once and never again. Torches with
    * no light assigned keep their flame, which is a self-lit ShaderMaterial
    * and does not depend on scene lighting at all - visually nobody can
    * tell which torches currently hold a light.
    */
   _createLightPool() {
      const { light } = SHADERS.torch;
      const pool = [];

      for (let i = 0; i < light.maxActive; i++) {
         // Shadows off, without exception: 17 shadow-casting point lights
         // would mean 17 cube shadow maps per frame.
         const pointLight = new THREE.PointLight(light.color, 0, light.distance);
         pointLight.castShadow = false;
         pointLight.name = `TorchLight${i}`;
         this.scene.add(pointLight);
         pool.push(pointLight);
      }

      return pool;
   }

   /**
    * @param {number} delta seconds since the previous frame
    * @param {THREE.Vector3} cameraPosition used to pick which torches hold a light
    */
   update(delta, cameraPosition) {
      this.elapsed += delta;

      // DEFECT 3 and 4, both avoided here.
      //
      // 4: Fire.update(clock) calls clock.update() internally. Handing it
      // main.js's shared THREE.Timer would move that timer's previous-time
      // marker mid-frame and leave every other system reading a short
      // delta. So Fire.update() is never called; its work is done here,
      // against this system's own accumulator.
      //
      // 3: of the work it does, only `time` actually changes. Torches never
      // move, so invModelMatrix was baked once in the constructor rather
      // than being recomputed - with a matrix inversion per torch per
      // frame - for geometry that is nailed to a wall.
      for (const torch of this.torches) {
         torch.flame.material.uniforms.time.value = this.elapsed;
      }

      this.sinceLightPass += delta;
      if (this.sinceLightPass >= SHADERS.torch.light.updateInterval) {
         this.sinceLightPass = 0;
         this._assignLights(cameraPosition);
      }
   }

   /**
    * Hands each pooled light to the nearest torch that does not already
    * have one, and fades it by distance.
    *
    * The fade is what makes reassignment invisible: a light is already at
    * zero intensity by the time its torch drops out of the nearest set, so
    * the swap happens on a light nobody can see. That removes the need for
    * the hysteresis a visibility-toggling version would have required.
    *
    * @param {THREE.Vector3} cameraPosition
    */
   _assignLights(cameraPosition) {
      const { light } = SHADERS.torch;

      for (const torch of this.torches) {
         torch.distance = torch.lightPosition.distanceTo(cameraPosition);
      }

      // A full sort of ~17 entries costs less than the code it would take
      // to avoid one, and this runs a few times a second, not every frame.
      const nearest = [...this.torches].sort((a, b) => a.distance - b.distance);

      for (let i = 0; i < this.lights.length; i++) {
         const pointLight = this.lights[i];
         const torch = nearest[i];

         if (!torch) {
            pointLight.intensity = 0;
            continue;
         }

         pointLight.position.copy(torch.lightPosition);
         // fadeStart/fadeEnd are camera distances, and are deliberately far
         // larger than light.distance (the light's own physical reach): the
         // pool of light a torch casts is still visible from well beyond
         // the torch itself, so the fade has to begin further out than the
         // light reaches or it would visibly dim a wall the player is
         // looking straight at.
         pointLight.intensity =
            light.intensity * (1 - THREE.MathUtils.smoothstep(torch.distance, light.fadeStart, light.fadeEnd));
      }
   }

   /** Releases every torch's GPU resources and removes the light pool. */
   dispose() {
      this.scene.remove(this.group);
      for (const pointLight of this.lights) this.scene.remove(pointLight);

      // The bodies all share the template's geometries and materials, so
      // disposing the template covers every clone; the flames each own
      // theirs, because Fire builds a material per instance. The guard is
      // for a dispose() that lands before the asynchronous load returned.
      this.bodyTemplate?.traverse((child) => {
         if (!child.isMesh) return;
         child.geometry.dispose();
         child.material.dispose();
      });

      for (const torch of this.torches) {
         torch.flame.geometry.dispose();
         torch.flame.material.dispose();
      }

      this.flameTexture.dispose();
   }
}
