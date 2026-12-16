/**
 * Catalog shaping, featured matching, filtering and URL state.
 * Pure functions only: shared by the browser UI and Node tests.
 */
import {
  categoryLabel,
  flagLabel,
} from './labels.js';

export const PAGE_SIZE = 48;
export const MAX_QUERY_LENGTH = 200;
const MAX_FEATURED_RANK = Number.MAX_SAFE_INTEGER;

/** Lowercase, accent-insensitive search normalization. */
export function normalizeSearch(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Everything a free-text query is allowed to match for one channel. */
export function buildSearchText(channel) {
  const parts = [
    channel.name,
    channel.title,
    channel.tvgId,
    channel.region,
    channel.regionLabel,
    channel.regionEn,
    channel.quality,
    channel.protocol,
    channel.protocolLabel,
    ...(channel.groups ?? []),
    ...(channel.groups ?? []).map((group) => categoryLabel(group)),
  ];

  for (const flag of channel.flags ?? []) {
    parts.push(flag, flagLabel(flag));
    if (flag === 'geo') parts.push('Geo-blocked');
    if (flag === 'not24') parts.push('Not 24/7');
  }

  return normalizeSearch(parts.filter(Boolean).join(' '));
}

/**
 * Prepare channels for display:
 * - attach region labels from config,
 * - rank configured featured IDs (first tvg-id match wins),
 * - sort featured first, then by region order and original playlist order,
 * - build facets and a channel lookup.
 */
export function buildCatalog(channels, config) {
  const regions = Array.isArray(config?.regions) ? config.regions : [];
  const regionByCode = new Map(regions.map((region, index) => [region.code, { ...region, order: index }]));

  const prepared = channels.map((channel, sourceIndex) => {
    const region = regionByCode.get(channel.region);
    return {
      ...channel,
      regionLabel: region?.label || channel.region || '',
      regionEn: region?.en || '',
      regionOrder: region?.order ?? MAX_FEATURED_RANK,
      sourceIndex,
      featuredRank: null,
    };
  });

  const rawFeatured = Array.isArray(config?.featured) ? config.featured : [];
  const featuredIds = [];
  const seenFeatured = new Set();
  for (const rawId of rawFeatured) {
    const id = String(rawId ?? '').trim();
    if (!id || seenFeatured.has(id)) continue;
    seenFeatured.add(id);
    featuredIds.push(id);
  }

  const matchedIds = new Set();
  const missingFeatured = [];

  featuredIds.forEach((featuredId, rank) => {
    const target = featuredId.toLowerCase();
    const match = prepared.find((channel) => (
      !matchedIds.has(channel.id)
      && String(channel.tvgId ?? '').trim().toLowerCase() === target
    ));

    if (match) {
      match.featuredRank = rank;
      matchedIds.add(match.id);
    } else {
      missingFeatured.push(featuredId);
    }
  });

  const sorted = [...prepared].sort((a, b) => {
    const featuredA = a.featuredRank ?? MAX_FEATURED_RANK;
    const featuredB = b.featuredRank ?? MAX_FEATURED_RANK;
    if (featuredA !== featuredB) return featuredA - featuredB;
    if (a.regionOrder !== b.regionOrder) return a.regionOrder - b.regionOrder;
    return a.sourceIndex - b.sourceIndex;
  });

  for (const channel of sorted) {
    channel.searchText = buildSearchText(channel);
  }

  const regionFacets = regions.map((region) => ({
    code: region.code,
    label: region.label || region.code,
    en: region.en || '',
    count: 0,
  }));
  const regionFacetIndex = new Map(regionFacets.map((region, index) => [region.code, index]));

  for (const channel of sorted) {
    const index = regionFacetIndex.get(channel.region);
    if (index !== undefined) regionFacets[index].count += 1;
  }

  const groupCounts = new Map();
  for (const channel of sorted) {
    for (const group of channel.groups ?? []) {
      groupCounts.set(group, (groupCounts.get(group) ?? 0) + 1);
    }
  }

  const groupFacets = [...groupCounts.entries()]
    .map(([key, count]) => ({ key, label: categoryLabel(key), count }))
    .sort((a, b) => (
      b.count - a.count
      || a.label.localeCompare(b.label, 'zh-Hans-CN')
      || a.key.localeCompare(b.key)
    ));

  return {
    channels: sorted,
    channelById: new Map(sorted.map((channel) => [channel.id, channel])),
    missingFeatured,
    facets: {
      total: sorted.length,
      regions: regionFacets,
      groups: groupFacets,
    },
  };
}

/** Combine the region, group and text filters with AND semantics. */
export function filterChannels(channels, filters = {}) {
  const region = filters.region || '';
  const group = filters.group || '';
  const tokens = normalizeSearch(filters.q ?? '').split(' ').filter(Boolean);

  return channels.filter((channel) => {
    if (region && channel.region !== region) return false;
    if (group && !(channel.groups ?? []).includes(group)) return false;

    if (tokens.length > 0) {
      const haystack = channel.searchText || buildSearchText(channel);
      for (const token of tokens) {
        if (!haystack.includes(token)) return false;
      }
    }

    return true;
  });
}

/** First `limit` channels plus how many remain hidden. */
export function getVisibleChannels(channels, limit) {
  const safeLimit = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 0;
  return {
    visible: channels.slice(0, safeLimit),
    remaining: Math.max(0, channels.length - safeLimit),
  };
}

/** Serialize only non-default state into a query string (no leading "?"). */
export function encodeQueryState(state = {}) {
  const params = new URLSearchParams();
  if (state.region) params.set('region', state.region);
  if (state.group) params.set('group', state.group);
  const query = String(state.q ?? '').trim();
  if (query) params.set('q', query);
  if (state.ch) params.set('ch', state.ch);
  return params.toString();
}

function toSet(values) {
  if (values instanceof Set) return values;
  return new Set(Array.isArray(values) ? values : []);
}

/**
 * Read query state and discard values that do not exist in the loaded data.
 * `allowed` accepts arrays or Sets for regionCodes, groupKeys and channelIds.
 */
export function decodeQueryState(search, allowed = {}) {
  const params = new URLSearchParams(search || '');
  const regionCodes = toSet(allowed.regionCodes);
  const groupKeys = toSet(allowed.groupKeys);
  const channelIds = toSet(allowed.channelIds);

  const rawRegion = params.get('region') || '';
  const rawGroup = params.get('group') || '';
  const rawChannel = params.get('ch') || '';
  const rawQuery = params.get('q') || '';

  return {
    region: regionCodes.has(rawRegion) ? rawRegion : '',
    group: groupKeys.has(rawGroup) ? rawGroup : '',
    q: rawQuery.trim().slice(0, MAX_QUERY_LENGTH),
    ch: channelIds.has(rawChannel) ? rawChannel : '',
  };
}
