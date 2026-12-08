// A visual avatar: one character model (cloned, so many players can share a loaded GLB), its animation mixer,
// speed-driven idle/walk/run blending, optional Blender gear and procedural jump/land/reach layers, and a name tag.
// Used for the local player (inside character.js) and for every remote player.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { MODELS, charById } from '../game/characters.js';

export function createAvatar({ assets, charId, scene, parent = scene, name = null }) {
  const ch = charById(charId), M = MODELS[ch.model], src = assets[ch.model];
  const model = cloneSkinned(src.scene);
  // normalise height so every character stands at its target size, feet at y=0
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model), h = box.max.y - box.min.y || 1;
  const s = M.height / h; model.scale.multiplyScalar(s); model.position.y = -box.min.y * s;
  model.rotation.y = M.yaw;
  model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    if (ch.model === 'xbot') {
      const n = (o.material.name || '').toLowerCase(), joint = n.includes('joint');
      o.material = new THREE.MeshStandardMaterial({ color: joint ? ch.joint : ch.suit, roughness: joint ? 0.7 : 0.48, metalness: joint ? 0.2 : 0.35, envMapIntensity: 1.1 });
    } else {
      o.material = o.material.clone(); if (o.material.metalness > 0.5) o.material.metalness = 0.4;
    }
  });
  const group = new THREE.Group(); group.add(model); parent.add(group);

  const mixer = new THREE.AnimationMixer(model);
  const find = n => n && src.animations.find(a => a.name.toLowerCase() === n.toLowerCase());
  const A = {};
  for (const k of ['idle', 'walk', 'run']) { const c = find(M.clips[k]); if (c) { A[k] = mixer.clipAction(c); A[k].play(); A[k].setEffectiveWeight(k === 'idle' ? 1 : 0); } }
  let wave = null; const wc = find(M.clips.wave);
  if (wc) {
    if (ch.model === 'xbot') { const add = wc.clone(); THREE.AnimationUtils.makeClipAdditive(add); wave = mixer.clipAction(add); wave.blendMode = THREE.AdditiveAnimationBlendMode; }
    else wave = mixer.clipAction(wc);
    wave.setLoop(THREE.LoopOnce); wave.clampWhenFinished = false;
  }
  const bones = {}; model.traverse(o => { if (o.isBone) { bones[o.name] = o; bones[o.name.replace(/^mixamorig:?/, '')] = o; } });

  // Blender gear follows bones by copying their world transform (keeps metre offsets independent of rig scale)
  const gearList = [];
  if (ch.gear && assets.gear) {
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(ch.glow).multiplyScalar(2.5) });
    const attach = (g, bone, off, scl = 1) => {
      if (!g || !bones[bone]) return; const m = g.scene.clone(true); m.scale.setScalar(scl);
      m.traverse(o => { if (o.isMesh) { o.castShadow = true; const n = (o.material.name || '').toUpperCase(); if (n.startsWith('EMIT')) o.material = glow; } });
      scene.add(m); gearList.push({ m, b: bones[bone], off });
    };
    attach(assets.gear.backpack, 'Spine2', new THREE.Vector3(0, 0, -0.1), 0.85);
    attach(assets.gear.visor, 'Head', new THREE.Vector3(0, 0.085, 0.02));
    attach(assets.gear.belt, 'Hips', new THREE.Vector3(0, 0.03, 0));
  }
  const gq = new THREE.Quaternion(), gp = new THREE.Vector3(), flipQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);

  // name tag (remote players): canvas sprite, sized in world units, always readable
  let tag = null;
  if (name) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
    g.fillStyle = 'rgba(4,7,12,.78)'; g.beginPath(); g.roundRect(8, 20, 496, 88, 44); g.fill();
    g.fillStyle = ch.glow; g.beginPath(); g.arc(64, 64, 16, 0, 7); g.fill();
    g.font = '700 54px Inter, "Segoe UI", Arial, sans-serif'; g.fillStyle = '#ffffff'; g.textBaseline = 'middle'; g.fillText(name, 100, 66, 390);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, toneMapped: false, transparent: true }));
    tag.scale.set(1.6, 0.4, 1); tag.position.y = M.height + 0.45; tag.renderOrder = 10; group.add(tag);
  }

  const weights = { idle: 1, walk: 0, run: 0 };
  let air = 0, land = 0, reach = 0;
  function update(dt, speed, grounded = true, landed = false) {
    const target = speed < 0.15 ? 'idle' : speed < 3.2 ? 'walk' : 'run';
    for (const k in weights) { weights[k] += ((k === target ? 1 : 0) - weights[k]) * Math.min(1, dt * 8); if (A[k]) A[k].setEffectiveWeight(weights[k]); }
    if (A.walk) A.walk.setEffectiveTimeScale(Math.max(0.6, speed / M.walkRef));
    if (A.run) A.run.setEffectiveTimeScale(grounded ? Math.max(0.7, speed / M.runRef) : 0.25);
    mixer.update(dt);
    air += ((grounded ? 0 : 1) - air) * Math.min(1, dt * 10);
    if (landed) land = 1; land = Math.max(0, land - dt * 3.5); reach = Math.max(0, reach - dt * 0.9);
    const crouch = Math.sin(land * Math.PI) * 0.9;
    if (M.procedural) {
      const rot = (n, x, y = 0, z = 0) => { const b = bones[n]; if (b) { b.rotateX(x); if (y) b.rotateY(y); if (z) b.rotateZ(z); } };
      if (air > 0.01) { rot('LeftUpLeg', -0.75 * air); rot('RightUpLeg', -0.45 * air); rot('LeftLeg', 1.1 * air); rot('RightLeg', 0.7 * air); rot('LeftArm', 0, 0, 0.4 * air); rot('RightArm', 0, 0, -0.4 * air); }
      if (crouch > 0.01) { rot('LeftUpLeg', -0.5 * crouch); rot('RightUpLeg', -0.5 * crouch); rot('LeftLeg', 0.9 * crouch); rot('RightLeg', 0.9 * crouch); rot('Spine', 0.25 * crouch); }
      const rk = Math.sin(Math.min(1, reach) * Math.PI);
      if (rk > 0.01) { rot('RightArm', -1.0 * rk, 0, 0.5 * rk); rot('RightForeArm', 0, -0.6 * rk, 0); rot('Spine2', 0.12 * rk); }
    } else {
      // non-Mixamo rigs: squash on landing, small hop pose in the air (whole-body, rig-independent)
      model.scale.y = model.scale.x * (1 - 0.12 * crouch + 0.04 * air);
    }
    model.position.y = -box.min.y * s - (M.procedural ? 0.13 * crouch : 0);
    if (gearList.length) {
      model.updateMatrixWorld(true);
      for (const g of gearList) { g.b.getWorldPosition(gp); g.b.getWorldQuaternion(gq); g.m.position.copy(g.off).applyQuaternion(gq).add(gp); g.m.quaternion.copy(gq).multiply(flipQ); }
    }
  }
  function interact() { reach = 1; if (wave) { wave.reset(); wave.setEffectiveWeight(1).play(); } }
  function dispose() { parent.remove(group); for (const g of gearList) scene.remove(g.m); mixer.stopAllAction(); if (tag) { tag.material.map.dispose(); tag.material.dispose(); } }
  function setVisible(v) { group.visible = v; for (const g of gearList) g.m.visible = v; }
  return { group, model, update, interact, dispose, setVisible, char: ch, height: M.height };
}
