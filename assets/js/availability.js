/**
 * Browser-side availability checks for live sources.
 *
 * - inspectSource(): a single lightweight probe used when the user picks a
 *   channel. It fetches the manifest (or opening bytes for MPEG-TS / FLV /
 *   native media) with an abortable timeout and reports what the *browser*
 *   can see. CORS failures are inconclusive, never proof that the source
 *   itself is broken.
 * - runWithin(): bounded-concurrency batch runner with cancellation, used by
 *   the optional "check visible channels" command.
 * - AvailabilityCache: small localStorage cache with a TTL.
 *
 * No DOM code lives here so Node tests can exercise it directly.
 */
import { getPreflightError } from './m3u.js';

const DASH_MARKERS = ['<MPD', '<mpd', 'urn:mpeg:dash'];

const RESULT_CACHE_VERSION = 2;

/** localStorage-backed TTL cache; degrades to in-memory when storage is unavailable. */
export class AvailabilityCache {
  constructor({ key = 'signal-desk:availability', ttlMs = 5 * 60 * 1000, storage = null } = {}) {
    this.key = key;
    this.ttlMs = ttlMs;
    this.storage = storage;
    this.memory = new Map();
  }

  get(id, { force = false } = {}) {
    const now = Date.now();

    if (force) {
      const existing = this._read();
      if (existing.entries && existing.entries[id] !== undefined) {
        delete existing.entries[id];
        this._write(existing);
      }
      this.memory.delete(id);
      return null;
    }

    const memoryEntry = this.memory.get(id);
    if (memoryEntry) {
      if (now - memoryEntry.at <= this.ttlMs) return memoryEntry.value;
      this.memory.delete(id);
    }

    const record = this._read();
    const entry = record.entries?.[id];
    if (!entry) return null;

    if (typeof entry.at !== 'number' || now - entry.at > this.ttlMs) {
      delete record.entries[id];
      this._write(record);
      return null;
    }

    const value = entry.value === undefined ? entry : entry.value;
    this.memory.set(id, { at: entry.at, value });
    return value;
  }

  set(id, value) {
    const at = Date.now();
    this.memory.set(id, { at, value });

    const record = this._read();
    record.entries ||= {};
    record.entries[id] = { at, value };
    this._write(record);
  }

  clear() {
    this.memory.clear();
    this._write({ version: RESULT_CACHE_VERSION, entries: {} });
  }

  _read() {
    if (!this.storage) return { version: RESULT_CACHE_VERSION, entries: {} };
    try {
      const raw = this.storage.getItem(this.key);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && parsed.version === RESULT_CACHE_VERSION && parsed.entries && typeof parsed.entries === 'object') {
        return parsed;
      }
    } catch {
      /* ignore malformed cache content */
    }
    return { version: RESULT_CACHE_VERSION, entries: {} };
  }

  _write(record) {
    if (!this.storage) return;
    try {
      this.storage.setItem(this.key, JSON.stringify({ version: RESULT_CACHE_VERSION, entries: record.entries || {} }));
    } catch {
      /* storage full or blocked: the in-memory map still works */
    }
  }
}

/**
 * Run an async job over items with a bounded number of in-flight jobs.
 * Items that throw resolve to `{ status: "error", ... }`; items never reached
 * after cancel resolve to `{ status: "cancelled" }`. Results keep item order.
 */
export async function runWithin(items, worker, { concurrency = 4, signal, onProgress } = {}) {
  const list = Array.from(items ?? []);
  const results = new Array(list.length);
  const total = list.length;
  const limit = Math.max(1, Math.floor(concurrency));
  let cursor = 0;
  let done = 0;

  if (total === 0) return [];

  const lane = async () => {
    while (cursor < total) {
      if (signal?.aborted) return;

      const index = cursor;
      cursor += 1;

      // Also stop between claiming an item and starting its work, so an abort
      // fired synchronously by another lane skips the claimed item.
      if (signal?.aborted) return;

      let value;
      try {
        value = await worker(list[index], index);
      } catch (error) {
        value = error || { status: 'error' };
      }

      results[index] = value;
      done += 1;
      onProgress?.(done, total, list[index]);
    }
  };

  await Promise.all(Array.from({ length: Math.min(limit, total) }, () => lane()));

  for (let index = 0; index < total; index += 1) {
    if (results[index] === undefined) results[index] = { status: 'cancelled' };
  }

  return results;
}

// Reserve two slots for playback even while both background scans are running.
const queue = [];
let active = 0;
let background = 0;

function drain() {
  while (active < 6 && queue.length) {
    const priority = queue.findIndex(job => job.playback);
    if (priority < 0 && background >= 4) break;
    const [job] = queue.splice(Math.max(priority, 0), 1);
    active++;
    if (!job.playback) background++;
    job.start().finally(() => {
      active--;
      if (!job.playback) background--;
      drain();
    });
  }
}

export function inspectSource(channel, options = {}) {
  const { signal, playback = false } = options;
  return new Promise((resolve, reject) => {
    const cancel = () => {
      const index = queue.indexOf(job);
      if (index >= 0) queue.splice(index, 1);
      resolve({ status: 'cancelled', code: 'aborted' });
    };
    const job = { playback, start() {
      signal?.removeEventListener('abort', cancel);
      return probe(channel, options).then(resolve, reject);
    }};
    if (signal?.aborted) return cancel();
    signal?.addEventListener('abort', cancel, { once: true });
    queue.push(job);
    drain();
  });
}

function parseHls(text, base) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.shift()?.trim() !== '#EXTM3U') return null;
  let kind, segment;
  for (const raw of lines) {
    const line = raw.trim();
    if (/^#EXT-X-STREAM-INF:.*\bBANDWIDTH=\d+/.test(line)) kind = 'variant';
    else if (/^#EXTINF:\s*\d/.test(line)) kind = 'segment';
    else if (kind && line && !line.startsWith('#')) {
      let url;
      try { url = new URL(line, base); } catch { return null; }
      if (!['http:', 'https:'].includes(url.protocol)) return null;
      if (kind === 'variant') return { variant: url.href };
      segment = url.href;
      kind = null;
    }
  }
  return segment ? { segment, encrypted: /^#EXT-X-KEY:(?!METHOD=NONE)/m.test(text) } : null;
}

async function readPrefix(response, limit, detectMedia = false) {
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const bytes = new Uint8Array(limit);
  let length = 0;
  try {
    while (length < limit) {
      const { value, done } = await reader.read();
      if (done) break;
      const chunk = value.subarray(0, limit - length);
      bytes.set(chunk, length);
      length += chunk.length;
      if (detectMedia && sniffBytes(bytes.subarray(0, length)) === 'binary') break;
    }
    return bytes.subarray(0, length);
  } finally {
    reader.cancel().catch(() => {});
  }
}

function looksLikeDash(text) {
  const head = text.trimStart().slice(0, 2000);
  return DASH_MARKERS.some((marker) => head.includes(marker));
}

function startsWithBytes(bytes, signature) {
  if (!bytes || bytes.length < signature.length) return false;
  for (let index = 0; index < signature.length; index += 1) {
    if (bytes[index] !== signature[index]) return false;
  }
  return true;
}

function isTsStream(bytes) {
  if (!bytes || bytes.length < 376) return false;
  for (let offset = 0; offset < Math.min(bytes.length, 188 * 6); offset += 188) {
    if (bytes[offset] !== 0x47) return false;
  }
  return true;
}

/** "binary" = some form of media container, "text" = plain text, "unknown" = neither. */
function sniffBytes(bytes) {
  if (!bytes || bytes.length === 0) return 'unknown';
  if (startsWithBytes(bytes, [0x46, 0x4c, 0x56])) return 'binary'; // FLV
  if (startsWithBytes(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return 'binary'; // WebM / Matroska
  if (bytes.length >= 8 && /^(ftyp|styp|moof|mdat|sidx|emsg)$/.test(String.fromCharCode(...bytes.subarray(4, 8)))) return 'binary';
  if (bytes.length >= 7 && bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0) return 'binary'; // ADTS
  if (startsWithBytes(bytes, [0x49, 0x44, 0x33])) return 'binary'; // ID3
  if (isTsStream(bytes)) return 'binary';
  return 'unknown';
}

/**
 * Probe one channel the way the browser sees it. Never throws.
 *
 * Status meanings:
 *   ok       manifest / source is reachable and looks parseable by this browser
 *   broken   source answered with an HTTP error or content of the wrong format
 *   blocked  browser policy (CORS headers / required headers) prevents playback;
 *            not proof that the source itself is down
 *   invalid  impossible in a browser (RTMP, mixed content, bad URL)
 *   unknown  no usable answer (timeout, network); retry later
 *
 * @param {object} channel channel from catalog.js
 * @param {{ pageProtocol?: string, timeoutMs?: number, fetchImpl?: typeof fetch }} [options]
 */
async function probe(channel, { deep = false, pageProtocol = 'http:', timeoutMs = 6000, fetchImpl, signal } = {}) {
  const preflight = getPreflightError(channel, pageProtocol);
  if (preflight) return { status: 'invalid', code: preflight.code };
  if (channel.requiresHeaders) return { status: 'blocked', code: 'requires-headers' };
  if (signal?.aborted) return { status: 'cancelled', code: 'aborted' };

  const doFetch = fetchImpl || globalThis.fetch?.bind(globalThis);
  if (typeof doFetch !== 'function') return { status: 'unknown', code: 'no-fetch', inconclusive: true };

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  const timerId = setTimeout(onAbort, timeoutMs);
  const unknown = code => ({ status: 'unknown', code, inconclusive: true });
  const broken = code => ({ status: 'broken', code });
  const decoder = new TextDecoder();
  const isHtml = text => /^\s*(<!doctype|<html)/i.test(text);

  async function request(url, limit, detectMedia) {
    if (pageProtocol === 'https:' && /^http:/i.test(url)) {
      return { error: { status: 'invalid', code: 'mixed-content' } };
    }
    const response = await doFetch(url, {
      method: 'GET', mode: 'cors', cache: 'no-store', credentials: 'omit',
      signal: controller.signal,
    });
    if (response.type === 'opaque') return { error: unknown('opaque') };
    if (!response.ok) return { error: { ...broken('http'), httpStatus: response.status } };
    const bytes = await readPrefix(response, limit, detectMedia);
    controller.signal.throwIfAborted();
    if (!bytes.length) return { error: broken('empty-body') };
    const text = decoder.decode(bytes);
    // A capped playlist can end mid-URI. Never request the truncated address.
    if (bytes.length === limit && text.trimStart().startsWith('#EXTM3U')) {
      return { text: text.slice(0, text.lastIndexOf('\n')), bytes, base: response.url || url };
    }
    if (isHtml(text)) return { error: broken('html-response') };
    return { bytes, text, base: response.url || url };
  }

  try {
    const { protocol, probeTs } = channel;
    const binary = protocol === 'mpegts' || protocol === 'flv';
    const first = await request(channel.url, protocol === 'hls' ? 131072 : 2048, binary || probeTs);
    if (first.error) return first.error;
    if (protocol === 'dash') return looksLikeDash(first.text) ? { status: 'ok', code: 'dash' } : broken('bad-manifest');
    if ((binary || probeTs) && sniffBytes(first.bytes) === 'binary') {
      return { status: 'ok', code: probeTs ? 'mpegts' : protocol };
    }
    if (!binary && protocol !== 'hls') return { status: 'ok', code: 'native' };

    let list = parseHls(first.text, first.base);
    if (!list) {
      if (probeTs) return unknown('not-hls');
      return binary ? unknown('not-media') : broken('bad-manifest');
    }
    const ok = { status: 'ok', code: 'hls' };
    if (binary || probeTs) ok.via = 'ts-probe';
    if (!deep) return ok;
    if (list.variant) {
      const child = await request(list.variant, 131072, false);
      if (child.error) return child.error;
      list = parseHls(child.text, child.base);
      if (!list?.segment) return broken('bad-manifest');
    }
    const sample = await request(list.segment, 16384, true);
    if (sample.error) return sample.error;
    if (sniffBytes(sample.bytes) === 'binary') return ok;
    // Encrypted data has no readable signature. Leave decryption to the player.
    if (list.encrypted && sample.bytes.length >= 16 && !/^\s*[<{]/.test(sample.text)) return ok;
    return unknown('not-media');
  } catch {
    if (signal?.aborted) return { status: 'cancelled', code: 'aborted' };
    if (controller.signal.aborted) return unknown('timeout');
    return { status: 'blocked', code: 'cors-or-network', inconclusive: true };
  } finally {
    clearTimeout(timerId);
    signal?.removeEventListener('abort', onAbort);
    controller.abort();
  }
}

/** "ok · 34 · 12 · 2" style totals for a batch of inspectSource results. */
export function summarizeAvailability(results) {
  const summary = { total: 0, ok: 0, broken: 0, blocked: 0, invalid: 0, unknown: 0, queued: 0, cancelled: 0, error: 0 };

  for (const result of results ?? []) {
    const status = result?.status;
    const key = status === 'running' ? 'queued' : status;
    summary.total += 1;
    if (key && key in summary) summary[key] += 1;
    else summary.unknown += 1;
  }

  return summary;
}
