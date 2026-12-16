/**
 * SIGNAL DESK · 世界信号台
 * Static-site controller: loads data/site.json + the regional M3U playlists,
 * renders the channel guide and wires it to the PlayerController.
 */
import {
  buildCatalog,
  decodeQueryState,
  encodeQueryState,
  filterChannels,
  getVisibleChannels,
  MAX_QUERY_LENGTH,
  PAGE_SIZE,
} from './catalog.js';
import {
  categoryChoiceLabel,
  categoryLabel,
  displayProtocol,
  flagLabel,
  FLAG_HINTS,
  hasNonDefaultProtocol,
} from './labels.js';
import { parsePlaylist } from './m3u.js';
import { PlayerController } from './player.js';
import {
  AvailabilityCache,
  inspectSource,
  runWithin,
  summarizeAvailability,
} from './availability.js';

const DEFAULT_BRAND = Object.freeze({
  name: 'SIGNAL DESK',
  label: '世界信号台',
  tagline: '把世界，调到眼前。',
});

const SEARCH_DEBOUNCE_MS = 150;
const CHECK_CONCURRENCY = 4;
const CHECK_TIMEOUT_MS = 6000;

const CHECK_STATUS_META = Object.freeze({
  ok: { label: '可访问', short: '可访问', className: 'ok' },
  broken: { label: '已失效', short: '已失效', className: 'broken' },
  blocked: { label: '浏览器限制', short: '被限制', className: 'blocked' },
  invalid: { label: '无法播放', short: '无法播放', className: 'invalid' },
  unknown: { label: '未确认', short: '未确认', className: 'unknown' },
  cancelled: { label: '已取消', short: '已取消', className: 'unknown' },
  error: { label: '检测出错', short: '出错', className: 'unknown' },
  running: { label: '检测中…', short: '检测中', className: 'running' },
  queued: { label: '排队中', short: '排队', className: 'unknown' },
});

const CHECK_REASON_TEXT = Object.freeze({
  'requires-headers': '需要自定义请求头',
  'mixed-content': 'HTTPS 页面拦截 HTTP 源',
  'unsupported-protocol': '浏览器不支持该协议',
  'invalid-source': '源地址无效',
  http: '源返回 HTTP 错误',
  'html-response': '返回的是网页而非媒体',
  'bad-manifest': '清单内容无法解析',
  'empty-body': '源返回空内容',
  timeout: '请求超时',
  'cors-or-network': '跨域或网络不可达',
  'unreadable-body': '响应内容无法读取',
  'not-hls': '未识别为 HLS 清单',
  'not-media': '未识别为媒体流',
  opaque: '无法读取响应',
});

const STATE_META = Object.freeze({
  idle: { label: 'STANDBY · 待选', dot: 'idle' },
  ready: { label: 'READY · 已选台', dot: 'ready' },
  connecting: { label: 'TUNING · 正在连接', dot: 'connecting' },
  playing: { label: 'ON AIR · 已连接', dot: 'playing' },
  buffering: { label: 'BUFFERING · 缓冲中', dot: 'buffering' },
  error: { label: 'OFF AIR · 无法播放', dot: 'error' },
});

const ICONS = Object.freeze({
  play: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5.1v13.8L19 12z" fill="currentColor"></path></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="9" y="9" width="10" height="10" rx="2"></rect><path d="M5 15V7a2 2 0 0 1 2-2h8"></path></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"></path></svg>',
  retry: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 11a8 8 0 1 0-2.4 6.2"></path><path d="M20 4v7h-7"></path></svg>',
  chevron: '<svg class="feed__chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m9 6 6 6-6 6"></path></svg>',
});

const DOM_IDS = [
  'brand-name', 'brand-label', 'clock-local', 'clock-utc',
  'hero-title', 'hero-regions', 'hero-count',
  'player-screen', 'video', 'player-overlay', 'buffer-chip',
  'status-dot', 'readout-state', 'now-title', 'now-meta', 'now-detail', 'now-actions',
  'featured-list', 'featured-count', 'featured-missing',
  'catalog-count', 'catalog-regions',
  'notices', 'filters', 'region-chips', 'group-select',
  'search-input', 'search-clear', 'reset-filters', 'result-summary',
  'check-visible', 'check-panel', 'check-progress', 'check-tiles', 'check-summary',
  'check-cancel', 'check-clear',
  'guide-grid', 'load-more-wrap', 'load-more',
  'boot-error', 'boot-error-title', 'boot-error-message', 'boot-error-steps',
  'boot-error-technical', 'boot-error-retry',
  'file-warning', 'desk', 'guide',
  'footer-brand-name', 'footer-brand-label', 'footer-year', 'sr-status',
];

const dom = {};
const state = {
  config: null,
  catalog: null,
  loadIssues: [],
  filters: { region: '', group: '', q: '' },
  selectedId: '',
  limit: PAGE_SIZE,
  view: null,
  player: null,
  playerDetail: null,
  availCache: null,
  check: {
    running: false,
    controller: null,
    cards: new Map(),
    results: new Map(),
    runIds: new Set(),
    done: 0,
    total: 0,
    cancelled: false,
    startedAt: 0,
  },
};

let searchTimer = null;
let pendingSearch = null;
let copyFeedbackTimer = null;
let announceTimer = null;

const numberFormatter = new Intl.NumberFormat('zh-CN');

/* -------------------------------------------------------------------------- */
/* Small DOM helpers                                                           */
/* -------------------------------------------------------------------------- */

function cacheDom() {
  for (const id of DOM_IDS) {
    const key = id.replace(/-([a-z])/g, (_match, letter) => letter.toUpperCase());
    dom[key] = document.getElementById(id);
  }
  dom.brandLink = document.querySelector('.brand');
}

function makeEl(tag, className = '', text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function createIcon(name) {
  const template = document.createElement('template');
  template.innerHTML = ICONS[name] || '';
  return template.content.firstElementChild;
}

function formatNumber(value) {
  return numberFormatter.format(Number(value) || 0);
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function eventTargetClosest(event, selector) {
  const target = event.target;
  return target instanceof Element ? target.closest(selector) : null;
}

function createTag(text, className = 'tag', title = '') {
  const tag = makeEl('span', className, text);
  if (title) tag.title = title;
  return tag;
}

function createDot() {
  const dot = makeEl('span', 'channel-card__dot');
  dot.setAttribute('aria-hidden', 'true');
  return dot;
}

/* -------------------------------------------------------------------------- */
/* Boot                                                                        */
/* -------------------------------------------------------------------------- */

async function boot() {
  if (window.location.protocol === 'file:') {
    dom.desk.hidden = true;
    dom.guide.hidden = true;
    dom.bootError.hidden = true;
    dom.fileWarning.hidden = false;
    return;
  }

  startClock();
  dom.footerYear.textContent = String(new Date().getFullYear());
  renderSkeletons();

  try {
    const config = await fetchSiteConfig();
    const loaded = await loadPlaylistFiles(config);
    const catalog = buildCatalog(loaded.channels, config);
    setupApp(config, catalog, loaded.loadIssues);
  } catch (error) {
    console.error('[SIGNAL DESK] Startup failed:', error);
    showBootError(error);
  }
}

async function fetchSiteConfig() {
  const url = new URL('data/site.json', document.baseURI);
  let response;

  try {
    response = await fetch(url, { cache: 'no-cache' });
  } catch (error) {
    throw new Error(`无法请求 data/site.json（${error?.message || '网络错误'}）`);
  }

  if (!response.ok) throw new Error(`data/site.json 返回 HTTP ${response.status}`);

  let raw;
  try {
    raw = await response.json();
  } catch {
    throw new Error('data/site.json 不是有效的 JSON');
  }

  return normalizeConfig(raw);
}

function normalizeConfig(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('data/site.json 的内容不是一个对象');
  }
  if (!Array.isArray(raw.regions) || raw.regions.length === 0) {
    throw new Error('data/site.json 缺少 regions 列表');
  }

  const seenCodes = new Set();
  const regions = raw.regions.map((item, index) => {
    if (!item || typeof item !== 'object') throw new Error(`regions[${index}] 格式错误`);
    if (typeof item.code !== 'string' || !item.code.trim()) throw new Error(`regions[${index}] 缺少 code`);
    if (typeof item.file !== 'string' || !item.file.trim()) throw new Error(`regions[${index}] 缺少 file`);

    const code = item.code.trim().toLowerCase();
    if (seenCodes.has(code)) throw new Error(`regions 中存在重复的 code：${code}`);
    seenCodes.add(code);

    return {
      code,
      label: String(item.label ?? code.toUpperCase()).trim() || code.toUpperCase(),
      en: String(item.en ?? '').trim(),
      file: item.file.trim(),
    };
  });

  const featured = Array.isArray(raw.featured)
    ? raw.featured.map((value) => String(value ?? '').trim()).filter(Boolean)
    : [];

  const brandRaw = raw.brand && typeof raw.brand === 'object' ? raw.brand : {};
  const brand = {
    name: String(brandRaw.name ?? '').trim() || DEFAULT_BRAND.name,
    label: String(brandRaw.label ?? '').trim() || DEFAULT_BRAND.label,
    tagline: String(brandRaw.tagline ?? '').trim() || DEFAULT_BRAND.tagline,
  };

  return { brand, regions, featured };
}

async function loadPlaylistFiles(config) {
  const requests = config.regions.map(async (region) => {
    const url = new URL(region.file, document.baseURI);
    let response;

    try {
      response = await fetch(url, { cache: 'no-cache' });
    } catch (error) {
      throw new Error(`网络请求失败（${error?.message || '网络错误'}）`);
    }

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const text = await response.text();
    const parsed = parsePlaylist(text, { region: region.code });
    if (parsed.channels.length === 0) throw new Error('文件中没有可解析的频道');

    return parsed;
  });

  const settled = await Promise.allSettled(requests);
  const channels = [];
  const loadIssues = [];
  const warnings = [];

  settled.forEach((result, index) => {
    const region = config.regions[index];

    if (result.status === 'fulfilled') {
      channels.push(...result.value.channels);
      for (const warning of result.value.warnings) {
        warnings.push(`${region.code.toUpperCase()} ${region.label}：${warning}`);
      }
    } else {
      loadIssues.push({
        code: region.code,
        label: region.label,
        message: result.reason?.message || '加载失败',
      });
    }
  });

  if (warnings.length > 0) {
    console.warn(`[SIGNAL DESK] M3U parsing warnings:\n${warnings.join('\n')}`);
  }

  return { channels, loadIssues, warnings };
}

function showBootError(error) {
  dom.desk.hidden = true;
  dom.guide.hidden = true;
  dom.fileWarning.hidden = true;
  dom.bootError.hidden = false;

  dom.bootErrorTitle.textContent = '无法载入频道数据';
  dom.bootErrorMessage.textContent = '站点配置或频道列表没有成功读取。请确认正在通过静态 HTTP 服务访问，并检查文件是否完整。';

  const steps = [
    '确认地址栏中的页面不是通过 file:// 直接打开的。',
    '检查 data/site.json 是否存在、可访问，并且是有效的 JSON。',
    '检查 data/site.json 中列出的 regions 文件与 selected_playlist_by_region 目录。',
    '点击下方按钮重新加载。',
  ];
  const list = document.createElement('ul');
  for (const step of steps) list.append(makeEl('li', '', step));
  const intro = makeEl('p', '', '可以按下面的顺序排查：');
  dom.bootErrorSteps.replaceChildren(intro, list);

  const detail = error?.message || String(error) || '未知错误';
  dom.bootErrorTechnical.hidden = false;
  dom.bootErrorTechnical.textContent = `技术信息：${detail}`;
  dom.bootErrorRetry.hidden = false;
}

/* -------------------------------------------------------------------------- */
/* Loading skeletons                                                           */
/* -------------------------------------------------------------------------- */

function renderSkeletons() {
  const feedSkeletons = [];
  const widths = ['70', '60', '70', '50', '65', '55', '70', '45', '60', '50'];

  for (let index = 0; index < 10; index += 1) {
    const li = document.createElement('li');
    const row = makeEl('div', 'feed feed--skeleton');
    row.setAttribute('aria-hidden', 'true');
    const body = makeEl('span', 'feed__body');
    body.append(
      makeEl('span', `skeleton skeleton--line skeleton--w-${widths[index]}`),
      makeEl('span', 'skeleton skeleton--line skeleton--w-40'),
    );
    row.append(makeEl('span', 'skeleton skeleton--thumb'), body);
    li.append(row);
    feedSkeletons.push(li);
  }

  const cardSkeletons = Array.from({ length: 8 }, () => {
    const card = makeEl('div', 'channel-card channel-card--skeleton');
    card.setAttribute('aria-hidden', 'true');
    const body = makeEl('span', 'channel-card__body');
    body.append(
      makeEl('span', 'skeleton skeleton--line skeleton--w-80'),
      makeEl('span', 'skeleton skeleton--line skeleton--w-45'),
    );
    card.append(makeEl('div', 'skeleton skeleton--plaque'), body);
    return card;
  });

  dom.featuredList.replaceChildren(...feedSkeletons);
  dom.featuredList.setAttribute('aria-busy', 'true');
  dom.featuredCount.textContent = '--';
  dom.guideGrid.replaceChildren(...cardSkeletons);
  dom.guideGrid.setAttribute('aria-busy', 'true');
}

/* -------------------------------------------------------------------------- */
/* App setup                                                                   */
/* -------------------------------------------------------------------------- */

function setupApp(config, catalog, loadIssues) {
  state.config = config;
  state.catalog = catalog;
  state.loadIssues = loadIssues;

  applyBrand();
  updateCounts();

  state.player = new PlayerController(dom.video, { pageProtocol: window.location.protocol });
  state.player.addEventListener('statechange', onPlayerStateEvent);

  const initial = decodeQueryState(window.location.search, {
    regionCodes: config.regions.map((region) => region.code),
    groupKeys: catalog.facets.groups.map((group) => group.key),
    channelIds: [...catalog.channelById.keys()],
  });

  state.filters = { region: initial.region, group: initial.group, q: initial.q };
  state.selectedId = initial.ch;
  state.limit = PAGE_SIZE;

  dom.searchInput.maxLength = MAX_QUERY_LENGTH;
  dom.searchInput.value = initial.q;
  dom.searchInput.disabled = false;
  dom.groupSelect.disabled = false;
  dom.searchClear.disabled = false;

  buildRegionChips();
  buildGroupSelect();
  renderNotices();
  renderRail();
  updateFilterControls();
  dom.filters.hidden = false;
  renderGrid();

  bindUiEvents();

  const preset = initial.ch ? catalog.channelById.get(initial.ch) : null;
  if (preset) {
    state.player.select(preset, { autoplay: false });
  } else {
    handlePlayerState({ state: 'idle', channel: null, error: null, reason: '' }, { announce: false });
  }

  syncUrl();
}

function applyBrand() {
  const brand = state.config?.brand || DEFAULT_BRAND;

  dom.brandName.textContent = brand.name;
  dom.brandLabel.textContent = brand.label;
  dom.heroTitle.textContent = brand.tagline;
  dom.footerBrandName.textContent = brand.name;
  dom.footerBrandLabel.textContent = brand.label;
  dom.brandLink?.setAttribute('aria-label', `${brand.name} ${brand.label} 首页`);
  updateDocumentTitle(null);
}

function updateCounts() {
  const total = state.catalog.facets.total;
  const regions = state.catalog.facets.regions.length;

  dom.heroRegions.textContent = formatNumber(regions);
  dom.heroCount.textContent = formatNumber(total);
  dom.catalogCount.textContent = formatNumber(total);
  dom.catalogRegions.textContent = formatNumber(regions);
}

/* -------------------------------------------------------------------------- */
/* Chrome: clock, document title, URL                                          */
/* -------------------------------------------------------------------------- */

function startClock() {
  const tick = () => {
    const now = new Date();
    dom.clockLocal.textContent = `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
    dom.clockUtc.textContent = `${pad2(now.getUTCHours())}:${pad2(now.getUTCMinutes())}:${pad2(now.getUTCSeconds())}`;
  };

  tick();
  window.setInterval(tick, 1000);
}

function baseDocumentTitle() {
  const brand = state.config?.brand || DEFAULT_BRAND;
  return `${brand.name} · ${brand.label} — 浏览器直连的国际电视直播`;
}

function updateDocumentTitle(channel) {
  const brand = state.config?.brand || DEFAULT_BRAND;
  document.title = channel
    ? `${channel.name} · ${brand.name} ${brand.label}`
    : baseDocumentTitle();
}

function syncUrl() {
  const query = encodeQueryState({
    region: state.filters.region,
    group: state.filters.group,
    q: state.filters.q,
    ch: state.selectedId,
  });
  const url = new URL(window.location.href);
  url.search = query ? `?${query}` : '';

  try {
    window.history.replaceState(null, '', url.href);
  } catch {
    /* URL restoration is a convenience; never break playback/filtering for it */
  }
}

/* -------------------------------------------------------------------------- */
/* Logo / monogram helpers                                                     */
/* -------------------------------------------------------------------------- */

function monogram(name) {
  const cleaned = String(name || '').replace(/[()[\]{}]/g, ' ').trim();
  if (!cleaned) return 'TV';

  const words = cleaned.split(/\s+/).filter(Boolean);
  const latinWords = words.filter((word) => /[A-Za-z0-9]/.test(word) && !/^(the|of|and|a|an)$/i.test(word));

  if (latinWords.length >= 2) {
    return latinWords
      .map((word) => word.replace(/[^A-Za-z0-9]/g, ''))
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0])
      .join('')
      .toUpperCase();
  }

  if (latinWords.length === 1) {
    const letters = latinWords[0].replace(/[^A-Za-z0-9]/g, '');
    return (letters.slice(0, 2) || 'TV').toUpperCase();
  }

  const cjk = cleaned.match(/[\u3400-\u9fff]/);
  return cjk ? cjk[0] : 'TV';
}

function createLogo(channel, { eager = false } = {}) {
  const logo = makeEl('span', 'logo');
  logo.setAttribute('aria-hidden', 'true');
  logo.append(makeEl('span', 'logo__fallback', monogram(channel.name)));

  if (channel.logo) {
    const img = document.createElement('img');
    img.className = 'logo__img';
    img.alt = '';
    img.loading = eager ? 'eager' : 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('load', () => {
      img.classList.add('is-loaded');
      logo.classList.add('has-image');
    }, { once: true });
    img.addEventListener('error', () => img.remove(), { once: true });
    img.src = channel.logo;
    logo.append(img);
  }

  return logo;
}

/* -------------------------------------------------------------------------- */
/* Featured rundown                                                            */
/* -------------------------------------------------------------------------- */

function renderRail() {
  const featured = state.catalog.channels
    .filter((channel) => channel.featuredRank !== null)
    .sort((a, b) => a.featuredRank - b.featuredRank);

  if (featured.length > 0) {
    dom.featuredList.replaceChildren(...featured.map(createFeedItem));
  } else {
    const li = makeEl(
      'li',
      'rundown__empty',
      state.catalog.missingFeatured.length > 0
        ? '配置的精选频道没有出现在当前列表中。'
        : '尚未配置精选频道。',
    );
    dom.featuredList.replaceChildren(li);
  }

  dom.featuredList.setAttribute('aria-busy', 'false');
  dom.featuredCount.textContent = String(featured.length).padStart(2, '0');

  const missing = state.catalog.missingFeatured.length;
  dom.featuredMissing.hidden = missing === 0;
  if (missing > 0) {
    dom.featuredMissing.textContent = `${formatNumber(missing)} 个精选频道未在当前列表中找到，请检查 data/site.json 或对应 M3U。`;
  }
}

function isOnAirNow() {
  const playerState = state.player?.state;
  return playerState === 'playing' || playerState === 'buffering';
}

function createFeedItem(channel, index) {
  const li = document.createElement('li');
  const active = channel.id === state.selectedId;
  const onAirNow = active && isOnAirNow();
  const button = makeEl('button', 'feed');
  button.type = 'button';
  button.dataset.channelId = channel.id;
  if (active) button.setAttribute('aria-current', 'true');

  const number = makeEl('span', 'feed__index', pad2(index + 1));
  number.setAttribute('aria-hidden', 'true');

  const thumb = makeEl('span', 'feed__thumb');
  thumb.setAttribute('aria-hidden', 'true');
  thumb.append(createLogo(channel, { eager: true }));

  const body = makeEl('span', 'feed__body');
  const name = makeEl('span', 'feed__name', channel.name);
  name.title = channel.name;

  const metaParts = [channel.region.toUpperCase()];
  if (channel.quality) metaParts.push(channel.quality);
  const meta = makeEl('span', 'feed__meta', metaParts.join(' · '));
  body.append(name, meta);

  const signal = makeEl('span', 'feed__signal');
  signal.setAttribute('aria-hidden', 'true');
  const onAir = makeEl('span', 'feed__onair', 'ON AIR');
  onAir.hidden = !onAirNow;
  signal.append(onAir, createIcon('chevron'));

  button.append(number, thumb, body, signal);
  li.append(button);
  return li;
}

/* -------------------------------------------------------------------------- */
/* Channel cards and grid                                                      */
/* -------------------------------------------------------------------------- */

function createChannelCard(channel) {
  const active = channel.id === state.selectedId;
  const onAirNow = active && isOnAirNow();
  const button = makeEl('button', 'channel-card');
  button.type = 'button';
  button.dataset.channelId = channel.id;
  if (active) button.setAttribute('aria-current', 'true');

  const screen = makeEl('span', 'channel-card__screen');
  screen.setAttribute('aria-hidden', 'true');
  screen.append(makeEl('span', 'plate__region', channel.region.toUpperCase()));

  const onAir = makeEl('span', 'plate__onair', 'ON AIR');
  onAir.hidden = !onAirNow;

  // Availability badge: hidden until the visible-channel check starts or a
  // cached result exists. It sits on the plate's top-right corner and yields
  // to ON AIR while the channel is actually playing.
  const availBadge = makeEl('span', 'plate__avail');
  availBadge.hidden = true;
  availBadge.setAttribute('aria-hidden', 'true');

  const plateLogo = makeEl('span', 'plate__logo');
  plateLogo.append(createLogo(channel));
  screen.append(onAir, availBadge, plateLogo);

  const body = makeEl('span', 'channel-card__body');
  const name = makeEl('span', 'channel-card__name', channel.name);
  name.title = channel.name;

  // Small mobile badge, placed beside the title.
  const availLine = makeEl('span', 'plate__avail plate__avail--inline');
  availLine.hidden = true;
  availLine.setAttribute('aria-hidden', 'true');

  const meta = makeEl('span', 'channel-card__meta');
  const metaParts = [makeEl('span', 'channel-card__meta-item', categoryLabel(channel.primaryGroup))];

  if (channel.quality) {
    metaParts.push(createDot(), makeEl('span', 'channel-card__meta-item', channel.quality));
  }

  for (const flag of channel.flags ?? []) {
    metaParts.push(createTag(flagLabel(flag), 'tag tag--warn tag--small', FLAG_HINTS[flag] || ''));
  }

  if (hasNonDefaultProtocol(channel)) {
    metaParts.push(createTag(displayProtocol(channel), 'tag tag--protocol tag--small'));
  }

  // Text nodes between flex items keep screen-reader labels separated while
  // remaining invisible in layout.
  for (const part of metaParts) meta.append(part, ' ');

  body.append(name, availLine, meta);
  button.append(screen, body);
  button._availBadge = availBadge;
  button._availLine = availLine;
  return button;
}

function createEmptyState({ kicker, title, text, action, actionLabel }) {
  const box = makeEl('div', 'empty');
  box.append(
    makeEl('p', 'kicker', kicker),
    makeEl('p', 'empty__title', title),
    makeEl('p', 'empty__text', text),
  );

  const button = makeEl('button', 'btn btn--ghost', actionLabel);
  button.type = 'button';
  button.dataset.gridAction = action;
  box.append(button);
  return box;
}

function renderGrid() {
  const channels = state.catalog.channels;
  const matches = filterChannels(channels, state.filters);
  const { visible, remaining } = getVisibleChannels(matches, state.limit);
  // Compare against the previously rendered set before replacing state.view.
  const previousVisibleIds = state.view?.visibleIds ?? [];
  const visibleIds = visible.map((channel) => channel.id);
  const sameSet = previousVisibleIds.length === visibleIds.length
    && previousVisibleIds.every((id, index) => id === visibleIds[index]);

  if (!sameSet) {
    stopVisibleCheck();
    // Keep only cached results for the new visible set. Nothing is fetched
    // here: the panel should only show what was actually checked (button),
    // and stale results from the previous set must never linger.
    const cache = getAvailabilityCache();
    const restored = new Map();
    for (const id of visibleIds) {
      const cached = cache.get(id);
      if (cached) restored.set(id, { ...cached, id, cached: true });
    }
    state.check.results = restored;
    state.check.total = restored.size;
    state.check.done = restored.size;
    state.check.cancelled = false;
    state.check.runIds = new Set();
    state.check.startedAt += 1;
  }

  state.view = { total: matches.length, visibleCount: visible.length, remaining, visibleIds };

  dom.guideGrid.setAttribute('aria-busy', 'false');

  if (channels.length === 0) {
    dom.guideGrid.replaceChildren(createEmptyState({
      kicker: 'NO FEEDS',
      title: '暂无频道。',
      text: '没有加载到任何频道。请检查播放列表，或点击重新加载。',
      action: 'reload',
      actionLabel: '重新加载',
    }));
  } else if (visible.length === 0) {
    dom.guideGrid.replaceChildren(createEmptyState({
      kicker: 'NO MATCH',
      title: '没有匹配的频道。',
      text: '换个关键词，或清除一部分筛选条件再试。',
      action: 'reset-filters',
      actionLabel: '清除全部筛选',
    }));
  } else {
    // Reuse the card element for an unchanged channel so its logo is kept
    // (and not re-requested) when the visible set changes.
    const previousCards = new Map(
      [...dom.guideGrid.querySelectorAll('.channel-card[data-channel-id]')]
        .map((card) => [card.dataset.channelId, card]),
    );
    dom.guideGrid.replaceChildren(...visible.map((channel) => previousCards.get(channel.id) || createChannelCard(channel)));
  }

  // Remember which channels are currently on screen. The optional batch
  // check only ever inspects this set.
  state.check.cards = new Map(
    [...dom.guideGrid.querySelectorAll('.channel-card[data-channel-id]')]
      .map((card) => [card.dataset.channelId, card]),
  );

  updateResultSummary(matches.length, visible.length, remaining);
  updateLoadMore();
  updateAvailabilityUI();
}

function updateResultSummary(total, visibleCount, remaining, checkSummary) {
  dom.resultSummary.replaceChildren();

  if (!state.catalog || state.catalog.channels.length === 0) {
    dom.resultSummary.textContent = '暂无频道';
    return;
  }

  if (total === 0) {
    dom.resultSummary.textContent = '没有匹配的频道';
    return;
  }

  const strong = document.createElement('strong');
  if (remaining > 0) {
    strong.textContent = `${formatNumber(visibleCount)} / ${formatNumber(total)}`;
    dom.resultSummary.append('显示 ', strong, ' 个频道');
  } else {
    strong.textContent = formatNumber(total);
    dom.resultSummary.append('共 ', strong, ' 个频道');
  }

  const check = checkSummary || getCheckSummaryText();
  if (check) dom.resultSummary.append(' ', makeEl('span', 'guide__summary-check', check));
}

function updateLoadMore() {
  const view = state.view;
  const noChannels = !state.catalog || state.catalog.channels.length === 0;

  if (!view || noChannels || view.total === 0 || view.remaining === 0) {
    dom.loadMoreWrap.hidden = true;
    dom.loadMore.disabled = true;
  } else {
    dom.loadMoreWrap.hidden = false;
    dom.loadMore.disabled = false;
    dom.loadMore.textContent = `显示更多 · 还有 ${formatNumber(view.remaining)} 个`;
  }

  if (dom.checkVisible) {
    const visibleCount = view?.visibleCount ?? 0;
    dom.checkVisible.hidden = noChannels || visibleCount === 0;
    dom.checkVisible.disabled = state.check.running;
  }
}

/* -------------------------------------------------------------------------- */
/* Optional availability check for the channels currently shown                */
/* -------------------------------------------------------------------------- */

function getStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * One cache per batch run. Using a fresh instance each time guarantees that
 * results shown on screen always come from localStorage (and never from a
 * stale in-memory map), so clearing or expiring storage takes effect at once.
 */
function getAvailabilityCache() {
  return new AvailabilityCache({
    ttlMs: 5 * 60 * 1000,
    storage: getStorage(),
  });
}

/** Channel IDs currently visible in the guide grid. */
function getVisibleCheckIds() {
  return state.view?.visibleIds ?? [];
}

/** Results for the currently visible channels only. */
function getVisibleResults() {
  const results = state.check.results;
  const visible = getVisibleCheckIds();
  const visibleSet = new Set(visible);
  const list = [...results.values()].filter((entry) => visibleSet.has(entry.id));
  if (list.length === 0) return { list, summary: null };

  const summary = summarizeAvailability(list.map((entry) => ({ status: entry.status, code: entry.code })));
  return { list, summary };
}

function getCheckSummaryText() {
  const { list, summary } = getVisibleResults();
  if (!summary || list.length === 0) return '';

  const parts = [`可访问 ${summary.ok}`];
  if (summary.broken > 0) parts.push(`失效 ${summary.broken}`);
  if (summary.blocked > 0) parts.push(`受限 ${summary.blocked}`);
  if (summary.invalid > 0) parts.push(`无法播放 ${summary.invalid}`);
  if (summary.unknown > 0) parts.push(`未确认 ${summary.unknown}`);
  if (summary.cancelled > 0) parts.push(`已取消 ${summary.cancelled}`);
  if (summary.error > 0) parts.push(`出错 ${summary.error}`);
  return `· 检测 ${summary.total} 个：${parts.join(' / ')}`;
}

function setCheckEntry(entry) {
  state.check.results.set(entry.id, entry);
}

/** Text for a card badge, sharing the wording rules of the result panel. */
function describeAvailability(entry, channel) {
  const status = entry?.status || 'queued';
  const meta = CHECK_STATUS_META[status] || CHECK_STATUS_META.unknown;
  const code = entry?.code || '';
  const reason = CHECK_REASON_TEXT[code] || '';
  let statusText = meta.label;

  if (status === 'broken' && entry.httpStatus) statusText = `HTTP ${entry.httpStatus}`;
  else if (reason && status !== 'ok') statusText = reason;
  if (entry?.cached && status === 'ok') statusText = `${meta.label}（缓存）`;

  const fullReason = reason && status !== 'ok' && statusText !== reason
    ? `${reason}（${statusText}）`
    : statusText;

  return {
    status,
    className: meta.className,
    badge: meta.short,
    detail: fullReason,
    full: channel ? `${channel.name}：${fullReason}` : fullReason,
  };
}

/** Paint (or hide) the corner/inline badge on a card. */
function paintCardAvailability(card, entry, channel) {
  const badge = card._availBadge;
  const inline = card._availLine;
  if (!badge) return;

  if (!entry) {
    badge.hidden = true;
    badge.removeAttribute('data-status');
    badge.title = '';
    if (inline) {
      inline.hidden = true;
      inline.removeAttribute('data-status');
      inline.title = '';
    }
    return;
  }

  const info = describeAvailability(entry, channel);
  const onAirNow = card.getAttribute('aria-current') === 'true'
    && (state.player?.state === 'playing' || state.player?.state === 'buffering');

  for (const node of [badge, inline]) {
    if (!node) continue;
    node.hidden = false;
    node.className = `plate__avail is-${info.className}${node === inline ? ' plate__avail--inline' : ''}`;
    node.dataset.status = info.status;
    node.textContent = info.badge;
    node.title = info.full;
  }

  // While a channel is actually on air its corner shows ON AIR instead.
  badge.hidden = onAirNow;
  if (inline) inline.hidden = !onAirNow ? false : true;
}

/**
 * Sync badges for every rendered card. Called on UI updates, selection
 * changes and on each progress frame while a check is running.
 */
function syncCardAvailability() {
  for (const card of dom.guideGrid.querySelectorAll('.channel-card[data-channel-id]')) {
    const id = card.dataset.channelId;
    const entry = state.check.results.get(id) || null;
    paintCardAvailability(card, entry, getChannelById(id));
    card.classList.toggle('has-avail', Boolean(entry));
  }
}

function updateAvailabilityUI() {
  const hasVisible = getVisibleCheckIds().length > 0;
  const hasResults = state.check.results.size > 0;
  const showPanel = hasVisible && (hasResults || state.check.running);

  // Clear stale tiles when there is nothing to show for the current view.
  if (!showPanel) dom.checkTiles.replaceChildren();
  // Also update the guide-bar summary line (it is derived from results).

  // The panel is visible whenever a check is running, even before any
  // result exists; otherwise it appears only when there are results to show.
  dom.checkPanel.hidden = !showPanel;

  // Only touch the result summary while the panel is up: a hidden panel's
  // summary must not leak into the guide bar.
  if (showPanel) updateCheckPanel();
  if (!state.check.running) {
    updateResultSummary(state.view?.total ?? 0, state.view?.visibleCount ?? 0, state.view?.remaining ?? 0);
  }
  syncCardAvailability();
}

function updateCheckPanel() {
  const visible = getVisibleCheckIds();
  const tiles = dom.checkTiles;
  const summary = summarizeAvailability(visible.map((id) => state.check.results.get(id) || { status: 'unknown' }));

  dom.checkProgress.textContent = state.check.running
    ? `正在检测当前可见频道：已完成 ${formatNumber(state.check.done)} / ${formatNumber(state.check.total)}，最多同时 ${CHECK_CONCURRENCY} 个请求。`
    : state.check.cancelled
      ? `检测已停止：完成 ${formatNumber(state.check.done)} / ${formatNumber(state.check.total)}。`
      : `检测完成：当前可见 ${formatNumber(visible.length)} 个频道。`;

  const parts = [`可访问 ${summary.ok}`];
  for (const [key, label] of [['broken', '已失效'], ['blocked', '浏览器限制'], ['invalid', '无法播放'], ['unknown', '未确认'], ['cancelled', '已取消'], ['error', '出错']]) {
    if (summary[key] > 0) parts.push(`${label} ${summary[key]}`);
  }
  dom.checkSummary.textContent = parts.join(' · ');

  dom.checkCancel.hidden = !state.check.running;
  dom.checkCancel.disabled = !state.check.running;

  const visibleSet = new Set(visible);
  const existing = new Map([...tiles.children].map((tile) => [tile.dataset.tileId, tile]));

  for (const [id, tile] of existing) {
    if (!visibleSet.has(id)) tile.remove();
  }

  for (const id of visible) {
    const channel = getChannelById(id);
    if (!channel) continue;

    let tile = existing.get(id);
    if (!tile) {
      tile = makeEl('div', 'check-tile');
      tile.dataset.tileId = id;
      tile.append(makeEl('span', 'check-tile__dot'), makeEl('span', 'check-tile__name'), makeEl('span', 'check-tile__status'));
      tiles.append(tile);
    }

    const entry = state.check.results.get(id) || { status: 'unknown' };
    const meta = CHECK_STATUS_META[entry.status] || CHECK_STATUS_META.unknown;
    const reason = entry.code && CHECK_REASON_TEXT[entry.code] ? CHECK_REASON_TEXT[entry.code] : '';
    let statusText = meta.label;

    if (entry.status === 'broken' && entry.httpStatus) statusText = `HTTP ${entry.httpStatus}`;
    else if (reason && entry.status !== 'ok') statusText = reason;
    if (entry.cached && entry.status === 'ok') statusText = `${meta.label}（缓存）`;

    tile.className = `check-tile is-${meta.className}`;
    tile.querySelector('.check-tile__name').textContent = channel.name;
    tile.querySelector('.check-tile__status').textContent = statusText;
    tile.querySelector('.check-tile__dot').setAttribute('aria-hidden', 'true');
    const reasonText = reason && entry.status !== 'ok' && statusText !== reason ? `${reason}（${statusText}）` : statusText;
    tile.title = `${channel.name} · ${reasonText}`;
    tile.setAttribute('aria-label', `${channel.name}：${reasonText}`);

    // Keep the tile order identical to the grid order.
    tiles.append(tile);
  }

  const order = new Map(visible.map((id, index) => [id, index]));
  const children = [...tiles.children].sort((a, b) => (order.get(a.dataset.tileId) ?? 0) - (order.get(b.dataset.tileId) ?? 0));
  for (const child of children) tiles.append(child);
}

async function runVisibleCheck({ force = false } = {}) {
  if (state.check.running || !state.catalog) return;

  // The check always covers the channels shown at the moment it starts.
  const ids = [...getVisibleCheckIds()];
  if (ids.length === 0) return;

  const cache = getAvailabilityCache();
  state.check.results.clear();
  state.check.running = true;
  state.check.cancelled = false;
  state.check.done = 0;
  state.check.total = ids.length;
  state.check.runIds = new Set(ids);
  state.check.controller = new AbortController();
  state.check.startedAt = state.check.startedAt + 1;

  if (dom.checkVisible) dom.checkVisible.disabled = true;
  updateAvailabilityUI();

  const fresh = [];
  const startedAt = state.check.startedAt;

  for (const id of ids) {
    const cached = force ? cache.get(id, { force: true }) : cache.get(id);
    if (cached) {
      const result = cached.result || cached;
      state.check.results.set(id, { ...result, id, cached: true });
      state.check.done += 1;
    } else {
      state.check.results.set(id, { id, status: 'queued' });
      fresh.push(id);
    }
  }

  if (fresh.length === 0) {
    state.check.running = false;
    state.check.controller = null;
    updateAvailabilityUI();
    if (dom.checkVisible) dom.checkVisible.disabled = false;
    return;
  }

  const signal = state.check.controller.signal;
  const runIds = state.check.runIds;

  await runWithin(fresh, async (id) => {
    if (signal.aborted) {
      // Items that never started stay "已取消" on screen (not queued).
      if (runIds.has(id)) state.check.results.set(id, { id, status: 'cancelled' });
      return { status: 'cancelled' };
    }

    const channel = getChannelById(id);
    if (!channel) return { status: 'invalid', code: 'missing' };

    if (runIds.has(id)) {
      state.check.results.set(id, { id, status: 'running' });
      updateCheckTilesThrottled();
    }

    // Abort the source request as soon as the user stops the batch.
    const result = await inspectSource(channel, {
      pageProtocol: window.location.protocol,
      timeoutMs: CHECK_TIMEOUT_MS,
      signal,
    });

    if (result && result.status !== 'unknown' && result.status !== 'cancelled') {
      // Cache even if the filter changed mid-flight, so the result is not lost
      // for that channel when it becomes visible again. Timeouts and other
      // inconclusive answers are not cached and can be re-checked next time.
      cache.set(id, { ...result });
    }

    if (runIds.has(id)) {
      state.check.results.set(id, { ...result, id, cached: false });
    }

    return result;
  }, {
    concurrency: CHECK_CONCURRENCY,
    signal,
    onProgress: () => {
      if (state.check.runIds !== runIds) return;
      state.check.done += 1;
      updateCheckTilesThrottled();
    },
  });

  // A filter change may have replaced this run with a newer one or cleared it.
  if (state.check.startedAt !== startedAt) return;

  if (state.check.controller?.signal === signal) state.check.controller = null;
  state.check.running = false;
  state.check.cancelled = signal.aborted;

  // Anything still queued after a cancel is shown as "已取消" (never as a
  // finished result, never cached); it can be checked again later.
  if (signal.aborted) {
    for (const id of ids) {
      const entry = state.check.results.get(id);
      if (!entry || entry.status === 'queued' || entry.status === 'running') {
        state.check.results.set(id, { id, status: 'cancelled' });
      }
    }
  }

  updateAvailabilityUI();
  if (dom.checkVisible) dom.checkVisible.disabled = false;

  const summary = summarizeAvailability(ids.map((id) => state.check.results.get(id) || { status: 'unknown' }));
  announce(`检测完成：可访问 ${summary.ok} 个频道。`);
}

let checkTileFrame = null;
function updateCheckTilesThrottled() {
  if (checkTileFrame !== null) return;
  checkTileFrame = window.requestAnimationFrame(() => {
    checkTileFrame = null;
    updateCheckPanel();
    syncCardAvailability();
  });
}

function cancelVisibleCheck() {
  if (!state.check.running) return;
  state.check.controller?.abort();
  state.check.cancelled = true;
}

/**
 * Stop a running batch and detach the old run state immediately, so callers
 * that change the visible set afterwards start from a clean slate.
 */
function stopVisibleCheck() {
  if (!state.check.running) return;
  const controller = state.check.controller;
  state.check.controller = null;
  state.check.running = false;
  state.check.cancelled = true;
  state.check.runIds = new Set();
  state.check.startedAt = state.check.startedAt + 1;
  controller?.abort();
}

function closeCheckPanel() {
  stopVisibleCheck();
  state.check.results.clear();
  state.check.total = 0;
  state.check.done = 0;
  state.check.cancelled = false;
  dom.checkTiles.replaceChildren();
  dom.checkPanel.hidden = true;
  if (dom.checkVisible) dom.checkVisible.disabled = false;
  updateResultSummary(state.view?.total ?? 0, state.view?.visibleCount ?? 0, state.view?.remaining ?? 0);
  syncCardAvailability();
}

function syncSelectedMarkers() {
  const selected = state.selectedId;
  const onAirNow = isOnAirNow();

  for (const node of document.querySelectorAll('[data-channel-id]')) {
    const active = node.dataset.channelId === selected;

    if (active) node.setAttribute('aria-current', 'true');
    else node.removeAttribute('aria-current');

    for (const marker of node.querySelectorAll('.plate__onair, .feed__onair')) {
      marker.hidden = !(active && onAirNow);
    }
  }

  // Playing cards show ON AIR instead of their availability badge.
  syncCardAvailability();
}

/* -------------------------------------------------------------------------- */
/* Filters and search                                                          */
/* -------------------------------------------------------------------------- */

function buildRegionChips() {
  const chips = [];

  const makeChip = (code, label, count) => {
    const button = makeEl('button', 'chip');
    button.type = 'button';
    button.dataset.region = code;
    button.setAttribute('aria-pressed', 'false');
    button.append(makeEl('span', '', label), ' ', makeEl('span', 'chip__count', formatNumber(count)));
    return button;
  };

  chips.push(makeChip('', '全部', state.catalog.facets.total));

  for (const region of state.config.regions) {
    const facet = state.catalog.facets.regions.find((item) => item.code === region.code);
    chips.push(makeChip(region.code, region.label, facet?.count ?? 0));
  }

  dom.regionChips.replaceChildren(...chips);
}

function buildGroupSelect() {
  const options = [new Option('全部类型', '')];

  for (const group of state.catalog.facets.groups) {
    options.push(new Option(`${categoryChoiceLabel(group.key)} · ${formatNumber(group.count)}`, group.key));
  }

  dom.groupSelect.replaceChildren(...options);
}

function updateFilterControls() {
  for (const chip of dom.regionChips.querySelectorAll('button[data-region]')) {
    chip.setAttribute('aria-pressed', String((chip.dataset.region || '') === state.filters.region));
  }

  dom.groupSelect.value = state.filters.group;

  const inputValue = dom.searchInput.value;
  dom.searchClear.hidden = inputValue.length === 0;

  const hasActiveFilter = Boolean(state.filters.region || state.filters.group || inputValue.length > 0);
  dom.resetFilters.hidden = !hasActiveFilter;
}

function afterFilterChange() {
  // Stop any running batch; renderGrid detects the new visible set, drops old
  // results and re-enables the check button.
  stopVisibleCheck();

  updateFilterControls();
  renderGrid();
  updateAvailabilityUI();
  syncUrl();
}

function flushPendingSearch() {
  if (pendingSearch === null) return;

  if (searchTimer !== null) {
    window.clearTimeout(searchTimer);
    searchTimer = null;
  }

  const nextQuery = pendingSearch.trim();
  pendingSearch = null;

  if (nextQuery === state.filters.q) return;

  state.filters.q = nextQuery;
  state.limit = PAGE_SIZE;
  afterFilterChange();
}

function handleSearchInput() {
  updateFilterControls();
  pendingSearch = dom.searchInput.value;

  if (searchTimer !== null) window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(flushPendingSearch, SEARCH_DEBOUNCE_MS);
}

function handleSearchKeydown(event) {
  if (event.key === 'Enter') {
    event.preventDefault();
    flushPendingSearch();
    return;
  }

  if (event.key === 'Escape' && dom.searchInput.value.length > 0) {
    event.preventDefault();
    clearSearch({ focus: true });
  }
}

function clearSearch({ focus = false } = {}) {
  if (searchTimer !== null) {
    window.clearTimeout(searchTimer);
    searchTimer = null;
  }
  pendingSearch = null;
  dom.searchInput.value = '';

  if (state.filters.q !== '') {
    state.filters.q = '';
    state.limit = PAGE_SIZE;
    afterFilterChange();
  } else {
    updateFilterControls();
  }

  if (focus) dom.searchInput.focus();
}

function resetFilters({ focusSearch = false } = {}) {
  if (searchTimer !== null) {
    window.clearTimeout(searchTimer);
    searchTimer = null;
  }
  pendingSearch = null;
  dom.searchInput.value = '';
  state.filters = { region: '', group: '', q: '' };
  state.limit = PAGE_SIZE;
  afterFilterChange();
  if (focusSearch) dom.searchInput.focus();
}

function handleRegionClick(event) {
  const button = eventTargetClosest(event, 'button[data-region]');
  if (!button) return;

  flushPendingSearch();
  const nextRegion = button.dataset.region || '';
  if (nextRegion === state.filters.region) return;

  state.filters.region = nextRegion;
  state.limit = PAGE_SIZE;
  afterFilterChange();
}

function handleGroupChange() {
  // Read the new value before flushing: flushing a pending search refreshes
  // the controls and would otherwise reset the select to the previous value.
  const nextGroup = dom.groupSelect.value;
  flushPendingSearch();

  if (nextGroup === state.filters.group) return;

  state.filters.group = nextGroup;
  state.limit = PAGE_SIZE;
  afterFilterChange();
}

function handleResetFilters() {
  resetFilters({ focusSearch: true });
}

function handleSearchClear() {
  clearSearch({ focus: true });
}

function handleGlobalKeydown(event) {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;

  const target = event.target;
  if (target instanceof Element) {
    if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
  }

  event.preventDefault();
  dom.searchInput.focus();
}

function handleLoadMore() {
  const previousVisible = state.view?.visibleCount ?? 0;
  state.limit += PAGE_SIZE;
  renderGrid();

  // When the last batch exhausts the list, the button is hidden. Move focus
  // onto the first newly revealed channel instead of dropping it on <body>.
  if (state.view && state.view.remaining === 0) {
    const cards = dom.guideGrid.querySelectorAll('.channel-card');
    const target = cards[previousVisible] || cards[cards.length - 1];
    if (target) target.focus();
  }
}

/* -------------------------------------------------------------------------- */
/* Channel selection                                                           */
/* -------------------------------------------------------------------------- */

function handleFeaturedClick(event) {
  const button = eventTargetClosest(event, '[data-channel-id]');
  if (!button) return;
  chooseChannel(button.dataset.channelId);
}

function handleGridClick(event) {
  const actionButton = eventTargetClosest(event, '[data-grid-action]');
  if (actionButton) {
    if (actionButton.dataset.gridAction === 'reset-filters') resetFilters({ focusSearch: true });
    else if (actionButton.dataset.gridAction === 'reload') window.location.reload();
    return;
  }

  const button = eventTargetClosest(event, '[data-channel-id]');
  if (!button) return;
  chooseChannel(button.dataset.channelId);
}

function getChannelById(id) {
  return state.catalog?.channelById.get(id) || null;
}

function chooseChannel(channelId) {
  const channel = getChannelById(channelId);
  if (!channel || !state.player) return;

  const previousId = state.selectedId;
  const playerState = state.player.state;
  state.selectedId = channel.id;

  if (previousId === channel.id) {
    if (playerState === 'error') state.player.retry();
    else if (playerState === 'ready') state.player.resume();
    else if (playerState === 'idle') state.player.select(channel, { autoplay: true });
  } else {
    state.player.select(channel, { autoplay: true });
  }

  syncSelectedMarkers();
  updateDocumentTitle(channel);
  syncUrl();
  revealPlayerIfNeeded();
}

function revealPlayerIfNeeded() {
  const rect = dom.playerScreen.getBoundingClientRect();
  const viewport = window.innerHeight || document.documentElement.clientHeight;
  const visibleHeight = Math.min(rect.bottom, viewport) - Math.max(rect.top, 0);
  const isMostlyVisible = rect.height > 0 && visibleHeight / rect.height >= 0.55;

  if (isMostlyVisible) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  dom.playerScreen.scrollIntoView({
    behavior: reduceMotion ? 'auto' : 'smooth',
    block: 'center',
  });
  dom.playerScreen.focus({ preventScroll: true });
}

/* -------------------------------------------------------------------------- */
/* Player UI                                                                   */
/* -------------------------------------------------------------------------- */

function onPlayerStateEvent(event) {
  handlePlayerState(event.detail);
}

function handlePlayerState(detail, { announce: shouldAnnounce = true } = {}) {
  const stateName = detail.state;
  const channel = detail.channel || null;
  const error = detail.error || null;

  const previousFocus = document.activeElement;
  const previousActionEl = previousFocus instanceof Element
    ? previousFocus.closest('[data-action]')
    : null;
  const focusInActions = Boolean(previousActionEl && dom.nowActions.contains(previousActionEl));
  const focusOnScreen = previousFocus === dom.video || previousFocus === dom.playerScreen;
  const previousAction = previousActionEl?.dataset.action || '';

  state.playerDetail = detail;
  state.selectedId = channel ? channel.id : '';

  dom.playerOverlay.dataset.state = stateName;
  dom.statusDot.dataset.status = STATE_META[stateName]?.dot || 'idle';
  dom.readoutState.textContent = STATE_META[stateName]?.label || STATE_META.idle.label;

  renderReadoutChannel(channel);
  renderOverlay(detail);
  renderReadoutDetail(error);
  renderActions(detail);

  const overlayVisible = stateName !== 'playing' && stateName !== 'buffering';
  dom.playerOverlay.hidden = !overlayVisible;
  dom.bufferChip.hidden = stateName !== 'buffering';

  syncSelectedMarkers();
  updateDocumentTitle(channel);

  if (focusInActions) {
    const sameAction = previousAction ? findActionButton(previousAction) : null;

    if (sameAction) {
      sameAction.focus({ preventScroll: true });
    } else {
      let preferred = null;
      if (stateName === 'error') preferred = findActionButton('retry');
      else if (stateName === 'ready') preferred = findActionButton('resume');
      else if (stateName === 'connecting') preferred = findActionButton('cancel');

      (preferred || dom.playerScreen).focus({ preventScroll: true });
    }
  } else if (focusOnScreen && stateName === 'error') {
    const retry = findActionButton('retry');
    (retry || dom.playerScreen).focus({ preventScroll: true });
  }

  if (shouldAnnounce) announceForState(detail);
}

function findActionButton(action) {
  for (const button of dom.nowActions.querySelectorAll('button[data-action]')) {
    if (button.dataset.action === action) return button;
  }
  return null;
}

function renderReadoutChannel(channel) {
  dom.nowMeta.replaceChildren();

  if (!channel) {
    dom.nowTitle.textContent = '尚未选台';
    dom.nowMeta.append(makeEl('p', 'readout__hint', '从精选清单或频道目录挑一个频道。'));
    return;
  }

  dom.nowTitle.textContent = channel.name;

  const tags = [
    createTag(`${channel.region.toUpperCase()} · ${channel.regionLabel}`, 'tag tag--region'),
    createTag(categoryLabel(channel.primaryGroup), 'tag'),
  ];

  if (channel.quality) {
    tags.push(createTag(channel.quality, 'tag'));
  }

  for (const flag of channel.flags ?? []) {
    tags.push(createTag(flagLabel(flag), 'tag tag--warn', FLAG_HINTS[flag] || ''));
  }

  if (channel.requiresHeaders) {
    tags.push(createTag(
      '需请求头',
      'tag tag--warn',
      '该源要求自定义 Referer / User-Agent，浏览器无法提供。',
    ));
  }

  tags.push(createTag(displayProtocol(channel), 'tag tag--protocol'));

  for (const tag of tags) dom.nowMeta.append(tag, ' ');
}

function renderReadoutDetail(error) {
  dom.nowDetail.replaceChildren();

  if (!error) return;

  dom.nowDetail.append(makeEl('p', 'readout__error', error.message || '播放失败。'));
  if (error.hint) dom.nowDetail.append(makeEl('p', 'readout__hintline', error.hint));
}

function getOverlayCopy(detail) {
  const { state: stateName, channel, error, reason } = detail;

  if (stateName === 'connecting' && channel) {
    return {
      eyebrow: 'TUNING · 正在连接',
      title: channel.name,
      text: '正在接入直播信号，请稍候。',
      foot: 'MONITOR A · TUNING',
    };
  }

  if (stateName === 'ready' && channel) {
    let text = '点击下方「播放」，开始接入直播信号。';
    if (reason === 'autoplay') text = '浏览器暂缓了自动播放，点击下方「播放」继续。';
    else if (reason === 'cancelled') text = '已取消连接，点击下方「播放」重新接入。';

    return {
      eyebrow: 'READY · 已选台',
      title: channel.name,
      text,
      foot: 'MONITOR A · READY',
    };
  }

  if (stateName === 'error') {
    const fatalCodes = new Set([
      'unsupported-protocol', 'mixed-content', 'engine-unavailable', 'drm', 'invalid-source',
    ]);

    return {
      eyebrow: error?.label || 'SIGNAL LOST',
      title: fatalCodes.has(error?.code) ? '这一路暂时播不了。' : '信号暂时中断。',
      text: '详细原因与下一步操作见下方。',
      foot: 'MONITOR A · LOST',
    };
  }

  return {
    eyebrow: 'STANDBY · 待选',
    title: '选一路信号，开始收看。',
    text: '从精选清单或频道目录挑一个频道。连接成功之前，这块屏幕会保持占位。',
    foot: 'MONITOR A · NO FEED',
  };
}

function renderOverlay(detail) {
  const { channel } = detail;
  const copy = getOverlayCopy(detail);

  const top = makeEl('div', 'overlay__top');
  top.append(
    makeEl('p', 'overlay__eyebrow', copy.eyebrow),
    makeEl('span', 'overlay__feed-code', channel ? `${channel.region.toUpperCase()} FEED` : 'CH —'),
  );

  const body = makeEl('div', 'overlay__body');
  body.append(
    makeEl('p', 'overlay__title', copy.title),
    makeEl('p', 'overlay__text', copy.text),
  );

  const foot = makeEl('div', 'overlay__foot');
  foot.setAttribute('aria-hidden', 'true');

  const bars = makeEl('span', 'signal-bars');
  for (let index = 0; index < 5; index += 1) bars.append(document.createElement('i'));
  foot.append(bars, makeEl('span', 'overlay__foot-note', copy.foot));

  dom.playerOverlay.replaceChildren(top, body, foot);
}

function getActionModels(detail) {
  switch (detail.state) {
    case 'ready':
      return [
        { action: 'resume', label: '播放', icon: 'play', variant: 'primary' },
        { action: 'copy', label: '复制源地址', icon: 'copy', variant: 'ghost' },
      ];

    case 'connecting':
      return [
        { action: 'cancel', label: '取消连接', icon: 'close', variant: 'ghost' },
      ];

    case 'error':
      return [
        ...(detail.error?.canRetry === false
          ? []
          : [{ action: 'retry', label: '重试连接', icon: 'retry', variant: 'primary' }]),
        { action: 'copy', label: '复制源地址', icon: 'copy', variant: 'ghost' },
      ];

    case 'playing':
    case 'buffering':
      return [
        { action: 'copy', label: '复制源地址', icon: 'copy', variant: 'ghost' },
      ];

    default:
      return [];
  }
}

function renderActions(detail) {
  const buttons = getActionModels(detail).map((model) => {
    const button = makeEl('button', `btn btn--${model.variant}`);
    button.type = 'button';
    button.dataset.action = model.action;

    const icon = createIcon(model.icon);
    const label = makeEl('span', 'btn__label', model.label);
    if (icon) button.append(icon);
    button.append(label);
    return button;
  });

  dom.nowActions.replaceChildren(...buttons);
}

async function handlePlayerAction(event) {
  const button = eventTargetClosest(event, 'button[data-action]');
  if (!button || !dom.nowActions.contains(button) || !state.player) return;

  const action = button.dataset.action;

  if (action === 'resume') {
    state.player.resume();
  } else if (action === 'retry') {
    state.player.retry();
  } else if (action === 'cancel') {
    state.player.cancel();
  } else if (action === 'copy') {
    await copySelectedSource(button);
  }
}

async function copySelectedSource(button) {
  const channel = getChannelById(state.selectedId);
  if (!channel) return;

  const copied = await copyTextToClipboard(channel.url);
  if (!copied) return;

  announce('已复制直播源地址。');

  if (!button.isConnected) return;

  if (copyFeedbackTimer !== null) {
    window.clearTimeout(copyFeedbackTimer);
    copyFeedbackTimer = null;
  }

  const label = button.querySelector('.btn__label');
  if (label) label.textContent = '已复制';
  button.classList.add('is-copied');

  copyFeedbackTimer = window.setTimeout(() => {
    copyFeedbackTimer = null;
    if (!button.isConnected) return;
    const currentLabel = button.querySelector('.btn__label');
    if (currentLabel) currentLabel.textContent = '复制源地址';
    button.classList.remove('is-copied');
  }, 1600);
}

async function copyTextToClipboard(value) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      /* fall through to the legacy path */
    }
  }

  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '0';
  textarea.style.left = '-9999px';
  document.body.append(textarea);
  textarea.focus();
  textarea.select();

  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  textarea.remove();

  if (copied) return true;

  window.prompt('复制直播源地址：', value);
  return false;
}

/* -------------------------------------------------------------------------- */
/* Player state announcements                                                  */
/* -------------------------------------------------------------------------- */

function announceForState(detail) {
  const name = detail.channel?.name || '频道';

  switch (detail.state) {
    case 'ready': {
      let text = `已选择 ${name}，点击“播放”开始连接。`;
      if (detail.reason === 'autoplay') text = `浏览器暂缓了自动播放，请点击“播放”继续收看 ${name}。`;
      else if (detail.reason === 'cancelled') text = `已取消连接 ${name}。`;

      announce(text);
      break;
    }

    case 'connecting':
      announce(`正在连接 ${name}。`);
      break;

    case 'playing':
      announce(`已连接 ${name}，正在播放。`);
      break;

    case 'buffering':
      announce(`${name} 正在缓冲。`);
      break;

    case 'error': {
      let text = `无法播放 ${name}：${detail.error?.message || '未知错误'}`;
      if (detail.error?.hint) text += ` ${detail.error.hint}`;
      announce(text);
      break;
    }

    default:
      break;
  }
}

function announce(message) {
  if (announceTimer !== null) {
    window.clearTimeout(announceTimer);
    announceTimer = null;
  }

  dom.srStatus.textContent = '';
  announceTimer = window.setTimeout(() => {
    dom.srStatus.textContent = message;
    announceTimer = null;
  }, 40);
}

/* -------------------------------------------------------------------------- */
/* Notices                                                                     */
/* -------------------------------------------------------------------------- */

function renderNotices() {
  const nodes = [];

  if (state.loadIssues.length > 0) {
    const notice = makeEl('div', 'notice');
    const body = makeEl('div', 'notice__body');
    const paragraph = document.createElement('p');
    paragraph.append(
      makeEl('strong', '', '部分频道列表加载失败。'),
      makeEl('span', 'notice__text', '以下地区未能读取，其他地区仍可正常使用。'),
    );

    const list = makeEl('ul', 'notice__list');
    for (const issue of state.loadIssues) {
      list.append(makeEl('li', '', `${issue.label} ${issue.code.toUpperCase()}：${issue.message}`));
    }

    const reload = makeEl('button', 'btn btn--ghost btn--small', '重新加载');
    reload.type = 'button';
    reload.dataset.noticeAction = 'reload';

    body.append(paragraph, list, reload);
    notice.append(body);
    nodes.push(notice);
  }

  if (window.location.protocol === 'https:') {
    const httpCount = state.catalog.channels.filter((channel) => /^http:\/\//i.test(channel.url)).length;

    if (httpCount > 0) {
      const notice = makeEl('div', 'notice');
      const body = makeEl('div', 'notice__body');
      const paragraph = document.createElement('p');
      paragraph.append(
        makeEl('strong', '', '当前通过 HTTPS 访问。'),
        makeEl('span', 'notice__text', `浏览器会拦截 ${formatNumber(httpCount)} 个 HTTP 直播源；若希望尝试这些源，请改用 HTTP 地址访问本站。`),
      );
      body.append(paragraph);
      notice.append(body);
      nodes.push(notice);
    }
  }

  dom.notices.replaceChildren(...nodes);
  dom.notices.hidden = nodes.length === 0;
}

function handleNoticesClick(event) {
  const button = eventTargetClosest(event, 'button[data-notice-action]');
  if (!button) return;
  if (button.dataset.noticeAction === 'reload') window.location.reload();
}

/* -------------------------------------------------------------------------- */
/* Event wiring                                                                */
/* -------------------------------------------------------------------------- */

function bindUiEvents() {
  dom.featuredList.addEventListener('click', handleFeaturedClick);
  dom.guideGrid.addEventListener('click', handleGridClick);
  dom.regionChips.addEventListener('click', handleRegionClick);
  dom.groupSelect.addEventListener('change', handleGroupChange);
  dom.searchInput.addEventListener('input', handleSearchInput);
  dom.searchInput.addEventListener('keydown', handleSearchKeydown);
  dom.searchClear.addEventListener('click', handleSearchClear);
  dom.resetFilters.addEventListener('click', handleResetFilters);
  dom.loadMore.addEventListener('click', handleLoadMore);
  dom.nowActions.addEventListener('click', handlePlayerAction);
  dom.notices.addEventListener('click', handleNoticesClick);
  dom.checkVisible.addEventListener('click', () => runVisibleCheck());
  dom.checkCancel.addEventListener('click', cancelVisibleCheck);
  dom.checkClear.addEventListener('click', closeCheckPanel);
  document.addEventListener('keydown', handleGlobalKeydown);
}

/* -------------------------------------------------------------------------- */
/* Init                                                                        */
/* -------------------------------------------------------------------------- */

cacheDom();
dom.bootErrorRetry?.addEventListener('click', () => window.location.reload());
boot();
