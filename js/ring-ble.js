// SPDX-License-Identifier: MPL-2.0
// Pure-frontend Web Bluetooth client for the OpenZilo ring (Protocol v4 over Nordic UART Service).

export const NUS_SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
export const NUS_RX_UUID = '6e400002-b5a3-f393-e0a9-e50e24dcca9e'; // Ring RX: Host -> Ring (Write)
export const NUS_TX_UUID = '6e400003-b5a3-f393-e0a9-e50e24dcca9e'; // Ring TX: Ring -> Host (Notify)

const HEADER_MAGIC = 0x3f;
const PROTOCOL_VERSION = 4;
const HEADER_SIZE = 11;
const MAX_BODY_LENGTH = 5120;
const WRITE_CHUNK_SIZE = 20;

const CMD = {
  GET_INFO: 0x0101,
  INFO_RESP: 0x0102,
  TIME_REQ: 0x0401,
  TIME_RESP: 0x0402,
  START_REPORT: 0x0601,
  START_REPORT_RESP: 0x0602,
  STOP_REPORT: 0x0603,
  STOP_REPORT_RESP: 0x0604,
  DATA_FRAME: 0x0605,
  SET_IMU_CONFIG: 0x0608,
  SET_IMU_CONFIG_RESP: 0x0609,
  DOUBLE_TAP: 0x0701,
  GESTURE: 0x0702,
  KEY_DOUBLE_PRESS: 0x0703,
  KEY_SINGLE_PRESS: 0x0704,
};

const GESTURE_NAMES = {
  0: 'idle',
  1: 'rotate_back',
  2: 'rotate_front',
  3: 'wave',
};

/** CRC16-CCITT-FALSE matching libopenzilo/src/protocol.rs. */
export function crc16(data, initial = 0xffff) {
  let c = initial & 0xffff;
  for (let i = 0; i < data.length; i++) {
    c = (((c << 8) | (c >>> 8)) & 0xffff) ^ data[i];
    c ^= (c & 0xff) >>> 4;
    c ^= (c << 12) & 0xffff;
    c ^= ((c & 0xff) << 5) & 0xffff;
  }
  return c & 0xffff;
}

/** Encode an OpenZilo Protocol v4 packet (11-byte big-endian header + body). */
export function encodePacket(command, body = new Uint8Array(0)) {
  if (body.length > MAX_BODY_LENGTH) {
    throw new Error(`Body too large: ${body.length} bytes`);
  }
  const sum = body.length === 0 ? 0 : crc16(body, 0xffff);
  const out = new Uint8Array(HEADER_SIZE + body.length);
  const dv = new DataView(out.buffer);
  out[0] = HEADER_MAGIC;
  dv.setUint16(1, PROTOCOL_VERSION, false);
  dv.setUint16(3, command & 0xffff, false);
  dv.setUint32(5, body.length, false);
  dv.setUint16(9, sum, false);
  if (body.length > 0) out.set(body, HEADER_SIZE);
  return out;
}

/** Reassemble Protocol v4 packets from fragmented BLE notifications. */
export class PacketDecoder {
  constructor() {
    this._buf = new Uint8Array(0);
  }

  clear() {
    this._buf = new Uint8Array(0);
  }

  feed(chunk) {
    const incoming = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    if (incoming.length === 0) return [];

    const combined = new Uint8Array(this._buf.length + incoming.length);
    combined.set(this._buf, 0);
    combined.set(incoming, this._buf.length);
    this._buf = combined;

    const packets = [];
    while (this._buf.length > 0) {
      const magicIdx = this._buf.indexOf(HEADER_MAGIC);
      if (magicIdx === -1) {
        this._buf = new Uint8Array(0);
        break;
      }
      if (magicIdx > 0) {
        this._buf = this._buf.subarray(magicIdx);
      }
      if (this._buf.length < HEADER_SIZE) break;

      const dv = new DataView(this._buf.buffer, this._buf.byteOffset, this._buf.byteLength);
      const version = dv.getUint16(1, false);
      const command = dv.getUint16(3, false);
      const bodyLen = dv.getUint32(5, false);
      const bodyCrc = dv.getUint16(9, false);

      if (version !== PROTOCOL_VERSION || bodyLen > MAX_BODY_LENGTH) {
        // Resync past false magic byte
        this._buf = this._buf.subarray(1);
        continue;
      }
      if (this._buf.length < HEADER_SIZE + bodyLen) break;

      const body = this._buf.slice(HEADER_SIZE, HEADER_SIZE + bodyLen);
      this._buf = this._buf.subarray(HEADER_SIZE + bodyLen);

      if (body.length === 0 || crc16(body, 0xffff) === bodyCrc) {
        packets.push({ command, body, version, bodyCrc });
      }
    }
    return packets;
  }
}

class BinaryReader {
  constructor(bytes) {
    this._bytes = bytes;
    this._dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.offset = 0;
  }

  get remaining() {
    return this._bytes.length - this.offset;
  }

  u8() {
    if (this.remaining < 1) throw new Error('Truncated u8');
    const v = this._dv.getUint8(this.offset);
    this.offset += 1;
    return v;
  }

  u16() {
    if (this.remaining < 2) throw new Error('Truncated u16');
    const v = this._dv.getUint16(this.offset, false);
    this.offset += 2;
    return v;
  }

  i16() {
    if (this.remaining < 2) throw new Error('Truncated i16');
    const v = this._dv.getInt16(this.offset, false);
    this.offset += 2;
    return v;
  }

  u32() {
    if (this.remaining < 4) throw new Error('Truncated u32');
    const v = this._dv.getUint32(this.offset, false);
    this.offset += 4;
    return v;
  }

  stringU16() {
    const len = this.u16();
    if (this.remaining < len) throw new Error('Truncated string');
    const slice = this._bytes.subarray(this.offset, this.offset + len);
    this.offset += len;
    return new TextDecoder('utf-8').decode(slice);
  }
}

function parseSystemInfo(body) {
  const r = new BinaryReader(body);
  const err = r.u16();
  if (err !== 0) throw new Error(`SystemInfo error ${err}`);
  return {
    firmware: r.stringU16(),
    systemTime: r.u32(),
    audioStorageTotal: r.u32(),
    audioStorageAvailable: r.u32(),
    battery: r.u16(),
    charging: r.u8() !== 0,
    sn: r.stringU16(),
    cpuid: r.stringU16(),
    model: r.stringU16(),
  };
}

function parseImuStartInfo(body) {
  const r = new BinaryReader(body);
  const err = r.u16();
  if (err !== 0) throw new Error(`StartReport error ${err}`);
  return {
    sampleRateHz: r.u16(),
    accelRangeG: r.u16(),
    gyroRangeDps: r.u16(),
  };
}

function parseImuBatch(body, accelScale, gyroScale) {
  const r = new BinaryReader(body);
  const err = r.u16();
  if (err !== 0) return null;
  const seq = r.u32();
  const isSingle = body.length === 22;
  const count = isSingle ? 1 : r.u16();
  const sampleSize = isSingle ? 16 : r.u16();
  if (sampleSize !== 16 || r.remaining !== count * 16) return null;

  const samples = new Array(count);
  for (let i = 0; i < count; i++) {
    const tsMs = r.u32();
    const ax = r.i16() * accelScale;
    const ay = r.i16() * accelScale;
    const az = r.i16() * accelScale;
    const gx = r.i16() * gyroScale;
    const gy = r.i16() * gyroScale;
    const gz = r.i16() * gyroScale;
    samples[i] = [tsMs, ax, ay, az, gx, gy, gz];
  }
  return { seq, samples };
}

/** Build the 0x0608 low-latency FIFO watermark IMU config payload (100 Hz, watermark=4, ~40ms/pkt). */
function buildImuConfigPayload(rateHz = 100, watermark = 4) {
  const buf = new Uint8Array(15);
  const dv = new DataView(buf.buffer);
  buf[0] = 1; // version
  buf[1] = 2; // ICM-42688
  dv.setUint16(2, rateHz, false);
  dv.setUint16(4, 16, false);   // +-16g
  dv.setUint16(6, 2000, false); // +-2000 dps
  buf[8] = 3;  // accel low-noise mode
  buf[9] = 3;  // gyro low-noise mode
  buf[10] = 6; // 20Hz accel LPF
  buf[11] = 6; // 20Hz gyro LPF
  buf[12] = Math.max(2, Math.min(32, watermark));
  buf[13] = 1 << 1; // high-res FIFO, ZUPT auto-zero-bias enabled
  buf[14] = 0;
  return buf;
}

export class OpenZiloBleClient {
  constructor({ onMessage, rateHz = 100, watermark = 4 } = {}) {
    this.onMessage = onMessage || (() => {});
    this.rateHz = rateHz;
    this.watermark = watermark;

    this._device = null;
    this._server = null;
    this._txChar = null;
    this._rxChar = null;
    this._decoder = new PacketDecoder();
    this._pending = new Map(); // respCmd -> { resolve, reject, timer }
    this._writeChain = Promise.resolve();

    this._accelScale = 16 / 32768;
    this._gyroScale = 2000 / 32768;
    this._connected = false;
  }

  static isSupported() {
    return typeof navigator !== 'undefined' && Boolean(navigator.bluetooth);
  }

  get connected() {
    return this._connected;
  }

  _emit(msg) {
    this.onMessage(msg);
  }

  async connect() {
    if (!OpenZiloBleClient.isSupported()) {
      this._emit({ type: 'status', phase: 'unsupported' });
      return false;
    }

    if (this._connected) {
      await this.disconnect();
    }

    let device;
    try {
      device = await navigator.bluetooth.requestDevice({
        filters: [
          { services: [NUS_SERVICE_UUID] },
          { namePrefix: 'Open Zilo' },
          { namePrefix: 'OpenZilo' },
          { namePrefix: 'Zilo' },
          { namePrefix: 'ZILO' },
          { name: 'Ring' },
        ],
        optionalServices: [NUS_SERVICE_UUID],
      });
    } catch (err) {
      if (err && err.name === 'NotFoundError') {
        // User cancelled the Bluetooth picker
        return false;
      }
      this._emit({ type: 'status', phase: 'error', message: err?.message || 'Bluetooth error' });
      return false;
    }

    this._device = device;
    this._decoder.clear();
    this._emit({ type: 'status', phase: 'connecting', name: device.name || 'OpenZilo' });

    device.addEventListener('gattserverdisconnected', this._onDisconnected);

    try {
      this._server = await device.gatt.connect();
      const service = await this._server.getPrimaryService(NUS_SERVICE_UUID);
      // Nordic UART Service naming is from the peripheral's perspective:
      // 0002 (RX) = Host -> Ring write, 0003 (TX) = Ring -> Host notify.
      this._txChar = await service.getCharacteristic(NUS_RX_UUID);
      this._rxChar = await service.getCharacteristic(NUS_TX_UUID);

      this._rxChar.addEventListener('characteristicvaluechanged', this._onNotify);
      await this._rxChar.startNotifications();

      // 1. Read system info (best-effort)
      let info = { model: device.name || 'OpenZilo', firmware: '', battery: null, charging: false };
      try {
        const resp = await this._request(CMD.GET_INFO, CMD.INFO_RESP, undefined, 3000);
        info = parseSystemInfo(resp.body);
      } catch {
        // Continue even if GET_INFO is slow or unavailable
      }

      // 2. Request low-latency FIFO watermark (0x0608) on compatible firmware
      let appliedWatermark = 32;
      try {
        const cfgPayload = buildImuConfigPayload(this.rateHz, this.watermark);
        const cfgResp = await this._request(CMD.SET_IMU_CONFIG, CMD.SET_IMU_CONFIG_RESP, cfgPayload, 2000);
        if (cfgResp.body.length >= 17) {
          const dv = new DataView(cfgResp.body.buffer, cfgResp.body.byteOffset, cfgResp.body.byteLength);
          if (dv.getUint16(0, false) === 0) {
            appliedWatermark = cfgResp.body[14];
          }
        }
      } catch {
        // Firmware without 0x0608 falls back cleanly to default watermark
      }

      // 3. Start 6-axis IMU streaming
      const startResp = await this._request(CMD.START_REPORT, CMD.START_REPORT_RESP, undefined, 4000);
      const start = parseImuStartInfo(startResp.body);
      this._accelScale = (start.accelRangeG || 8) / 32768;
      this._gyroScale = (start.gyroRangeDps || 2000) / 32768;

      this._connected = true;
      this._emit({
        type: 'status',
        phase: 'connected',
        name: device.name || info.model || 'OpenZilo',
        model: info.model,
        firmware: info.firmware,
        battery: info.battery,
        charging: info.charging,
        rate: start.sampleRateHz,
        watermark: appliedWatermark,
        accelRange: start.accelRangeG,
        gyroRange: start.gyroRangeDps,
      });
      return true;
    } catch (err) {
      await this._cleanup();
      this._emit({ type: 'status', phase: 'error', message: err?.message || 'Connection failed' });
      return false;
    }
  }

  async disconnect() {
    if (this._connected && this._txChar) {
      try {
        await this._request(CMD.STOP_REPORT, CMD.STOP_REPORT_RESP, undefined, 1000);
      } catch {
        // Best effort
      }
    }
    await this._cleanup();
    this._emit({ type: 'status', phase: 'disconnected' });
  }

  _onDisconnected = () => {
    this._rejectPending(new Error('Ring disconnected'));
    this._connected = false;
    this._txChar = null;
    this._rxChar = null;
    this._server = null;
    this._decoder.clear();
    this._emit({ type: 'status', phase: 'disconnected' });
  };

  async _cleanup() {
    this._rejectPending(new Error('Connection closed'));
    this._connected = false;

    if (this._rxChar) {
      try {
        this._rxChar.removeEventListener('characteristicvaluechanged', this._onNotify);
        await this._rxChar.stopNotifications();
      } catch {
        // Ignore cleanup errors
      }
      this._rxChar = null;
    }
    this._txChar = null;

    if (this._device) {
      this._device.removeEventListener('gattserverdisconnected', this._onDisconnected);
      try {
        if (this._device.gatt?.connected) {
          this._device.gatt.disconnect();
        }
      } catch {
        // Ignore disconnect errors
      }
      this._device = null;
    }
    this._server = null;
    this._decoder.clear();
  }

  _rejectPending(err) {
    for (const waiter of this._pending.values()) {
      clearTimeout(waiter.timer);
      waiter.reject(err);
    }
    this._pending.clear();
  }

  _sendPacket(command, body) {
    const packet = encodePacket(command, body);
    this._writeChain = this._writeChain.then(async () => {
      if (!this._txChar) throw new Error('BLE TX characteristic unavailable');
      const useNoResp =
        Boolean(this._txChar.properties?.writeWithoutResponse) &&
        typeof this._txChar.writeValueWithoutResponse === 'function';
      for (let off = 0; off < packet.length; off += WRITE_CHUNK_SIZE) {
        const chunk = packet.subarray(off, Math.min(off + WRITE_CHUNK_SIZE, packet.length));
        if (useNoResp) {
          await this._txChar.writeValueWithoutResponse(chunk);
        } else {
          await this._txChar.writeValue(chunk);
        }
      }
    });
    return this._writeChain;
  }

  _request(command, responseCommand, body = new Uint8Array(0), timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
      const prev = this._pending.get(responseCommand);
      if (prev) {
        clearTimeout(prev.timer);
        prev.reject(new Error('Superseded request'));
      }
      const timer = setTimeout(() => {
        this._pending.delete(responseCommand);
        reject(new Error(`Timeout waiting for 0x${responseCommand.toString(16)}`));
      }, timeoutMs);
      this._pending.set(responseCommand, { resolve, reject, timer });

      this._sendPacket(command, body).catch((err) => {
        const active = this._pending.get(responseCommand);
        if (active && active.timer === timer) {
          clearTimeout(timer);
          this._pending.delete(responseCommand);
          reject(err);
        }
      });
    });
  }

  _onNotify = (event) => {
    const dv = event.target?.value;
    if (!dv) return;
    const packets = this._decoder.feed(dv);
    for (const pkt of packets) {
      this._handlePacket(pkt);
    }
  };

  _handlePacket(pkt) {
    const waiter = this._pending.get(pkt.command);
    if (waiter) {
      clearTimeout(waiter.timer);
      this._pending.delete(pkt.command);
      waiter.resolve(pkt);
      return;
    }

    if (pkt.command === CMD.DATA_FRAME) {
      const batch = parseImuBatch(pkt.body, this._accelScale, this._gyroScale);
      if (batch && batch.samples.length > 0) {
        this._emit({ type: 'imu', seq: batch.seq, s: batch.samples });
      }
    } else if (pkt.command === CMD.KEY_SINGLE_PRESS) {
      this._emit({ type: 'event', name: 'press' });
    } else if (pkt.command === CMD.KEY_DOUBLE_PRESS) {
      this._emit({ type: 'event', name: 'double_press' });
    } else if (pkt.command === CMD.DOUBLE_TAP) {
      this._emit({ type: 'event', name: 'double_tap' });
    } else if (pkt.command === CMD.GESTURE) {
      if (pkt.body.length >= 5) {
        const name = GESTURE_NAMES[pkt.body[4]] || 'idle';
        if (name !== 'idle') {
          this._emit({ type: 'event', name: 'gesture', gesture: name });
        }
      }
    } else if (pkt.command === CMD.TIME_REQ && pkt.body.length === 4) {
      const dvIn = new DataView(pkt.body.buffer, pkt.body.byteOffset, 4);
      const reqTime = dvIn.getUint32(0, false);
      const nowSec = Math.floor(Date.now() / 1000);
      const reply = new Uint8Array(12);
      const dvOut = new DataView(reply.buffer);
      dvOut.setUint32(0, reqTime, false);
      dvOut.setUint32(4, nowSec, false);
      dvOut.setUint32(8, nowSec, false);
      this._sendPacket(CMD.TIME_RESP, reply).catch(() => {});
    }
  }
}
