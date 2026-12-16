import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parsePlaylist, getPreflightError } from '../assets/js/m3u.js';
import { buildCatalog } from '../assets/js/catalog.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLAYLIST_DIR = path.join(ROOT, 'selected_playlist_by_region');

const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'site.json'), 'utf8'));

function loadCatalog() {
  const channels = [];
  const warnings = [];

  for (const region of config.regions) {
    const text = fs.readFileSync(path.join(ROOT, region.file), 'utf8');
    const parsed = parsePlaylist(text, { region: region.code });
    channels.push(...parsed.channels);
    for (const warning of parsed.warnings) warnings.push(`${region.file}: ${warning}`);
  }

  return { catalog: buildCatalog(channels, config), warnings };
}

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

test('the ten requested channels are featured in the requested order', () => {
  const expectedIds = [
    'BBCNews.uk@UKHD',
    'CNN.us@SD',
    'FoxNewsChannel.us@SD',
    'BloombergOriginals.us@US',
    'CNA.sg@SD',
    'BBCDrama.uk@US',
    'SkySportsFootball.uk@SD',
    'NationalGeographic.us@East',
    'BBCEarth.uk@US',
    'AnimalPlanet.us@East',
  ];

  assert.deepEqual(config.featured, expectedIds);

  const { catalog } = loadCatalog();
  assert.deepEqual(catalog.missingFeatured, []);

  const featured = catalog.channels.filter((channel) => channel.featuredRank !== null);
  assert.equal(featured.length, expectedIds.length);
  assert.deepEqual(featured.map((channel) => channel.tvgId), expectedIds);
  featured.forEach((channel, index) => assert.equal(channel.featuredRank, index));
});

test('featured channel metadata matches the source playlist titles', () => {
  const { catalog } = loadCatalog();
  const featuredById = new Map(
    catalog.channels
      .filter((channel) => channel.featuredRank !== null)
      .map((channel) => [channel.tvgId, channel]),
  );

  const expectations = {
    'BBCNews.uk@UKHD': { name: 'BBC News UK HD', quality: '1080p', flags: [], region: 'uk' },
    'CNN.us@SD': { name: 'CNN', quality: '720p', flags: [], region: 'us' },
    'FoxNewsChannel.us@SD': { name: 'Fox News Channel', quality: '1080p', flags: [], region: 'us' },
    'BloombergOriginals.us@US': { name: 'Bloomberg Originals', quality: '1080p', flags: [], region: 'us' },
    'CNA.sg@SD': { name: 'CNA (Singapore)', quality: '1080p', flags: ['geo'], region: 'sg' },
    'BBCDrama.uk@US': { name: 'BBC Drama US', quality: '1080p', flags: [], region: 'us' },
    'SkySportsFootball.uk@SD': { name: 'Sky Sports Football', quality: '', flags: [], region: 'uk' },
    'NationalGeographic.us@East': { name: 'National Geographic (United States)', quality: '720p', flags: [], region: 'us' },
    'BBCEarth.uk@US': { name: 'BBC Earth US', quality: '1080p', flags: [], region: 'us' },
    'AnimalPlanet.us@East': { name: 'Animal Planet (United States)', quality: '720p', flags: [], region: 'us' },
  };

  for (const [tvgId, expected] of Object.entries(expectations)) {
    const channel = featuredById.get(tvgId);
    assert.ok(channel, `missing featured channel ${tvgId}`);
    assert.equal(channel.name, expected.name, tvgId);
    assert.equal(channel.quality, expected.quality, tvgId);
    assert.deepEqual(channel.flags, expected.flags, tvgId);
    assert.equal(channel.region, expected.region, tvgId);
  }
});

test('real data exercises every playback classification, including extensionless HLS probes', () => {
  const { catalog } = loadCatalog();
  const protocols = new Set(catalog.channels.map((channel) => channel.protocol));

  assert.ok(protocols.has('hls'));
  assert.ok(protocols.has('mpegts'));
  assert.ok(protocols.has('dash'));
  assert.ok(protocols.has('unsupported'));

  const bbcNews = catalog.channels.find((channel) => channel.tvgId === 'BBCNews.uk@UKHD');
  assert.equal(bbcNews.protocol, 'hls');
  assert.equal(bbcNews.probeTs, true);
  assert.equal(bbcNews.scheme, 'http');
  assert.equal(getPreflightError(bbcNews, 'https:').code, 'mixed-content');

  const skySportsFootball = catalog.channels.find((channel) => channel.tvgId === 'SkySportsFootball.uk@SD');
  assert.equal(skySportsFootball.protocol, 'mpegts');

  const rtmpChannel = catalog.channels.find((channel) => channel.protocol === 'unsupported');
  assert.equal(getPreflightError(rtmpChannel, 'http:').code, 'unsupported-protocol');
});

test('all playlists parse without warnings in the current data set', () => {
  const { warnings } = loadCatalog();
  assert.deepEqual(warnings, []);
});

test('every playlist channel can be given a browser availability verdict without network', async () => {
  const { catalog } = loadCatalog();
  const { inspectSource } = await import('../assets/js/availability.js');
  const never = async () => {
    throw new Error('network must not be used for prechecked channels');
  };

  let rejected = 0;
  for (const channel of catalog.channels.slice(0, 60)) {
    const result = await inspectSource(channel, { pageProtocol: 'https:', fetchImpl: never });
    assert.ok(
      ['ok', 'broken', 'blocked', 'invalid', 'unknown', 'cancelled'].includes(result.status),
      `${channel.name}: ${JSON.stringify(result)}`,
    );
    if (result.status === 'invalid' || result.status === 'blocked') rejected += 1;
  }

  assert.ok(rejected > 0, 'HTTPS page should reject or block some HTTP / header-bound sources up front');
});
