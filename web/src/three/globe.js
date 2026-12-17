import { createStage, glowMaterial, brandColors, reduced } from './common.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const toVec = (THREE, lat, lon, r) => { const phi = (90 - lat) * Math.PI / 180; const th = (lon + 180) * Math.PI / 180; return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th)); };

// 3D global alumni network: dotted globe, glowing city beacons sized by alumni count, arcs back to the campus with travelling pulses.
export function createGlobe(container, { cities, home, onPick }) {
  const st = createStage(container, { camera: [0, 4, 30], fov: 45 });
  if (!st) return { dispose() {}, focus() {} };
  const { THREE, scene, camera, renderer } = st; const { brand, brand2 } = brandColors(); const RAD = 10;
  const globe = new THREE.Group(); scene.add(globe);
  // dotted sphere (fibonacci lattice) + faint core
  const N = 3200; const pa = new Float32Array(N * 3), ca = new Float32Array(N * 3), sa = new Float32Array(N);
  for (let i = 0; i < N; i++) { const y = 1 - (i / (N - 1)) * 2; const rr = Math.sqrt(1 - y * y); const th = Math.PI * (3 - Math.sqrt(5)) * i; pa.set([Math.cos(th) * rr * RAD, y * RAD, Math.sin(th) * rr * RAD], i * 3); const c = brand.clone().lerp(brand2, (y + 1) / 2).multiplyScalar(0.55); ca.set([c.r, c.g, c.b], i * 3); sa[i] = 0.7; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pa, 3)); dg.setAttribute('color', new THREE.BufferAttribute(ca, 3)); dg.setAttribute('size', new THREE.BufferAttribute(sa, 1));
  const dm = glowMaterial({ scale: 260, opacity: 0.8 }); globe.add(new THREE.Points(dg, dm));
  const core = new THREE.Mesh(new THREE.SphereGeometry(RAD * 0.985, 48, 48), new THREE.MeshBasicMaterial({ color: 0x070a1c })); core.renderOrder = -10; globe.add(core); // opaque, drawn first: hides the far side, never covers the front dots
  // graticule
  const gl = []; for (let lat = -60; lat <= 60; lat += 30) { for (let lon = -180; lon < 180; lon += 4) { const a = toVec(THREE, lat, lon, RAD * 1.002); const b = toVec(THREE, lat, lon + 4, RAD * 1.002); gl.push(a.x, a.y, a.z, b.x, b.y, b.z); } }
  for (let lon = -180; lon < 180; lon += 30) { for (let lat = -80; lat < 80; lat += 4) { const a = toVec(THREE, lat, lon, RAD * 1.002); const b = toVec(THREE, lat + 4, lon, RAD * 1.002); gl.push(a.x, a.y, a.z, b.x, b.y, b.z); } }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gl, 3)); globe.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: brand, transparent: true, opacity: 0.12 })));
  // atmosphere halo
  const halo = new THREE.Mesh(new THREE.SphereGeometry(RAD * 1.12, 48, 48), new THREE.ShaderMaterial({ transparent: true, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false, uniforms: { c: { value: brand2 } }, vertexShader: 'varying vec3 n; void main(){ n = normalize(normalMatrix*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}', fragmentShader: 'varying vec3 n; uniform vec3 c; void main(){ float i = pow(0.62 - dot(n, vec3(0,0,1.0)), 3.0); gl_FragColor = vec4(c, 1.0) * i * 1.5; }' }));
  scene.add(halo);
  // beacons
  const list = cities.filter((c) => c.lat !== undefined); const hp = toVec(THREE, home.lat, home.lon, RAD);
  const bp = new Float32Array(list.length * 3), bc = new Float32Array(list.length * 3), bs = new Float32Array(list.length); const max = Math.max(1, ...list.map((c) => c.count));
  list.forEach((c, i) => { const p = toVec(THREE, c.lat, c.lon, RAD * 1.01); c.p = p; bp.set([p.x, p.y, p.z], i * 3); bc.set([brand2.r, brand2.g, brand2.b], i * 3); bs[i] = 2.4 + (c.count / max) * 3.4; });
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(bp, 3)); bg.setAttribute('color', new THREE.BufferAttribute(bc, 3)); bg.setAttribute('size', new THREE.BufferAttribute(bs, 1));
  const beacons = new THREE.Points(bg, glowMaterial({ scale: 300, opacity: 1 })); globe.add(beacons);
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute([hp.x * 1.01, hp.y * 1.01, hp.z * 1.01], 3)); hg.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1], 3)); hg.setAttribute('size', new THREE.Float32BufferAttribute([9], 1)); globe.add(new THREE.Points(hg, glowMaterial({ scale: 300, opacity: 0.9 })));
  // arcs
  const arcs = []; const SEG = 48;
  list.forEach((c) => { if (c.city === home.city) return; const a = hp.clone(); const b = c.p.clone(); const mid = a.clone().add(b).multiplyScalar(0.5).normalize().multiplyScalar(RAD * (1.25 + a.distanceTo(b) / 60)); const curve = new THREE.QuadraticBezierCurve3(a, mid, b); const pts = curve.getPoints(SEG); arcs.push({ curve, t: Math.random(), v: 0.12 + Math.random() * 0.2 });
    const g = new THREE.BufferGeometry().setFromPoints(pts); globe.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: brand, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }))); });
  const pg = new THREE.BufferGeometry(); const pp = new Float32Array(arcs.length * 3), pc = new Float32Array(arcs.length * 3), ps = new Float32Array(arcs.length).fill(2.6);
  arcs.forEach((_, i) => pc.set([1, 1, 1], i * 3)); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pc, 3)); pg.setAttribute('size', new THREE.BufferAttribute(ps, 1));
  const pulses = new THREE.Points(pg, glowMaterial({ scale: 300, opacity: 1 })); globe.add(pulses);
  // stars
  const sp = []; for (let i = 0; i < 900; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(90 + Math.random() * 80); sp.push(v.x, v.y, v.z); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.5, color: 0x8890c8, transparent: true, opacity: 0.6, sizeAttenuation: true })));
  // controls
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.enablePan = false; controls.minDistance = 17; controls.maxDistance = 42; controls.autoRotate = !reduced(); controls.autoRotateSpeed = 0.5; controls.rotateSpeed = 0.6;
  renderer.domElement.style.touchAction = 'pan-y';
  globe.rotation.set(home.lat * Math.PI / 180 * 0.55, Math.PI / 2 - (home.lon + 180) * Math.PI / 180, 0); // face the campus initially
  const ray = new THREE.Raycaster(); ray.params.Points.threshold = 0.8; let hover = -1; let downAt = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; controls.autoRotate = false; });
  renderer.domElement.addEventListener('pointerup', (e) => { if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 5 && hover >= 0 && onPick) onPick(list[hover]); downAt = null; });
  const off = st.add((dt, t) => {
    dm.uniforms.uTime.value = t; beacons.material.uniforms.uTime.value = t; pulses.material.uniforms.uTime.value = t;
    arcs.forEach((a, i) => { a.t = (a.t + dt * a.v) % 1; const p = a.curve.getPoint(a.t); pp.set([p.x, p.y, p.z], i * 3); }); pg.attributes.position.needsUpdate = true;
    controls.update();
    if (st.pointer.inside) {
      ray.setFromCamera({ x: st.pointer.nx, y: st.pointer.ny }, camera); globe.updateMatrixWorld(true);
      const hit = ray.intersectObject(beacons, false).filter((h) => { const w = h.point.clone(); return w.clone().sub(camera.position).dot(w) < 0; }).sort((a, b) => a.distanceToRay - b.distanceToRay)[0];
      if (hit) { hover = hit.index; const c = list[hover]; st.showTip(`<b>${c.city}</b><small>${c.count} alumni - ${c.country}</small>`, st.pointer.x, st.pointer.y); renderer.domElement.style.cursor = 'pointer'; } else if (hover >= 0) { hover = -1; st.hideTip(); renderer.domElement.style.cursor = 'grab'; }
    }
  });
  return { focus(city) { const c = list.find((x) => x.city === city); if (!c) return; controls.autoRotate = false; const w = c.p.clone().applyMatrix4(globe.matrixWorld).normalize().multiplyScalar(26); camera.position.lerp(w, 1); }, dispose() { off(); controls.dispose(); st.dispose(); } };
}
