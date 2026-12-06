import * as THREE from 'three';
import Fire from '../../../libs/util/shaders/fire.js';
import { loadObjModel } from '../systems/modelLoader.js';
import { SHADERS } from '../config.js';

export class TorchSystem {
   constructor(scene, placements) {
      this.scene = scene;

      this.elapsed = 0;
      this.sinceLightPass = Infinity;

      this.group = new THREE.Group();
      this.group.name = 'Torches';
      scene.add(this.group);

      this.flameTexture = new THREE.TextureLoader().load(SHADERS.torch.flameTextureUrl);

      this.bodyTemplate = null;

      this.torches = placements.map((placement) => this._createTorch(placement));

      this.group.updateMatrixWorld(true);
      for (const torch of this.torches) {
         torch.flame.material.uniforms.invModelMatrix.value.copy(torch.flame.matrixWorld).invert();
         torch.flame.getWorldPosition(torch.lightPosition);
      }

      this.lights = this._createLightPool();

      this._loadBodies();
   }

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

         this.bodyTemplate = template;
         for (const entry of this.torches) entry.group.add(template.clone());
      });
   }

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
   _createTorch(placement) {
      const { torch } = SHADERS;

      const group = new THREE.Group();
      group.position.set(placement.x, placement.y, placement.z);
      group.rotation.y = placement.rotationY;

      const flame = this._createFlame();
      group.add(flame);

      group.userData.noCollision = true;

      this.group.add(group);

      return { group, flame, lightPosition: new THREE.Vector3(), distance: Infinity };
   }

   _createFlame() {
      const { torch } = SHADERS;
      const flame = new Fire(this.flameTexture);

      const height = torch.flameHeight;
      const width = height * torch.flameWidthFactor;

      flame.scale.set(width, height, width);

      const rayScale = new THREE.Vector3(width, height, width).multiplyScalar(torch.rayScaleRatio);
      flame.setFileScale(rayScale);

      flame.material.uniforms.scale.value = rayScale;

      flame.material.uniforms.color.value = new THREE.Color(torch.flameTint);

      flame.material.uniforms.seed = { value: Math.random() * 100 };

      flame.material.uniforms.magnitude.value = torch.flameMagnitude;

      flame.position.y = torch.height * torch.basketHeightFactor + height / 2 - torch.flameSink;
      flame.position.z = torch.height * torch.basketDepthFactor;

      flame.castShadow = false;
      flame.receiveShadow = false;
      flame.userData.noCollision = true;

      return flame;
   }

   _createLightPool() {
      const { light } = SHADERS.torch;
      const pool = [];

      for (let i = 0; i < light.maxActive; i++) {
         const pointLight = new THREE.PointLight(light.color, 0, light.distance);
         pointLight.castShadow = false;
         pointLight.name = `TorchLight${i}`;
         this.scene.add(pointLight);
         pool.push(pointLight);
      }

      return pool;
   }

   update(delta, cameraPosition) {
      this.elapsed += delta;

      for (const torch of this.torches) {
         torch.flame.material.uniforms.time.value = this.elapsed;
      }

      this.sinceLightPass += delta;
      if (this.sinceLightPass >= SHADERS.torch.light.updateInterval) {
         this.sinceLightPass = 0;
         this._assignLights(cameraPosition);
      }
   }

   _assignLights(cameraPosition) {
      const { light } = SHADERS.torch;

      for (const torch of this.torches) {
         torch.distance = torch.lightPosition.distanceTo(cameraPosition);
      }

      const nearest = [...this.torches].sort((a, b) => a.distance - b.distance);

      for (let i = 0; i < this.lights.length; i++) {
         const pointLight = this.lights[i];
         const torch = nearest[i];

         if (!torch) {
            pointLight.intensity = 0;
            continue;
         }

         pointLight.position.copy(torch.lightPosition);
         pointLight.intensity =
            light.intensity * (1 - THREE.MathUtils.smoothstep(torch.distance, light.fadeStart, light.fadeEnd));
      }
   }

   dispose() {
      this.scene.remove(this.group);
      for (const pointLight of this.lights) this.scene.remove(pointLight);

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
