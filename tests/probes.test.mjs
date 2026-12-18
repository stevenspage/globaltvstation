import test from 'node:test';
import { feedList, feedOrder, startPipeline } from '../assets/js/feeds.js';
import assert from 'node:assert/strict';
import { inspectSource } from '../assets/js/availability.js';
import { PlayerController, failoverTestHooks } from '../assets/js/player.js';

const source = { id: 'main', url: 'https://test.invalid/live.m3u8', protocol: 'hls' };
const tick = () => new Promise(resolve => setImmediate(resolve));

test('deep HLS checks follow redirects and sample the latest segment', async () => {
  const empty = await inspectSource(source, { fetchImpl: async () => new Response('#EXTM3U\n') });
  assert.equal(empty.status, 'broken');
  for (const status of [403, 200]) {
    const urls = [];
    const result = await inspectSource(source, { deep: true, fetchImpl: async url => {
      urls.push(url);
      if (urls.length === 1) {
        const response = new Response('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nsub/a.m3u8');
        Object.defineProperty(response, 'url', { value: 'https://cdn.invalid/a/master.m3u8' });
        return response;
      }
      if (urls.length === 2) return new Response('#EXTM3U\n#EXTINF:6,\nold.ts\n#EXTINF:6,\nnew.ts\n');
      return new Response(new Uint8Array(376).fill(0x47), { status });
    }});
    assert.deepEqual(urls, [source.url, 'https://cdn.invalid/a/sub/a.m3u8', 'https://cdn.invalid/a/sub/new.ts']);
    assert.equal(result.status, status === 403 ? 'broken' : 'ok');
  }
});

test('FLV is recognized across chunks without waiting for EOF', async () => {
  let cancelled = false;
  const result = await inspectSource({ ...source, protocol: 'flv' }, {
    fetchImpl: async () => new Response(new ReadableStream({
      start(c) { c.enqueue(Uint8Array.of(70)); c.enqueue(Uint8Array.of(76, 86)); },
      cancel() { cancelled = true; },
    })),
  });
  assert.equal(result.status, 'ok');
  assert.ok(cancelled);
});

test('background scans share four slots and playback has reserved capacity', async () => {
  let count = 0;
  const controller = new AbortController();
  const options = { signal: controller.signal, fetchImpl: (url, { signal }) => new Promise((resolve, reject) => {
    count++;
    signal.addEventListener('abort', () => reject(signal.reason));
  }) };
  const tasks = Array.from({ length: 8 }, () => inspectSource(source, options));
  assert.equal(count, 4);
  tasks.push(inspectSource(source, { ...options, playback: true }));
  assert.equal(count, 5);
  controller.abort();
  for (const result of await Promise.all(tasks)) assert.equal(result.status, 'cancelled');
  assert.equal(count, 5);
});

function player(t, inspect, n = 3) {
  const previous = failoverTestHooks.inspect;
  failoverTestHooks.inspect = inspect;
  t.after(() => { failoverTestHooks.inspect = previous; });
  const video = Object.assign(new EventTarget(), { currentTime: 0, paused: false });
  const p = new PlayerController(video);
  p._startEngine = async () => { p.engine = { destroy() {} }; };
  t.after(() => { p._stopFailover(); p._teardownEngine(); });
  p.select({ ...source, fallbacks: Array.from({ length: n }, (_, i) => ({
    ...source, channelId: String(i), url: source.url + '?' + i,
  })) });
  return p;
}

test('first usable backup wins immediately and history needs actual progress', async t => {
  const signals = [];
  const p = player(t, async (item, protocol, signal) => {
    signals.push(signal);
    if (item.channelId === '1') return { status: 'ok' };
    return new Promise(() => {});
  });
  p._failAttempt(p.attempt, { code: 'network' });
  await tick();
  assert.equal(p.channel.sourceId, '1');
  assert.ok(signals.every(s => s.aborted));
  p._onPlaying();
  assert.equal(p.history.get(source.id), null);
  for (let i = 1; i <= 5; i++) { p.video.currentTime = i; p._onProgress(); }
  assert.equal(p.history.get(source.id), '1');
  p._failAttempt(p.attempt, { code: 'stall' });
  assert.equal(p.history.get(source.id), null);
});

test('15 probe cap and no replay loops on decode failures', async t => {
  let count = 0;
  const p = player(t, async () => { count++; return { status: 'broken' }; }, 40);
  p._failAttempt(p.attempt, { code: 'network' });
  await tick();
  assert.equal(count, 15);
  assert.equal(p.state, 'error');
  failoverTestHooks.inspect = async () => ({ status: 'ok' });
  p.retry();
  const seen = new Set();
  for (let i = 0; i < 17 && p.state !== 'error'; i++) {
    assert.ok(!seen.has(p.channel.url));
    seen.add(p.channel.url);
    p._failAttempt(p.attempt, { code: 'media' });
    await tick();
  }
  assert.equal(p.state, 'error');
  assert.ok(seen.size > 1);
});

test('feed numbering is stable across duplicate addresses and host prioritization', () => {
  const sources = ['a/1','a/1','a/2','b/3','b/4','c/5'].map(path => ({ url: 'https://' + path }));
  const feeds = feedList({ sources });
  assert.deepEqual(feeds.map(f => f.index), [1, 2, 3, 4, 5]);
  const history = new Map([['https://b/3', 'failed'], ['https://c/5', 'verified']]);
  feeds[3].source.id = 'last';
  assert.deepEqual(feedOrder(feeds.slice(1), feeds[0], history, 'last').map(f => f.index), [4, 5, 2, 3]);
  assert.equal(feedList({ sources: sources.slice(0, 2) }).length, 1);
});

test('a preview never silently switches to another source', async t => {
  let count = 0;
  const p = player(t, async () => { count++; return { status: 'ok' }; });
  p.preview = true;
  p._failAttempt(p.attempt, { code: 'media' });
  await tick();
  assert.equal(count, 0);
  assert.equal(p.state, 'error');
  p.dispose();
  assert.equal(p.engine, null);
});

test('fast feeds reach preview before a slow check and panel expansion adds a second decoder', async () => {
  const controller = new AbortController();
  let expanded = false;
  const started = [], records = [], releases = [];
  const wake = startPipeline([1, 2, 3, 4, 5], {
    signal: controller.signal, expanded: () => expanded, enough: () => false,
    check: async id => id === 1 ? new Promise(() => {}) : true,
    preview: id => new Promise(resolve => { started.push(id); releases.push(resolve); }),
    record: id => records.push(id), done: () => assert.fail('slow check still pending'),
  });
  await tick();
  assert.deepEqual(started, [2]);
  expanded = true;
  wake();
  assert.deepEqual(started, [2, 3]);
  releases[0](true);
  await tick();
  assert.deepEqual(started, [2, 3, 4]);
  controller.abort();
  releases[1](false);
  releases[2](true);
  await tick();
  assert.deepEqual(records, [2]);
});

test('two seconds starts precheck once, five seconds stores playback history', t => {
  const p = player(t, async () => ({ status: 'broken' }));
  let starts = 0;
  p.addEventListener('precheck', () => starts++);
  p._onPlaying();
  for (let i = 1; i <= 6; i++) {
    p.video.currentTime = i;
    p._onProgress();
    assert.equal(starts, i >= 2 ? 1 : 0);
    assert.equal(p.history.get(source.id), i >= 5 ? source.id : null);
  }
});
