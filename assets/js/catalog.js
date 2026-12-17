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
    ...(channel.sourceNames ?? []),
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

/** Channel identity independent of an optional "@signal" suffix. Empty IDs stay separate. */
export function getChannelBase(tvgId) {
  return String(tvgId ?? '').trim().split('@')[0].toLowerCase();
}

function fallbacksFrom(channel, group) {
  return group
    .filter((other) => other !== channel && other.url && other.url !== channel.url)
    .map((other) => ({
      channelId: other.id,
      url: other.url,
      tvgId: other.tvgId,
      region: other.region,
      regionLabel: other.regionLabel,
      name: other.name,
      quality: other.quality,
      flags: other.flags,
      protocol: other.protocol,
      scheme: other.scheme,
      probeTs: other.probeTs,
      requiresHeaders: other.requiresHeaders,
      primaryGroup: other.primaryGroup,
      groups: other.groups,
      title: other.title,
    }));
}

/**
 * Prepare channels for display:
 * - attach region labels from config,
 * - rank configured featured IDs (exact first, then base-id fallback),
 * - sort raw entries featured first, then by region order and playlist order,
 * - retain all raw sources in sources and expose one merged card per base-id,
 * - build facets and lookups for both raw entries and merged cards.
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

  // Base-id matching: a featured entry may name only the channel part of an
  // iptv-org id ("BBCNews.uk"), while playlist entries carry a signal suffix
  // ("BBCNews.uk@UKHD"). Prefer the feed the dictionary suggests as main/main
  // signal; otherwise take the first matching channel.
  const MAIN_FEED_HINTS = { 'BBCNews.uk': 'UKHD', 'BBCEarth.uk': 'US', 'BBCDrama.uk': 'US' };
  if (missingFeatured.length > 0) {
    for (const featuredId of [...missingFeatured]) {
      const target = featuredId.toLowerCase();
      const candidates = prepared.filter((channel) => {
        if (matchedIds.has(channel.id)) return false;
        return String(channel.tvgId ?? '').trim().split('@')[0].toLowerCase() === target;
      });
      if (candidates.length === 0) continue;
      const hint = MAIN_FEED_HINTS[target];
      const pick = (hint && candidates.find((channel) => (
        String(channel.tvgId ?? '').toUpperCase().endsWith(`@${hint.toUpperCase()}`)
      ))) || candidates[0];
      const rank = featuredIds.indexOf(featuredId);
      pick.featuredRank = rank;
      matchedIds.add(pick.id);
      const index = missingFeatured.indexOf(featuredId);
      if (index !== -1) missingFeatured.splice(index, 1);
    }
  }

  const sorted = [...prepared].sort((a, b) => {
    const featuredA = a.featuredRank ?? MAX_FEATURED_RANK;
    const featuredB = b.featuredRank ?? MAX_FEATURED_RANK;
    if (featuredA !== featuredB) return featuredA - featuredB;
    if (a.regionOrder !== b.regionOrder) return a.regionOrder - b.regionOrder;
    return a.sourceIndex - b.sourceIndex;
  });

  // Raw playlist entries stay addressable by their stable IDs. Group by the
  // channel part before "@": missing-signal entries, signal variants and plain
  // reorderings belong together. Share address strings only; never overwrite
  // a source's metadata or labels while building the merge.
  const groups = new Map();
  for (const channel of sorted) {
    const base = getChannelBase(channel.tvgId);
    const key = base || `__untagged__:${channel.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(channel);
  }

  const mergedChannels = [];
  const channelBySourceId = new Map();
  const cardBySourceId = new Map();
  for (const [key, group] of groups) {
    // Featured selection on a raw row goes first; otherwise the natural feed
    // for that channel: base id without a signal, else canonical main feed.
    // Then keep the playlist/region order already present in the group.
    const hint = MAIN_FEED_HINTS[key];
    const preferred = (
      group.find((item) => item.featuredRank !== null)
      || group.find((item) => String(item.tvgId ?? '').trim().toLowerCase() === key)
      || (hint && group.find((item) => (
        String(item.tvgId ?? '').trim().toUpperCase().endsWith(`@${hint.toUpperCase()}`)
      )))
      || group[0]
    );
    const sources = [
      preferred,
      ...group.filter((item) => item !== preferred),
    ].filter((source, index, all) => {
      // Run the same logical source (same URL and same label) only once. Raw
      // entries remain available in sorted, but are not duplicate probes.
      const signature = `${source.url}\u0000${source.tvgId}`;
      return all.findIndex((item) => `${item.url}\u0000${item.tvgId}` === signature) === index;
    });
    const card = {
      ...preferred,
      featuredRank: preferred.featuredRank,
      sourceCount: sources.length,
      sourceIds: sources.map((source) => source.id),
      sourceNames: [...new Set(sources.map((source) => source.name).filter(Boolean))],
      sources,
      fallbacks: [],
      // Unique addresses only for opening a channel. The full raw rows stay
      // in `sources` so their individual labels/categories are searchable.
      sourceUrls: [...new Set(sources.map((source) => source.url).filter(Boolean))],
      tvgIds: [...new Set(group.map((source) => source.tvgId).filter(Boolean))],
      regions: [...new Set(group.map((source) => source.region).filter(Boolean))],
      regionLabels: [...new Set(group.map((source) => source.regionLabel).filter(Boolean))],
      sourceGroups: [...new Set(group.flatMap((source) => source.groups ?? []))],
      sourceFlags: [...new Set(group.flatMap((source) => source.flags ?? []))],
      sourceQualities: [...new Set(group.map((source) => source.quality).filter(Boolean))],
      sourceProtocols: [...new Set(group.map((source) => source.protocol).filter(Boolean))],
    };
    card.fallbacks = fallbacksFrom(card, sources);

    // Raw source lookups for featured checks and deep links; the directory's
    // channelById maps only the one visible card per channel.
    for (const source of sources) {
      channelBySourceId.set(source.id, card);
      cardBySourceId.set(source.id, card);
    }
    mergedChannels.push(card);
  }

  // Fallbacks by source id on raw rows are intentionally not used for catalog
  // cards; the merged card owns the failover order and the active-source map.
  for (const channel of sorted) {
    channel.fallbacks = channel.fallbacks ?? [];
  }

  const decoratedMerged = mergedChannels.map((card) => ({
    ...card,
    searchText: normalizeSearch([
      buildSearchText(card),
      ...card.sources.map((source) => buildSearchText(source)),
      ...card.sources.map((source) => source.tvgId),
      ...card.regionLabels,
      ...(card.sourceGroups ?? []).map((group) => categoryLabel(group)),
      ...(card.sourceFlags ?? []).map((flag) => flagLabel(flag)),
      '频道 ' + String(card.sources.length) + ' 条线路',
    ].filter(Boolean).join(' ')),
  }));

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
  const regionCounts = new Map();
  for (const card of decoratedMerged) {
    for (const code of card.regions) regionCounts.set(code, (regionCounts.get(code) ?? 0) + 1);
  }
  for (const facet of regionFacets) facet.count = regionCounts.get(facet.code) ?? 0;

  const groupCounts = new Map();
  for (const card of decoratedMerged) {
    for (const group of card.sourceGroups ?? []) {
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
    // Directory-facing one-card-per-channel view, in the order of the chosen
    // source for each card. `sources` retains every raw entry for playback,
    // featured matching and stable source-ID lookups.
    channels: decoratedMerged,
    channelById: new Map(decoratedMerged.map((channel) => [channel.id, channel])),
    cardBySourceId,
    channelBySourceId,
    sources: sorted,
    sourceById: new Map(sorted.map((source) => [source.id, source])),
    missingFeatured,
    facets: {
      total: decoratedMerged.length,
      sources: sorted.length,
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
    // Merged cards carry a region set and every source category. Raw channel
    // objects keep their own single region/category.
    const regions = channel.regions ?? [channel.region].filter(Boolean);
    const categories = channel.sourceGroups ?? channel.groups ?? [];
    if (region && !regions.includes(region)) return false;
    if (group && !categories.includes(group)) return false;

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
