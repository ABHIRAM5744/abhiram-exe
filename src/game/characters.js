// Playable characters. Explorer variants share the Mixamo X Bot rig + Blender-made gear; the robot and fox are
// openly licensed models (credits in CREDITS below and in the README).
export const CHARACTERS = [
  { id: 'explorer', name: 'Explorer', model: 'xbot', suit: '#2c323b', joint: '#0d0f12', glow: '#27e1ff', gear: true, blurb: 'Graphite suit, cyan visor' },
  { id: 'crimson', name: 'Crimson', model: 'xbot', suit: '#5c1822', joint: '#140608', glow: '#ff3b5c', gear: true, blurb: 'Red-team operator' },
  { id: 'volt', name: 'Volt', model: 'xbot', suit: '#c79a12', joint: '#16140c', glow: '#3dff8f', gear: true, blurb: 'High-vis field engineer' },
  { id: 'ghost', name: 'Ghost', model: 'xbot', suit: '#d6dce4', joint: '#2f3742', glow: '#8ab4ff', gear: true, blurb: 'Clean-room analyst' },
  { id: 'robot', name: 'Bolt the Robot', model: 'robot', glow: '#ffd23d', blurb: 'Expressive robot, waves hello' },
  { id: 'fox', name: 'Fox', model: 'fox', glow: '#ff9a3d', blurb: 'Fast, small, curious' },
  { id: 'luna', name: 'Luna', model: 'luna', glow: '#2f7bff', blurb: 'Golden retriever, blue collar' },
];
export const charById = id => CHARACTERS.find(c => c.id === id) || CHARACTERS[0];

// per-model rig info: clip names, natural speeds (m/s at timescale 1), target height, facing offset
export const MODELS = {
  xbot: { url: 'assets/models/Xbot.glb', height: 1.78, yaw: 0, clips: { idle: 'idle', walk: 'walk', run: 'run', wave: 'agree' }, walkRef: 1.9, runRef: 5.4, procedural: true },
  robot: { url: 'assets/models/characters/RobotExpressive.glb', height: 1.75, yaw: 0, clips: { idle: 'Idle', walk: 'Walking', run: 'Running', wave: 'Wave', jump: 'Jump' }, walkRef: 2.0, runRef: 5.2 },
  fox: { url: 'assets/models/characters/Fox.glb', height: 0.95, yaw: 0, clips: { idle: 'Survey', walk: 'Walk', run: 'Run' }, walkRef: 1.6, runRef: 5.6 },
  luna: { url: 'assets/models/characters/Luna.glb', height: 0.9, yaw: -Math.PI / 2, clips: { idle: 'Luna_Idle', walk: 'Luna_Walk', run: 'Luna_Trot' }, walkRef: 1.3, runRef: 3.6 },
};

export const CREDITS = [
  'Explorer rig & clips: "X Bot" by Mixamo (three.js examples).',
  'Explorer gear (backpack, visor, belt): modelled in Blender for this project.',
  'Bolt the Robot: "RobotExpressive" by Tomás Laulhé (Quaternius), CC0 1.0; modifications by Don McCurdy.',
  'Luna: the author\'s golden retriever, modelled and rigged in Blender (IndianLivingWorld/SourceArt/Luna), reduced for the web.',
  'Fox: model by PixelMannen (CC0 1.0); rigging & animation by tomkranis (CC BY 4.0); glTF conversion by @AsoboStudio and @scurest (CC BY 4.0).',
];
