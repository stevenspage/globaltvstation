import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildCatalog,
  buildSearchText,
  decodeQueryState,
  encodeQueryState,
  filterChannels,
  getVisibleChannels,
  MAX_QUERY_LENGTH,
  normalizeSearch,
} from '../assets/js/catalog.js';

const REGIONS = [
  { code: 'us', label: '美国', en: 'United States' },
  { code: 'uk', label: '英国', en: 'United Kingdom' },
];

function makeChannel(overrides = {}) {
  const name = overrides.name ?? 'Channel';
  return {
    id: overrides.id ?? `id-${name}`,
    region: 'us',
    tvgId: overrides.tvgId ?? '',
    title: overrides.title ?? name,
    name,
    quality: overrides.quality ?? '',
    flags: overrides.flags ?? [],
    groups: overrides.groups ?? ['News'],
    primaryGroup: (overrides.groups ?? ['News'])[0],
    logo: '',
    url: overrides.url ?? 'https://example.com/live.m3u8',
    scheme: 'https',
    protocol: overrides.protocol ?? 'hls',
    protocolLabel: overrides.protocolLabel ?? 'HLS',
    ext: 'm3u8',
    probeTs: overrides.probeTs ?? false,
    requiresReferrer: false,
    requiresUserAgent: false,
    requiresHeaders: false,
    ...overrides,
  };
}

test('buildCatalog pins featured channels in configured order and reports missing IDs', () => {
  const config = {
    regions: [{ ...REGIONS[0] }, { ...REGIONS[1] }],
    featured: ['BBC.uk@SD', 'CNN.us@SD', 'MISSING.us@SD', 'CNN.us@SD'],
  };
  const channels = [
    makeChannel({ id: 'uk-bbc', region: 'uk', tvgId: 'BBC.uk@SD', name: 'BBC' }),
    makeChannel({ id: 'us-cnn-first', region: 'us', tvgId: 'CNN.us@SD', name: 'CNN' }),
    makeChannel({ id: 'us-local', region: 'us', tvgId: 'LOCAL', name: 'Local' }),
    makeChannel({ id: 'uk-local', region: 'uk', tvgId: 'LOCAL2', name: 'Local 2' }),
    makeChannel({ id: 'us-cnn-dupe', region: 'us', tvgId: 'CNN.us@SD', name: 'CNN duplicate' }),
  ];

  const catalog = buildCatalog(channels, config);

  assert.deepEqual(catalog.channels.map((channel) => channel.id), [
    'uk-bbc',
    'us-cnn-first',
    'us-local',
    'us-cnn-dupe',
    'uk-local',
  ]);
  assert.deepEqual(catalog.missingFeatured, ['MISSING.us@SD']);
  assert.equal(catalog.channels[0].featuredRank, 0);
  assert.equal(catalog.channels[1].featuredRank, 1);
  assert.equal(catalog.channels[2].featuredRank, null);
  assert.equal(catalog.channels[4].featuredRank, null);
  assert.equal(catalog.channels[0].regionLabel, '英国');
  assert.equal(catalog.channels[1].regionLabel, '美国');
  assert.equal(catalog.channelById.get('us-cnn-first').name, 'CNN');
});

test('buildCatalog attaches facets with independent per-facet totals', () => {
  const config = { regions: REGIONS, featured: [] };
  const channels = [
    makeChannel({ id: 'a', region: 'us', name: 'A', groups: ['News'] }),
    makeChannel({ id: 'b', region: 'us', name: 'B', groups: ['Business', 'Documentary'] }),
    makeChannel({ id: 'c', region: 'uk', name: 'C', groups: ['News', 'Documentary'] }),
  ];

  const { facets } = buildCatalog(channels, config);

  assert.equal(facets.total, 3);
  assert.deepEqual(facets.regions.map((region) => [region.code, region.count]), [['us', 2], ['uk', 1]]);
  const groupCount = Object.fromEntries(facets.groups.map((group) => [group.key, group.count]));
  assert.deepEqual(groupCount, { News: 2, Documentary: 2, Business: 1 });
  assert.equal(facets.groups[0].count, 2);
});

test('filterChannels combines region, group and normalized text search with AND semantics', () => {
  const config = { regions: REGIONS, featured: [] };
  const channels = [
    makeChannel({
      id: 'bbc', region: 'uk', name: 'BBC News', title: 'BBC News (1080p)',
      quality: '1080p', groups: ['News'],
    }),
    makeChannel({
      id: 'cafe', region: 'us', name: 'Café Sports',
      title: 'Café Sports (720p) [Geo-blocked]', quality: '720p',
      groups: ['Sports', 'News'], flags: ['geo'],
    }),
    makeChannel({ id: 'kids', region: 'us', name: 'Kids Zone', title: 'Kids Zone', groups: ['Kids'] }),
  ];
  const catalog = buildCatalog(channels, config);
  const ids = (filters) => filterChannels(catalog.channels, filters).map((channel) => channel.id);

  assert.deepEqual(ids({ q: 'cafe' }), ['cafe']);
  assert.deepEqual(ids({ q: 'CAFÉ' }), ['cafe']);
  assert.deepEqual(ids({ q: 'bbc news' }), ['bbc']);
  assert.deepEqual(ids({ q: 'news bbc' }), ['bbc']);
  assert.deepEqual(ids({ q: 'bbc cafe' }), []);
  assert.deepEqual(ids({ q: '新闻' }), ['cafe', 'bbc']);
  assert.deepEqual(ids({ q: 'geo-blocked' }), ['cafe']);
  assert.deepEqual(ids({ q: '地区限制' }), ['cafe']);
  assert.deepEqual(ids({ q: 'united states' }), ['cafe', 'kids']);
  assert.deepEqual(ids({ group: 'Sports' }), ['cafe']);
  assert.deepEqual(ids({ region: 'us', group: 'News' }), ['cafe']);
  assert.deepEqual(ids({ region: 'uk', q: 'sports' }), []);
  assert.deepEqual(ids({}), ['cafe', 'kids', 'bbc']);
});

test('search normalization folds case, accents and whitespace', () => {
  assert.equal(normalizeSearch('  BBC   NEWS  '), 'bbc news');
  assert.equal(normalizeSearch('Café'), 'cafe');
  assert.equal(normalizeSearch('Café\u0301'), 'cafe');
  assert.equal(normalizeSearch('ＢＢＣ　ＮＥＷＳ'), 'bbc news');
  assert.ok(buildSearchText(makeChannel({ name: 'Café TV' })).includes('cafe tv'));
});

test('getVisibleChannels reveals a page and reports the remainder', () => {
  const items = ['a', 'b', 'c', 'd', 'e'];

  assert.deepEqual(getVisibleChannels(items, 2), { visible: ['a', 'b'], remaining: 3 });
  assert.deepEqual(getVisibleChannels(items, 5), { visible: items, remaining: 0 });
  assert.deepEqual(getVisibleChannels(items, 99), { visible: items, remaining: 0 });
  assert.deepEqual(getVisibleChannels(items, 0), { visible: [], remaining: 5 });
});

test('query state round-trips and drops values that are not in the loaded data', () => {
  const encoded = encodeQueryState({ region: 'us', group: 'News', q: '  cnn  ', ch: 'us-abc' });
  assert.equal(encoded, 'region=us&group=News&q=cnn&ch=us-abc');

  const decoded = decodeQueryState(`?${encoded}`, {
    regionCodes: ['us', 'uk'],
    groupKeys: ['News', 'Sports'],
    channelIds: ['us-abc'],
  });
  assert.deepEqual(decoded, { region: 'us', group: 'News', q: 'cnn', ch: 'us-abc' });

  assert.equal(encodeQueryState({ region: '', group: '', q: '   ', ch: '' }), '');

  const safe = decodeQueryState('?region=zz&group=Unknown&q=' + '中'.repeat(MAX_QUERY_LENGTH + 50) + '&ch=missing', {
    regionCodes: new Set(['us']),
    groupKeys: new Set(['News']),
    channelIds: new Set(['us-abc']),
  });
  assert.equal(safe.region, '');
  assert.equal(safe.group, '');
  assert.equal(safe.ch, '');
  assert.equal(safe.q.length, MAX_QUERY_LENGTH);
});

test('decodeQueryState keeps a space inside a query and ignores unrelated parameters', () => {
  const state = decodeQueryState('?region=uk&q=bbc+news&utm_source=test', {
    regionCodes: ['uk'],
    groupKeys: [],
    channelIds: [],
  });
  assert.deepEqual(state, { region: 'uk', group: '', q: 'bbc news', ch: '' });
});
