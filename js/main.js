import { SoundEngine } from './audio.js';
import { ACTION_LABELS, ControlsManager, formatCode } from './controls.js';
import { GameEngine } from './engine.js';

const PAD_KEY = 'stick_man_fight_br_pad_v1';
const ROTATE_KEY = 'stick_man_fight_auto_rotate_v1';

const canvas = document.getElementById('game');
const controls = new ControlsManager();
const audio = new SoundEngine();

const ui = {
  p1Name: document.getElementById('p1-name'),
  p2Name: document.getElementById('p2-name'),
  p1Hp: document.getElementById('p1-hp'),
  p2Hp: document.getElementById('p2-hp'),
  p1Stamina: document.getElementById('p1-stamina'),
  p2Stamina: document.getElementById('p2-stamina'),
  p1Rounds: document.getElementById('p1-rounds'),
  p2Rounds: document.getElementById('p2-rounds'),
  roundLabel: document.getElementById('round-label'),
  timer: document.getElementById('timer'),
  modeBadge: document.getElementById('mode-badge'),
  keyStrip: document.getElementById('key-strip'),
  overlay: document.getElementById('overlay'),
  remapModal: document.getElementById('remap-modal'),
  remapGrid: document.getElementById('remap-grid'),
  touchControls: document.getElementById('touch-controls'),
  stickWheel: document.getElementById('stick-wheel'),
  stickKnob: document.getElementById('stick-knob'),
  btnRotateFs: document.getElementById('btn-rotate-fs'),
  btnPadSwitch: document.getElementById('btn-pad-switch'),
  btnArrowSwitch: document.getElementById('btn-arrow-switch'),
  btnStart: document.getElementById('btn-start'),
  btnPause: document.getElementById('btn-pause'),
  btnMute: document.getElementById('btn-mute'),
  btnControls: document.getElementById('btn-controls'),
  btnOpenRemap: document.getElementById('btn-open-remap'),
  btnCloseRemap: document.getElementById('btn-close-remap'),
  btnResetKeys: document.getElementById('btn-reset-keys'),
};

let listeningAction = null;
let selectedP1Char = 'goku';
let selectedP2Char = 'vegeta';
let padMode = localStorage.getItem(PAD_KEY) === 'dpad' ? 'dpad' : 'wheel';
let horizontalLockEnabled = localStorage.getItem(ROTATE_KEY) === '1';

function isPortraitViewport() {
  return window.innerHeight > window.innerWidth;
}

function syncRotateButton() {
  const isFs = Boolean(document.fullscreenElement);
  const active = horizontalLockEnabled || isFs;
  ui.btnRotateFs.classList.toggle('active', active);
  ui.btnRotateFs.setAttribute('aria-pressed', String(active));
  ui.btnRotateFs.textContent = horizontalLockEnabled ? 'Land: ON' : isFs ? 'FS: ON' : 'Rotate & FS';
}

function applyFallbackOrientation() {
  const shouldRotate = horizontalLockEnabled && isPortraitViewport();
  document.body.classList.toggle('force-landscape', shouldRotate);
  syncRotateButton();
}

async function enableHorizontalFullscreen() {
  horizontalLockEnabled = true;
  localStorage.setItem(ROTATE_KEY, '1');

  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    }
  } catch {
    // Fullscreen can be blocked in embedded webviews; rotation fallback still runs.
  }

  try {
    if (screen.orientation && typeof screen.orientation.lock === 'function') {
      await screen.orientation.lock('landscape');
    }
  } catch {
    // Fallback CSS rotation handles portrait devices that disallow orientation lock.
  }

  applyFallbackOrientation();
}

async function disableHorizontalFullscreen() {
  horizontalLockEnabled = false;
  localStorage.setItem(ROTATE_KEY, '0');
  document.body.classList.remove('force-landscape');

  try {
    if (screen.orientation && typeof screen.orientation.unlock === 'function') {
      screen.orientation.unlock();
    }
  } catch {
    // Ignore unlock errors.
  }

  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen();
    }
  } catch {
    // Ignore exit errors.
  }

  syncRotateButton();
}

ui.btnRotateFs.addEventListener('click', async () => {
  audio.unlock();
  if (horizontalLockEnabled || document.fullscreenElement) {
    await disableHorizontalFullscreen();
  } else {
    await enableHorizontalFullscreen();
  }
});

document.addEventListener('fullscreenchange', applyFallbackOrientation);
window.addEventListener('resize', applyFallbackOrientation);
window.addEventListener('orientationchange', applyFallbackOrientation);

function applyPadMode() {
  ui.touchControls.classList.toggle('mode-wheel', padMode === 'wheel');
  ui.touchControls.classList.toggle('mode-dpad', padMode === 'dpad');
  ui.btnPadSwitch.textContent = padMode === 'wheel' ? 'Pad: Wheel' : 'Pad: D-Pad';
  localStorage.setItem(PAD_KEY, padMode);
}

function renderRoundDots(container, wins, cls) {
  container.innerHTML = [0, 1]
    .map((i) => `<span class="round-dot ${i < wins ? `won ${cls}` : ''}"></span>`)
    .join('');
}

function renderKeyStrip() {
  const b = controls.bindings;
  const pill = (label, codes) =>
    `<span>${label}: ${(codes.length ? codes : ['—']).map((c) => `<kbd>${formatCode(c)}</kbd>`).join('/')}</span>`;
  ui.keyStrip.innerHTML = [
    pill('Move', [...(b.p1Left || []).slice(0, 1), ...(b.p1Right || []).slice(0, 1)]),
    pill('Jump', (b.p1Jump || []).slice(0, 2)),
    pill('Block', (b.p1Block || []).slice(0, 2)),
    pill('Light', b.p1Light),
    pill('Heavy', b.p1Heavy),
    pill('Dash', b.p1Dash),
    pill('Special', b.p1Special),
  ].join('');
  ui.btnArrowSwitch.textContent = controls.arrowMode === 'p1Combat' ? 'Arrows: P1 ↑/↓' : 'Arrows: P2 Move';
}

function renderRemapGrid() {
  ui.remapGrid.innerHTML = ACTION_LABELS.map(([action, label]) => {
    const codes = controls.bindings[action] || [];
    const text = codes.length ? codes.map(formatCode).join(' / ') : '—';
    const listening = listeningAction === action ? 'listening' : '';
    return `
      <div class="remap-item">
        <span>${label}</span>
        <button class="remap-key ${listening}" data-action="${action}" type="button">${text}</button>
      </div>
    `;
  }).join('');
}

function syncPickerButtons() {
  document.querySelectorAll('#preset-picker button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.preset === controls.preset);
  });
  document.querySelectorAll('#mode-picker button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === engine.mode);
  });
  document.querySelectorAll('#p1-char-picker button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.char === selectedP1Char);
  });
  document.querySelectorAll('#p2-char-picker button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.char === selectedP2Char);
  });
}

const engine = new GameEngine(
  canvas,
  controls,
  audio,
  (hud) => {
    ui.p1Name.textContent = hud.p1Name;
    ui.p2Name.textContent = hud.p2Name;
    ui.p1Hp.style.width = `${hud.p1Hp}%`;
    ui.p2Hp.style.width = `${hud.p2Hp}%`;
    ui.p1Stamina.style.width = `${hud.p1Stamina}%`;
    ui.p2Stamina.style.width = `${hud.p2Stamina}%`;
    ui.roundLabel.textContent = `ROUND ${hud.round}`;
    ui.timer.textContent = String(hud.timer);
    ui.modeBadge.textContent = hud.mode.toUpperCase();
    ui.btnPause.textContent = hud.paused ? 'Resume' : 'Pause';
    renderRoundDots(ui.p1Rounds, hud.p1Wins, 'p1');
    renderRoundDots(ui.p2Rounds, hud.p2Wins, 'p2');
  },
  (headline) => {
    ui.overlay.querySelector('h1').textContent = headline;
    ui.overlay.querySelector('.subtitle').textContent = 'Best of 3 complete — play again or switch fighters.';
    ui.btnStart.textContent = 'Rematch';
    ui.overlay.classList.remove('hidden');
  }
);

document.querySelectorAll('#mode-picker button').forEach((btn) => {
  btn.addEventListener('click', () => {
    engine.setMode(btn.dataset.mode);
    if (btn.dataset.mode === '2p' && controls.preset === 'friendly1p') {
      controls.applyPreset('arcade2p');
      renderKeyStrip();
      renderRemapGrid();
    }
    syncPickerButtons();
  });
});

document.querySelectorAll('#p1-char-picker button').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedP1Char = btn.dataset.char;
    engine.setCharacters(selectedP1Char, selectedP2Char);
    syncPickerButtons();
  });
});

document.querySelectorAll('#p2-char-picker button').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedP2Char = btn.dataset.char;
    engine.setCharacters(selectedP1Char, selectedP2Char);
    syncPickerButtons();
  });
});

document.querySelectorAll('#preset-picker button').forEach((btn) => {
  btn.addEventListener('click', () => {
    controls.applyPreset(btn.dataset.preset);
    renderKeyStrip();
    renderRemapGrid();
    syncPickerButtons();
  });
});

ui.btnPadSwitch.addEventListener('click', () => {
  padMode = padMode === 'wheel' ? 'dpad' : 'wheel';
  applyPadMode();
});

ui.btnArrowSwitch.addEventListener('click', () => {
  controls.toggleArrowMode();
  renderKeyStrip();
  renderRemapGrid();
});

ui.btnStart.addEventListener('click', () => {
  audio.unlock();
  engine.setCharacters(selectedP1Char, selectedP2Char);
  ui.overlay.classList.add('hidden');
  engine.startMatch();
});

ui.btnPause.addEventListener('click', () => engine.togglePause());
ui.btnMute.addEventListener('click', () => {
  audio.unlock();
  audio.setMuted(!audio.muted);
  ui.btnMute.textContent = audio.muted ? 'SFX: OFF' : 'SFX: ON';
});

const openRemap = () => {
  listeningAction = null;
  renderRemapGrid();
  ui.remapModal.classList.remove('hidden');
};
ui.btnControls.addEventListener('click', openRemap);
ui.btnOpenRemap.addEventListener('click', openRemap);
ui.btnCloseRemap.addEventListener('click', () => {
  listeningAction = null;
  ui.remapModal.classList.add('hidden');
});

ui.remapGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('.remap-key');
  if (!btn) return;
  listeningAction = btn.dataset.action;
  renderRemapGrid();
});

ui.btnResetKeys.addEventListener('click', () => {
  const fallback = engine.mode === '2p' ? 'arcade2p' : 'friendly1p';
  controls.applyPreset(fallback);
  listeningAction = null;
  renderKeyStrip();
  renderRemapGrid();
  syncPickerButtons();
});

let wheelPointerId = null;
const maxRadius = 32;

function clearWheel() {
  controls.setTouchAction('p1Left', false);
  controls.setTouchAction('p1Right', false);
  controls.setTouchAction('p1Jump', false);
  controls.setTouchAction('p1Block', false);
  ui.stickKnob.style.transform = 'translate(0px, 0px)';
}

function updateWheel(clientX, clientY) {
  const rect = ui.stickWheel.getBoundingClientRect();
  let dx = clientX - (rect.left + rect.width / 2);
  let dy = clientY - (rect.top + rect.height / 2);
  const dist = Math.hypot(dx, dy);
  if (dist > maxRadius) {
    dx = (dx / dist) * maxRadius;
    dy = (dy / dist) * maxRadius;
  }
  ui.stickKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  const dz = 11;
  controls.setTouchAction('p1Left', dx < -dz);
  controls.setTouchAction('p1Right', dx > dz);
  controls.setTouchAction('p1Jump', dy < -dz * 1.2);
  controls.setTouchAction('p1Block', dy > dz * 1.2);
}

ui.stickWheel.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  wheelPointerId = e.pointerId;
  ui.stickWheel.setPointerCapture(e.pointerId);
  updateWheel(e.clientX, e.clientY);
});

ui.stickWheel.addEventListener('pointermove', (e) => {
  if (e.pointerId !== wheelPointerId) return;
  e.preventDefault();
  updateWheel(e.clientX, e.clientY);
});

const releaseWheel = (e) => {
  if (e.pointerId !== wheelPointerId) return;
  wheelPointerId = null;
  clearWheel();
};

ui.stickWheel.addEventListener('pointerup', releaseWheel);
ui.stickWheel.addEventListener('pointercancel', releaseWheel);

document.querySelectorAll('#touch-controls button[data-act]').forEach((btn) => {
  const act = btn.dataset.act;
  const on = (e) => {
    e.preventDefault();
    audio.unlock();
    btn.classList.add('active');
    controls.setTouchAction(act, true);
  };
  const off = () => {
    btn.classList.remove('active');
    controls.setTouchAction(act, false);
  };
  btn.addEventListener('pointerdown', on);
  btn.addEventListener('pointerup', off);
  btn.addEventListener('pointercancel', off);
  btn.addEventListener('pointerleave', off);
});

window.addEventListener('keydown', (e) => {
  if (listeningAction) {
    e.preventDefault();
    if (e.code !== 'Escape') controls.setPrimaryBinding(listeningAction, e.code);
    listeningAction = null;
    renderKeyStrip();
    renderRemapGrid();
    syncPickerButtons();
    return;
  }
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  audio.unlock();
  controls.onKeyDown(e.code);
});

window.addEventListener('keyup', (e) => controls.onKeyUp(e.code));

applyPadMode();
applyFallbackOrientation();
engine.setCharacters(selectedP1Char, selectedP2Char);
renderKeyStrip();
renderRemapGrid();
syncPickerButtons();
requestAnimationFrame((t) => engine.step(t));
