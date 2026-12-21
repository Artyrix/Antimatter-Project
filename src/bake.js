// Cuisson unique des textures : surface et nuages de la planète d'origine, fond du ciel.
import * as THREE from 'three';
import { BAKE_VS, HEIGHT_FS, SURFACE_FS, CLOUDS_BAKE_FS, SKY_VS, SKY_BAKE_FS } from './shaders.js';

const quadScene = new THREE.Scene();
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
quad.frustumCulled = false;
quadScene.add(quad);

function target(w, h, opts = {}) {
  const rt = new THREE.WebGLRenderTarget(w, h, {
    type: opts.float ? THREE.HalfFloatType : THREE.UnsignedByteType,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping,
    magFilter: THREE.LinearFilter,
    minFilter: opts.mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
    generateMipmaps: !!opts.mips, depthBuffer: false,
  });
  return rt;
}

function run(renderer, rt, fragmentShader, uniforms) {
  quad.material = new THREE.ShaderMaterial({ vertexShader: BAKE_VS, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  renderer.render(quadScene, quadCam);
  renderer.setRenderTarget(prev);
  quad.material.dispose();
}

export function bakePlanet(renderer, { seed, size = 4096 }) {
  const w = size, h = size / 2;
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const height = target(w, h, { float: true });
  run(renderer, height, HEIGHT_FS, { uSeed: { value: seed } });
  const common = { uHeight: { value: height.texture }, uSeed: { value: seed }, uTexel: { value: new THREE.Vector2(1 / w, 1 / h) }, uBump: { value: 0.022 } };
  const albedo = target(w, h, { mips: true });
  run(renderer, albedo, SURFACE_FS, { ...common, uMode: { value: 0 } });
  const normal = target(w, h, { mips: true });
  run(renderer, normal, SURFACE_FS, { ...common, uMode: { value: 1 } });
  height.dispose();
  const clouds = target(w, h, { mips: true });
  run(renderer, clouds, CLOUDS_BAKE_FS, { uSeed: { value: seed + 17.3 } });
  for (const rt of [albedo, normal, clouds]) rt.texture.anisotropy = aniso;
  return { albedo: albedo.texture, normal: normal.texture, clouds: clouds.texture };
}

export function bakeSky(renderer, size = 1024) {
  const scene = new THREE.Scene();
  const gal = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(1.05, 0.4, 0.62)));
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 64, 32), new THREE.ShaderMaterial({
    vertexShader: SKY_VS, fragmentShader: SKY_BAKE_FS, side: THREE.BackSide, uniforms: { uGal: { value: gal } },
  })));
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  new THREE.CubeCamera(0.1, 100, rt).update(renderer, scene);
  return rt.texture;
}
