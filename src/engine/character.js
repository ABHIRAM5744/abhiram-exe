// Third-person character: skinned, animated GLB (idle / walk / run blending), input, follow camera.
import * as THREE from 'three';

import { createAvatar } from './avatar.js';

export function createCharacter({ assets, charId, scene, physics, field, spawn }) {
  const root = new THREE.Group(); scene.add(root);
  let avatar = createAvatar({ assets, charId, scene, parent: root });
  function setCharacter(id) { if (id === avatar.char.id) return; avatar.dispose(); avatar = createAvatar({ assets, charId: id, scene, parent: root }); }

  const body = { pos: root.position, vel: new THREE.Vector3(), grounded: true };
  root.position.set(spawn.x, field.height(spawn.x, spawn.z), spawn.z);
  const st = { yaw: Math.PI, camYaw: Math.PI, camPitch: 0.28, dist: 4.6, speed: 0, sens: 1, blocked: false, auto: null, stepDist: 0, runLock: false };
  // the soldier faces -z by default; start looking at the plaza (towards -z)
  st.camYaw = 0; st.yaw = 0; if (innerWidth < innerHeight) st.dist = 5.8;

  // ── input ──
  const keys = {};
  addEventListener('keydown', e => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; keys[e.code] = true; if (e.code === 'Space') { e.preventDefault(); jump(); } });
  addEventListener('keyup', e => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  function jump() { if (body.grounded && !st.blocked) { body.vel.y = 6.2; body.grounded = false; } }
  const canvas = document.getElementById('c');
  let drag = null;
  canvas.addEventListener('pointerdown', e => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }; });
  addEventListener('pointermove', e => {
    if (document.pointerLockElement === canvas) { st.camYaw -= e.movementX * 0.0025 * st.sens; st.camPitch = clamp(st.camPitch + e.movementY * 0.002 * st.sens, -0.2, 1.1); return; }
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    st.camYaw -= dx * 0.005 * st.sens; st.camPitch = clamp(st.camPitch + dy * 0.004 * st.sens, -0.2, 1.1);
  });
  addEventListener('pointerup', e => { if (drag && e.pointerId === drag.id) { st.lastDragMoved = drag.moved; drag = null; } });
  canvas.addEventListener('wheel', e => { st.dist = clamp(st.dist + e.deltaY * 0.004, 2.2, 9); }, { passive: true });
  // joystick
  const stick = document.getElementById('stick'), knob = document.getElementById('knob'), touch = new THREE.Vector2();
  let sid = null, sc = { x: 0, y: 0 };
  stick.addEventListener('pointerdown', e => { e.stopPropagation(); sid = e.pointerId; stick.setPointerCapture(sid); const r = stick.getBoundingClientRect(); sc = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; mv(e); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === sid) mv(e); });
  const end = e => { if (e.pointerId === sid) { sid = null; touch.set(0, 0); knob.style.transform = ''; } };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  function mv(e) { let dx = e.clientX - sc.x, dy = e.clientY - sc.y; const l = Math.hypot(dx, dy), m = 48; if (l > m) { dx *= m / l; dy *= m / l; } knob.style.transform = `translate(${dx}px,${dy}px)`; touch.set(dx / m, dy / m); }
  document.getElementById('btn-jump').addEventListener('pointerdown', e => { e.preventDefault(); jump(); });
  const rb = document.getElementById('btn-run'); rb.addEventListener('pointerdown', e => { e.preventDefault(); st.runLock = !st.runLock; rb.classList.toggle('on', st.runLock); });

  const wish = new THREE.Vector3(), tmp = new THREE.Vector3(), camGoal = new THREE.Vector3(), look = new THREE.Vector3();

  function update(dt, camera, cinematic) {
    const inp = new THREE.Vector2();
    if (!st.blocked) {
      if (keys.KeyW || keys.ArrowUp) inp.y -= 1; if (keys.KeyS || keys.ArrowDown) inp.y += 1;
      if (keys.KeyA || keys.ArrowLeft) inp.x -= 1; if (keys.KeyD || keys.ArrowRight) inp.x += 1;
      inp.add(touch);
    }
    if (inp.lengthSq() > 0.01) st.auto = null;
    const run = (keys.ShiftLeft || keys.ShiftRight || st.runLock || touch.length() > 0.97) && !body.inWater;
    wish.set(0, 0, 0);
    if (st.auto) {
      tmp.subVectors(st.auto, root.position); tmp.y = 0;
      if (tmp.length() < 0.5) { st.auto = null; st.onArrive && st.onArrive(); } else wish.copy(tmp.normalize()).multiplyScalar(4.6);
    } else if (inp.lengthSq() > 0.0001) {
      if (inp.length() > 1) inp.normalize();
      const s = Math.sin(st.camYaw), c = Math.cos(st.camYaw);
      wish.set(inp.x * c + inp.y * s, 0, -inp.x * s + inp.y * c).multiplyScalar(run ? 5.6 : 2.1 * Math.max(0.6, inp.length()) + (inp.length() > 0.6 ? 0.2 : 0));
    }
    if (body.inWater) wish.multiplyScalar(0.55);
    // smooth acceleration
    const cur = new THREE.Vector3(body.vel.x, 0, body.vel.z); cur.lerp(wish, Math.min(1, dt * (body.grounded ? 10 : 2.5)));
    physics.step(body, cur, dt);
    st.speed = Math.hypot(body.vel.x, body.vel.z);
    if (st.speed > 0.15) { const ty = Math.atan2(body.vel.x, body.vel.z); let d = ty - st.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); st.yaw += d * Math.min(1, dt * 12); }
    root.rotation.y = st.yaw;
    avatar.update(dt, st.speed, body.grounded, body.landed);
    // footsteps by distance travelled
    st.step = false;
    if (body.grounded && st.speed > 0.5) { st.stepDist += st.speed * dt; if (st.stepDist > (st.speed > 3.2 ? 1.05 : 0.72)) { st.stepDist = 0; st.step = true; } }
    st.landed = body.landed; body.landed = false;
    // follow camera
    if (!cinematic) {
      const cp = Math.cos(st.camPitch), sp = Math.sin(st.camPitch);
      look.copy(root.position); look.y += 1.55;
      camGoal.set(look.x + Math.sin(st.camYaw) * cp * st.dist, look.y + sp * st.dist, look.z + Math.cos(st.camYaw) * cp * st.dist);
      // keep the camera above the ground
      const gh = field.height(camGoal.x, camGoal.z) + 0.5; if (camGoal.y < gh) camGoal.y = gh;
      camera.position.lerp(camGoal, Math.min(1, dt * 9));
      camera.lookAt(look);
    }
  }
  function interact(target) {
    avatar.interact();
    if (target) { st.yaw = Math.atan2(target.x - root.position.x, target.z - root.position.z); }
  }
  return { root, body, st, update, interact, setCharacter, get touch() { return touch; }, set avatarVisible(v) { root.visible = v; avatar.setVisible(v); }, get charId() { return avatar.char.id; }, get anim() { return st.speed < 0.15 ? 0 : st.speed < 3.2 ? 1 : 2; }, walkTo(p, cb) { st.auto = p.clone(); st.onArrive = cb; }, teleport(x, z) { root.position.set(x, physics.groundAt(x, z), z); body.vel.set(0, 0, 0); } };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
