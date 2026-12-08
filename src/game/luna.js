// Luna, the golden retriever (the author's own dog, modelled in Blender). She lives in Neon Plaza and roams on her
// own: wanders to new spots, sniffs around, follows you when you are close, catches up if you leave her far behind,
// steps out of the way of fast cars, and wags her tail when you pet her (E).
import * as THREE from 'three';
import { createAvatar } from '../engine/avatar.js';
import { L } from './layout.js';

export function createLuna({ assets, scene, physics, field, effects }) {
  if (!assets.luna) return null;
  const av = createAvatar({ assets, charId: 'luna', scene, name: 'Luna' });
  const body = { pos: av.group.position, vel: new THREE.Vector3(), grounded: true };
  av.group.position.set(6, field.height(6, 22), 22);
  let state = 'wander', target = null, wait = 2, yaw = 0, wag = 0, lostT = 0, spoke = 0;
  const tail = []; av.model.traverse(o => { if (o.isBone && /^tail_/.test(o.name)) tail.push(o); });
  const wish = new THREE.Vector3();
  function pickTarget(around, R) {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * R, x = around.x + Math.cos(a) * r, z = around.z + Math.sin(a) * r;
      if (field.height(x, z) > 0.5 && Math.abs(x) < 990 && Math.abs(z) < 990) return new THREE.Vector3(x, 0, z);
    }
    return null;
  }
  function update(dt, player, hidden, cars) {
    av.group.visible = !hidden;
    if (hidden) return;
    const p = av.group.position, pp = player.root.position, dPlayer = Math.hypot(pp.x - p.x, pp.z - p.z);
    // a fast car close by: get out of its way
    let flee = null;
    for (const c of cars || []) { if (Math.abs(c.v) > 5 && Math.hypot(c.x - p.x, c.z - p.z) < 7) { flee = new THREE.Vector3(p.x - c.x, 0, p.z - c.z).normalize(); break; } }
    if (dPlayer > 220) { lostT += dt; if (lostT > 12) { const a = player.st.yaw + Math.PI + (Math.random() - 0.5); p.set(pp.x + Math.sin(a) * 8, 0, pp.z + Math.cos(a) * 8); p.y = physics.groundAt(p.x, p.z); body.vel.set(0, 0, 0); lostT = 0; state = 'follow'; } }
    else lostT = 0;
    if (flee) state = 'flee';
    else if (state === 'flee') { state = 'wander'; target = null; wait = 0.5; }
    else if (state !== 'pet' && dPlayer < 14 && !player.driving) state = 'follow';
    else if (state === 'follow' && (dPlayer > 30 || player.driving)) { state = 'wander'; target = null; }
    wish.set(0, 0, 0);
    if (state === 'pet') { wait -= dt; if (wait <= 0) state = 'follow'; }
    else if (state === 'flee') wish.copy(flee).multiplyScalar(4.4);
    else if (state === 'follow') { if (dPlayer > 3.2) wish.set(pp.x - p.x, 0, pp.z - p.z).normalize().multiplyScalar(dPlayer > 9 ? 3.8 : 1.6); }
    else {                                                          // wander: stroll to a new spot, sniff, repeat
      if (!target) { wait -= dt; if (wait <= 0) { target = pickTarget(dPlayer < 60 ? pp : p, 22); wait = 2 + Math.random() * 5; } }
      if (target) { const d = Math.hypot(target.x - p.x, target.z - p.z); if (d < 1.2) target = null; else wish.set(target.x - p.x, 0, target.z - p.z).normalize().multiplyScalar(d > 14 ? 3.4 : 1.4); }
    }
    const cur = new THREE.Vector3(body.vel.x, 0, body.vel.z).lerp(wish, Math.min(1, dt * 6));
    physics.step(body, cur, dt);
    const sp = Math.hypot(body.vel.x, body.vel.z);
    if (sp > 0.2) { const ty = Math.atan2(body.vel.x, body.vel.z); let d = ty - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * Math.min(1, dt * 8); }
    else if (state === 'follow' || state === 'pet') { const ty = Math.atan2(pp.x - p.x, pp.z - p.z); let d = ty - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * Math.min(1, dt * 4); }
    av.group.rotation.y = yaw;
    av.update(dt, sp, body.grounded, false);
    // tail wag on top of the clip: always a little, a lot when happy
    wag += dt * (state === 'pet' ? 18 : state === 'follow' ? 9 : 5);
    const amp = state === 'pet' ? 0.55 : state === 'follow' ? 0.3 : 0.12;
    tail.forEach((b, i) => { b.rotateZ(Math.sin(wag - i * 0.6) * amp); });
    spoke = Math.max(0, spoke - dt);
  }
  function pet() {
    state = 'pet'; wait = 3.2; const p = av.group.position;
    if (effects) effects.burst(p.x, p.y + 0.8, p.z);
    return spoke <= 0 ? (spoke = 4, true) : false;
  }
  return { update, pet, avatar: av, get pos() { return av.group.position; }, get state() { return state; } };
}
