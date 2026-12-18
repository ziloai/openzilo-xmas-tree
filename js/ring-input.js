// SPDX-License-Identifier: MPL-2.0
// OpenZilo ring Web Bluetooth input, 2-second zero-pose lock, 6-axis Mahony AHRS & jitter buffer.

import { MODES } from './tree-scene.js';
import { OpenZiloBleClient } from './ring-ble.js';

const DEG2RAD = Math.PI / 180;
const CALIBRATION_MS = 2000;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function normalize3(x, y, z) {
  const n = Math.hypot(x, y, z) || 1;
  return [x / n, y / n, z / n];
}

function quatNormalize(q) {
  const n = Math.hypot(q.w, q.x, q.y, q.z) || 1;
  q.w /= n;
  q.x /= n;
  q.y /= n;
  q.z /= n;
}

/** Rotate vector v by unit quaternion q: q * (0, v) * q^-1 */
function quatRotateVec(q, vx, vy, vz) {
  const tx = 2 * (q.y * vz - q.z * vy);
  const ty = 2 * (q.z * vx - q.x * vz);
  const tz = 2 * (q.x * vy - q.y * vx);
  return [
    vx + q.w * tx + (q.y * tz - q.z * ty),
    vy + q.w * ty + (q.z * tx - q.x * tz),
    vz + q.w * tz + (q.x * ty - q.y * tx),
  ];
}

export class RingInput {
  constructor(scene, callbacks = {}) {
    this.scene = scene;
    this.onStatus = callbacks.onStatus || (() => {});
    this.onCalibrate = callbacks.onCalibrate || (() => {});

    this.bleSupported = OpenZiloBleClient.isSupported();
    this.status = { phase: this.bleSupported ? 'idle' : 'unsupported' };
    this.ble = new OpenZiloBleClient({
      onMessage: (msg) => this._handleMessage(msg),
      rateHz: 100,
      watermark: 4,
    });

    // 2-second stationary calibration buffer
    this._cal = { active: false, startMs: 0, count: 0, axSum: 0, aySum: 0, azSum: 0, gxSum: 0, gySum: 0, gzSum: 0 };

    // Locked reference basis in ring body frame (u0 = gravity up, r0 & f0 = horizontal plane)
    this._ref = { locked: false, u0: [0, 0, 1], r0: [1, 0, 0], f0: [0, 1, 0], gyroBias: [0, 0, 0] };

    // 6-axis Mahony relative orientation quaternion
    this._q = { w: 1, x: 0, y: 0, z: 0 };
    this._prevRawYaw = 0;
    this._unwrappedYaw = 0;

    // Adaptive timestamped playout buffer for silky 60/120fps interpolation over BLE batches
    this._playoutQueue = [];
    this._clockOffset = null;
    this._bufferMs = 65;
    this._lastBatchAt = 0;
    this._batchIntervalMs = 45;

    // Fallback gravity vector before calibration
    this._grav = { x: 0, y: 0, z: 1, ready: false };

    this._lastFlickAt = 0;
    this._lastSampleTs = null;
    this._dragging = false;
    this._dragMoved = false;
    this._lastPointer = { x: 0, y: 0 };
    this._demoTimer = null;
    this._demoActive = false;

    window.addEventListener('beforeunload', () => {
      if (this.ble.connected) this.ble.disconnect();
    });
  }

  get connected() {
    return this.ble.connected;
  }

  /** Prompt Web Bluetooth picker (must be called from a user click/gesture). */
  async connect() {
    return this.ble.connect();
  }

  async disconnect() {
    return this.ble.disconnect();
  }

  async toggleConnection() {
    if (this.ble.connected) {
      await this.disconnect();
      return false;
    }
    return this.connect();
  }

  /** Hold hand still for 2 seconds to lock neutral 1:1 tracking pose. */
  startCalibration() {
    if (!this.ble.connected) return;
    this._cal = {
      active: true,
      startMs: performance.now(),
      count: 0,
      axSum: 0,
      aySum: 0,
      azSum: 0,
      gxSum: 0,
      gySum: 0,
      gzSum: 0,
    };
    this.onCalibrate({ phase: 'start', remaining: CALIBRATION_MS / 1000, progress: 0 });
  }

  _finishCalibration() {
    const n = Math.max(1, this._cal.count);
    const g0 = normalize3(this._cal.axSum / n, this._cal.aySum / n, this._cal.azSum / n);
    const helper = Math.abs(g0[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0];
    const r0 = normalize3(
      helper[1] * g0[2] - helper[2] * g0[1],
      helper[2] * g0[0] - helper[0] * g0[2],
      helper[0] * g0[1] - helper[1] * g0[0],
    );
    const f0 = normalize3(
      g0[1] * r0[2] - g0[2] * r0[1],
      g0[2] * r0[0] - g0[0] * r0[2],
      g0[0] * r0[1] - g0[1] * r0[0],
    );

    const avgGx = this._cal.gxSum / n;
    const avgGy = this._cal.gySum / n;
    const avgGz = this._cal.gzSum / n;
    const residualBias = Math.hypot(avgGx, avgGy, avgGz) < 25 ? [avgGx, avgGy, avgGz] : [0, 0, 0];

    this._ref = { locked: true, u0: g0, r0, f0, gyroBias: residualBias };
    this._q = { w: 1, x: 0, y: 0, z: 0 };
    this._prevRawYaw = 0;
    this._unwrappedYaw = 0;
    this._playoutQueue.length = 0;
    this._clockOffset = null;
    this._grav = { x: g0[0], y: g0[1], z: g0[2], ready: true };
    this._cal.active = false;

    this.scene.setFollowActive(true);
    this.scene.setFollowPose(0, 0, 0);
    this.onCalibrate({ phase: 'done', remaining: 0, progress: 1 });
  }

  _setStatus(next) {
    const wasConnected = this.status.phase === 'connected';
    this.status = { ...this.status, ...next };
    this.onStatus(this.status);

    if (!wasConnected && this.status.phase === 'connected') {
      this.startCalibration();
    }
    if (
      this.status.phase === 'disconnected' ||
      this.status.phase === 'idle' ||
      this.status.phase === 'error'
    ) {
      this._cal.active = false;
      this._ref.locked = false;
      this._playoutQueue.length = 0;
      this._clockOffset = null;
      this.scene.setFollowActive(false);
    }
  }

  _handleMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'status') {
      this._setStatus(msg);
    } else if (msg.type === 'imu' && Array.isArray(msg.s) && msg.s.length > 0) {
      const arrivalNow = performance.now();
      if (this._lastBatchAt > 0) {
        const gap = arrivalNow - this._lastBatchAt;
        if (gap > 10 && gap < 600) {
          this._batchIntervalMs = this._batchIntervalMs * 0.85 + gap * 0.15;
          this._bufferMs = clamp(this._batchIntervalMs * 1.25 + 15, 45, 240);
        }
      }
      this._lastBatchAt = arrivalNow;

      const lastTs = msg.s[msg.s.length - 1][0];
      const measuredOffset = arrivalNow - lastTs;
      if (this._clockOffset === null || Math.abs(measuredOffset - this._clockOffset) > 450) {
        this._clockOffset = measuredOffset;
      } else {
        this._clockOffset = this._clockOffset * 0.985 + measuredOffset * 0.015;
      }

      for (const sample of msg.s) this._ingestImuSample(sample);
    } else if (msg.type === 'event') {
      this._handleRingEvent(msg.name, msg.gesture);
    }
  }

  _ingestImuSample(sample) {
    if (!Array.isArray(sample) || sample.length < 7) return;
    const [tsMs, ax, ay, az, rawGx, rawGy, rawGz] = sample;
    const now = performance.now();

    let dt = 0.01;
    if (this._lastSampleTs !== null) {
      const delta = (tsMs - this._lastSampleTs) / 1000;
      if (delta > 0.001 && delta < 0.25) dt = delta;
    }
    this._lastSampleTs = tsMs;

    // Stage A: 2-second stationary calibration
    if (this._cal.active) {
      const elapsed = now - this._cal.startMs;
      this._cal.count += 1;
      this._cal.axSum += ax;
      this._cal.aySum += ay;
      this._cal.azSum += az;
      this._cal.gxSum += rawGx;
      this._cal.gySum += rawGy;
      this._cal.gzSum += rawGz;

      const progress = clamp(elapsed / CALIBRATION_MS, 0, 1);
      const remaining = Math.max(0, (CALIBRATION_MS - elapsed) / 1000);
      this.onCalibrate({ phase: 'progress', remaining, progress });
      if (elapsed >= CALIBRATION_MS && this._cal.count >= 10) this._finishCalibration();
      return;
    }

    // Stage B: 1:1 6-axis Mahony quaternion tracking relative to calibrated pose
    if (this._ref.locked) {
      const gx = rawGx - this._ref.gyroBias[0];
      const gy = rawGy - this._ref.gyroBias[1];
      const gz = rawGz - this._ref.gyroBias[2];

      let wx = gx * DEG2RAD;
      let wy = gy * DEG2RAD;
      let wz = gz * DEG2RAD;

      const aNorm = Math.hypot(ax, ay, az);
      const qInv = { w: this._q.w, x: -this._q.x, y: -this._q.y, z: -this._q.z };
      const [gExpX, gExpY, gExpZ] = quatRotateVec(qInv, this._ref.u0[0], this._ref.u0[1], this._ref.u0[2]);

      if (aNorm > 0.72 && aNorm < 1.32) {
        const amx = ax / aNorm;
        const amy = ay / aNorm;
        const amz = az / aNorm;
        const kp = 2.0;
        wx += kp * (amy * gExpZ - amz * gExpY);
        wy += kp * (amz * gExpX - amx * gExpZ);
        wz += kp * (amx * gExpY - amy * gExpX);
      }

      const q = this._q;
      const halfDt = 0.5 * dt;
      const qw = q.w + (-q.x * wx - q.y * wy - q.z * wz) * halfDt;
      const qx = q.x + (q.w * wx + q.y * wz - q.z * wy) * halfDt;
      const qy = q.y + (q.w * wy - q.x * wz + q.z * wx) * halfDt;
      const qz = q.z + (q.w * wz + q.x * wy - q.y * wx) * halfDt;
      q.w = qw;
      q.x = qx;
      q.y = qy;
      q.z = qz;
      quatNormalize(q);

      const [u0x, u0y, u0z] = this._ref.u0;
      const proj = q.x * u0x + q.y * u0y + q.z * u0z;
      const rawYaw = 2 * Math.atan2(proj, q.w);
      let dyaw = rawYaw - this._prevRawYaw;
      if (dyaw > Math.PI) dyaw -= Math.PI * 2;
      if (dyaw < -Math.PI) dyaw += Math.PI * 2;
      this._prevRawYaw = rawYaw;
      this._unwrappedYaw += dyaw;

      const [uCurX, uCurY, uCurZ] = quatRotateVec(q, u0x, u0y, u0z);
      const tiltF = uCurX * this._ref.f0[0] + uCurY * this._ref.f0[1] + uCurZ * this._ref.f0[2];
      const tiltR = uCurX * this._ref.r0[0] + uCurY * this._ref.r0[1] + uCurZ * this._ref.r0[2];

      this._playoutQueue.push({
        ts: tsMs,
        yaw: this._unwrappedYaw * 2.8,
        pitch: Math.asin(clamp(tiltF, -1, 1)) * 0.55,
        roll: Math.asin(clamp(tiltR, -1, 1)) * 0.55,
      });
      if (this._playoutQueue.length > 120) {
        this._playoutQueue.splice(0, this._playoutQueue.length - 120);
      }

      const dynAccelG = Math.hypot(ax - gExpX, ay - gExpY, az - gExpZ);
      const gyroMag = Math.hypot(gx, gy, gz);
      if (now - this._lastFlickAt > 950 && (dynAccelG > 1.45 || gyroMag > 370)) {
        this._lastFlickAt = now;
        this.scene.toggleScatter();
      }
      return;
    }

    // Stage C: Uncalibrated fallback
    if (!this._grav.ready) {
      this._grav = { x: ax, y: ay, z: az, ready: true };
    } else {
      const gAlpha = 1 - Math.exp(-dt * 4.5);
      this._grav.x += (ax - this._grav.x) * gAlpha;
      this._grav.y += (ay - this._grav.y) * gAlpha;
      this._grav.z += (az - this._grav.z) * gAlpha;
    }
    const [ux, uy, uz] = normalize3(this._grav.x, this._grav.y, this._grav.z);
    const yawDps = rawGx * ux + rawGy * uy + rawGz * uz;
    if (Math.abs(yawDps) > 14) {
      this.scene.addSpin(Math.sign(yawDps) * (Math.abs(yawDps) - 14) * dt * 0.04);
    }
  }

  /** Called every display frame (60/120fps) with Catmull-Rom cubic interpolation over buffered keyframes. */
  stepPlayout(now = performance.now()) {
    const q = this._playoutQueue;
    if (!this._ref.locked || q.length === 0 || this._clockOffset === null) return;

    const playTs = now - this._clockOffset - this._bufferMs;
    while (q.length > 3 && q[2].ts <= playTs) q.shift();

    let i0 = 0;
    while (i0 + 1 < q.length && q[i0 + 1].ts <= playTs) i0++;

    let yaw, pitch, roll;
    if (i0 + 1 >= q.length) {
      ({ yaw, pitch, roll } = q[q.length - 1]);
    } else {
      const p0 = q[Math.max(0, i0 - 1)];
      const p1 = q[i0];
      const p2 = q[i0 + 1];
      const p3 = q[Math.min(q.length - 1, i0 + 2)];
      const t = clamp((playTs - p1.ts) / Math.max(1, p2.ts - p1.ts), 0, 1);
      const t2 = t * t;
      const t3 = t2 * t;
      const catmull = (a, b, c, d) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      yaw = catmull(p0.yaw, p1.yaw, p2.yaw, p3.yaw);
      pitch = catmull(p0.pitch, p1.pitch, p2.pitch, p3.pitch);
      roll = catmull(p0.roll, p1.roll, p2.roll, p3.roll);
    }
    this.scene.setFollowPose(yaw, pitch, roll);
  }

  _handleRingEvent(name, gesture) {
    if (name === 'press') {
      if (this.scene.mode === MODES.RING) this.scene.setMode(MODES.TREE);
      else if (this.scene.mode === MODES.TREE) this.scene.triggerWave(1.3);
      else this.scene.toggleGrabFocusedCard();
    } else if (name === 'double_press') {
      this.scene.cycleTheme();
    } else if (name === 'double_tap') {
      this.scene.toggleScatter();
    } else if (name === 'gesture') {
      if (gesture === 'wave') this.scene.toggleScatter();
      else if (gesture === 'rotate_front') {
        this.scene.addSpin(1.65);
        this.scene.stepCardFocus(1);
      } else if (gesture === 'rotate_back') {
        this.scene.addSpin(-1.65);
        this.scene.stepCardFocus(-1);
      }
    }
  }

  simulateAction(action) {
    if (action === 'ring') this.scene.setMode(MODES.RING);
    else if (action === 'tree') this.scene.setMode(MODES.TREE);
    else if (action === 'nebula') this.scene.setMode(MODES.NEBULA);
    else if (action === 'press') this._handleRingEvent('press');
    else if (action === 'tap') this._handleRingEvent('double_tap');
    else if (action === 'theme') this._handleRingEvent('double_press');
    else if (action === 'zero') this.startCalibration();
    else if (action === 'wish') this._triggerWishSparks();
  }

  _triggerWishSparks() {
    let step = 0;
    const total = 26;
    const id = setInterval(() => {
      step += 1;
      if (step > total) {
        clearInterval(id);
        return;
      }
      const env = Math.sin((step / total) * Math.PI);
      this.scene.setVoiceLevel(0.16 + 0.52 * env * (0.65 + 0.35 * Math.sin(step * 1.6)));
    }, 55);
  }

  toggleAutoDemo() {
    this._demoActive = !this._demoActive;
    clearTimeout(this._demoTimer);
    if (!this._demoActive) return false;
    this.scene.setFollowActive(false);

    const sequence = [
      { delay: 400, run: () => this.simulateAction('tree') },
      { delay: 3200, run: () => this.simulateAction('press') },
      { delay: 2200, run: () => this.simulateAction('wish') },
      { delay: 3000, run: () => this.simulateAction('nebula') },
      { delay: 2400, run: () => this.simulateAction('press') },
      { delay: 2800, run: () => this.simulateAction('tree') },
      { delay: 2400, run: () => this.simulateAction('theme') },
      { delay: 3400, run: () => this.simulateAction('ring') },
      { delay: 2800, run: () => this.simulateAction('theme') },
    ];

    let idx = 0;
    const tick = () => {
      if (!this._demoActive) return;
      const step = sequence[idx];
      idx = (idx + 1) % sequence.length;
      step.run();
      this._demoTimer = setTimeout(tick, sequence[idx].delay);
    };
    this._demoTimer = setTimeout(tick, sequence[0].delay);
    return true;
  }

  bindCanvasFallback(canvas) {
    canvas.addEventListener('pointerdown', (e) => {
      this._dragging = true;
      this._dragMoved = false;
      this._lastPointer = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this._dragging) return;
      const dx = e.clientX - this._lastPointer.x;
      const dy = e.clientY - this._lastPointer.y;
      if (Math.hypot(dx, dy) > 4) this._dragMoved = true;
      this._lastPointer = { x: e.clientX, y: e.clientY };
      this.scene.addSpin(dx * 0.011);
    });
    const stop = (e) => {
      if (!this._dragging) return;
      this._dragging = false;
      if (!this._dragMoved) {
        const rect = canvas.getBoundingClientRect();
        const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        if (!this.scene.pickCardAtPointer(ndcX, ndcY) && this.scene.mode === MODES.RING) {
          this.simulateAction('tree');
        }
      }
    };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
  }
}
