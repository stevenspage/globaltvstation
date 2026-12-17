import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalog } from '../assets/js/catalog.js';
import { parsePlaylist } from '../assets/js/m3u.js';
import { isFallbackEligibleError, FAILOVER_CONCURRENCY, FAILOVER_MAX_ATTEMPTS } from '../assets/js/player.js';

function channelFrom(text, region = 'us') {
  return parsePlaylist(text, { region }).channels[0];
}

test('fallback grouping: channels sharing a tvg-id list each other as backups', () => {
  const channels = [
    channelFrom('#EXTINF:-1 tvg-id="CNN.us@SD" group-title="News",CNN (720p)\nhttps://example.com/cnn-1.m3u8'),
    channelFrom('#EXTINF:-1 tvg-id="CNN.us@SD" group-title="News",CNN (1080p)\nhttps://example.com/cnn-2.m3u8'),
    channelFrom('#EXTINF:-1 tvg-id="CNN.us@SD" group-title="News",CNN (SD)\nhttps://example.com/cnn-3.m3u8'),
    channelFrom('#EXTINF:-1 tvg-id="Other.us@SD" group-title="News",Other\nhttps://example.com/other.m3u8'),
  ];
  const catalog = buildCatalog(channels, { regions: [{ code: 'us', label: '美国' }], featured: [] });
  const cnn = catalog.channels.filter((c) => c.tvgId === 'CNN.us@SD');
  // Directory: one card per base channel. The card's two backups are the two
  // other raw addresses, while all raw entries keep their playlist IDs.
  assert.equal(cnn.length, 1);
  assert.equal(catalog.sources.filter((c) => c.tvgId === 'CNN.us@SD').length, 3);
  assert.equal(cnn[0].fallbacks.length, 2);
  assert.ok(cnn[0].fallbacks.every((f) => f.tvgId === 'CNN.us@SD'));
  assert.ok(cnn[0].fallbacks.every((f) => f.channelId !== cnn[0].id));
  const other = catalog.channels.find((c) => c.tvgId === 'Other.us@SD');
  assert.deepEqual(other.fallbacks, []);
});

test('fallback grouping: channels without a tvg-id get no fallbacks', () => {
  const channels = [
    channelFrom('#EXTINF:-1 group-title="News",No Id A\nhttps://example.com/a.m3u8'),
    channelFrom('#EXTINF:-1 group-title="News",No Id B\nhttps://example.com/b.m3u8'),
  ];
  const catalog = buildCatalog(channels, { regions: [{ code: 'us', label: '美国' }], featured: [] });
  for (const c of catalog.channels) assert.deepEqual(c.fallbacks, []);
});

test('fallback grouping: a base-id entry and its @SD entries are backups of each other', () => {
  const channels = [
    channelFrom('#EXTINF:-1 tvg-id="ReutersTV.us" group-title="USA",Reuters TV\nhttps://example.com/reuters-base.m3u8'),
    channelFrom('#EXTINF:-1 tvg-id="ReutersTV.us@SD" group-title="SD",Reuters (1080p)\nhttps://example.com/reuters-a.m3u8'),
    channelFrom('#EXTINF:-1 tvg-id="ReutersTV.us@SD" group-title="SD",Reuters TV (1080p)\nhttps://example.com/reuters-b.m3u8'),
    channelFrom('#EXTINF:-1 tvg-id="ReutersTV.us@Europe" group-title="Europe",Reuters TV\nhttps://example.com/reuters-eu.m3u8'),
  ];
  const catalog = buildCatalog(channels, { regions: [{ code: 'us', label: '美国' }], featured: [] });
  const base = catalog.channels.find((c) => c.tvgId === 'ReutersTV.us');
  assert.equal(catalog.channels.length, 1);
  assert.equal(base.fallbacks.length, 3);
  assert.ok(base.fallbacks.some((f) => f.tvgId === 'ReutersTV.us@SD' && f.url === 'https://example.com/reuters-a.m3u8'));
  assert.ok(base.fallbacks.some((f) => f.tvgId === 'ReutersTV.us@Europe'));
  assert.equal(base.sources.length, 4);
  // Every raw entry remains resolvable to the same merged card.
  const sd = catalog.sources.find((c) => c.url === 'https://example.com/reuters-a.m3u8');
  assert.equal(catalog.cardBySourceId.get(sd.id).id, base.id);
  assert.equal(catalog.cardBySourceId.get(sd.id).sources.length, 4);
});

test('fallback grouping: identical URL+tvg-id duplicates are not offered as backups of each other', () => {
  const channels = [
    channelFrom('#EXTINF:-1 tvg-id="X.us@SD" group-title="News",X\nhttps://example.com/x.m3u8'),
    channelFrom('#EXTINF:-1 tvg-id="X.us@SD" group-title="News",X\nhttps://example.com/x.m3u8'),
    channelFrom('#EXTINF:-1 tvg-id="X.us@SD" group-title="News",X HD\nhttps://example.com/x-hd.m3u8'),
  ];
  const catalog = buildCatalog(channels, { regions: [{ code: 'us', label: '美国' }], featured: [] });
  const xs = catalog.channels.filter((c) => c.tvgId === 'X.us@SD');
  const first = xs.find((c) => c.url === 'https://example.com/x.m3u8');
  assert.equal(first.fallbacks.length, 1);
  assert.equal(first.fallbacks[0].url, 'https://example.com/x-hd.m3u8');
});

test('fallback eligibility: only "source is unavailable" errors trigger backups', () => {
  for (const code of ['timeout', 'network', 'http', 'source-invalid', 'source-unavailable', 'media', 'play-failed', 'stall', 'ended', 'drm', 'engine-init']) {
    assert.equal(isFallbackEligibleError({ code }), true, code);
  }
  for (const code of ['mixed-content', 'unsupported-protocol', 'requires-headers', 'play-failed-autoplay', 'invalid-source', 'engine-unavailable', 'vendor-load']) {
    assert.equal(isFallbackEligibleError({ code }), false, code);
  }
  assert.equal(isFallbackEligibleError(null), false);
  assert.equal(isFallbackEligibleError({}), false);
  assert.equal(FAILOVER_CONCURRENCY, 3);
  assert.equal(FAILOVER_MAX_ATTEMPTS, 15);
});
