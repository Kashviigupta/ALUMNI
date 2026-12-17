import { createStage, glowMaterial, brandColors, reduced, rnd } from './common.js';

// Alumni Galaxy. mode "hero": ambient universe with institution hubs. mode "network": real people clustered by department.
export function createGalaxy(container, { mode = 'hero', data, onPick, scrollDriven = false } = {}) {
  const st = createStage(container, { camera: mode === 'hero' ? [0, 6, 46] : [0, 8, 40], fov: 55 });
  if (!st) return { dispose() {}, update() {} };
  const { THREE, scene, camera } = st;
  const { brand, brand2 } = brandColors();
  const R = rnd(7);
  const group = new THREE.Group(); scene.add(group);

  // --- background spiral galaxy dust ---
  const dustN = mode === 'hero' ? 7000 : 3500;
  const dp = new Float32Array(dustN * 3), dc = new Float32Array(dustN * 3), ds = new Float32Array(dustN);
  for (let i = 0; i < dustN; i++) {
    const arm = i % 3; const r = Math.pow(R(), 0.6) * 42 + 1; const ang = r * 0.28 + (arm / 3) * Math.PI * 2 + (R() - 0.5) * 0.7;
    dp[i * 3] = Math.cos(ang) * r + (R() - 0.5) * 2.2; dp[i * 3 + 1] = (R() - 0.5) * (3 + r * 0.08) * (R() < 0.15 ? 3 : 1); dp[i * 3 + 2] = Math.sin(ang) * r + (R() - 0.5) * 2.2;
    const c = (arm === 0 ? brand : arm === 1 ? brand2 : brand.clone().lerp(brand2, 0.5)).clone().lerp(new THREE.Color('#ffffff'), R() * 0.4 * (1 - r / 45));
    dc[i * 3] = c.r; dc[i * 3 + 1] = c.g; dc[i * 3 + 2] = c.b; ds[i] = 0.5 + R() * 1.3;
  }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('color', new THREE.BufferAttribute(dc, 3)); dg.setAttribute('size', new THREE.BufferAttribute(ds, 1));
  const dustMat = glowMaterial({ scale: 260, opacity: mode === 'hero' ? 0.85 : 0.5 }); const dust = new THREE.Points(dg, dustMat); group.add(dust);

  // --- people nodes ---
  let nodes = []; let edges = []; let peopleMesh; let lines; let hubs = [];
  const build = (d) => {
    if (peopleMesh) { group.remove(peopleMesh); peopleMesh.geometry.dispose(); }
    if (lines) { group.remove(lines); lines.geometry.dispose(); }
    hubs.forEach((h) => group.remove(h)); hubs = [];
    nodes = d.nodes.map((n) => ({ ...n })); edges = d.edges || [];
    const pos = []; const groups = {}; let gi = 0;
    if (mode === 'hero') {
      const hubList = d.hubs || [{ name: 'Institution', c1: '#8b5cf6', c2: '#22d3ee' }];
      hubList.forEach((h, k) => { const a = (k / hubList.length) * Math.PI * 2 + 0.6; groups[h.name] = { c: new THREE.Vector3(Math.cos(a) * 13, (k - 1) * 2.5, Math.sin(a) * 13), color: new THREE.Color(h.c1), color2: new THREE.Color(h.c2) }; });
      nodes.forEach((n) => { const g = groups[n.group]; const rr = 2.2 + R() * 6; const th = R() * 6.283; const ph = Math.acos(2 * R() - 1); n.p = new THREE.Vector3(g.c.x + rr * Math.sin(ph) * Math.cos(th), g.c.y + rr * Math.cos(ph) * 0.8, g.c.z + rr * Math.sin(ph) * Math.sin(th)); n.col = n.role === 'faculty' ? new THREE.Color('#fbbf24') : n.role === 'student' ? g.color : g.color2; });
      Object.entries(groups).forEach(([name, g]) => { // glowing institution sun
        const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute([g.c.x, g.c.y, g.c.z], 3)); hg.setAttribute('color', new THREE.Float32BufferAttribute([g.color.r, g.color.g, g.color.b], 3)); hg.setAttribute('size', new THREE.Float32BufferAttribute([20], 1));
        const pts = new THREE.Points(hg, glowMaterial({ scale: 260, opacity: 0.9 })); pts.userData = { hub: name, pos: g.c }; group.add(pts); hubs.push(pts);
      });
    } else {
      const keys = [...new Set(nodes.map((n) => n.group))]; keys.forEach((k, i) => { const a = (i / keys.length) * Math.PI * 2; groups[k] = { c: new THREE.Vector3(Math.cos(a) * 15, Math.sin(i * 1.7) * 4, Math.sin(a) * 15) }; });
      nodes.forEach((n) => { const g = groups[n.group]; const rr = (n.role === 'alumni' ? 2 + R() * 5.5 : n.role === 'faculty' ? 0.6 : 5 + R() * 3); const th = R() * 6.283; const ph = Math.acos(2 * R() - 1); n.p = new THREE.Vector3(g.c.x + rr * Math.sin(ph) * Math.cos(th), g.c.y + rr * Math.cos(ph) * 0.8, g.c.z + rr * Math.sin(ph) * Math.sin(th)); n.col = n.role === 'faculty' ? new THREE.Color('#fbbf24') : n.role === 'student' ? brand.clone().lerp(new THREE.Color('#fff'), 0.2) : brand2.clone(); });
    }
    const pa = new Float32Array(nodes.length * 3), ca = new Float32Array(nodes.length * 3), sa = new Float32Array(nodes.length);
    nodes.forEach((n, i) => { pa.set([n.p.x, n.p.y, n.p.z], i * 3); ca.set([n.col.r, n.col.g, n.col.b], i * 3); sa[i] = (n.role === 'faculty' ? 7 : n.role === 'alumni' ? 5 : 3.6) + Math.min(3, (n.points || 0) / 400); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pa, 3)); g.setAttribute('color', new THREE.BufferAttribute(ca, 3)); g.setAttribute('size', new THREE.BufferAttribute(sa, 1));
    peopleMesh = new THREE.Points(g, glowMaterial({ scale: 300, opacity: 1 })); group.add(peopleMesh);
    const idx = new Map(nodes.map((n, i) => [n.id, i])); const lp = []; const lc = [];
    edges.forEach((e) => { const a = nodes[idx.get(e.a)]; const b = nodes[idx.get(e.b)]; if (!a || !b) return; lp.push(a.p.x, a.p.y, a.p.z, b.p.x, b.p.y, b.p.z); const c = e.kind === 'mentor' ? brand2 : brand; lc.push(c.r, c.g, c.b, c.r, c.g, c.b); });
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
    lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: mode === 'hero' ? 0.22 : 0.3, blending: THREE.AdditiveBlending, depthWrite: false })); group.add(lines);
    st._edgeIdx = idx;
  };
  build(data);

  // --- pulses travelling along edges (data flowing between people) ---
  const PN = 36; const pg = new THREE.BufferGeometry(); const pp = new Float32Array(PN * 3), pc = new Float32Array(PN * 3), psz = new Float32Array(PN).fill(3.2);
  for (let i = 0; i < PN; i++) pc.set([1, 1, 1], i * 3);
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pc, 3)); pg.setAttribute('size', new THREE.BufferAttribute(psz, 1));
  const pulses = new THREE.Points(pg, glowMaterial({ scale: 300, opacity: 1 })); group.add(pulses);
  const pulseState = Array.from({ length: PN }, () => ({ e: Math.floor(R() * 1e6), t: R(), v: 0.15 + R() * 0.3 }));

  // --- interaction ---
  const ray = new THREE.Raycaster(); ray.params.Points.threshold = mode === 'hero' ? 1.0 : 0.9;
  let hover = -1; let drag = null; let rotY = 0, rotX = 0, velY = 0; let moved = 0;
  const el = st.canvas;
  el.style.touchAction = 'pan-y';
  el.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; moved = 0; });
  window.addEventListener('pointerup', onUp); window.addEventListener('pointermove', onDrag);
  function onDrag(e) { if (!drag) return; const dx = e.clientX - drag.x; const dy = e.clientY - drag.y; moved += Math.abs(dx) + Math.abs(dy); drag = { x: e.clientX, y: e.clientY }; velY = dx * 0.004; rotY += dx * 0.004; rotX = Math.max(-0.6, Math.min(0.6, rotX + dy * 0.003)); }
  function onUp() { if (drag && moved < 6 && hover >= 0 && onPick) onPick(nodes[hover]); drag = null; }
  let scrollP = 0; const onScroll = () => { const r = container.getBoundingClientRect(); scrollP = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height))); };
  if (scrollDriven) { window.addEventListener('scroll', onScroll, { passive: true }); onScroll(); }
  const autoSpin = reduced() ? 0 : (mode === 'hero' ? 0.035 : 0.02);
  const cam0 = camera.position.clone(); const tmp = new THREE.Vector3(); let flyTo = null;

  const off = st.add((dt, t) => {
    dustMat.uniforms.uTime.value = t; peopleMesh.material.uniforms.uTime.value = t; pulses.material.uniforms.uTime.value = t;
    if (!drag) { velY *= 0.94; rotY += velY + dt * autoSpin; }
    group.rotation.y += (rotY - group.rotation.y) * 0.08; group.rotation.x += ((rotX + (mode === 'hero' ? 0.12 : 0.05)) - group.rotation.x) * 0.08;
    // camera: mouse parallax + scroll fly-through
    const tx = cam0.x + st.pointer.nx * 4; const ty = cam0.y + st.pointer.ny * 2.5 - scrollP * 4; const tz = cam0.z - scrollP * 22;
    camera.position.x += (tx - camera.position.x) * 0.04; camera.position.y += (ty - camera.position.y) * 0.04; camera.position.z += (tz - camera.position.z) * 0.05;
    if (flyTo) { camera.position.lerp(flyTo, 0.06); }
    camera.lookAt(0, 0, 0);
    // pulses
    if (edges.length) pulseState.forEach((s, i) => { s.t += dt * s.v; if (s.t >= 1) { s.t = 0; s.e = Math.floor(Math.random() * edges.length); } const ed = edges[s.e % edges.length]; const a = nodes[st._edgeIdx.get(ed.a)]; const b = nodes[st._edgeIdx.get(ed.b)]; if (!a || !b) return; tmp.lerpVectors(a.p, b.p, s.t); pp[i * 3] = tmp.x; pp[i * 3 + 1] = tmp.y; pp[i * 3 + 2] = tmp.z; });
    pg.attributes.position.needsUpdate = true;
    // hover picking
    if (st.pointer.inside && !drag) {
      ray.setFromCamera({ x: st.pointer.nx, y: st.pointer.ny }, camera); group.updateMatrixWorld(true);
      const hit = ray.intersectObject(peopleMesh, false).sort((a, b) => a.distanceToRay - b.distanceToRay)[0];
      if (hit && hit.index !== hover) { hover = hit.index; const n = nodes[hover]; st.showTip(`<b>${n.name}</b><small>${n.sub || ''}</small>`, st.pointer.x, st.pointer.y); el.style.cursor = onPick ? 'pointer' : 'grab'; }
      else if (hit) st.showTip(`<b>${nodes[hover].name}</b><small>${nodes[hover].sub || ''}</small>`, st.pointer.x, st.pointer.y);
      else if (!hit && hover >= 0) { hover = -1; st.hideTip(); el.style.cursor = 'grab'; }
    }
  });

  return {
    update(d) { build(d); },
    focus(id) { const i = nodes.findIndex((n) => n.id === id); if (i < 0) return; const w = nodes[i].p.clone().applyMatrix4(group.matrixWorld); flyTo = w.clone().multiplyScalar(1.6).add(new THREE.Vector3(0, 3, 10)); setTimeout(() => { flyTo = null; }, 1800); },
    dispose() { off(); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointermove', onDrag); window.removeEventListener('scroll', onScroll); st.dispose(); },
  };
}
