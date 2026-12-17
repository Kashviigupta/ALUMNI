import { createStage, glowMaterial, brandColors, reduced } from './common.js';

const TYPE_COLOR = { education: '#a78bfa', intern: '#38bdf8', milestone: '#f472b6', job: '#34d399', promotion: '#fbbf24', switch: '#fb923c', higher: '#22d3ee' };
export const typeColor = (t) => TYPE_COLOR[t] || '#ffffff';

// Animated 3D career journey: events laid on an ascending helix through time, drawn in as a glowing ribbon.
export function createJourney(container, events, { onHover } = {}) {
  const st = createStage(container, { camera: [0, 3, 22], fov: 50 });
  if (!st) return { dispose() {} };
  const { THREE, scene, camera } = st; const { brand, brand2 } = brandColors();
  const evs = [...events].sort((a, b) => a.year - b.year); const n = evs.length;
  const y0 = evs[0]?.year ?? 2000; const y1 = evs[n - 1]?.year ?? y0 + 1; const span = Math.max(1, y1 - y0);
  const pts = evs.map((e, i) => { const t = (e.year - y0) / span; const a = i * 1.15; const r = 4.2 - t * 1.2; return new THREE.Vector3(Math.cos(a) * r, (t - 0.5) * 14, Math.sin(a) * r); });
  const group = new THREE.Group(); scene.add(group);
  if (n >= 2) {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
    const tube = new THREE.TubeGeometry(curve, 160, 0.09, 10, false);
    const mat = new THREE.MeshBasicMaterial({ color: brand2, transparent: true, opacity: 0.85 }); const mesh = new THREE.Mesh(tube, mat); group.add(mesh);
    const total = tube.index.count; tube.setDrawRange(0, 0); let drawn = 0;
    st.add((dt) => { if (drawn < total) { drawn = Math.min(total, drawn + total * dt * (reduced() ? 5 : 0.35)); tube.setDrawRange(0, Math.floor(drawn / 3) * 3); } });
    const gl = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.3, 8, false), new THREE.MeshBasicMaterial({ color: brand, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false })); group.add(gl);
  }
  const spheres = pts.map((p, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(evs[i].type === 'job' || evs[i].type === 'higher' ? 0.5 : 0.34, 24, 24), new THREE.MeshBasicMaterial({ color: typeColor(evs[i].type) })); m.position.copy(p); m.scale.setScalar(0.001); m.userData.i = i; group.add(m);
    const halo = new THREE.Points(new THREE.BufferGeometry().setFromPoints([p]), glowMaterial({ scale: 300, opacity: 0.8 })); const c = new THREE.Color(typeColor(evs[i].type)); halo.geometry.setAttribute('color', new THREE.Float32BufferAttribute([c.r, c.g, c.b], 3)); halo.geometry.setAttribute('size', new THREE.Float32BufferAttribute([14], 1)); group.add(halo); m.userData.halo = halo; return m; });
  // ambient dust
  const dp = []; for (let i = 0; i < 500; i++) dp.push((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 22, (Math.random() - 0.5) * 30);
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dg.setAttribute('color', new THREE.Float32BufferAttribute(dp.map(() => 0.6), 3)); dg.setAttribute('size', new THREE.Float32BufferAttribute(Array(500).fill(1.4), 1));
  const dm = glowMaterial({ scale: 240, opacity: 0.5 }); scene.add(new THREE.Points(dg, dm));
  const ray = new THREE.Raycaster(); let hover = -1; let rot = 0; let drag = null;
  st.canvas.addEventListener('pointerdown', (e) => { drag = e.clientX; }); window.addEventListener('pointerup', up); window.addEventListener('pointermove', mv);
  function mv(e) { if (drag !== null) { rot += (e.clientX - drag) * 0.006; drag = e.clientX; } } function up() { drag = null; }
  const off = st.add((dt, t) => {
    dm.uniforms.uTime.value = t; if (drag === null && !reduced()) rot += dt * 0.25; group.rotation.y += (rot - group.rotation.y) * 0.1;
    camera.position.y += ((3 + st.pointer.ny * 3) - camera.position.y) * 0.05; camera.lookAt(0, 0, 0);
    spheres.forEach((s, i) => { const k = Math.min(1, Math.max(0, (t - 0.25 - i * 0.18) * 2.5)); const tgt = (i === hover ? 1.5 : 1) * k; s.scale.setScalar(s.scale.x + (tgt - s.scale.x) * 0.15 + 0.0001); s.userData.halo.visible = k > 0.1; });
    if (st.pointer.inside) { ray.setFromCamera({ x: st.pointer.nx, y: st.pointer.ny }, camera); const h = ray.intersectObjects(spheres, false)[0]; const idx = h ? h.object.userData.i : -1; if (idx !== hover) { hover = idx; if (idx >= 0) { const e = evs[idx]; st.showTip(`<b>${e.year} - ${e.title}</b><small>${e.org || ''}</small>`, st.pointer.x, st.pointer.y); } else st.hideTip(); onHover?.(idx >= 0 ? evs[idx] : null); } else if (idx >= 0) st.showTip(`<b>${evs[idx].year} - ${evs[idx].title}</b><small>${evs[idx].org || ''}</small>`, st.pointer.x, st.pointer.y); }
  });
  return { dispose() { off(); window.removeEventListener('pointerup', up); window.removeEventListener('pointermove', mv); st.dispose(); } };
}
