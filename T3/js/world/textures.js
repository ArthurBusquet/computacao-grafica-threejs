import * as THREE from 'three';

const loader = new THREE.TextureLoader();

export function loadTexture(file, repeatU = 1, repeatV = repeatU, isColor = true) {
   const texture = loader.load(file);
   if (isColor) texture.colorSpace = THREE.SRGBColorSpace;
   texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
   texture.repeat.set(repeatU, repeatV);
   texture.anisotropy = 8;
   return texture;
}

export function createTexturedMaterial(spec, repeatU = 1 / spec.tileSize, repeatV = repeatU) {
   return new THREE.MeshPhongMaterial({
      map: loadTexture(spec.map, repeatU, repeatV),
      normalMap: loadTexture(spec.normalMap, repeatU, repeatV, false),
      normalScale: new THREE.Vector2(spec.normalScale, spec.normalScale),
      color: spec.color ?? 'rgb(255, 255, 255)',
      specular: spec.specular ?? 'rgb(20, 20, 20)',
      shininess: spec.shininess ?? 8,
   });
}
