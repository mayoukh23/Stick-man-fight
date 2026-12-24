const STORAGE_KEY = 'stick_man_fight_controls_v1';

export const PRESETS = {
  friendly1p: {
    p1Left: ['KeyA', 'ArrowLeft'],
    p1Right: ['KeyD', 'ArrowRight'],
    p1Jump: ['KeyW', 'Space'],
    p1Block: ['KeyS'],
    p1Light: ['KeyJ', 'KeyZ'],
    p1Heavy: ['KeyK', 'KeyX'],
    p1Dash: ['KeyL', 'KeyC'],
    p2Left: [],
    p2Right: [],
    p2Jump: [],
    p2Block: [],
    p2Light: [],
    p2Heavy: [],
    p2Dash: [],
  },
  arcade2p: {
    p1Left: ['KeyA'],
    p1Right: ['KeyD'],
    p1Jump: ['KeyW'],
    p1Block: ['KeyS'],
    p1Light: ['KeyF'],
    p1Heavy: ['KeyG'],
    p1Dash: ['KeyH'],
    p2Left: ['ArrowLeft'],
    p2Right: ['ArrowRight'],
    p2Jump: ['ArrowUp'],
    p2Block: ['ArrowDown'],
    p2Light: ['Comma', 'Numpad1'],
    p2Heavy: ['Period', 'Numpad2'],
    p2Dash: ['Slash', 'Numpad3'],
  },
};

export const ACTION_LABELS = [
  ['p1Left', 'P1 Move Left'],
  ['p1Right', 'P1 Move Right'],
  ['p1Jump', 'P1 Jump'],
  ['p1Block', 'P1 Block'],
  ['p1Light', 'P1 Light Hit'],
  ['p1Heavy', 'P1 Heavy Hit'],
  ['p1Dash', 'P1 Dash'],
  ['p2Left', 'P2 Move Left'],
  ['p2Right', 'P2 Move Right'],
  ['p2Jump', 'P2 Jump'],
  ['p2Block', 'P2 Block'],
  ['p2Light', 'P2 Light Hit'],
  ['p2Heavy', 'P2 Heavy Hit'],
  ['p2Dash', 'P2 Dash'],
];

export function formatCode(code) {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map = {
    ArrowLeft: '←',
    ArrowRight: '→',
    ArrowUp: '↑',
    ArrowDown: '↓',
    Space: 'Space',
    Comma: ',',
    Period: '.',
    Slash: '/',
  };
  return map[code] || code;
}

export class ControlsManager {
  constructor() {
    this.heldCodes = new Set();
    this.touchActions = new Set();
    this.preset = 'friendly1p';
    this.bindings = structuredClone(PRESETS.friendly1p);
    this.load();
  }

  load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!raw) return;
      this.preset = raw.preset && (PRESETS[raw.preset] || raw.preset === 'custom') ? raw.preset : 'friendly1p';
      const base = PRESETS[this.preset] || PRESETS.friendly1p;
      this.bindings = { ...structuredClone(base), ...(raw.bindings || {}) };
    } catch {
      this.preset = 'friendly1p';
      this.bindings = structuredClone(PRESETS.friendly1p);
    }
  }

  save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ preset: this.preset, bindings: this.bindings }));
  }

  applyPreset(presetName) {
    if (!PRESETS[presetName]) return;
    this.preset = presetName;
    this.bindings = structuredClone(PRESETS[presetName]);
    this.save();
  }

  setPrimaryBinding(action, code) {
    this.preset = 'custom';
    this.bindings[action] = [code];
    this.save();
  }

  onKeyDown(code) {
    this.heldCodes.add(code);
  }

  onKeyUp(code) {
    this.heldCodes.delete(code);
  }

  setTouchAction(action, active) {
    if (active) this.touchActions.add(action);
    else this.touchActions.delete(action);
  }

  isActive(action) {
    if (this.touchActions.has(action)) return true;
    const codes = this.bindings[action] || [];
    return codes.some((c) => this.heldCodes.has(c));
  }
}
