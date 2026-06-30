"use strict";

// ---- Elements ----------------------------------------------------------
const canvas = document.getElementById("scope");
const ctx = canvas.getContext("2d");

const els = {
  freq: document.getElementById("freq"),
  rate: document.getElementById("rate"),
  window: document.getElementById("window"),
  freqOut: document.getElementById("freqOut"),
  rateOut: document.getElementById("rateOut"),
  windowOut: document.getElementById("windowOut"),
  showOriginal: document.getElementById("showOriginal"),
  showSamples: document.getElementById("showSamples"),
  showRecon: document.getElementById("showRecon"),
  nyquist: document.getElementById("nyquist"),
  apparent: document.getElementById("apparent"),
  status: document.getElementById("status"),
  statusText: document.getElementById("statusText"),
};

const COLORS = {
  original: "#4cc2ff",
  sample: "#ffd166",
  recon: "#ff5c8a",
  axis: "#2c3650",
  axisText: "#9aa6bd",
};

// ---- State -------------------------------------------------------------
function readState() {
  return {
    freq: parseFloat(els.freq.value),       // Hz, signal frequency
    rate: parseFloat(els.rate.value),       // Hz, sampling rate
    window: parseFloat(els.window.value) / 1000, // seconds shown on screen
    showOriginal: els.showOriginal.checked,
    showSamples: els.showSamples.checked,
    showRecon: els.showRecon.checked,
  };
}

// The aliased frequency: fold the signal frequency into [-rate/2, rate/2].
// A sine sampled at `rate` is indistinguishable from a sine at this frequency.
function signedAlias(freq, rate) {
  return freq - rate * Math.round(freq / rate);
}

// ---- Canvas sizing (hi-DPI aware) -------------------------------------
let plot = { left: 0, right: 0, top: 0, bottom: 0, midY: 0, yScale: 0 };

function setupCanvas() {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const w = rect.width;
  const h = rect.height;
  plot.left = 52;
  plot.right = w - 18;
  plot.top = 18;
  plot.bottom = h - 34;
  plot.midY = (plot.top + plot.bottom) / 2;
  plot.yScale = ((plot.bottom - plot.top) / 2) * 0.86;
}

// ---- Coordinate helpers ------------------------------------------------
function xToPx(t, T) {
  return plot.left + (t / T) * (plot.right - plot.left);
}
function yToPx(v) {
  return plot.midY - v * plot.yScale;
}

// ---- Drawing -----------------------------------------------------------
function drawAxes(T) {
  ctx.lineWidth = 1;
  ctx.strokeStyle = COLORS.axis;
  ctx.fillStyle = COLORS.axisText;
  ctx.font = "12px -apple-system, system-ui, sans-serif";

  // horizontal gridlines at -1, 0, 1
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const v of [-1, 0, 1]) {
    const y = yToPx(v);
    ctx.beginPath();
    ctx.moveTo(plot.left, y);
    ctx.lineTo(plot.right, y);
    ctx.globalAlpha = v === 0 ? 1 : 0.45;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillText(v.toFixed(0), plot.left - 8, y);
  }

  // time ticks along the bottom
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const ticks = 5;
  for (let i = 0; i <= ticks; i++) {
    const t = (T * i) / ticks;
    const x = xToPx(t, T);
    ctx.beginPath();
    ctx.moveTo(x, plot.bottom);
    ctx.lineTo(x, plot.bottom + 4);
    ctx.globalAlpha = 0.6;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillText((t * 1000).toFixed(0) + " ms", x, plot.bottom + 8);
  }
}

function drawWave(freqHz, T, color, width) {
  ctx.beginPath();
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  const steps = Math.max(2, Math.round(plot.right - plot.left));
  for (let i = 0; i <= steps; i++) {
    const t = (T * i) / steps;
    const v = Math.sin(2 * Math.PI * freqHz * t);
    const x = xToPx(t, T);
    const y = yToPx(v);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function drawSamples(freq, rate, T) {
  const dt = 1 / rate;
  const zeroY = yToPx(0);
  for (let n = 0; n * dt <= T + 1e-9; n++) {
    const t = n * dt;
    const v = Math.sin(2 * Math.PI * freq * t);
    const x = xToPx(t, T);
    const y = yToPx(v);

    // stem
    ctx.beginPath();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = COLORS.sample;
    ctx.globalAlpha = 0.4;
    ctx.moveTo(x, zeroY);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // dot
    ctx.beginPath();
    ctx.fillStyle = COLORS.sample;
    ctx.arc(x, y, 4, 0, 2 * Math.PI);
    ctx.fill();
  }
}

function render() {
  const s = readState();
  const T = s.window;
  const aliasSigned = signedAlias(s.freq, s.rate);
  const apparent = Math.abs(aliasSigned);

  // clear
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawAxes(T);

  // Reconstructed sine: same value as the original at every sample instant,
  // but continuous at the aliased frequency. Drawn under the samples.
  if (s.showRecon) drawWave(aliasSigned, T, COLORS.recon, 2.5);
  if (s.showOriginal) drawWave(s.freq, T, COLORS.original, 2);
  if (s.showSamples) drawSamples(s.freq, s.rate, T);

  updateReadout(s, apparent);
  updateLiveAudio();
}

// ---- Readout panel -----------------------------------------------------
function fmt(n) {
  return (Math.round(n * 100) / 100).toString();
}

function updateReadout(s, apparent) {
  els.freqOut.textContent = fmt(s.freq) + " Hz";
  els.rateOut.textContent = fmt(s.rate) + " Hz";
  els.windowOut.textContent = Math.round(s.window * 1000) + " ms";
  els.nyquist.textContent = fmt(s.rate / 2) + " Hz";
  els.apparent.textContent = fmt(apparent) + " Hz";

  const aliased = s.freq > s.rate / 2 + 1e-9;
  els.status.classList.toggle("good", !aliased);
  els.status.classList.toggle("bad", aliased);
  if (aliased) {
    els.statusText.textContent =
      "Aliasing! The " + fmt(s.freq) + " Hz tone is captured as " + fmt(apparent) + " Hz.";
  } else {
    els.statusText.textContent = "Faithfully sampled — rate is above the Nyquist limit.";
  }
}

// ---- Audio -------------------------------------------------------------
// On-screen frequencies (1-50 Hz) sit below human hearing, so both tones are
// shifted up by a constant factor. A constant multiplier preserves the ratio
// between the original and the aliased tone, so they match in pitch exactly
// when (and only when) the signal is sampled faithfully.
const AUDIBLE_FACTOR = 50;
const VOICE_GAIN = 0.15;

let audioCtx = null;
const voices = { original: null, sampled: null };

const playButtons = {
  original: document.getElementById("playOriginal"),
  sampled: document.getElementById("playSampled"),
};

function ensureContext() {
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function playbackFreq(which) {
  const s = readState();
  const base = which === "original" ? s.freq : Math.abs(signedAlias(s.freq, s.rate));
  return base * AUDIBLE_FACTOR;
}

function startVoice(which) {
  const c = ensureContext();
  if (!c) return;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = "sine";
  osc.frequency.value = playbackFreq(which);
  osc.connect(gain).connect(c.destination);

  const now = c.currentTime;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(VOICE_GAIN, now + 0.02);
  osc.start();

  voices[which] = { osc, gain };
  playButtons[which].classList.add("playing");
  playButtons[which].querySelector(".play-text").textContent =
    which === "original" ? "Stop original" : "Stop sampled";
}

function stopVoice(which) {
  const v = voices[which];
  if (!v) return;
  const now = audioCtx.currentTime;
  v.gain.gain.cancelScheduledValues(now);
  v.gain.gain.setValueAtTime(v.gain.gain.value, now);
  v.gain.gain.linearRampToValueAtTime(0, now + 0.03);
  v.osc.stop(now + 0.05);
  voices[which] = null;
  playButtons[which].classList.remove("playing");
  playButtons[which].querySelector(".play-text").textContent =
    which === "original" ? "Play original" : "Play sampled";
}

function toggleVoice(which) {
  if (voices[which]) stopVoice(which);
  else startVoice(which);
}

// Keep any sounding tones in sync while the sliders move.
function updateLiveAudio() {
  if (!audioCtx) return;
  for (const which of ["original", "sampled"]) {
    const v = voices[which];
    if (v) v.osc.frequency.setTargetAtTime(playbackFreq(which), audioCtx.currentTime, 0.01);
  }
}

playButtons.original.addEventListener("click", () => toggleVoice("original"));
playButtons.sampled.addEventListener("click", () => toggleVoice("sampled"));

// ---- Wiring ------------------------------------------------------------
const inputs = [
  els.freq, els.rate, els.window,
  els.showOriginal, els.showSamples, els.showRecon,
];
inputs.forEach((el) => el.addEventListener("input", render));

window.addEventListener("resize", () => {
  setupCanvas();
  render();
});

setupCanvas();
render();
