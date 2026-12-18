// SPDX-License-Identifier: MPL-2.0
// Minimal OpenZilo UI controller binding the 3D scene, music box audio, i18n, and Web Bluetooth ring input.

import { XmasTreeScene, MODES, THEMES } from './tree-scene.js';
import { RingInput } from './ring-input.js';
import { HolidayAudio } from './audio.js';

const $ = (id) => document.getElementById(id);

const canvas = $('stage-canvas');
const btnConnect = $('btn-connect');
const statusDot = $('status-dot');
const statusText = $('status-text');
const btnSound = $('btn-sound');
const btnUpload = $('btn-upload');
const btnClearPhotos = $('btn-clear-photos');
const photoInput = $('photo-input');
const btnTheme = $('btn-theme');
const btnZero = $('btn-zero');
const btnLang = $('btn-lang');
const primaryBtn = $('btn-primary');
const heroTitle = $('hero-title');
const quietStatus = $('quiet-status');
const statusNote = $('status-note');
const calFill = $('cal-fill');
const cinemaHint = $('cinema-hint');
const cinemaTitle = $('cinema-title');
const dropOverlay = $('drop-overlay');
const dropText = $('drop-text');
const calloutSideBtn = $('callout-side-btn');
const calloutMic1 = $('callout-mic-1');
const calloutMic2 = $('callout-mic-2');

const LANG_STORAGE_KEY = 'openzilo-xmas-lang';

const I18N = {
  en: {
    htmlLang: 'en',
    docTitle: 'OpenZilo · Merry Christmas',
    heroTitleHtml: 'Merry<br />Christmas.',
    cinemaTitle: 'Merry Christmas.',
    calloutSideBtn: 'Side button',
    calloutMic1: 'Mic 1',
    calloutMic2: 'Mic 2',
    navSoundOff: 'Sound',
    navSoundOn: 'Sound · On',
    navSoundTitle: 'Toggle holiday music box (S)',
    navUpload: 'Photos',
    navUploadTitle: 'Upload local photos to nebula (U)',
    navClear: 'Clear',
    navClearTitle: 'Clear uploaded photos',
    navZero: 'Zero',
    navZeroTitle: 'Hold still 2s to align (C)',
    navThemeTitle: 'Switch theme: Emerald / Rose / Frost (M)',
    navLang: '中文',
    navLangTitle: '切换到中文 (L)',
    modeBtn: {
      [MODES.RING]: 'Ignite',
      [MODES.TREE]: 'Scatter',
      [MODES.NEBULA]: 'Assemble',
    },
    nextThemeBtn: {
      [THEMES.HOLIDAY]: 'Rose',
      [THEMES.ROSE]: 'Frost',
      [THEMES.MONO]: 'Emerald',
    },
    connectIdle: 'Connect Ring',
    connectTitle: 'Connect OpenZilo ring via Web Bluetooth',
    disconnectTitle: 'Click to disconnect ring',
    statusConnecting: (name) => (name ? `Connecting ${name}...` : 'Connecting ring...'),
    statusUnsupported: 'Use Chrome / Edge for BLE',
    statusError: (msg) => msg || 'Bluetooth error',
    calHold: (sec) => `HOLD · ${sec}S`,
    calAligned: 'ALIGNED',
    dropPrompt: 'Drop photos',
    photosLoaded: (n) => (n === 1 ? '1 PHOTO' : `${n} PHOTOS`),
    photosCleared: 'PHOTOS CLEARED',
    fireworkNote: 'WISH FIREWORKS',
    bleUnsupportedNote: 'USE CHROME / EDGE FOR WEB BLUETOOTH',
  },
  zh: {
    htmlLang: 'zh-CN',
    docTitle: 'OpenZilo · 圣诞快乐',
    heroTitleHtml: '圣诞<br />快乐。',
    cinemaTitle: '圣诞快乐。',
    calloutSideBtn: '侧键',
    calloutMic1: '麦克风 1',
    calloutMic2: '麦克风 2',
    navSoundOff: '音乐',
    navSoundOn: '音乐 · 开',
    navSoundTitle: '开关八音盒配乐 (S)',
    navUpload: '上传照片',
    navUploadTitle: '上传本地照片到星云 (U)',
    navClear: '清空',
    navClearTitle: '清空已上传照片',
    navZero: '归零',
    navZeroTitle: '静止 2 秒锁零位 (C)',
    navThemeTitle: '切换主题：翡翠 / 玫瑰 / 冰霜 (M)',
    navLang: 'EN',
    navLangTitle: 'Switch to English (L)',
    modeBtn: {
      [MODES.RING]: '点亮',
      [MODES.TREE]: '星云',
      [MODES.NEBULA]: '聚合',
    },
    nextThemeBtn: {
      [THEMES.HOLIDAY]: '玫瑰',
      [THEMES.ROSE]: '冰霜',
      [THEMES.MONO]: '翡翠',
    },
    connectIdle: '连接戒指',
    connectTitle: '通过浏览器蓝牙 (Web Bluetooth) 连接 OpenZilo 戒指',
    disconnectTitle: '点击断开戒指连接',
    statusConnecting: (name) => (name ? `正在连接 ${name}...` : '正在连接戒指...'),
    statusUnsupported: '请使用 Chrome / Edge 连接蓝牙',
    statusError: (msg) => msg || '蓝牙连接失败',
    calHold: (sec) => `保持静止 · ${sec}秒`,
    calAligned: '已归零',
    dropPrompt: '松开以上传照片',
    photosLoaded: (n) => `已载入 ${n} 张照片`,
    photosCleared: '已清空照片',
    fireworkNote: '许愿烟花',
    bleUnsupportedNote: '请使用 CHROME 或 EDGE 浏览器连接蓝牙',
  },
};

function resolveInitialLang(urlParams) {
  const param = (urlParams.get('lang') || '').toLowerCase();
  if (param === 'zh' || param === 'zh-cn') return 'zh';
  if (param === 'en') return 'en';
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'zh' || saved === 'en') return saved;
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return (navigator.language || '').toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

const params = new URLSearchParams(location.search);
let currentLang = resolveInitialLang(params);
let currentMode = MODES.RING;
let currentTheme = THEMES.HOLIDAY;
let lastStatus = { phase: 'idle' };
let noteTimer = null;

const audio = new HolidayAudio();

function t() {
  return I18N[currentLang];
}

function syncModeUI(mode) {
  currentMode = mode;
  document.body.dataset.mode = mode;
  primaryBtn.textContent = t().modeBtn[mode] || t().modeBtn[MODES.NEBULA];
}

function syncThemeUI(theme) {
  currentTheme = theme;
  document.body.dataset.theme = theme;
  btnTheme.textContent = t().nextThemeBtn[theme] || t().nextThemeBtn[THEMES.MONO];
}

function syncSoundUI() {
  const dict = t();
  btnSound.textContent = audio.enabled ? dict.navSoundOn : dict.navSoundOff;
  btnSound.title = dict.navSoundTitle;
  btnSound.classList.toggle('active', audio.enabled);
}

function updateStatus(st) {
  lastStatus = st;
  const dict = t();
  statusDot.className = 'status-dot';
  btnConnect.classList.toggle('connected', st.phase === 'connected');
  btnZero.hidden = st.phase !== 'connected';

  if (st.phase === 'connected') {
    statusDot.classList.add('connected');
    const bat = st.battery != null ? `${st.battery}%` : '--%';
    const label = `${st.name || st.model || 'OpenZilo'} · ${bat} · ${st.rate || 100}Hz`;
    statusText.textContent = label;
    btnConnect.title = dict.disconnectTitle;
  } else if (st.phase === 'connecting' || st.phase === 'scanning') {
    statusDot.classList.add('scanning');
    statusText.textContent = dict.statusConnecting(st.name);
    btnConnect.title = dict.connectTitle;
  } else if (st.phase === 'unsupported') {
    statusText.textContent = dict.connectIdle;
    btnConnect.title = dict.statusUnsupported;
  } else if (st.phase === 'error') {
    statusText.textContent = dict.statusError(st.message);
    btnConnect.title = dict.connectTitle;
  } else {
    statusText.textContent = dict.connectIdle;
    btnConnect.title = dict.connectTitle;
  }
}

function applyLanguage(lang, { persist = true } = {}) {
  currentLang = lang === 'zh' ? 'zh' : 'en';
  const dict = t();

  document.documentElement.lang = dict.htmlLang;
  document.title = dict.docTitle;
  heroTitle.innerHTML = dict.heroTitleHtml;
  cinemaTitle.textContent = dict.cinemaTitle;
  dropText.textContent = dict.dropPrompt;

  if (calloutSideBtn) calloutSideBtn.textContent = dict.calloutSideBtn;
  if (calloutMic1) calloutMic1.textContent = dict.calloutMic1;
  if (calloutMic2) calloutMic2.textContent = dict.calloutMic2;

  btnUpload.textContent = dict.navUpload;
  btnUpload.title = dict.navUploadTitle;
  btnClearPhotos.textContent = dict.navClear;
  btnClearPhotos.title = dict.navClearTitle;
  btnZero.textContent = dict.navZero;
  btnZero.title = dict.navZeroTitle;
  btnTheme.title = dict.navThemeTitle;
  btnLang.textContent = dict.navLang;
  btnLang.title = dict.navLangTitle;

  syncSoundUI();
  syncModeUI(currentMode);
  syncThemeUI(currentTheme);
  updateStatus(lastStatus);

  if (persist) {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, currentLang);
    } catch {
      // Ignore storage access errors
    }
  }
}

function showTransientNote(text, durationMs = 1300) {
  clearTimeout(noteTimer);
  quietStatus.hidden = false;
  statusNote.textContent = text;
  calFill.style.width = '100%';
  noteTimer = setTimeout(() => {
    quietStatus.hidden = true;
    calFill.style.width = '0%';
  }, durationMs);
}

function handleCalibration({ phase, remaining, progress }) {
  clearTimeout(noteTimer);
  const dict = t();
  if (phase === 'start' || phase === 'progress') {
    quietStatus.hidden = false;
    statusNote.textContent = dict.calHold(remaining.toFixed(1));
    calFill.style.width = `${Math.round(progress * 100)}%`;
  } else {
    showTransientNote(dict.calAligned, 1000);
  }
}

let ring = null;

const scene = new XmasTreeScene(canvas, {
  onFrame: (now) => {
    if (ring) ring.stepPlayout(now);
    scene.setMusicPulse(audio.getBeatPulse(now));
  },
});

const origSetMode = scene.setMode.bind(scene);
scene.setMode = (...args) => {
  const prev = scene.mode;
  origSetMode(...args);
  syncModeUI(scene.mode);
  if (prev !== scene.mode) {
    audio.playChime(scene.mode === MODES.TREE ? 'ignite' : 'wave');
  }
};
const origSetTheme = scene.setTheme.bind(scene);
scene.setTheme = (...args) => {
  origSetTheme(...args);
  syncThemeUI(scene.theme);
};

ring = new RingInput(scene, {
  onStatus: updateStatus,
  onCalibrate: handleCalibration,
});

lastStatus = ring.status;
ring.bindCanvasFallback(canvas);

btnConnect.addEventListener('click', async () => {
  if (!ring.bleSupported) {
    showTransientNote(t().bleUnsupportedNote, 2600);
    return;
  }
  await ring.toggleConnection();
});

primaryBtn.addEventListener('click', () => {
  if (scene.mode === MODES.RING) ring.simulateAction('tree');
  else if (scene.mode === MODES.TREE) ring.simulateAction('nebula');
  else ring.simulateAction('tree');
});

btnSound.addEventListener('click', () => {
  audio.toggle();
  syncSoundUI();
});

function handlePhotoFiles(files) {
  if (!files?.length) return;
  const count = scene.addCustomPhotos(files);
  if (count > 0) {
    btnClearPhotos.hidden = false;
    showTransientNote(t().photosLoaded(count), 1500);
  }
}

btnUpload.addEventListener('click', () => photoInput.click());
photoInput.addEventListener('change', () => {
  handlePhotoFiles(photoInput.files);
  photoInput.value = '';
});
btnClearPhotos.addEventListener('click', () => {
  scene.clearPhotos();
  btnClearPhotos.hidden = true;
  showTransientNote(t().photosCleared, 1300);
});

btnTheme.addEventListener('click', () => ring.simulateAction('theme'));
btnZero.addEventListener('click', () => ring.simulateAction('zero'));
btnLang.addEventListener('click', () => applyLanguage(currentLang === 'en' ? 'zh' : 'en'));

function setHudHidden(hidden) {
  document.body.classList.toggle('hud-hidden', hidden);
  cinemaHint.hidden = !hidden;
  scene.setHudVisible(!hidden);
}

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  const key = e.key.toLowerCase();
  if (key === '1') ring.simulateAction('ring');
  else if (key === '2') ring.simulateAction('tree');
  else if (key === '3') ring.simulateAction('nebula');
  else if (e.code === 'Space') {
    e.preventDefault();
    ring.simulateAction('press');
  } else if (key === 't') ring.simulateAction('tap');
  else if (key === 'w') ring.simulateAction('wish');
  else if (key === 'f') {
    scene.launchFirework(3);
    audio.playChime('firework');
    showTransientNote(t().fireworkNote, 1200);
  } else if (key === 's') {
    audio.toggle();
    syncSoundUI();
  } else if (key === 'm') ring.simulateAction('theme');
  else if (key === 'c') ring.simulateAction('zero');
  else if (key === 'u') photoInput.click();
  else if (key === 'l') applyLanguage(currentLang === 'en' ? 'zh' : 'en');
  else if (key === 'd') ring.toggleAutoDemo();
  else if (key === 'h') setHudHidden(!document.body.classList.contains('hud-hidden'));
  else if (e.key === 'ArrowRight') {
    scene.addSpin(1.2);
    scene.stepCardFocus(1);
  } else if (e.key === 'ArrowLeft') {
    scene.addSpin(-1.2);
    scene.stepCardFocus(-1);
  } else if (e.key === 'Escape') {
    if (scene.grabbedCardIndex >= 0) scene.toggleGrabFocusedCard();
    else if (document.body.classList.contains('hud-hidden')) setHudHidden(false);
    else if (scene.mode === MODES.RING) ring.simulateAction('tree');
  }
});

let dragDepth = 0;
window.addEventListener('dragenter', (e) => {
  if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
    dragDepth += 1;
    dropOverlay.hidden = false;
  }
});
window.addEventListener('dragover', (e) => {
  if (dragDepth > 0) e.preventDefault();
});
window.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) dropOverlay.hidden = true;
});
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  dropOverlay.hidden = true;
  handlePhotoFiles(e.dataTransfer?.files);
});

const initialModeParam = params.get('mode');
const initialThemeParam = params.get('theme');

currentMode =
  initialModeParam && Object.values(MODES).includes(initialModeParam) ? initialModeParam : MODES.RING;
currentTheme =
  initialThemeParam === 'rose'
    ? THEMES.ROSE
    : initialThemeParam === 'mono' || initialThemeParam === 'frost'
      ? THEMES.MONO
      : THEMES.HOLIDAY;

applyLanguage(currentLang, { persist: false });

scene.init().then(() => {
  if (initialModeParam && Object.values(MODES).includes(initialModeParam)) {
    scene.setMode(initialModeParam, { instant: true });
  }
  if (
    initialThemeParam &&
    (Object.values(THEMES).includes(initialThemeParam) ||
      initialThemeParam === 'emerald' ||
      initialThemeParam === 'frost')
  ) {
    scene.setTheme(initialThemeParam, { instant: true });
  }
  if (params.get('hud') === '0') setHudHidden(true);
  if (params.get('demo') === '1') ring.toggleAutoDemo();
});
