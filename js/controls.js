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
    p1Special: ['KeyU', 'KeyE'],
    p2Left: [],
    p2Right: [],
    p2Jump: [],
    p2Block: [],
    p2Light: [],
    p2Heavy: [],
    p2Dash: [],
    p2Special: [],
  },
  arcade2p: {
    p1Left: ['KeyA'],
    p1Right: ['KeyD'],
    p1Jump: ['KeyW'],
    p1Block: ['KeyS'],
    p1Light: ['KeyF'],
    p1Heavy: ['KeyG'],
    p1Dash: ['KeyH'],
    p1Special: ['KeyR'],
    p2Left: ['ArrowLeft'],
    p2Right: ['ArrowRight'],
    p2Jump: ['ArrowUp'],
    p2Block: ['ArrowDown'],
    p2Light: ['Comma', 'Numpad1'],
    p2Heavy: ['Period', 'Numpad2'],
    p2Dash: ['Slash', 'Numpad3'],
    p2Special: ['Semicolon', 'Numpad0'],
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
  ['p1Special', 'P1 Special'],
  ['p2Left', 'P2 Move Left'],
  ['p2Right', 'P2 Move Right'],
  ['p2Jump', 'P2 Jump'],
  ['p2Block', 'P2 Block'],
  ['p2Light', 'P2 Light Hit'],
  ['p2Heavy', 'P2 Heavy Hit'],
  ['p2Dash', 'P2 Dash'],
  ['p2Special', 'P2 Special'],
];

export function formatCode(code) {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  const map = {
    ArrowLeft: '←',
    ArrowRight: '→',
    ArrowUp: '↑',
    ArrowDown: '↓',
    Space: 'Space',
    Comma: ',',
    Period: '.',
    Slash: '/',
    Semicolon: ';',
  };
  return map[code] || code;
}

export class ControlsManager {
  constructor() {
    this.heldCodes = new Set();
    this.touchActions = new Set();
    this.preset = 'friendly1p';
    this.arrowMode = 'p2Move';
    this.bindings = structuredClone(PRESETS.friendly1p);
    this.load();
  }

  load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!raw) return;
      this.preset = raw.preset && (PRESETS[raw.preset] || raw.preset === 'custom') ? raw.preset : 'friendly1p';
      this.arrowMode = raw.arrowMode === 'p1Combat' ? 'p1Combat' : 'p2Move';
      const base = PRESETS[this.preset] || PRESETS.friendly1p;
      this.bindings = { ...structuredClone(base), ...(raw.bindings || {}) };
    } catch {
      this.preset = 'friendly1p';
      this.arrowMode = 'p2Move';
      this.bindings = structuredClone(PRESETS.friendly1p);
    }
  }

  save() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ preset: this.preset, arrowMode: this.arrowMode, bindings: this.bindings })
      );
    } catch {}
  }

  applyPreset(presetName) {
    if (!PRESETS[presetName]) return;
    this.preset = presetName;
    this.bindings = structuredClone(PRESETS[presetName]);
    this.arrowMode = presetName === 'arcade2p' ? 'p2Move' : 'p1Combat';
    this.save();
  }

  toggleArrowMode() {
    this.arrowMode = this.arrowMode === 'p2Move' ? 'p1Combat' : 'p2Move';
    this.bindings.p1Jump = (this.bindings.p1Jump || []).filter((c) => c !== 'ArrowUp');
    this.bindings.p1Block = (this.bindings.p1Block || []).filter((c) => c !== 'ArrowDown');
    this.bindings.p2Jump = (this.bindings.p2Jump || []).filter((c) => c !== 'ArrowUp');
    this.bindings.p2Block = (this.bindings.p2Block || []).filter((c) => c !== 'ArrowDown');

    if (this.arrowMode === 'p1Combat') {
      this.bindings.p1Jump = ['KeyW', 'Space', 'ArrowUp'];
      this.bindings.p1Block = ['KeyS', 'ArrowDown'];
    } else {
      this.bindings.p1Jump = ['KeyW', 'Space'];
      this.bindings.p1Block = ['KeyS'];
      this.bindings.p2Jump = ['ArrowUp'];
      this.bindings.p2Block = ['ArrowDown'];
    }
    this.save();
    return this.arrowMode;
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
