import * as THREE from 'three';

export const brandColors = () => {
  const cs = getComputedStyle(document.documentElement);
  return { brand: new THREE.Color(cs.getPropertyValue('--brand').trim() || '#8b5cf6'), brand2: new THREE.Color(cs.getPropertyValue('--brand-2').trim() || '#22d3ee') };
};

export const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function webglOK() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch { return false; }
}

// Creates a renderer + render loop bound to a container. Pauses offscreen / in background tabs; disposes cleanly.
export function createStage(container, { fov = 55, camera: camPos = [0, 0, 30], alpha = true, pixelRatio = 2 } = {}) {
  if (!webglOK()) { container.insertAdjacentHTML('beforeend', '<div class="empty" style="position:absolute;inset:0"><strong>3D view unavailable</strong><span>Your browser or device has WebGL turned off. The rest of the site works normally.</span></div>'); return null; }
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatio));
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement; canvas.setAttribute('aria-hidden', 'true'); canvas.classList.add('bg3d');
  container.prepend(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 500); camera.position.set(...camPos);
  const tasks = new Set(); const clock = new THREE.Clock(); let raf = 0; let visible = true; let disposed = false;
  const size = () => { const w = container.clientWidth || 1; const h = container.clientHeight || 1; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  const ro = new ResizeObserver(size); ro.observe(container); size();
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 }); io.observe(container);
  const loop = () => { if (disposed) return; raf = requestAnimationFrame(loop); if (!visible || document.hidden) return; const dt = Math.min(0.05, clock.getDelta()); const t = clock.elapsedTime; tasks.forEach((f) => f(dt, t)); renderer.render(scene, camera); };
  loop();
  const tip = document.createElement('div'); tip.className = 'node-tip'; container.append(tip);
  const showTip = (html, x, y) => { tip.innerHTML = html; tip.style.left = `${x}px`; tip.style.top = `${y}px`; tip.classList.add('on'); };
  const hideTip = () => tip.classList.remove('on');
  const pointer = { x: 0, y: 0, nx: 0, ny: 0, inside: false };
  const onMove = (e) => { const r = container.getBoundingClientRect(); pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; pointer.nx = (pointer.x / r.width) * 2 - 1; pointer.ny = -((pointer.y / r.height) * 2 - 1); pointer.inside = true; };
  const onLeave = () => { pointer.inside = false; hideTip(); };
  container.addEventListener('pointermove', onMove); container.addEventListener('pointerleave', onLeave);
  const dispose = () => {
    disposed = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); container.removeEventListener('pointermove', onMove); container.removeEventListener('pointerleave', onLeave);
    scene.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { x.map?.dispose?.(); x.dispose?.(); }); });
    renderer.dispose(); renderer.forceContextLoss?.(); canvas.remove(); tip.remove();
  };
  return { THREE, scene, camera, renderer, canvas, container, add: (f) => { tasks.add(f); return () => tasks.delete(f); }, pointer, showTip, hideTip, dispose };
}

// Soft glowing round point material (size attenuation done in the shader)
export function glowMaterial({ scale = 300, opacity = 1 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uScale: { value: scale }, uOpacity: { value: opacity }, uTime: { value: 0 } },
    vertexShader: `attribute float size; attribute vec3 color; varying vec3 vColor; varying float vTw; uniform float uScale; uniform float uTime;
      void main(){ vColor=color; vTw = 0.75 + 0.25*sin(uTime*1.7 + position.x*3.1 + position.y*2.3); vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = size * vTw * (uScale / -mv.z); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vColor; varying float vTw; uniform float uOpacity; void main(){ float d = length(gl_PointCoord-0.5); if(d>0.5) discard; float a = pow(1.0-d*2.0, 1.8); gl_FragColor = vec4(vColor, a*uOpacity); }`,
  });
}

export function lerpColor(a, b, t) { return a.clone().lerp(b, t); }
export const rnd = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
