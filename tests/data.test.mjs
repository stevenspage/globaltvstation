import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parsePlaylist, getPreflightError } from '../assets/js/m3u.js';
import { buildCatalog } from '../assets/js/catalog.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLAYLIST_DIR = path.join(ROOT, 'iptv-org-feeds', 'selected_playlist_by_region');

const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'site.json'), 'utf8'));
const featuredFile = path.join(PLAYLIST_DIR, '1_featured.json');

function loadFeatured() {
  const raw = JSON.parse(fs.readFileSync(featuredFile, 'utf8'));
  return { raw, ids: raw.map((value) => String(value ?? '').trim()).filter(Boolean) };
}

function loadCatalog() {
  const channels = [];
  const warnings = [];

  for (const region of config.regions) {
    const text = fs.readFileSync(path.join(ROOT, region.file), 'utf8');
    const parsed = parsePlaylist(text, { region: region.code });
    channels.push(...parsed.channels);
    for (const warning of parsed.warnings) warnings.push(`${region.file}: ${warning}`);
  }

  const featured = loadFeatured().ids;
  return { catalog: buildCatalog(channels, { ...config, featured }), warnings };
}

test('featured IDs live in their own JSON file, not in site.json', () => {
  assert.equal(Object.hasOwn(config, 'featured'), false, 'site.json must no longer contain featured');
  assert.deepEqual(Object.keys(config).sort(), ['brand', 'regions']);
  const { raw, ids } = loadFeatured();
  assert.ok(Array.isArray(raw), '1_featured.json must be a JSON array');
  assert.equal(raw.length, 22);
  assert.equal(new Set(ids.map((id) => id.toLowerCase())).size, ids.length, 'featured IDs must be unique');
  assert.ok(ids.every((id) => typeof id === 'string' && id.length > 0));
});

test('site config covers every regional playlist and nothing else', () => {
  assert.equal(config.regions.length, 11);
  const filesOnDisk = fs.readdirSync(PLAYLIST_DIR).filter((name) => name.endsWith('.m3u')).sort();
  const configured = config.regions.map((region) => path.basename(region.file)).sort();
  assert.deepEqual(configured, filesOnDisk);
  assert.deepEqual(config.regions.map((region) => region.code), [
    'us', 'uk', 'sg', 'au', 'jp', 'kr', 'in', 'cn', 'hk', 'tw', 'mo',
  ]);
});

test('all configured playlists exist and every channel address uses a supported shape', () => {
  const { catalog } = loadCatalog();
  assert.ok(catalog.channels.length > 100, 'expected the catalog to contain the regional channels');
  assert.ok(catalog.facets.regions.every((region) => region.count > 0));

  for (const channel of catalog.channels) {
    assert.ok(channel.id);
    assert.ok(channel.name);
    assert.ok(channel.url);
    assert.ok(['hls', 'dash', 'mpegts', 'flv', 'native', 'unsupported'].includes(channel.protocol));
  }

  assert.equal(new Set(catalog.channels.map((channel) => channel.id)).size, catalog.channels.length);
});

test('the selected channels from 1_featured.json are featured in order', () => {
  const expectedIds = [
    'BBCNews.uk',
    'CBSNews247.us',
    'CNA.sg',
    'CNNInternational.us',
    'LiveNOWfromFOX.us',
    'NBCNewsNOW.us',
    'ReutersTV.us',
    'USATODAY.us',
    'BBCOne.uk',
    'ESPN.us',
    'BloombergOriginals.us',
    'BloombergTV.us',
    'BBCDrama.uk',
    'AnimalPlanet.us',
    'BBCEarth.uk',
    'CNAOriginals.sg',
    'NationalGeographicMiddleEast.uk',
    'NationalGeographicWildMiddleEast.uk',
    'DisneyChannelEMEA.uk',
    'PBSKids.us',
    'RedBullTV.at',
    'TopGear.uk',
  ];

  const { ids } = loadFeatured();
  assert.deepEqual(ids, expectedIds);

  const { catalog } = loadCatalog();
  assert.deepEqual(catalog.missingFeatured, []);

  const featured = catalog.channels.filter((channel) => channel.featuredRank !== null);
  assert.equal(featured.length, expectedIds.length);
  assert.deepEqual(
    featured.map((channel) => channel.tvgId.split('@')[0]),
    expectedIds,
  );
  const ranks = featured.map((channel) => channel.featuredRank).sort((a, b) => a - b);
  assert.deepEqual(ranks, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
});

test('featured channel metadata matches the source playlist titles', () => {
  const { catalog } = loadCatalog();
  const featuredById = new Map(
    catalog.channels
      .filter((channel) => channel.featuredRank !== null)
      .map((channel) => [channel.tvgId.split('@')[0].toLowerCase(), channel]),
  );

  const expectations = {
    'BBCNews.uk': { name: 'BBC News', quality: '', flags: [], region: 'uk' },
    'CBSNews247.us@SD': { name: 'CBS News 24/7', quality: '720p', flags: [], region: 'us' },
    'CNA.sg@SD': { name: 'CNA', quality: '1080p', flags: ['geo'], region: 'sg' },
    'CNNInternational.us@Europe': { name: 'CNN International', quality: '1080p', flags: [], region: 'us' },
    'LiveNOWfromFOX.us@SD': { name: 'LiveNOW from FOX', quality: '1080p', flags: [], region: 'us' },
    'NBCNewsNOW.us@SD': { name: 'NBC News NOW', quality: '1080p', flags: [], region: 'us' },
    'ReutersTV.us': { name: 'Reuters TV', quality: '', flags: [], region: 'us' },
    'USATODAY.us@SD': { name: 'USA TODAY', quality: '720p', flags: [], region: 'us' },
    'BBCOne.uk': { name: 'BBC One Ⓖ', quality: '', flags: [], region: 'uk' },
    'ESPN.us@SD': { name: 'ESPN', quality: '432p', flags: [], region: 'us' },
    'BloombergOriginals.us@US': { name: 'Bloomberg Originals', quality: '1080p', flags: [], region: 'us' },
    'BloombergTV.us@US': { name: 'Bloomberg TV', quality: '1080p', flags: [], region: 'us' },
    'BBCDrama.uk@Spain': { name: 'BBC Drama', quality: '1080p', flags: [], region: 'us' },
    'AnimalPlanet.us@East': { name: 'Animal Planet', quality: '720p', flags: [], region: 'us' },
    'BBCEarth.uk@US': { name: 'BBC Earth', quality: '1080p', flags: ['geo'], region: 'us' },
    'CNAOriginals.sg@SD': { name: 'CNA Originals', quality: '1080p', flags: [], region: 'sg' },
    'NationalGeographicMiddleEast.uk@SD': { name: 'National Geographic Middle East', quality: '540p', flags: [], region: 'uk' },
    'NationalGeographicWildMiddleEast.uk@SD': { name: 'National Geographic Wild Middle East', quality: '720p', flags: [], region: 'uk' },
    'DisneyChannelEMEA.uk@SD': { name: 'Disney Channel EMEA', quality: '576p', flags: [], region: 'uk' },
    'PBSKids.us@SD': { name: 'PBS Kids', quality: '720p', flags: [], region: 'us' },
    'RedBullTV.at@EUMENA': { name: 'Red Bull TV', quality: '1080p', flags: [], region: 'us' },
    'TopGear.uk@SD': { name: 'Top Gear', quality: '', flags: [], region: 'uk' },
  };

  for (const [tvgId, expected] of Object.entries(expectations)) {
    const channel = featuredById.get(tvgId.split('@')[0].toLowerCase());
    assert.ok(channel, `missing featured channel ${tvgId}`);
    assert.equal(channel.name, expected.name, tvgId);
    assert.equal(channel.quality, expected.quality, tvgId);
    assert.deepEqual(channel.flags, expected.flags, tvgId);
    assert.equal(channel.region, expected.region, tvgId);
  }
});

test('real data exercises every playback classification, including extensionless HLS probes', () => {
  const { catalog } = loadCatalog();
  const protocols = new Set(catalog.sources.map((channel) => channel.protocol));

  assert.ok(protocols.has('hls'));
  assert.ok(protocols.has('mpegts'));
  assert.ok(protocols.has('dash'));
  assert.ok(protocols.has('unsupported'));

  const bbcNews = catalog.sources.find((channel) => channel.tvgId === 'BBCNews.uk@UKHD');
  assert.equal(bbcNews.protocol, 'hls');
  assert.equal(bbcNews.probeTs, true);
  assert.equal(bbcNews.scheme, 'http');
  assert.equal(getPreflightError(bbcNews, 'https:').code, 'mixed-content');

  const skySportsFootball = catalog.sources.find((channel) => channel.tvgId === 'SkySportsFootball.uk@SD');
  assert.equal(skySportsFootball.protocol, 'mpegts');

  const rtmpChannel = catalog.sources.find((channel) => channel.protocol === 'unsupported');
  assert.equal(getPreflightError(rtmpChannel, 'http:').code, 'unsupported-protocol');
});

test('all playlists parse cleanly in the current data set', () => {
  // Playlists are refreshed from time to time, so assert the invariants that
  // must always hold rather than pinning a particular upstream snapshot size.
  const { warnings, catalog } = loadCatalog();
  assert.ok(catalog.sources.length > 1000);
  assert.equal(
    catalog.channels.length,
    new Set(catalog.sources.map((channel) => channel.tvgId.split('@')[0].toLowerCase())).size,
    'directory must have exactly one card per base tvg-id',
  );
  for (const warning of warnings) {
    assert.match(warning, /频道地址无效，已跳过/);
  }
});

test('current playlists expose Chinese editorial categories as well as regions', () => {
  const { catalog } = loadCatalog();
  const keys = new Set(catalog.facets.groups.map((group) => group.key));
  for (const key of ['News', 'General', 'Sports', 'Movies', 'Kids', 'Documentary']) {
    assert.ok(keys.has(key), `type filter missing ${key}`);
  }
  const sports = catalog.channels.filter((card) => card.sourceGroups.includes('Sports'));
  assert.ok(sports.length > 0);
  assert.equal(sports.length, catalog.facets.groups.find((group) => group.key === 'Sports').count);
});

test('every playlist channel can be given a browser availability verdict without network', async () => {
  const { catalog } = loadCatalog();
  const { inspectSource } = await import('../assets/js/availability.js');
  const never = async () => {
    throw new Error('network must not be used for prechecked channels');
  };

  let rejected = 0;
  for (const channel of catalog.sources.slice(0, 60)) {
    const result = await inspectSource(channel, { pageProtocol: 'https:', fetchImpl: never });
    assert.ok(
      ['ok', 'broken', 'blocked', 'invalid', 'unknown', 'cancelled'].includes(result.status),
      `${channel.name}: ${JSON.stringify(result)}`,
    );
    if (result.status === 'invalid' || result.status === 'blocked') rejected += 1;
  }

  assert.ok(rejected > 0, 'HTTPS page should reject or block some HTTP / header-bound sources up front');
});
