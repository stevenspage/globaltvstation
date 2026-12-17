import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AvailabilityCache,
  inspectSource,
  runWithin,
  summarizeAvailability,
} from '../assets/js/availability.js';
import { parsePlaylist } from '../assets/js/m3u.js';

function channelFrom(text, region = 'us') {
  return parsePlaylist(text, { region }).channels[0];
}

function fakeFetch({ status = 200, body = '#EXTM3U\n#EXT-X-VERSION:3\n', type = 'cors', throws = null, delayMs = 0 } = {}) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init });
    if (delayMs > 0) {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, delayMs);
        init?.signal?.addEventListener('abort', () => {
          clearTimeout(timer);
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    }
    if (throws) throw throws;
    const bytes = typeof body === 'string' ? new TextEncoder().encode(body) : body;
    return {
      ok: status >= 200 && status < 300,
      status,
      type,
      redirected: false,
      arrayBuffer: async () => {
        if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      },
    };
  };
  impl.calls = calls;
  return impl;
}

const SAMPLE = (url, body) => parsePlaylist(`#EXTINF:-1 tvg-id="x",X\n${url}`, { region: 'us' }).channels[0];

test('inspectSource accepts HLS, DASH and MPEG-TS manifests/media', async () => {
  const hls = SAMPLE('https://example.com/live/master.m3u8', '');
  const hlsFetch = fakeFetch({ body: '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000\nindex.m3u8\n' });
  assert.deepEqual(await inspectSource(hls, { fetchImpl: hlsFetch }), { status: 'ok', code: 'hls' });
  assert.equal(hlsFetch.calls[0].init.cache, 'no-store');
  assert.equal(hlsFetch.calls[0].init.credentials, 'omit');

  const dash = SAMPLE('https://example.com/live/manifest.mpd');
  const dashFetch = fakeFetch({ body: '<?xml version="1.0"?><MPD type="dynamic"><Period/></MPD>' });
  assert.deepEqual(await inspectSource(dash, { fetchImpl: dashFetch }), { status: 'ok', code: 'dash' });

  const ts = SAMPLE('https://example.com/live/channel.ts');
  const tsBytes = new Uint8Array(188 * 4).fill(0, 0, 188 * 4);
  for (let offset = 0; offset < tsBytes.length; offset += 188) tsBytes[offset] = 0x47;
  const tsFetch = fakeFetch({ body: tsBytes });
  assert.deepEqual(await inspectSource(ts, { fetchImpl: tsFetch }), { status: 'ok', code: 'mpegts' });

  const flv = SAMPLE('https://example.com/live/channel.flv');
  const flvBytes = new Uint8Array([0x46, 0x4c, 0x56, 0x01, 0x05, 0x00, 0x00, 0x00, 0x09, 0x00, 0x00, 0x00, 0x00]);
  assert.deepEqual(await inspectSource(flv, { fetchImpl: fakeFetch({ body: flvBytes }) }), { status: 'ok', code: 'flv' });
});

test('inspectSource accepts a parsed playlist URL that HLS returns for probe channels', async () => {
  const probe = SAMPLE('http://45.153.96.44:8001');
  assert.equal(probe.probeTs, true);

  const hls = await inspectSource(probe, { fetchImpl: fakeFetch({ body: '#EXTM3U\n#EXT-X-TARGETDURATION:6\n' }) });
  assert.deepEqual(hls, { status: 'ok', code: 'hls', via: 'ts-probe' });

  const other = await inspectSource(probe, { fetchImpl: fakeFetch({ body: '\u0000\u0001binary junk' }) });
  assert.equal(other.status, 'unknown');
  assert.equal(other.code, 'not-hls');
});

test('inspectSource separates HTTP errors, HTML pages and bad manifests from browser blocks', async () => {
  const channel = SAMPLE('https://example.com/live/master.m3u8');

  assert.deepEqual(
    await inspectSource(channel, { fetchImpl: fakeFetch({ status: 404 }) }),
    { status: 'broken', code: 'http', httpStatus: 404 },
  );

  assert.deepEqual(
    await inspectSource(channel, { fetchImpl: fakeFetch({ status: 503 }) }),
    { status: 'broken', code: 'http', httpStatus: 503 },
  );

  assert.deepEqual(
    await inspectSource(channel, { fetchImpl: fakeFetch({ body: '<!DOCTYPE html><html><body>blocked</body></html>' }) }),
    { status: 'broken', code: 'html-response' },
  );

  // Plain text that is not a playlist at all.
  assert.deepEqual(
    await inspectSource(channel, { fetchImpl: fakeFetch({ body: 'just some text' }) }),
    { status: 'broken', code: 'bad-manifest' },
  );

  assert.deepEqual(
    await inspectSource(SAMPLE('https://example.com/live/manifest.mpd'), { fetchImpl: fakeFetch({ body: '<html></html>' }) }),
    { status: 'broken', code: 'html-response' },
  );
});

test('inspectSource never calls blocked or invalid sources and reports why', async () => {
  const rtmp = SAMPLE('rtmp://example.com/live/channel');
  const http = SAMPLE('http://example.com/live/master.m3u8');
  const headers = parsePlaylist(
    '#EXTINF:-1 http-referrer="https://x" group-title="News",Y\nhttps://example.com/live/y.m3u8\n',
    { region: 'us' },
  ).channels[0];

  const neverCalled = fakeFetch({ throws: new Error('should not be called') });

  assert.deepEqual(
    await inspectSource(rtmp, { pageProtocol: 'http:', fetchImpl: neverCalled }),
    { status: 'invalid', code: 'unsupported-protocol' },
  );
  assert.deepEqual(
    await inspectSource(http, { pageProtocol: 'https:', fetchImpl: neverCalled }),
    { status: 'invalid', code: 'mixed-content' },
  );
  assert.deepEqual(
    await inspectSource(headers, { pageProtocol: 'http:', fetchImpl: neverCalled }),
    { status: 'blocked', code: 'requires-headers' },
  );
  assert.equal(neverCalled.calls.length, 0);
});

test('inspectSource reports CORS/network refusals as blocked, not broken', async () => {
  const channel = SAMPLE('https://example.com/live/master.m3u8');
  const result = await inspectSource(channel, {
    fetchImpl: fakeFetch({ throws: new TypeError('Failed to fetch') }),
  });
  assert.equal(result.status, 'blocked');
  assert.equal(result.code, 'cors-or-network');
  assert.equal(result.inconclusive, true);
});

test('inspectSource times out without throwing and supports caller cancellation', async () => {
  const channel = SAMPLE('https://example.com/live/master.m3u8');

  const timeout = await inspectSource(channel, { fetchImpl: fakeFetch({ delayMs: 500 }), timeoutMs: 30 });
  assert.equal(timeout.status, 'unknown');
  assert.equal(timeout.code, 'timeout');

  const controller = new AbortController();
  const pending = inspectSource(channel, { fetchImpl: fakeFetch({ delayMs: 500 }), signal: controller.signal });
  controller.abort();
  const cancelled = await pending;
  assert.deepEqual(cancelled, { status: 'cancelled', code: 'aborted' });
});

test('runWithin bounds concurrency, keeps order and tolerates worker errors', async () => {
  const items = [1, 2, 3, 4, 5, 6, 7];
  let active = 0;
  let peak = 0;
  const progress = [];

  const results = await runWithin(items, async (value) => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 5 + (value % 3) * 4));
    active -= 1;
    if (value === 4) return { status: 'error', error: 'boom' };
    return { value: value * 10 };
  }, { concurrency: 3, onProgress: (done) => progress.push(done) });

  assert.deepEqual(results, [
    { value: 10 }, { value: 20 }, { value: 30 },
    { status: 'error', error: 'boom' },
    { value: 50 }, { value: 60 }, { value: 70 },
  ]);
  assert.equal(peak, 3);
  assert.deepEqual(progress, [1, 2, 3, 4, 5, 6, 7]);
});

test('runWithin aborts remaining work and marks skipped items as cancelled', async () => {
  const controller = new AbortController();
  const started = [];

  const results = await runWithin([1, 2, 3, 4, 5], async (value) => {
    started.push(value);
    if (value === 1) controller.abort();
    return { value };
  }, { concurrency: 2, signal: controller.signal });

  assert.deepEqual(results[0], { value: 1 });
  assert.equal(results[1].status, 'cancelled');
  assert.equal(results[2].status, 'cancelled');
  // Once the first worker aborts, the second lane must not start new work.
  assert.deepEqual(started, [1]);
});

test('summarizeAvailability counts every bucket', () => {
  const summary = summarizeAvailability([
    { status: 'ok' }, { status: 'ok' }, { status: 'broken' },
    { status: 'blocked' }, { status: 'invalid' }, { status: 'unknown' },
    { status: 'cancelled' }, { status: 'error' }, { status: 'weird' }, null,
  ]);
  assert.deepEqual(summary, {
    total: 10, ok: 2, broken: 1, blocked: 1, invalid: 1, unknown: 3, queued: 0, cancelled: 1, error: 1,
  });

  // In-flight probes ("running") count as pending, not as "未确认".
  const pending = summarizeAvailability([
    { status: 'running' }, { status: 'queued' }, { status: 'running' }, { status: 'ok' },
  ]);
  assert.equal(pending.queued, 3);
  assert.equal(pending.ok, 1);
  assert.equal(pending.unknown, 0);
});

test('AvailabilityCache honors TTL, persists entries and survives bad storage data', () => {
  let now = 1000;
  const originalNow = Date.now;
  Date.now = () => now;
  try {
    const backing = new Map();
    const storage = {
      getItem: (key) => (backing.has(key) ? backing.get(key) : null),
      setItem: (key, value) => backing.set(key, value),
    };

    const cache = new AvailabilityCache({ ttlMs: 1000, storage, key: 'test-key' });
    cache.set('a', { status: 'ok' });
    assert.deepEqual(cache.get('a'), { status: 'ok' });

    now += 1001;
    assert.equal(cache.get('a'), null);

    cache.set('b', { status: 'broken' });
    now += 100;
    assert.deepEqual(cache.get('b'), { status: 'broken' });

    // A fresh instance reads the same storage.
    const second = new AvailabilityCache({ ttlMs: 1000, storage, key: 'test-key' });
    assert.deepEqual(second.get('b'), { status: 'broken' });
    assert.equal(second.get('a'), null);

    // force re-downloads the next time: the entry is dropped from storage.
    assert.equal(second.get('b', { force: true }), null);
    const fourth = new AvailabilityCache({ ttlMs: 1000, storage, key: 'test-key' });
    assert.equal(fourth.get('b'), null);

    backing.set('test-key', '{not json');
    // Bad storage JSON must not throw; the next read simply behaves as empty.
    assert.equal(second.get('b'), null);
    const third = new AvailabilityCache({ ttlMs: 1000, storage, key: 'test-key' });
    assert.equal(third.get('b'), null);
    third.set('c', { status: 'ok' });
    assert.deepEqual(third.get('c'), { status: 'ok' });
  } finally {
    Date.now = originalNow;
  }
});
