// Background: reflective spheres drifting in a gradient room, drawn through three.js's ParallaxBarrierEffect
// (after threejs.org/examples/#webgl_effects_parallaxbarrier, MIT). Decoration only, no AI.
import * as THREE from 'three';
import { ParallaxBarrierEffect } from 'three/addons/effects/ParallaxBarrierEffect.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvasHost = document.getElementById('bg3d');

try {
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  canvasHost.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.01, 100);
  camera.position.z = 3;

  // Gradient "room" baked into a small canvas: saffron, night blue, green, the app's palette.
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#070b16'); grad.addColorStop(0.35, '#1c2e52'); grad.addColorStop(0.55, '#9fdcec');
  grad.addColorStop(0.75, '#2b5f74'); grad.addColorStop(1, '#070b16');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
  const env = new THREE.CanvasTexture(c);
  env.mapping = THREE.EquirectangularReflectionMapping;
  env.colorSpace = THREE.SRGBColorSpace;
  scene.background = new THREE.Color('#070b16');
  scene.environment = env;

  const geo = new THREE.SphereGeometry(0.1, 32, 16);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.08, envMap: env });
  const spheres = [];
  for (let i = 0; i < 160; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(Math.random() * 10 - 5, Math.random() * 10 - 5, Math.random() * 10 - 5);
    m.scale.setScalar(Math.random() * 3 + 1);
    scene.add(m); spheres.push(m);
  }

  const effect = new ParallaxBarrierEffect(renderer);
  const size = () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); effect.setSize(innerWidth, innerHeight); };
  size(); addEventListener('resize', size);

  let mx = 0, my = 0;
  addEventListener('pointermove', (e) => { mx = (e.clientX - innerWidth / 2) / 400; my = (e.clientY - innerHeight / 2) / 400; });

  const frame = () => {
    const t = 0.00008 * performance.now();
    camera.position.x += (mx - camera.position.x) * 0.04;
    camera.position.y += (-my - camera.position.y) * 0.04;
    camera.lookAt(scene.position);
    for (let i = 0; i < spheres.length; i++) {
      spheres[i].position.x = 5 * Math.cos(t + i);
      spheres[i].position.y = 5 * Math.sin(t + i * 1.1);
    }
    effect.render(scene, camera);
  };
  if (reduce) frame();
  else renderer.setAnimationLoop(() => { if (!document.hidden) frame(); });
  document.body.classList.add('has-3d');
} catch (e) {
  console.warn('3D background unavailable, using CSS aurora', e);
}
