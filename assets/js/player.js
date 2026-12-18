/**
 * Playback controller for SIGNAL DESK.
 *
 * Responsibilities:
 * - turn a channel object into a working video element using native playback,
 *   hls.js, dash.js or mpegts.js (all loaded lazily from local vendor files),
 * - keep a small state machine: idle → ready → connecting → playing ⇄ buffering
 *   and error, with one engine alive at a time,
 * - classify failures into user-readable errors that the UI can render.
 *
 * The controller owns the <video> element but not the surrounding overlay;
 * app.js listens for "statechange" events and draws the placeholder UI.
 */
import { getPreflightError } from './m3u.js';
import { AvailabilityCache, inspectSource, runWithin } from './availability.js';

export const CONNECT_TIMEOUT_MS = 15000;
const STALL_POLL_MS = 1000;
export const STALL_TIMEOUT_MS = 20000;

export const FAILOVER_CONCURRENCY = 3;
// Includes probes that pass but subsequently fail in the actual player.
export const FAILOVER_MAX_ATTEMPTS = 15;

/** "Unavailable" error codes that justify trying another source of the same channel. */
const FALLBACK_ERROR_CODES = new Set([
  'timeout',
  'network',
  'http',
  'source-invalid',
  'source-unavailable',
  'media',
  'play-failed',
  'stall',
  'ended',
  'drm',
  'engine-init',
]);

/** Failures that mean "this URL is dead" — safe to try another source of the same channel. */
export function isFallbackEligibleError(error) {
  return Boolean(error && FALLBACK_ERROR_CODES.has(error.code));
}

/**
 * Lightweight availability probe used while choosing a backup source. A
 * backup source is only "usable" when the browser can read it and it looks
 * like a manifest/media; CSP-like or CORS blocks are not usable for playback.
 */
export async function inspectForFailover(source, pageProtocol, signal) {
  try {
    return await inspectSource(source, {
      pageProtocol,
      timeoutMs: 6000, deep: true, playback: true, signal,
    });
  } catch {
    return { status: 'unknown', code: 'probe-error' };
  }
}

/** Test seam: lets tests replace the backup probe without a real network. */
export const failoverTestHooks = {
  inspect: inspectForFailover,
};

const VENDOR_URLS = {
  hls: new URL('../../vendor/hls.min.js', import.meta.url).href,
  dash: new URL('../../vendor/dash.all.min.js', import.meta.url).href,
  mpegts: new URL('../../vendor/mpegts.min.js', import.meta.url).href,
};

const vendorPromises = new Map();

function loadVendor(name) {
  if (!vendorPromises.has(name)) {
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = VENDOR_URLS[name];
      script.async = true;
      script.dataset.vendor = name;
      script.addEventListener('load', () => resolve(), { once: true });
      script.addEventListener('error', () => {
        script.remove();
        reject(new Error(`vendor script failed to load: ${name}`));
      }, { once: true });
      document.head.appendChild(script);
    }).catch((error) => {
      vendorPromises.delete(name);
      throw error;
    });

    vendorPromises.set(name, promise);
  }

  return vendorPromises.get(name);
}

class EngineFailure extends Error {
  constructor(info) {
    super(info.message);
    this.name = 'EngineFailure';
    this.info = info;
  }
}

function sourceHints(channel, pageProtocol) {
  const hints = [];

  if (channel?.requiresHeaders) {
    hints.push('该源要求自定义 Referer / User-Agent，纯静态网页无法设置这两个请求头。');
  }
  if ((channel?.flags ?? []).includes('geo')) {
    hints.push('源列表已将该频道标注为“地区限制”，可能需要对应地区的网络。');
  }
  if (String(pageProtocol).toLowerCase() === 'https:' && /^https:/i.test(String(channel?.url ?? ''))) {
    hints.push('页面为 HTTPS 时，播放清单里的 HTTP 分片同样会被浏览器拦截。');
  }

  return hints.join(' ');
}

function makeTimeoutError(channel, pageProtocol) {
  return {
    code: 'timeout',
    label: 'NO CARRIER',
    message: '连接超时：直播源没有及时返回可播放的画面。',
    hint: sourceHints(channel, pageProtocol),
    canRetry: true,
  };
}

function makeNetworkError(channel, pageProtocol) {
  return {
    code: 'network',
    label: 'SIGNAL LOST',
    message: '无法读取直播源：可能被跨域策略（CORS）拒绝、网络不可达，或直播源已失效。',
    hint: sourceHints(channel, pageProtocol),
    canRetry: true,
  };
}

function makeHttpError(status, channel, pageProtocol) {
  return {
    code: 'http',
    label: 'SIGNAL LOST',
    message: `直播源返回 HTTP ${status}。`,
    hint: sourceHints(channel, pageProtocol) || '线路可能已失效，或该地址限制了访问。',
    canRetry: true,
  };
}

function makeSourceError(channel, pageProtocol) {
  return {
    code: 'source-invalid',
    label: 'INVALID FEED',
    message: '直播源返回的内容无法解析，或格式不受支持。',
    hint: [sourceHints(channel, pageProtocol), '源可能已失效，或返回的内容不是所声明的格式。'].filter(Boolean).join(' '),
    canRetry: true,
  };
}

function makeMediaError() {
  return {
    code: 'media',
    label: 'PLAYBACK ERROR',
    message: '播放失败：视频解码出错，或浏览器不支持该源的编码格式。',
    hint: '',
    canRetry: true,
  };
}

function makeSourceUnavailableError(channel, pageProtocol) {
  return {
    code: 'source-unavailable',
    label: 'SIGNAL LOST',
    message: '直播源无法播放：格式不受支持、线路失效或访问被拒绝。',
    hint: sourceHints(channel, pageProtocol),
    canRetry: true,
  };
}

function makePlayFailedError(channel, pageProtocol) {
  return {
    code: 'play-failed',
    label: 'PLAYBACK ERROR',
    message: '浏览器未能开始播放此直播源。',
    hint: sourceHints(channel, pageProtocol),
    canRetry: true,
  };
}

function makeStallError(channel, pageProtocol) {
  return {
    code: 'stall',
    label: 'SIGNAL LOST',
    message: `信号中断：已连续 ${Math.round(STALL_TIMEOUT_MS / 1000)} 秒没有播放进展。`,
    hint: [sourceHints(channel, pageProtocol), '可以重试，或换一路频道。'].filter(Boolean).join(' '),
    canRetry: true,
  };
}

function makeEndedError() {
  return {
    code: 'ended',
    label: 'FEED ENDED',
    message: '直播源已结束播放。',
    hint: '如果这是直播频道，可以重试连接。',
    canRetry: true,
  };
}

function makeDrmError() {
  return {
    code: 'drm',
    label: 'PROTECTED',
    message: '直播源受 DRM 保护，浏览器无法直接播放。',
    hint: '需要更换不受 DRM 保护的源。',
    canRetry: false,
  };
}

function makeEngineUnavailableError() {
  return {
    code: 'engine-unavailable',
    label: 'UNSUPPORTED',
    message: '当前浏览器不支持这种直播格式。',
    hint: '需要 MediaSource Extensions 或原生 HLS 支持。',
    canRetry: false,
  };
}

function makeVendorError(label) {
  return {
    code: 'vendor-load',
    label: 'PLAYER ERROR',
    message: `播放组件加载失败（${label}）。`,
    hint: '请确认 vendor 目录完整后重试。',
    canRetry: true,
  };
}

function makeEngineInitError(channel, pageProtocol) {
  return {
    code: 'engine-init',
    label: 'PLAYER ERROR',
    message: '无法初始化播放器。',
    hint: sourceHints(channel, pageProtocol),
    canRetry: true,
  };
}

function getHlsStatus(data) {
  const code = Number(data?.response?.code ?? data?.networkDetails?.status ?? 0);
  return Number.isFinite(code) && code > 0 ? code : 0;
}

function classifyHlsNetworkFailure(data, channel, pageProtocol) {
  const details = String(data?.details ?? '');
  const status = getHlsStatus(data);

  if (/timeout/i.test(details)) return makeTimeoutError(channel, pageProtocol);
  if (status >= 400) return makeHttpError(status, channel, pageProtocol);
  if (/parsing|empty/i.test(details)) return makeSourceError(channel, pageProtocol);
  return makeNetworkError(channel, pageProtocol);
}

function classifyDashFailure(event, channel, pageProtocol) {
  const payload = event?.error ?? event ?? {};
  const message = String(payload.message ?? payload.data?.message ?? payload.data ?? '');
  const code = String(payload.code ?? '');
  const text = `${code} ${message}`.toLowerCase();
  const statusMatch = message.match(/(?:http|status|code)[^\d]{0,8}([45]\d\d)\b/i) || message.match(/\b([45]\d\d)\b/);

  if (statusMatch) return makeHttpError(Number(statusMatch[1]), channel, pageProtocol);
  if (text.includes('timeout')) return makeTimeoutError(channel, pageProtocol);
  if (/download|manifest|network|xhr|http|request|load|fetch/.test(text)) {
    return makeNetworkError(channel, pageProtocol);
  }
  return makeMediaError();
}

function classifyMpegtsFailure(lib, type, detail, info, channel, pageProtocol) {
  if (type === lib.ErrorTypes.NETWORK_ERROR) {
    const status = Number(info?.code ?? 0);
    if (Number.isFinite(status) && status >= 400) return makeHttpError(status, channel, pageProtocol);
    if (detail === lib.ErrorDetails?.NETWORK_TIMEOUT) return makeTimeoutError(channel, pageProtocol);
    return makeNetworkError(channel, pageProtocol);
  }

  return makeMediaError();
}

export class PlayerController extends EventTarget {
  constructor(videoElement, { preview = false, storage = null, pageProtocol = globalThis.location?.protocol || 'http:' } = {}) {
    super();

    if (!videoElement) throw new Error('PlayerController requires a video element');

    this.history = new AvailabilityCache({
      key: 'signal-desk:played', storage, ttlMs: 24 * 60 * 60 * 1000,
    });
    this.preview = preview;
    this.video = videoElement;
    this.pageProtocol = pageProtocol;
    this.channel = null;
    this.state = 'idle';
    this.engine = null;
    this.attempt = 0;
    this._emittedChannelId = null;
    this._emittedSourceId = '';
    this._connectTimer = null;
    this._stallTimer = null;
    this._lastProgressAt = 0;
    this._failoverRun = null;
    this._sourceLabel = '';
    this._activeSourceId = '';

    this._onPlaying = this._onPlaying.bind(this);
    this._onWaiting = this._onWaiting.bind(this);
    this._onProgress = this._onProgress.bind(this);
    this._onEnded = this._onEnded.bind(this);
    this._onVideoError = this._onVideoError.bind(this);

    this.video.addEventListener('playing', this._onPlaying);
    this.video.addEventListener('waiting', this._onWaiting);
    this.video.addEventListener('timeupdate', this._onProgress);

    this.video.addEventListener('ended', this._onEnded);
    this.video.addEventListener('error', this._onVideoError);
  }

  /**
   * Select a channel. With autoplay=false the channel is only shown in the
   * READY state (used when restoring a deep link); nothing is fetched.
   */
  select(channel, { autoplay = true } = {}) {
    if (!channel) return;

    const sourceId = channel.sourceId || channel.id;
    if (this.channel?.id === channel.id && this._activeSourceId === sourceId) {
      if (!autoplay) return;
      if (this.state === 'error') this.retry();
      else if (this.state === 'ready') this.resume();
      else if (this.state === 'idle') this._beginAttempt(this.channel);
      return;
    }

    this._stopFailover();
    this._activeSourceId = sourceId;
    this.channel = channel;
    this._sourceLabel = channel.sourceLabel || '';

    if (autoplay) {
      this._beginAttempt(channel);
      return;
    }

    // Deep-link restore: only show the channel in READY. Nothing is fetched
    // or connected until the user presses play.
    this.attempt += 1;
    this._teardownEngine();
    this._setState('ready', { reason: 'preselected' });
  }

  dispose() {
    this._stopFailover();
    this.attempt++;
    this._teardownEngine();
    this.video.removeEventListener('playing', this._onPlaying);
    this.video.removeEventListener('waiting', this._onWaiting);
    this.video.removeEventListener('timeupdate', this._onProgress);
    this.video.removeEventListener('ended', this._onEnded);
    this.video.removeEventListener('error', this._onVideoError);
  }

  retry() {
    if (!this.channel) return;
    this._stopFailover();
    this._beginAttempt(this.channel);
  }

  /** Start a preselected channel, or retry playback after an autoplay block. */
  resume() {
    if (!this.channel || this.state !== 'ready') return;

    if (this.engine) {
      const token = this.attempt;
      this._setState('connecting', { reason: 'resume' });
      this._startConnectTimer(token);
      this._attemptPlay(token);
      return;
    }

    // No engine yet (deep link): start the connection attempt now.
    this._beginAttempt(this.channel);
  }

  /** Abort an in-flight connection and return to the READY placeholder. */
  cancel() {
    if (this.state !== 'connecting') return;

    this._stopFailover();
    this.attempt += 1;
    this._teardownEngine();
    // If a backup source was already active, go back to the original channel
    // selection so pressing play retries the primary source.
    if (this.channel?.originalChannel) this.channel = this.channel.originalChannel;
    this._sourceLabel = '';
    this._setState('ready', { reason: 'cancelled' });
  }

  _beginAttempt(channel, { forceProtocol = '', includeProbeFallback = true, sourceLabel = '' } = {}) {
    const token = this.attempt + 1;
    this.attempt = token;
    this._teardownEngine();
    this.channel = channel;
    if (sourceLabel) this._sourceLabel = sourceLabel;
    this._activeSourceId = channel.sourceId || channel.id;
    this._playedSeconds = 0;
    this._lastTime = null;

    const preflight = getPreflightError(channel, this.pageProtocol);
    if (preflight) {
      this.video.controls = false;
      if (channel.fallbacks?.length) this._failAttempt(token, preflight);
      else this._setState('error', { error: preflight });
      return;
    }

    this._setState('connecting', { reason: forceProtocol ? 'fallback' : 'connecting', sourceLabel: this._sourceLabel });
    this._startConnectTimer(token);

    const allowTsFallback = includeProbeFallback && channel.probeTs && forceProtocol !== 'mpegts';

    this._startEngine(channel, token, { forceProtocol, allowTsFallback }).catch((error) => {
      if (token !== this.attempt) return;

      if (error instanceof EngineFailure) {
        this._failAttempt(token, error.info);
        return;
      }

      console.warn('[SIGNAL DESK] Could not initialise the player:', error);
      this._failAttempt(token, makeEngineInitError(channel, this.pageProtocol));
    });
  }

  async _startEngine(channel, token, { forceProtocol = '', allowTsFallback = false } = {}) {
    const protocol = forceProtocol || channel.protocol;

    if (protocol === 'hls') {
      await this._startHls(channel, token, { allowTsFallback });
    } else if (protocol === 'dash') {
      await this._startDash(channel, token);
    } else if (protocol === 'mpegts' || protocol === 'flv') {
      await this._startMpegts(channel, token);
    } else if (protocol === 'native') {
      this._startNative(channel, token);
    } else {
      throw new EngineFailure(makeEngineUnavailableError());
    }
  }

  _hasMse() {
    return typeof window !== 'undefined'
      && (typeof window.MediaSource !== 'undefined' || typeof window.ManagedMediaSource !== 'undefined');
  }

  _canPlayNativeHls() {
    try {
      return Boolean(
        this.video.canPlayType('application/vnd.apple.mpegurl')
        || this.video.canPlayType('application/x-mpegURL'),
      );
    } catch {
      return false;
    }
  }

  async _startHls(channel, token, { allowTsFallback }) {
    let hlsLib = null;
    let vendorFailed = false;

    try {
      await loadVendor('hls');
      hlsLib = globalThis.Hls;
    } catch {
      vendorFailed = true;
    }

    if (token !== this.attempt) return;

    // If a library is present but doesn't expose isSupported(), try it anyway.
    const supported = !hlsLib
      ? false
      : typeof hlsLib.isSupported === 'function'
        ? hlsLib.isSupported()
        : true;
    if (hlsLib && supported) {
      this._setupHls(hlsLib, channel, token, { allowTsFallback });
      return;
    }

    if (this._canPlayNativeHls()) {
      this._startNative(channel, token);
      return;
    }

    if (vendorFailed || !hlsLib) {
      throw new EngineFailure(makeVendorError('HLS'));
    }

    throw new EngineFailure(makeEngineUnavailableError());
  }

  _setupHls(HlsLib, channel, token, { allowTsFallback }) {
    const hls = new HlsLib({
      enableWorker: true,
      lowLatencyMode: false,
      backBufferLength: 30,
      capLevelToPlayerSize: true,
      manifestLoadingMaxRetry: 1,
      levelLoadingMaxRetry: 2,
      fragLoadingMaxRetry: 2,
    });

    this.engine = {
      type: 'hls',
      destroy: () => {
        try {
          hls.destroy();
        } catch {
          /* the engine may already be torn down */
        }
      },
    };

    let manifestParsed = false;
    let mediaRecoveries = 0;

    let sourceLoaded = false;
    const loadSourceOnce = () => {
      if (sourceLoaded) return;
      sourceLoaded = true;
      if (token !== this.attempt) return;
      try {
        hls.loadSource(channel.url);
      } catch {
        this._failAttempt(token, makeSourceError(channel, this.pageProtocol));
      }
    };

    // hls.js emits MEDIA_ATTACHED from attachMedia(); some wrappers already
    // have the media attached, so fall back to loading on manifestParsed or
    // after a short tick. loadSourceOnce guarantees a single request.
    hls.on(HlsLib.Events.MEDIA_ATTACHED, () => { loadSourceOnce(); });
    // Fallback: if the library never fires MEDIA_ATTACHED, load on a later tick.
    const loadTimer = setTimeout(loadSourceOnce, 30);
    this.engine.clearPending = () => clearTimeout(loadTimer);

    hls.on(HlsLib.Events.MANIFEST_PARSED, () => {
      manifestParsed = true;
      if (token !== this.attempt) return;
      this._attemptPlay(token);
    });

    hls.on(HlsLib.Events.ERROR, (_event, data) => {
      if (token !== this.attempt || !data || !data.fatal) return;

      const HlsErrorTypes = HlsLib.ErrorTypes ?? {};
      const HlsErrorDetails = HlsLib.ErrorDetails ?? {};
      const details = String(data.details ?? '');
      const manifestParsingError = HlsErrorDetails.MANIFEST_PARSING_ERROR ?? 'manifestParsingError';

      if (
        allowTsFallback
        && !manifestParsed
        && data.type === HlsErrorTypes.NETWORK_ERROR
        && details === manifestParsingError
      ) {
        this._beginAttempt(channel, { forceProtocol: 'mpegts', includeProbeFallback: false });
        return;
      }

      if (data.type === HlsErrorTypes.MEDIA_ERROR && mediaRecoveries < 1) {
        mediaRecoveries += 1;
        try {
          hls.recoverMediaError();
          return;
        } catch {
          /* fall through to the error state */
        }
      }

      if (data.type === HlsErrorTypes.KEY_SYSTEM_ERROR) {
        this._failAttempt(token, makeDrmError());
        return;
      }

      if (data.type === HlsErrorTypes.NETWORK_ERROR) {
        this._failAttempt(token, classifyHlsNetworkFailure(data, channel, this.pageProtocol));
        return;
      }

      if (/parsing|empty/i.test(details)) {
        this._failAttempt(token, makeSourceError(channel, this.pageProtocol));
        return;
      }

      this._failAttempt(token, makeMediaError());
    });

    hls.attachMedia(this.video);
  }

  async _startDash(channel, token) {
    if (!this._hasMse()) throw new EngineFailure(makeEngineUnavailableError());

    try {
      await loadVendor('dash');
    } catch {
      throw new EngineFailure(makeVendorError('DASH'));
    }

    if (token !== this.attempt) return;

    const dashjs = globalThis.dashjs;
    if (!dashjs) throw new EngineFailure(makeVendorError('DASH'));

    const player = dashjs.MediaPlayer().create();

    // dash.js otherwise contacts a third-party time server for live latency
    // synchronisation. The site stays fully direct so playback is not delayed
    // by an external clock request.
    player.updateSettings({
      streaming: {
        utcSynchronization: { enabled: false },
      },
    });

    this.engine = {
      type: 'dash',
      destroy: () => {
        try {
          player.reset();
        } catch {
          /* already reset */
        }
        try {
          player.destroy?.();
        } catch {
          /* optional in some dash.js versions */
        }
      },
    };

    player.on('error', (event) => {
      if (token !== this.attempt) return;
      this._failAttempt(token, classifyDashFailure(event, channel, this.pageProtocol));
    });

    player.on('playbackNotAllowed', () => {
      if (token !== this.attempt) return;
      this._onPlayBlocked(token);
    });

    player.initialize(this.video, channel.url, true);
  }

  async _startMpegts(channel, token) {
    if (!this._hasMse()) throw new EngineFailure(makeEngineUnavailableError());

    try {
      await loadVendor('mpegts');
    } catch {
      throw new EngineFailure(makeVendorError('MPEG-TS'));
    }

    if (token !== this.attempt) return;

    const lib = globalThis.mpegts;
    if (!lib) throw new EngineFailure(makeVendorError('MPEG-TS'));
    if (typeof lib.isSupported === 'function' && !lib.isSupported()) {
      throw new EngineFailure(makeEngineUnavailableError());
    }

    let player;
    try {
      player = lib.createPlayer({
        type: 'mse',
        isLive: true,
        cors: true,
        url: channel.url,
      }, {
        enableWorker: true,
        lazyLoad: false,
        autoCleanupSourceBuffer: true,
      });
    } catch {
      throw new EngineFailure(makeMediaError());
    }

    this.engine = {
      type: 'mpegts',
      destroy: () => {
        try {
          player.pause();
        } catch {
          /* ignore */
        }
        try {
          player.unload();
        } catch {
          /* ignore */
        }
        try {
          player.detachMediaElement();
        } catch {
          /* ignore */
        }
        try {
          player.destroy();
        } catch {
          /* ignore */
        }
      },
    };

    player.on(lib.Events.ERROR, (type, detail, info) => {
      if (token !== this.attempt) return;
      this._failAttempt(token, classifyMpegtsFailure(lib, type, detail, info, channel, this.pageProtocol));
    });

    player.on(lib.Events.LOADING_COMPLETE, () => {
      if (token !== this.attempt) return;
      this._failAttempt(token, makeEndedError());
    });

    try {
      player.attachMediaElement(this.video);
      player.load();
    } catch {
      throw new EngineFailure(makeMediaError());
    }

    let playPromise;
    try {
      playPromise = player.play();
    } catch (error) {
      this._handlePlayRejection(token, error);
      return;
    }

    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((error) => this._handlePlayRejection(token, error));
    }
  }

  _startNative(channel, token) {
    this.engine = { type: 'native', destroy: () => {} };

    try {
      this.video.src = channel.url;
      this.video.load();
    } catch {
      throw new EngineFailure(makeMediaError());
    }

    this._attemptPlay(token);
  }

  _attemptPlay(token) {
    if (token !== this.attempt || !this.engine) return;

    let promise;
    try {
      promise = this.video.play();
    } catch (error) {
      this._handlePlayRejection(token, error);
      return;
    }

    if (promise && typeof promise.catch === 'function') {
      promise.catch((error) => this._handlePlayRejection(token, error));
    }
  }

  _handlePlayRejection(token, error) {
    if (token !== this.attempt || !this.engine) return;

    if (error?.name === 'NotAllowedError') {
      this._onPlayBlocked(token);
      return;
    }

    if (error?.name === 'AbortError') return;
    this._failAttempt(token, makePlayFailedError(this.channel, this.pageProtocol));
  }

  _onPlayBlocked(token) {
    if (token !== this.attempt || !this.engine || this.state !== 'connecting') return;

    this._clearConnectTimer();
    this._setState('ready', { reason: 'autoplay', gesture: true });
  }

  _startConnectTimer(token) {
    this._clearConnectTimer();

    this._connectTimer = globalThis.setTimeout(() => {
      this._connectTimer = null;
      if (token !== this.attempt || this.state !== 'connecting') return;
      this._failAttempt(token, makeTimeoutError(this.channel, this.pageProtocol));
    }, CONNECT_TIMEOUT_MS);
  }

  _clearConnectTimer() {
    if (this._connectTimer !== null) {
      globalThis.clearTimeout(this._connectTimer);
      this._connectTimer = null;
    }
  }

  _startStallWatch() {
    if (this._stallTimer !== null) return;

    this._lastProgressAt = performance.now();
    this._stallTimer = globalThis.setInterval(() => {
      if (!this.engine) return;

      if (this.video.paused || this.video.ended || document.hidden) {
        this._lastProgressAt = performance.now();
        return;
      }

      if (this.state !== 'playing' && this.state !== 'buffering') return;

      if (performance.now() - this._lastProgressAt > STALL_TIMEOUT_MS) {
        this._failAttempt(this.attempt, makeStallError(this.channel, this.pageProtocol));
      }
    }, STALL_POLL_MS);
  }

  _clearStallWatch() {
    if (this._stallTimer !== null) {
      globalThis.clearInterval(this._stallTimer);
      this._stallTimer = null;
    }
  }

  _onPlaying() {
    if (!this.engine) return;
    if (!['connecting', 'ready', 'buffering', 'playing'].includes(this.state)) return;

    this._clearConnectTimer();
    this._lastProgressAt = performance.now();
    this.video.controls = true;
    this._lastTime = this.video.currentTime;
    this._startStallWatch();

    if (this.state !== 'playing') {
      this._setState('playing');
    }
  }

  _onWaiting() {
    if (!this.engine) return;
    if (this.state === 'playing') {
      this._setState('buffering');
    }
  }

  _onProgress() {
    if (!this.engine || this._lastTime === null || this.video.paused) return;
    const delta = this.video.currentTime - this._lastTime;
    this._lastTime = this.video.currentTime;
    if (!(delta > 0)) return;
    this._lastProgressAt = performance.now();
    if (this._playedSeconds >= 5 || this.video.seeking || delta > 2) return;
    const before = this._playedSeconds;
    this._playedSeconds += delta;
    if (!this.preview && before < 2 && this._playedSeconds >= 2) {
      this.dispatchEvent(new Event('precheck'));
    }
    if (this._playedSeconds >= 5) {
      this.history.set(this.channel.id, this._activeSourceId);
      this._stopFailover();
    }
  }

  _onEnded() {
    if (!this.engine) return;
    if (this.state === 'playing' || this.state === 'buffering') {
      this._failAttempt(this.attempt, makeEndedError());
    }
  }

  _onVideoError() {
    const engine = this.engine;
    if (!engine || engine.type !== 'native') return;

    const code = this.video.error?.code ?? 0;
    if (code === 1) return;

    if (code === 2) {
      this._failAttempt(this.attempt, makeNetworkError(this.channel, this.pageProtocol));
    } else if (code === 3) {
      this._failAttempt(this.attempt, makeMediaError());
    } else {
      this._failAttempt(this.attempt, makeSourceUnavailableError(this.channel, this.pageProtocol));
    }
  }

  _exitFullscreen() {
    if (typeof document === 'undefined' || !document.fullscreenElement) return;
    try {
      document.exitFullscreen?.().catch(() => {});
    } catch {
      /* ignore */
    }
  }

  _failAttempt(token, error) {
    if (token !== this.attempt) return;

    // Invalidate every pending callback from this attempt before tearing down.
    this.attempt += 1;
    this._exitFullscreen();
    this._teardownEngine();

    const channel = this.channel;
    if (channel && (isFallbackEligibleError(error) || getPreflightError(channel, this.pageProtocol))) {
      if (this.history.get(channel.id) === this._activeSourceId) {
        this.history.get(channel.id, { force: true });
      }
      const run = this._failoverRun ??= {
        controller: new AbortController(), tried: new Set(), attempts: 0,
      };
      run.tried.add(channel.url);
      const original = channel.originalChannel || channel;
      const candidates = this.preview ? [] : (original.sources || original.fallbacks || []);
      const seen = new Set(run.tried);
      const pending = [];
      for (const item of candidates) {
        if (!item?.url || seen.has(item.url)) continue;
        seen.add(item.url);
        pending.push(item);
      }
      if (pending.length && run.attempts < FAILOVER_MAX_ATTEMPTS) {
        this._setState('connecting', { reason: 'failover', sourceLabel: this._sourceLabel, error });
        this._probeAndUseFallbacks(run, pending.slice(0, FAILOVER_MAX_ATTEMPTS - run.attempts));
        return;
      }
    }
    this._stopFailover();
    this._setState('error', { error });
  }

  _stopFailover() {
    this._failoverRun?.controller.abort();
    this._failoverRun = null;
  }

  async _probeAndUseFallbacks(run, pending) {
    const batch = new AbortController();
    const stop = () => batch.abort();
    run.controller.signal.addEventListener('abort', stop, { once: true });
    let winner;
    const jobs = runWithin(pending, async item => {
      run.attempts++;
      const probe = await failoverTestHooks.inspect(item, this.pageProtocol, batch.signal);
      if (batch.signal.aborted) return;
      // Cancelled peers remain eligible if the winner fails to play.
      run.tried.add(item.url);
      if (probe.status === 'ok') {
        winner = item;
        stop();
      }
    }, { concurrency: FAILOVER_CONCURRENCY, signal: batch.signal });
    // Commit immediately, even when another transport is slow to acknowledge abort.
    await Promise.race([jobs, new Promise(resolve => {
      if (batch.signal.aborted) resolve();
      else batch.signal.addEventListener('abort', resolve, { once: true });
    })]);
    run.controller.signal.removeEventListener('abort', stop);
    if (this._failoverRun !== run) return;
    if (!winner) this._stopFailover();
    if (winner) {
      const original = this.channel?.originalChannel || this.channel;
      // Backup entries are raw source records. Use their own protocol/scheme
      // while retaining the merged card's stable identity and source order.
      const { channelId, ...rest } = winner;
      const backup = {
        ...original,
        ...rest,
        id: original?.id || 'backup',
        name: original?.name || winner.name,
        originalChannel: original,
        fallbacks: original?.fallbacks || [],
        sourceId: channelId || rest.id || '',
        sourceUrl: winner.url,
        sourceLabel: winner.title || '备用源',
        sourceTvgId: winner.tvgId || original?.tvgId,
      };
      this._sourceLabel = winner.title || '备用源';
      this.channel = backup;
      this._beginAttempt(backup, { sourceLabel: this._sourceLabel });
      return;
    }

    // All sources exhausted: report the last error in a readable form.
    this._setState('error', {
      error: {
        code: 'source-unavailable',
        label: 'SIGNAL LOST',
        message: '本轮未找到可连接的直播源。',
        hint: '可以稍后重试，或换一路频道。',
        canRetry: true,
      },
    });
  }

  _teardownEngine() {
    this._clearConnectTimer();
    this._clearStallWatch();

    const engine = this.engine;
    this.engine = null;

    if (engine) {
      try {
        engine.clearPending?.();
      } catch {
        /* ignore */
      }
      try {
        engine.destroy();
      } catch (error) {
        console.warn('[SIGNAL DESK] Playback engine teardown warning:', error);
      }
    }

    try {
      this.video.pause();
    } catch {
      /* ignore */
    }

    try {
      this.video.removeAttribute('src');
      this.video.load();
    } catch {
      /* ignore */
    }

    this.video.controls = false;
  }

  _setState(state, extra = {}) {
    const previousState = this.state;
    const channelId = this.channel?.id ?? null;
    const sourceKey = this.channel ? (this.channel.sourceId || this.channel.id || '') : '';
    const stateChanged = previousState !== state;
    const channelChanged = this._emittedChannelId !== channelId || this._emittedSourceId !== sourceKey;

    this.state = state;

    if (!stateChanged && !channelChanged) return;

    this._emittedChannelId = channelId;
    this._emittedSourceId = sourceKey;
    this.dispatchEvent(new CustomEvent('statechange', {
      detail: {
        state,
        channel: this.channel,
        error: null,
        ...extra,
      },
    }));
  }
}
