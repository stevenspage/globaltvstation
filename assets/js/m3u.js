/**
 * M3U parsing and source compatibility helpers.
 * Pure functions only: safe to use from the browser and from Node tests.
 */
import { OTHER_GROUP } from './labels.js';

const UNSUPPORTED_SCHEMES = new Set([
  'rtmp', 'rtmps', 'rtmpe', 'rtmpt', 'rtmpte', 'rtmpts',
  'rtsp', 'rtsps', 'mms', 'mmsh', 'mmst', 'udp', 'rtp', 'srt',
]);

const EXT_META = new Map([
  ['m3u8', { protocol: 'hls', protocolLabel: 'HLS' }],
  ['mpd', { protocol: 'dash', protocolLabel: 'DASH' }],
  ['m2ts', { protocol: 'mpegts', protocolLabel: 'MPEG-TS' }],
  ['ts', { protocol: 'mpegts', protocolLabel: 'MPEG-TS' }],
  ['flv', { protocol: 'flv', protocolLabel: 'FLV' }],
  ['mp4', { protocol: 'native', protocolLabel: 'MP4' }],
  ['m4v', { protocol: 'native', protocolLabel: 'M4V' }],
  ['webm', { protocol: 'native', protocolLabel: 'WEBM' }],
  ['mov', { protocol: 'native', protocolLabel: 'MOV' }],
  ['ogv', { protocol: 'native', protocolLabel: 'OGV' }],
]);

// The lookahead keeps ".ts.php" from being mistaken for a transport stream.
const EXT_PATTERN = /\.(m3u8|mpd|m2ts|ts|flv|mp4|m4v|webm|mov|ogv)(?=$|[?#&/=;])/i;

const FLAG_ALIASES = new Map([
  ['geo-blocked', 'geo'],
  ['geo blocked', 'geo'],
  ['geoblocked', 'geo'],
  ['not 24/7', 'not24'],
  ['not 24-7', 'not24'],
  ['not24/7', 'not24'],
]);

const ATTR_RE = /([A-Za-z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+))/g;

/** Small deterministic FNV-1a hash rendered in base 36. */
export function hashString(value) {
  let hash = 0x811c9dc5;
  const input = String(value);
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Parse the attributes and the display title from an #EXTINF line.
 * The title starts at the first comma outside quotes, so attribute values
 * and titles may contain commas.
 */
export function parseExtinf(line) {
  const source = String(line ?? '');
  const prefix = source.match(/^#EXTINF:/i);
  const body = prefix ? source.slice(prefix[0].length) : source;
  let quote = '';
  let separator = -1;

  for (let i = 0; i < body.length; i += 1) {
    const char = body[i];
    if ((char === '"' || char === "'") && (!quote || quote === char)) {
      quote = quote ? '' : char;
    } else if (char === ',' && !quote) {
      separator = i;
      break;
    }
  }

  const attrPart = separator === -1 ? body : body.slice(0, separator);
  const title = separator === -1 ? '' : body.slice(separator + 1).trim();
  const attrs = {};
  ATTR_RE.lastIndex = 0;

  for (const match of attrPart.matchAll(ATTR_RE)) {
    const key = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = value.trim();
  }

  return { attrs, title };
}

/**
 * Split trailing "(1080p)" quality markers and known "[Geo-blocked]"
 * status markers from a display title. Unknown brackets stay in the name.
 */
export function parseTitle(rawTitle) {
  let name = String(rawTitle ?? '').replace(/\s+/g, ' ').trim();
  let quality = '';
  const flags = [];
  let changed = true;

  while (changed && name) {
    changed = false;

    const bracket = name.match(/\s*\[([^\]]+)\]\s*$/);
    if (bracket) {
      const tokens = bracket[1]
        .split(';')
        .map((token) => token.trim().toLowerCase())
        .filter(Boolean);
      const mapped = tokens.map((token) => FLAG_ALIASES.get(token));

      if (tokens.length > 0 && mapped.every(Boolean)) {
        for (const flag of mapped) {
          if (!flags.includes(flag)) flags.push(flag);
        }
        name = name.slice(0, bracket.index).trimEnd();
        changed = true;
        continue;
      }
    }

    const qualityMatch = name.match(/\s*\((\d{3,4}[pi])\)\s*$/i);
    if (qualityMatch) {
      quality = qualityMatch[1].toLowerCase();
      name = name.slice(0, qualityMatch.index).trimEnd();
      changed = true;
    }
  }

  return { name: name.trim(), quality, flags };
}

/** Normalize one or more group-title values into a deduplicated list. */
export function normalizeGroups(rawGroups) {
  const inputs = Array.isArray(rawGroups) ? rawGroups : [rawGroups];
  const groups = [];

  for (const input of inputs) {
    for (const piece of String(input ?? '').split(';')) {
      const value = piece.trim();
      if (!value || value.toLowerCase() === 'undefined') continue;
      if (!groups.includes(value)) groups.push(value);
    }
  }

  return groups.length > 0 ? groups : [OTHER_GROUP];
}

/**
 * Decide how a source URL should be played.
 * Unknown/extensionless HTTP(S) endpoints start as HLS and may fall back
 * to MPEG-TS when the HLS manifest cannot be parsed.
 */
export function classifySource(rawUrl) {
  const url = String(rawUrl ?? '').trim();
  const schemeMatch = /^([a-z][a-z0-9+.-]*):/i.exec(url);
  const scheme = schemeMatch ? schemeMatch[1].toLowerCase() : '';

  if (!url || !scheme) {
    return { protocol: 'invalid', protocolLabel: '', scheme, ext: '', probeTs: false };
  }

  if (UNSUPPORTED_SCHEMES.has(scheme)) {
    return {
      protocol: 'unsupported',
      protocolLabel: scheme.toUpperCase(),
      scheme,
      ext: '',
      probeTs: false,
    };
  }

  if (scheme !== 'http' && scheme !== 'https') {
    return { protocol: 'invalid', protocolLabel: '', scheme, ext: '', probeTs: false };
  }

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { protocol: 'invalid', protocolLabel: '', scheme, ext: '', probeTs: false };
  }

  const haystack = `${parsed.pathname}${parsed.search}`;
  const match = haystack.match(EXT_PATTERN);

  if (match) {
    const ext = match[1].toLowerCase();
    const meta = EXT_META.get(ext);
    if (meta) {
      return { ...meta, scheme, ext, probeTs: false };
    }
  }

  return {
    protocol: 'hls',
    protocolLabel: 'HLS',
    scheme,
    ext: '',
    probeTs: true,
  };
}

function readVlcOption(line) {
  const body = String(line).replace(/^#EXTVLCOPT:/i, '');
  const equals = body.indexOf('=');
  if (equals === -1) return null;
  const key = body.slice(0, equals).trim().toLowerCase().replace(/_/g, '-');
  return { key, value: body.slice(equals + 1).trim() };
}

/**
 * Parse an M3U playlist into normalized channel objects.
 *
 * The parser keeps duplicate channel entries and tolerates malformed lines;
 * problems are reported in `warnings` instead of throwing.
 */
export function parsePlaylist(text, { region = '' } = {}) {
  const regionOption = typeof region === 'object' && region !== null ? region.code : region;
  const regionCode = String(regionOption ?? '').trim().toLowerCase();
  const safeRegion = regionCode.replace(/[^a-z0-9]+/g, '') || 'xx';
  const source = String(text ?? '').replace(/^\uFEFF/, '');
  const lines = source.split(/\r\n|\n|\r/);
  const channels = [];
  const warnings = [];
  const seenIds = new Set();
  let pending = null;

  const warnPendingMissingUrl = () => {
    if (!pending) return;
    warnings.push(`第 ${pending.lineNumber} 行的 #EXTINF 没有对应的播放地址，已跳过。`);
    pending = null;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index].trim();
    if (!rawLine) continue;

    if (/^#EXTINF:/i.test(rawLine)) {
      warnPendingMissingUrl();
      const parsed = parseExtinf(rawLine);
      const attrs = parsed.attrs;
      const attrReferrer = Boolean(attrs['http-referrer'] || attrs['http_referrer'] || attrs['referrer']);
      const attrUserAgent = Boolean(attrs['http-user-agent'] || attrs['http_user_agent'] || attrs['user-agent']);

      pending = {
        lineNumber: index + 1,
        attrs,
        title: parsed.title,
        extraGroups: [],
        requiresReferrer: attrReferrer,
        requiresUserAgent: attrUserAgent,
      };
      continue;
    }

    if (/^#EXTVLCOPT:/i.test(rawLine)) {
      if (!pending) continue;
      const option = readVlcOption(rawLine);
      if (!option) continue;
      if (option.key === 'http-referrer' || option.key === 'http-referer') pending.requiresReferrer = true;
      if (option.key === 'http-user-agent') pending.requiresUserAgent = true;
      continue;
    }

    if (/^#EXTGRP:/i.test(rawLine)) {
      if (pending) pending.extraGroups.push(rawLine.replace(/^#EXTGRP:/i, '').trim());
      continue;
    }

    if (rawLine.startsWith('#')) continue;

    if (!pending) {
      warnings.push(`第 ${index + 1} 行有未归属到 #EXTINF 的地址，已忽略。`);
      continue;
    }

    const record = pending;
    pending = null;
    const url = rawLine;
    const sourceInfo = classifySource(url);

    if (sourceInfo.protocol === 'invalid') {
      warnings.push(`第 ${record.lineNumber} 行的频道地址无效，已跳过。`);
      continue;
    }

    const attrs = record.attrs;
    const tvgId = (attrs['tvg-id'] ?? '').trim();
    const parsedTitle = parseTitle(record.title);
    const fallbackName = tvgId || '未命名频道';
    const name = parsedTitle.name || fallbackName;
    const title = record.title || name;
    const logo = attrs['tvg-logo'] && isHttpUrl(attrs['tvg-logo']) ? attrs['tvg-logo'].trim() : '';
    const groups = normalizeGroups([
      attrs['group-title'] ?? '',
      ...record.extraGroups,
    ]);

    const idSeed = `${regionCode}\u001f${tvgId.toLowerCase()}\u001f${name.toLowerCase()}\u001f${url}`;
    const idBase = `${safeRegion}-${hashString(idSeed)}`;
    let id = idBase;
    let duplicate = 2;
    while (seenIds.has(id)) {
      id = `${idBase}-${duplicate}`;
      duplicate += 1;
    }
    seenIds.add(id);

    channels.push({
      id,
      region: regionCode,
      tvgId,
      title,
      name,
      quality: parsedTitle.quality,
      flags: parsedTitle.flags,
      groups,
      primaryGroup: groups[0],
      logo,
      url,
      scheme: sourceInfo.scheme,
      protocol: sourceInfo.protocol,
      protocolLabel: sourceInfo.protocolLabel,
      ext: sourceInfo.ext,
      probeTs: sourceInfo.probeTs,
      requiresReferrer: record.requiresReferrer,
      requiresUserAgent: record.requiresUserAgent,
      requiresHeaders: record.requiresReferrer || record.requiresUserAgent,
    });
  }

  warnPendingMissingUrl();

  return { channels, warnings };
}

/**
 * Errors that can be reported before any network request is made.
 * Returns null when the source can be attempted.
 */
export function getPreflightError(channel, pageProtocol = '') {
  if (!channel || !channel.url) {
    return {
      code: 'invalid-source',
      label: 'INVALID FEED',
      message: '该频道的直播源地址无效。',
      hint: '',
      canRetry: false,
    };
  }

  if (channel.protocol === 'invalid') {
    return {
      code: 'invalid-source',
      label: 'INVALID FEED',
      message: '该频道的直播源地址无效。',
      hint: '请在 M3U 中检查该条目的地址。',
      canRetry: false,
    };
  }

  if (channel.protocol === 'unsupported') {
    const protocol = channel.protocolLabel || '该';
    return {
      code: 'unsupported-protocol',
      label: 'NOT SUPPORTED',
      message: `浏览器无法播放 ${protocol} 直播源。`,
      hint: '本站仅支持 HLS、DASH、MPEG-TS、FLV 与常见原生视频格式；可复制源地址到其他播放器。',
      canRetry: false,
    };
  }

  if (String(pageProtocol).toLowerCase() === 'https:' && /^http:\/\//i.test(channel.url)) {
    return {
      code: 'mixed-content',
      label: 'BLOCKED',
      message: '当前页面通过 HTTPS 打开，浏览器会拦截 HTTP 直播源。',
      hint: '请改用 HTTP 地址访问本站，或换用 HTTPS 源。',
      canRetry: false,
    };
  }

  return null;
}
