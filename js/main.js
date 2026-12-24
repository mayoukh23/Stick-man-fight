import { SoundEngine } from './audio.js?v=6';
import { ACTION_LABELS, ControlsManager, formatCode } from './controls.js?v=6';
import { GameEngine } from './engine.js?v=6';

const root = document.getElementById('game-root');
const canvas = document.getElementById('game');
const controls = new ControlsManager();
const audio = new SoundEngine();

const fullBtn = document.getElementById('fullscreen-btn');
const fullLabel = document.getElementById('fullscreen-label');
const rotateBtn = document.getElementById('orientation-btn');
const rotateLabel = document.getElementById('orientation-label');
const toast = document.getElementById('display-toast');

let landscapeLocked = false;
let toastTimer;

function showToast(text) {
  if (!toast) return;
  toast.textContent = text;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}

function isFull() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement);
}

function updateFullLabel() {
  if (fullLabel) fullLabel.textContent = isFull() ? 'EXIT FULL' : 'FULLSCREEN';
}

function updateRotateLabel() {
  if (rotateLabel) {
    rotateLabel.textContent = landscapeLocked ? 'LANDSCAPE LOCK' : 'AUTO ROTATE';
  }
}

async function toggleFullscreen() {
  try {
    if (isFull()) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) await exit.call(document);
    } else {
      const target = root || document.documentElement;
      const enter = target.requestFullscreen || target.webkitRequestFullscreen;
      if (!enter) return showToast('Fullscreen not supported in this browser.');
      await enter.call(target);
    }
  } catch {
    showToast('Browser blocked fullscreen. Try again.');
  }
  updateFullLabel();
}

async function toggleRotation() {
  if (landscapeLocked) {
    try { screen.orientation?.unlock?.(); } catch {}
    landscapeLocked = false;
    updateRotateLabel();
    return showToast('Automatic rotation enabled.');
  }
  if (!isFull()) await toggleFullscreen();
  if (!isFull()) return showToast('Enter fullscreen first, then try landscape lock.');
  if (!screen.orientation?.lock) return showToast('Landscape lock unsupported. Rotate manually.');
  try {
    await screen.orientation.lock('landscape');
    landscapeLocked = true;
    updateRotateLabel();
    showToast('Landscape lock enabled.');
  } catch {
    showToast('Landscape lock unavailable. Enable Auto-rotate on your phone.');
  }
}

fullBtn?.addEventListener('click', () => { audio.unlock(); toggleFullscreen(); });
rotateBtn?.addEventListener('click', () => { audio.unlock(); toggleRotation(); });
document.addEventListener('fullscreenchange', () => {
  updateFullLabel();
  if (!isFull() && landscapeLocked) { landscapeLocked = false; updateRotateLabel(); }
});

const ui = {
  p1Name: document.getElementById('p1-name'),
  p2Name: document.getElementById('p2-name'),
  p1Hp: document.getElementById('p1-hp'),
  p2Hp: document.getElementById('p2-hp'),
  p1Guard: document.getElementById('p1-guard'),
  p2Guard: document.getElementById('p2-guard'),
  p1Super: document.getElementById('p1-super'),
  p2Super: document.getElementById('p2-super'),
  p1Rounds: document.getElementById('p1-rounds'),
  p2Rounds: document.getElementById('p2-rounds'),
  comboBanner: document.getElementById('combo-banner'),
  roundLabel: document.getElementById('round-label'),
  timer: document.getElementById('timer'),
  modeBadge: document.getElementById('mode-badge'),
  keyStrip: document.getElementById('key-strip'),
  overlay: document.getElementById('overlay'),
  pauseScreen: document.getElementById('pause-screen'),
  remapModal: document.getElementById('remap-modal'),
  remapGrid: document.getElementById('remap-grid'),
  ultBtn: document.getElementById('ult-btn'),
  btnArrowSwitch: document.getElementById('btn-arrow-switch'),
  btnStart: document.getElementById('btn-start'),
  btnResume: document.getElementById('btn-resume'),
  btnPauseRematch: document.getElementById('btn-pause-rematch'),
  btnPauseMenu: document.getElementById('btn-pause-menu'),
  pauseBtn: document.getElementById('pause-btn'),
  btnMute: document.getElementById('btn-mute'),
  btnControls: document.getElementById('btn-controls'),
  btnOpenRemap: document.getElementById('btn-open-remap'),
  btnCloseRemap: document.getElementById('btn-close-remap'),
  btnResetKeys: document.getElementById('btn-reset-keys'),
};

let listeningAction = null;
let selectedP1Char = 'goku';
let selectedP2Char = 'vegeta';

function renderRoundDots(container, wins, cls) {
  container.innerHTML = [0, 1].map((i) => `<span class="round-dot ${i < wins ? `won ${cls}` : ''}"></span>`).join('');
}

function renderKeyStrip() {
  const b = controls.bindings;
  const pill = (label, codes) =>
    `<span>${label}: ${(codes.length ? codes : ['—']).map((c) => `<kbd>${formatCode(c)}</kbd>`).join('/')}</span>`;
  ui.keyStrip.innerHTML = [
    pill('Move', [...(b.p1Left || []).slice(0, 1), ...(b.p1Right || []).slice(0, 1)]),
    pill('Light', b.p1Light),
    pill('Heavy', b.p1Heavy),
    pill('Dash', b.p1Dash),
    pill('Special', b.p1Special),
  ].join('');
  ui.btnArrowSwitch.textContent = controls.arrowMode === 'p1Combat' ? 'Arrows: P1' : 'Arrows: P2';
}

function renderRemapGrid() {
  ui.remapGrid.innerHTML = ACTION_LABELS.map(([action, label]) => {
    const codes = controls.bindings[action] || [];
    const text = codes.length ? codes.map(formatCode).join(' / ') : '—';
    const listening = listeningAction === action ? 'listening' : '';
    return `<div class="remap-item"><span>${label}</span><button class="remap-key ${listening}" data-action="${action}" type="button">${text}</button></div>`;
  }).join('');
}

function syncPickerButtons() {
  document.querySelectorAll('#preset-picker button').forEach((btn) => btn.classList.toggle('active', btn.dataset.preset === controls.preset));
  document.querySelectorAll('#mode-picker button').forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === engine.mode));
  document.querySelectorAll('#p1-char-picker button').forEach((btn) => btn.classList.toggle('active', btn.dataset.char === selectedP1Char));
  document.querySelectorAll('#p2-char-picker button').forEach((btn) => btn.classList.toggle('active', btn.dataset.char === selectedP2Char));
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
    ui.p1Guard.style.width = `${hud.p1Guard}%`;
    ui.p2Guard.style.width = `${hud.p2Guard}%`;
    ui.p1Super.style.width = `${hud.p1Super}%`;
    ui.p2Super.style.width = `${hud.p2Super}%`;
    ui.roundLabel.textContent = `ROUND ${hud.round}`;
    ui.timer.textContent = String(hud.timer);
    ui.modeBadge.textContent = hud.mode.toUpperCase();
    ui.pauseBtn.textContent = hud.paused ? '▶' : 'II';
    ui.ultBtn.classList.toggle('ready', Boolean(hud.p1SpecialReady));
    if (hud.comboCount >= 2) {
      ui.comboBanner.textContent = `${hud.comboCount} HIT COMBO!`;
      ui.comboBanner.classList.remove('hidden');
    } else {
      ui.comboBanner.classList.add('hidden');
    }
    renderRoundDots(ui.p1Rounds, hud.p1Wins, 'p1');
    renderRoundDots(ui.p2Rounds, hud.p2Wins, 'p2');
  },
  (headline) => {
    ui.pauseScreen.classList.add('hidden');
    ui.overlay.querySelector('h1').textContent = headline;
    ui.overlay.querySelector('.subtitle').textContent = 'Best of 3 complete — play again or switch fighters.';
    ui.btnStart.textContent = 'REMATCH';
    ui.overlay.classList.remove('hidden');
  }
);

window.addEventListener('resize', () => engine.resizeCanvas());
window.addEventListener('orientationchange', () => engine.resizeCanvas());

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
  btn.addEventListener('click', () => { selectedP1Char = btn.dataset.char; engine.setCharacters(selectedP1Char, selectedP2Char); syncPickerButtons(); });
});
document.querySelectorAll('#p2-char-picker button').forEach((btn) => {
  btn.addEventListener('click', () => { selectedP2Char = btn.dataset.char; engine.setCharacters(selectedP1Char, selectedP2Char); syncPickerButtons(); });
});
document.querySelectorAll('#preset-picker button').forEach((btn) => {
  btn.addEventListener('click', () => { controls.applyPreset(btn.dataset.preset); renderKeyStrip(); renderRemapGrid(); syncPickerButtons(); });
});

ui.btnArrowSwitch.addEventListener('click', () => { controls.toggleArrowMode(); renderKeyStrip(); renderRemapGrid(); });
ui.btnStart.addEventListener('click', () => {
  audio.unlock();
  engine.setCharacters(selectedP1Char, selectedP2Char);
  ui.overlay.classList.add('hidden');
  ui.pauseScreen.classList.add('hidden');
  engine.startMatch();
});

const syncPauseUI = () => {
  const paused = engine.togglePause();
  ui.pauseScreen.classList.toggle('hidden', !paused);
};
ui.pauseBtn.addEventListener('click', syncPauseUI);
ui.btnResume.addEventListener('click', syncPauseUI);
ui.btnPauseRematch.addEventListener('click', () => {
  ui.pauseScreen.classList.add('hidden');
  engine.startMatch();
});
ui.btnPauseMenu.addEventListener('click', () => {
  engine.running = false;
  engine.paused = false;
  ui.pauseScreen.classList.add('hidden');
  ui.overlay.querySelector('h1').textContent = 'STICK-MAN-FIGHT';
  ui.overlay.querySelector('.subtitle').textContent = 'Anime Clash — Choose Fighters & Mode';
  ui.btnStart.textContent = 'START CLASH';
  ui.overlay.classList.remove('hidden');
});

ui.btnMute.addEventListener('click', () => { audio.unlock(); audio.setMuted(!audio.muted); ui.btnMute.textContent = audio.muted ? 'SFX: OFF' : 'SFX: ON'; });

const openRemap = () => { listeningAction = null; renderRemapGrid(); ui.remapModal.classList.remove('hidden'); };
ui.btnControls.addEventListener('click', openRemap);
ui.btnOpenRemap.addEventListener('click', openRemap);
ui.btnCloseRemap.addEventListener('click', () => { listeningAction = null; ui.remapModal.classList.add('hidden'); });
ui.remapGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('.remap-key');
  if (!btn) return;
  listeningAction = btn.dataset.action;
  renderRemapGrid();
});
ui.btnResetKeys.addEventListener('click', () => {
  controls.applyPreset(engine.mode === '2p' ? 'arcade2p' : 'friendly1p');
  listeningAction = null;
  renderKeyStrip();
  renderRemapGrid();
  syncPickerButtons();
});

const joyBase = document.getElementById('joystick-base');
const joyStick = document.getElementById('joystick-stick');
let joyActive = false;
const maxR = 36;

function clearJoy() {
  joyActive = false;
  controls.setTouchAction('p1Left', false);
  controls.setTouchAction('p1Right', false);
  controls.setTouchAction('p1Jump', false);
  controls.setTouchAction('p1Block', false);
  joyStick.style.transform = 'translate(-50%, -50%)';
}

joyBase.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  joyActive = true;
  joyBase.setPointerCapture(e.pointerId);
});
joyBase.addEventListener('pointermove', (e) => {
  if (!joyActive) return;
  const r = joyBase.getBoundingClientRect();
  let dx = e.clientX - (r.left + r.width / 2);
  let dy = e.clientY - (r.top + r.height / 2);
  const len = Math.hypot(dx, dy) || 1;
  const clamped = Math.min(len, maxR);
  dx = (dx / len) * clamped;
  dy = (dy / len) * clamped;
  joyStick.style.transform = `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px))`;
  controls.setTouchAction('p1Left', dx < -12);
  controls.setTouchAction('p1Right', dx > 12);
  controls.setTouchAction('p1Jump', dy < -18);
  controls.setTouchAction('p1Block', dy > 18);
});
joyBase.addEventListener('pointerup', clearJoy);
joyBase.addEventListener('pointercancel', clearJoy);

const ACTION_MAP = {
  block: 'p1Block',
  dash: 'p1Dash',
  punch: 'p1Light',
  kick: 'p1Heavy',
  super: 'p1Special',
};

document.querySelectorAll('#action-pad .act-btn').forEach((btn) => {
  const act = ACTION_MAP[btn.dataset.action];
  if (!act) return;
  const on = (e) => { e.preventDefault(); audio.unlock(); btn.classList.add('active'); controls.setTouchAction(act, true); };
  const off = () => { btn.classList.remove('active'); controls.setTouchAction(act, false); };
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
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  audio.unlock();
  controls.onKeyDown(e.code);
});
window.addEventListener('keyup', (e) => controls.onKeyUp(e.code));

updateFullLabel();
updateRotateLabel();
engine.setCharacters(selectedP1Char, selectedP2Char);
renderKeyStrip();
renderRemapGrid();
syncPickerButtons();
requestAnimationFrame((t) => engine.step(t));
