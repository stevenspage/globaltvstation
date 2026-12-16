import test from 'node:test';
import assert from 'node:assert/strict';

import {
  classifySource,
  getPreflightError,
  normalizeGroups,
  parseExtinf,
  parsePlaylist,
  parseTitle,
} from '../assets/js/m3u.js';

test('parseExtinf handles commas inside quoted attributes and the title', () => {
  const { attrs, title } = parseExtinf(
    '#EXTINF:-1 tvg-id="x,y" tvg-logo="https://img.example/a.png" group-title="News,Sports" note="a, b",Alpha, The Channel (1080p)',
  );
  assert.equal(attrs['tvg-id'], 'x,y');
  assert.equal(attrs['group-title'], 'News,Sports');
  assert.equal(attrs.note, 'a, b');
  assert.equal(title, 'Alpha, The Channel (1080p)');
});

test('parseTitle separates quality and known flags in any order', () => {
  assert.deepEqual(parseTitle('BBC News UK HD (1080p)'), {
    name: 'BBC News UK HD',
    quality: '1080p',
    flags: [],
  });

  assert.deepEqual(parseTitle('CNA (Singapore) (1080p) [Geo-blocked]'), {
    name: 'CNA (Singapore)',
    quality: '1080p',
    flags: ['geo'],
  });

  assert.deepEqual(parseTitle('Adult Swim (1080p) [Not 24/7;Geo-blocked]'), {
    name: 'Adult Swim',
    quality: '1080p',
    flags: ['not24', 'geo'],
  });

  assert.deepEqual(parseTitle('Odd Order [Geo-blocked] (576i)'), {
    name: 'Odd Order',
    quality: '576i',
    flags: ['geo'],
  });

  assert.deepEqual(parseTitle('National Geographic (United States) (720p)'), {
    name: 'National Geographic (United States)',
    quality: '720p',
    flags: [],
  });
});

test('parseTitle keeps unknown brackets in the name', () => {
  assert.deepEqual(parseTitle('Local Channel [Live] (720p) [Geo-blocked]'), {
    name: 'Local Channel [Live]',
    quality: '720p',
    flags: ['geo'],
  });
});

test('normalizeGroups splits, deduplicates and normalizes empty groups', () => {
  assert.deepEqual(normalizeGroups('Business;Documentary;Business'), ['Business', 'Documentary']);
  assert.deepEqual(normalizeGroups('Undefined'), ['其他']);
  assert.deepEqual(normalizeGroups(''), ['其他']);
  assert.deepEqual(normalizeGroups(['News', 'News;Sports', 'Undefined']), ['News', 'Sports']);
});

test('classifySource recognizes all supported URL shapes', () => {
  assert.deepEqual(classifySource('https://example.com/live/master.m3u8?token=1'), {
    protocol: 'hls', protocolLabel: 'HLS', scheme: 'https', ext: 'm3u8', probeTs: false,
  });
  assert.equal(classifySource('https://example.com/live/manifest.mpd').protocol, 'dash');
  assert.equal(classifySource('https://example.com/live/channel.ts').protocol, 'mpegts');
  assert.equal(classifySource('https://example.com/live/channel.m2ts').protocol, 'mpegts');
  assert.equal(classifySource('https://example.com/live/channel.flv').protocol, 'flv');
  assert.equal(classifySource('https://example.com/live/clip.mp4').protocol, 'native');
  assert.equal(classifySource('https://example.com/live/stream.webm').protocolLabel, 'WEBM');

  const bare = classifySource('http://45.153.96.44:8001');
  assert.equal(bare.protocol, 'hls');
  assert.equal(bare.probeTs, true);

  const php = classifySource('http://example.com/play.php?id=1');
  assert.equal(php.protocol, 'hls');
  assert.equal(php.probeTs, true);

  const queryHint = classifySource('https://example.com/play?url=https%3A%2F%2Fcdn.example%2Fmaster.m3u8');
  assert.equal(queryHint.protocol, 'hls');

  const rtmp = classifySource('rtmp://example.com/live/channel');
  assert.equal(rtmp.protocol, 'unsupported');
  assert.equal(rtmp.protocolLabel, 'RTMP');

  assert.equal(classifySource('javascript:alert(1)').protocol, 'invalid');
  assert.equal(classifySource('not a url').protocol, 'invalid');
  assert.equal(classifySource('').protocol, 'invalid');
});

test('parsePlaylist handles BOM, CRLF, VLC options and group-title values', () => {
  const text = [
    '\uFEFF#EXTM3U',
    '#EXTINF:-1 tvg-id="Alpha.us@SD" tvg-logo="https://img.example/a.png" http-referrer="https://ref.example" group-title="News;Business",Alpha (1080p) [Geo-blocked]',
    '#EXTVLCOPT:http-user-agent=ExampleAgent/1.0',
    'https://example.com/live/alpha.m3u8',
    '#EXTINF:-1 tvg-id="Beta.us@SD" group-title="Undefined",Beta, The Second (720p) [Not 24/7;Geo-blocked]',
    'http://example.com/beta.ts',
    '#EXTINF:-1 tvg-id="Gamma.us@SD" group-title="Sports",Gamma',
    'rtmp://example.com/live/gamma',
    '#EXTINF:-1 tvg-id="Delta.us@SD" tvg-logo="javascript:alert(1)" group-title="News",Delta (480p)',
    'https://example.com/live/delta.mpd',
  ].join('\r\n');

  const { channels, warnings } = parsePlaylist(text, { region: 'us' });
  assert.deepEqual(warnings, []);
  assert.equal(channels.length, 4);

  const [alpha, beta, gamma, delta] = channels;
  assert.equal(alpha.name, 'Alpha');
  assert.equal(alpha.quality, '1080p');
  assert.deepEqual(alpha.flags, ['geo']);
  assert.deepEqual(alpha.groups, ['News', 'Business']);
  assert.equal(alpha.region, 'us');
  assert.equal(alpha.protocol, 'hls');
  assert.equal(alpha.requiresReferrer, true);
  assert.equal(alpha.requiresUserAgent, true);
  assert.equal(alpha.requiresHeaders, true);
  assert.equal(alpha.logo, 'https://img.example/a.png');

  assert.equal(beta.name, 'Beta, The Second');
  assert.equal(beta.quality, '720p');
  assert.deepEqual(beta.flags, ['not24', 'geo']);
  assert.deepEqual(beta.groups, ['其他']);
  assert.equal(beta.protocol, 'mpegts');
  assert.equal(beta.logo, '');

  assert.equal(gamma.protocol, 'unsupported');
  assert.equal(gamma.protocolLabel, 'RTMP');

  assert.equal(delta.logo, '');
  assert.equal(delta.protocol, 'dash');
});

test('parsePlaylist tolerates broken lines and keeps duplicate entries', () => {
  const text = [
    'https://orphan.example/live.m3u8',
    '#EXTINF:-1,One',
    'https://example.com/x.m3u8',
    '#EXTINF:-1,One',
    'https://example.com/x.m3u8',
    '#EXTINF:-1,Bad scheme',
    'javascript:alert(1)',
    '#EXTINF:-1,No URL at the end',
  ].join('\n');

  const { channels, warnings } = parsePlaylist(text, { region: 'uk' });
  assert.equal(channels.length, 2);
  assert.equal(warnings.length, 3);
  assert.notEqual(channels[0].id, channels[1].id);
  assert.match(channels[0].id, /^uk-/);
});

test('channel IDs stay stable when unrelated entries are inserted before them', () => {
  const target = '#EXTINF:-1 tvg-id="Stable.uk@SD",Stable\nhttps://example.com/stable.m3u8\n';
  const extra = '#EXTINF:-1 tvg-id="New.uk@SD",New entry\nhttps://example.com/new.m3u8\n';

  const before = parsePlaylist(target, { region: 'uk' }).channels[0];
  const after = parsePlaylist(extra + target, { region: 'uk' }).channels[1];
  assert.equal(before.id, after.id);
});

test('parsePlaylist treats EXTGRP as an additional group', () => {
  const text = '#EXTINF:-1 tvg-id="x" group-title="News",X\n#EXTGRP:World\nhttps://example.com/x.m3u8\n';
  const channel = parsePlaylist(text, { region: 'us' }).channels[0];
  assert.deepEqual(channel.groups, ['News', 'World']);
});

test('getPreflightError reports unsupported schemes and mixed content before connecting', () => {
  const rtmp = parsePlaylist('#EXTINF:-1,RTMP\nrtmp://example.com/live/a\n', { region: 'us' }).channels[0];
  const unsupported = getPreflightError(rtmp, 'https:');
  assert.equal(unsupported.code, 'unsupported-protocol');
  assert.equal(unsupported.canRetry, false);
  assert.match(unsupported.message, /RTMP/);

  const http = parsePlaylist('#EXTINF:-1,HTTP\nhttp://example.com/live.m3u8\n', { region: 'us' }).channels[0];
  assert.equal(getPreflightError(http, 'https:').code, 'mixed-content');
  assert.equal(getPreflightError(http, 'http:'), null);

  const https = parsePlaylist('#EXTINF:-1,HTTPS\nhttps://example.com/live.m3u8\n', { region: 'us' }).channels[0];
  assert.equal(getPreflightError(https, 'https:'), null);
  assert.equal(getPreflightError(https, 'http:'), null);
});
