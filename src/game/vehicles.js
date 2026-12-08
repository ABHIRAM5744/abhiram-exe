// Drivable cars. Arcade handling on the real terrain: throttle/brake/reverse, speed-sensitive steering, grip that
// lets the tail step out a little, pitch and roll from four wheel heights, faster on roads than off-road, water
// stops you, buildings/trees/posts push you back. Chase camera with speed-based field of view.
import * as THREE from 'three';
import { nearestRoad, CITY_R } from './layout.js';

export function createVehicles({ scene, field, physics, lib, carModel, carModels = [], spots }) {
  const cars = [], tmp = new THREE.Vector3();
  const hAt = (x, z) => physics.groundAt(x, z);
  // v14: realistic Blender cars (sedan / hatchback / SUV) when loaded, the old box car otherwise
  const models = carModels.length ? carModels : [carModel];
  function buildCar(color, kind = 0) {
    const g = new THREE.Group(), model = models[kind % models.length];
    model.scene.updateMatrixWorld(true);
    model.scene.traverse(o => {
      if (!o.isMesh) return;
      const name = (o.material.name || '').toUpperCase();
      let m;
      if (name === 'METAL_PAINT') m = lib.carPaint ? lib.carPaint(color) : Object.assign(lib.METAL_PAINT.clone(), { color: new THREE.Color(color) });
      else if (name === 'GLASS' && lib.CAR_GLASS && carModels.length) m = lib.CAR_GLASS;
      else m = lib[name] || lib.METAL_PAINT;
      const mesh = new THREE.Mesh(o.geometry, m); mesh.applyMatrix4(o.matrixWorld);
      mesh.castShadow = /PAINT|PLASTIC|RUBBER/.test(name); mesh.receiveShadow = name === 'METAL_PAINT'; g.add(mesh);
    });
    if (lib.carShadow) g.add(lib.carShadow());
    // the Blender car faces +X: turn it so the group's forward is +Z
    const wrap = new THREE.Group(); g.rotation.y = -Math.PI / 2; wrap.add(g); scene.add(wrap); return wrap;
  }
  const COLORS = ['#9e1b1b', '#1f4e8c', '#d8d8d4', '#1c1d20', '#5f6b73', '#2f5d3a', '#b8860b', '#6b1f3a'];
  spots.forEach((s, i) => {
    const mesh = buildCar(COLORS[i % COLORS.length], i);
    const c = { mesh, x: s.x, z: s.z, yaw: s.yaw, v: 0, steer: 0, y: field.height(s.x, s.z), pitch: 0, roll: 0, slip: 0, home: { ...s }, id: i };
    place(c, 1); cars.push(c);
  });
  function place(c, k) {
    const f = [Math.sin(c.yaw), Math.cos(c.yaw)], r = [Math.cos(c.yaw), -Math.sin(c.yaw)];
    const hf = (hAt(c.x + f[0] * 1.5 + r[0] * 0.85, c.z + f[1] * 1.5 + r[1] * 0.85) + hAt(c.x + f[0] * 1.5 - r[0] * 0.85, c.z + f[1] * 1.5 - r[1] * 0.85)) / 2;
    const hb = (hAt(c.x - f[0] * 1.5 + r[0] * 0.85, c.z - f[1] * 1.5 + r[1] * 0.85) + hAt(c.x - f[0] * 1.5 - r[0] * 0.85, c.z - f[1] * 1.5 - r[1] * 0.85)) / 2;
    const hr = (hAt(c.x + r[0] * 0.9, c.z + r[1] * 0.9)), hl = (hAt(c.x - r[0] * 0.9, c.z - r[1] * 0.9));
    const ty = Math.max((hf + hb) / 2, 0), tp = Math.atan2(hb - hf, 3.0), tr = Math.atan2(hl - hr, 1.8);
    c.y += (ty - c.y) * Math.min(1, k); c.pitch += (tp - c.pitch) * Math.min(1, k); c.roll += (tr - c.roll) * Math.min(1, k);
    c.mesh.position.set(c.x, c.y, c.z); c.mesh.rotation.set(c.pitch, c.yaw, c.roll, 'YXZ');
  }
  let driving = null;
  const input = { throttle: 0, brake: 0, steer: 0, hand: false, boost: false };
  const keys = {};
  addEventListener('keydown', e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; keys[e.code] = true; });
  addEventListener('keyup', e => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  let touch = { x: 0, y: 0 };
  function nearest(p, max = 3.4) { let best = null, bd = max; for (const c of cars) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd && c !== driving) { bd = d; best = c; } } return best; }
  function enter(c) { driving = c; c.v = 0; }
  function exit() {
    const c = driving; driving = null; if (!c) return null;
    c.v = 0; const r = [Math.cos(c.yaw), -Math.sin(c.yaw)];
    for (const side of [-1, 1]) { const x = c.x - r[0] * 2.2 * side, z = c.z - r[1] * 2.2 * side; if (hAt(x, z) > 0.2) return { x, z }; }
    return { x: c.x, z: c.z + 3 };
  }
  function collide(c) {
    const R = 1.7; let hit = 0;
    for (const o of physics.circles) { const dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz), m = o.r + R; if (d < m && d > 1e-4) { c.x = o.x + dx / d * m; c.z = o.z + dz / d * m; hit = 1; } }
    for (const b of physics.boxes) {
      if (b.floor || b.top < c.y + 0.3 || b.bottom > c.y + 1.6) continue;
      const co = Math.cos(-b.rot), si = Math.sin(-b.rot), dx = c.x - b.x, dz = c.z - b.z;
      const lx = dx * co - dz * si, lz = dx * si + dz * co;
      const qx = Math.max(-b.hw, Math.min(b.hw, lx)), qz = Math.max(-b.hd, Math.min(b.hd, lz));
      const ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
      if (d < R) {
        let nx, nz2, push;
        if (d > 1e-4) { nx = ex / d; nz2 = ez / d; push = R - d; } else { const ox = b.hw - Math.abs(lx), oz = b.hd - Math.abs(lz); if (ox < oz) { nx = Math.sign(lx) || 1; nz2 = 0; push = ox + R; } else { nx = 0; nz2 = Math.sign(lz) || 1; push = oz + R; } }
        const wx = nx * co + nz2 * si, wz = -nx * si + nz2 * co; c.x += wx * push; c.z += wz * push; hit = 1;
      }
    }
    for (const o of cars) if (o !== c) { const dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz); if (d < 3.4 && d > 1e-4) { c.x = o.x + dx / d * 3.4; c.z = o.z + dz / d * 3.4; hit = 1; } }
    return hit;
  }
  let bump = 0;
  function update(dt, cam) {
    for (const c of cars) if (c !== driving) place(c, dt * 6);
    if (!driving) return null;
    const c = driving;
    input.throttle = (keys.KeyW || keys.ArrowUp ? 1 : 0) + Math.max(0, -touch.y);
    input.brake = (keys.KeyS || keys.ArrowDown ? 1 : 0) + Math.max(0, touch.y);
    input.steer = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0) - touch.x;
    input.hand = !!keys.Space; input.boost = !!(keys.ShiftLeft || keys.ShiftRight);
    // surface: roads and the city are fast, grass/dirt slows you down
    const onRoad = Math.hypot(c.x, c.z) < CITY_R || !!nearestRoad(c.x, c.z, 5) || field.path(c.x, c.z) > 0.4;
    const vmax = (onRoad ? 38 : 19) * (input.boost ? 1.25 : 1), accel = onRoad ? 9 : 6;
    if (input.throttle > 0.05) c.v += (c.v < 0 ? 14 : accel * input.throttle * (1 - Math.max(0, c.v) / vmax)) * dt;
    if (input.brake > 0.05) c.v -= (c.v > 0.5 ? 16 : 5) * input.brake * dt;
    c.v = Math.max(-8, c.v);
    c.v -= c.v * (onRoad ? 0.08 : 0.35) * dt + Math.sign(c.v) * (input.throttle < 0.05 && input.brake < 0.05 ? 1.2 : 0) * dt;
    if (input.hand) c.v *= 1 - 1.8 * dt;
    if (Math.abs(c.v) < 0.05 && input.throttle < 0.05) c.v = 0;
    // steering: lock shrinks with speed; a little slip when the handbrake is on
    const maxSteer = 0.6 / (1 + Math.abs(c.v) * 0.06);
    c.steer += (THREE.MathUtils.clamp(input.steer, -1, 1) * maxSteer - c.steer) * Math.min(1, dt * 6);
    const yawRate = c.v / 2.8 * Math.tan(c.steer) * (input.hand ? 1.6 : 1);
    c.yaw += yawRate * dt;
    c.slip += ((input.hand ? yawRate * 0.35 : 0) - c.slip) * Math.min(1, dt * 3);
    const ox = c.x, oz = c.z;
    c.x += Math.sin(c.yaw + c.slip) * c.v * dt; c.z += Math.cos(c.yaw + c.slip) * c.v * dt;
    // water and the world edge stop the car
    if (hAt(c.x, c.z) < 0.25 || Math.abs(c.x) > 1000 || Math.abs(c.z) > 1000) { c.x = ox; c.z = oz; c.v *= -0.2; bump = 1; }
    if (collide(c)) { const sp = Math.abs(c.v); c.v *= 0.35; if (sp > 6) bump = Math.min(1, sp / 20); }
    place(c, dt * 10);
    // chase camera
    const fwd = tmp.set(Math.sin(c.yaw), 0, Math.cos(c.yaw)), sp = Math.abs(c.v);
    const dist = 7.2 + sp * 0.07, height = 2.6 + sp * 0.02;
    const goal = new THREE.Vector3(c.x - fwd.x * dist, c.y + height, c.z - fwd.z * dist);
    goal.y = Math.max(goal.y, hAt(goal.x, goal.z) + 1.2);
    cam.position.lerp(goal, Math.min(1, dt * 5));
    cam.lookAt(c.x + fwd.x * 6, c.y + 1.2, c.z + fwd.z * 6);
    const fov = 58 + Math.min(16, sp * 0.4); if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 3); cam.updateProjectionMatrix(); }
    const out = { speed: c.v, kmh: Math.round(Math.abs(c.v) * 3.6), throttle: input.throttle, bump, onRoad };
    bump = 0; return out;
  }
  return {
    cars, update, enter, exit, nearest, place, makeCar: buildCar,
    get driving() { return driving; },
    setTouch(x, y) { touch = { x, y }; },
    headlight() { if (!driving) return null; const c = driving; return new THREE.Vector3(c.x + Math.sin(c.yaw) * 3, c.y + 0.9, c.z + Math.cos(c.yaw) * 3); },
  };
}
