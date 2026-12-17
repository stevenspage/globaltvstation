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

const HLS_MARKERS = ['#EXT-X-STREAM-INF', '#EXT-X-TARGETDURATION', '#EXT-X-MEDIA-SEQUENCE', '#EXT-X-PLAYLIST-TYPE'];
const DASH_MARKERS = ['<MPD', '<mpd', 'urn:mpeg:dash'];

const RESULT_CACHE_VERSION = 1;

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

function looksLikeHls(text) {
  const head = text.trimStart().slice(0, 2000);
  return head.startsWith('#EXTM3U') || HLS_MARKERS.some((marker) => head.includes(marker));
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
  if (!bytes || bytes.length < 188) return false;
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
  if (bytes.length > 8 && bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 0 && bytes[3] === 0x18) return 'binary'; // MP4 ftyp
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
export async function inspectSource(channel, { pageProtocol = 'http:', timeoutMs = 6000, fetchImpl, signal } = {}) {
  const preflight = getPreflightError(channel, pageProtocol);
  if (preflight) return { status: 'invalid', code: preflight.code };
  if (channel.requiresHeaders) return { status: 'blocked', code: 'requires-headers' };
  if (signal?.aborted) return { status: 'cancelled', code: 'aborted' };

  const doFetch = fetchImpl || globalThis.fetch?.bind(globalThis);
  if (typeof doFetch !== 'function') return { status: 'unknown', code: 'no-fetch', inconclusive: true };

  const isManifest = channel.protocol === 'hls' || channel.protocol === 'dash';
  const controller = new AbortController();
  // Remember why the request was aborted: user cancel vs. probe timeout.
  let abortedByCaller = Boolean(signal?.aborted);
  const onAbort = () => {
    abortedByCaller = true;
    controller.abort();
  };
  signal?.addEventListener('abort', onAbort, { once: true });
  const timerId = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await doFetch(channel.url, {
      method: 'GET',
      mode: 'cors',
      cache: 'no-store',
      credentials: 'omit',
      signal: controller.signal,
    });

    if (!response.ok) return { status: 'broken', code: 'http', httpStatus: response.status };
    if (response.type === 'opaque') return { status: 'unknown', code: 'opaque', inconclusive: true };

    let buffer;
    try {
      buffer = await response.arrayBuffer();
    } catch {
      // The headers arrived (so CORS allows the request) but the body could
      // not be read; treat it as an incomplete answer rather than a failure.
      return { status: 'unknown', code: 'unreadable-body', inconclusive: true };
    }

    const bytes = new Uint8Array(buffer);
    if (bytes.length === 0) return { status: 'broken', code: 'empty-body' };
    if (abortedByCaller) return { status: 'cancelled', code: 'aborted' };

    // Only the leading bytes are needed to classify a manifest or container.
    const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(0, 2048));
    const html = /^\s*(<!doctype|<html)/i.test(text);

    if (isManifest) {
      if (html) return { status: 'broken', code: 'html-response' };

      if (channel.probeTs) {
        return looksLikeHls(text)
          ? { status: 'ok', code: 'hls', via: 'ts-probe' }
          : { status: 'unknown', code: 'not-hls', inconclusive: true };
      }

      if (channel.protocol === 'hls') {
        return looksLikeHls(text) ? { status: 'ok', code: 'hls' } : { status: 'broken', code: 'bad-manifest' };
      }

      return looksLikeDash(text) ? { status: 'ok', code: 'dash' } : { status: 'broken', code: 'bad-manifest' };
    }

    if (channel.protocol === 'mpegts' || channel.protocol === 'flv') {
      if (sniffBytes(bytes.slice(0, 2048)) === 'binary') return { status: 'ok', code: channel.protocol };
      if (html) return { status: 'broken', code: 'html-response' };
      // HLS mislabelled as .ts is common; it is still playable, so ok.
      if (looksLikeHls(text)) return { status: 'ok', code: 'hls', via: 'ts-probe' };
      return { status: 'unknown', code: 'not-media', inconclusive: true };
    }

    // Native formats: a 2xx response is all the browser can verify cheaply.
    if (html) return { status: 'broken', code: 'html-response' };
    return { status: 'ok', code: 'native' };
  } catch (error) {
    if (abortedByCaller) return { status: 'cancelled', code: 'aborted' };
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      return { status: 'unknown', code: 'timeout', inconclusive: true };
    }
    // TypeError from fetch means the request never became readable: a CORS
    // refusal, DNS failure or dropped connection. We cannot tell which, so the
    // result is reported as "blocked" (unknown reason) rather than "broken".
    return { status: 'blocked', code: 'cors-or-network', inconclusive: true };
  } finally {
    globalThis.clearTimeout(timerId);
    signal?.removeEventListener('abort', onAbort);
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
