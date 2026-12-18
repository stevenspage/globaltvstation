import { inspectSource } from './availability.js';
import { PlayerController } from './player.js?v=20261218-4';

// Ship the panel layout with its markup, even when the site stylesheet is stale.
function installFeedStyles() {
  if (document.getElementById('feed-picker-layout')) return;
  const style = document.createElement('style');
  style.id = 'feed-picker-layout';
  style.textContent = `
dialog.feed-picker {
  --surface: #11151a;
  --surface-2: #171c23;
  --surface-3: #202731;
  --line-strong: #f2eee430;
  --ink: #f2eee4;
  --muted: #adb6c1;
  --ok: #83d9a8;
  --warn: #f2b84b;
  --font-mono: "IBM Plex Mono", Consolas, monospace;
  --radius-md: 16px;
  font-family: "Segoe UI", "Microsoft YaHei", sans-serif;
  position: fixed;
  inset: auto auto var(--edge, 16px) var(--anchor, 16px);
  width: min(396px, calc(100vw - 24px));
  max-height: calc(100vh - var(--edge, 16px) - 12px);
  max-height: calc(100dvh - var(--edge, 16px) - 12px);
  margin: 0;
  padding: 18px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-md);
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 20px 64px #0009;
  font-size: 14px;
}
.feed-picker, .feed-picker * { box-sizing: border-box; }
.feed-picker button { font: inherit; }
.feed-picker::backdrop { background: #03050866; }
.feed-picker header, .feed-picker footer, .feed-auto {
  display: flex; justify-content: space-between; align-items: center;
}
.feed-picker h3 { margin: 0 auto 0 0; font-size: 18px; }
.feed-picker button { cursor: pointer; background: none; border: 0; color: inherit; min-height: 40px; }
.feed-picker button:disabled { cursor: default; }
.feed-picker button:enabled:hover { background: var(--surface-3); }
.feed-picker .feed-close { width: 40px; margin-right: -8px; font-size: 24px; border-radius: 50%; }
.feed-picker header span, .feed-picker footer span, .feed-options { color: var(--muted); font-size: 12px; }
.feed-picker header span { margin-right: 8px; }
.feed-picker .feed-auto {
  width: 100%; margin: 10px 0 8px; background: var(--surface-2); border-radius: 9px;
  padding: 0 12px; justify-content: flex-start; gap: 10px; font-weight: 600;
}
.feed-auto span { color: var(--ok); }
.feed-options { max-height: 310px; max-height: min(40dvh, 310px); overflow: auto; overscroll-behavior: contain; }
.feed-picker .feed-choice {
  display: grid; grid-template-columns: 12px 1fr 58px 52px 52px; align-items: center;
  gap: 9px; width: 100%; text-align: left; padding: 0 12px; color: var(--ink);
  min-height: 46px; border-radius: 8px; white-space: nowrap;
}
.feed-choice i { width: 9px; height: 9px; border-radius: 50%; border: 1px solid var(--muted); }
.feed-choice span, .feed-choice small, .feed-choice b { color: var(--muted); font: 12px var(--font-mono); }
.feed-choice b { text-align: right; }
.feed-choice span { text-align: center; color: var(--ink); background: var(--surface-3); border-radius: 5px; padding: 3px 0; }
.feed-choice span.high-res { color: var(--warn); background: #f2b84b1a; }
.feed-choice strong { font-size: 14px; }
.feed-choice[aria-current=true] { background: #83d9a810; }
.feed-choice[aria-current=true] i { background: var(--ok); border-color: var(--ok); }
.feed-choice[aria-current=true] b, .feed-choice[aria-current=true] strong { color: var(--ok); }
.feed-picker p { color: var(--warn); font-size: 13px; }
.feed-picker p:empty { display: none; }
.feed-picker progress {
  display: block; appearance: none; width: 100%; height: 3px; border: 0;
  margin: 14px 0 6px; background: var(--surface-3); border-radius: 3px; overflow: hidden;
}
.feed-picker progress::-webkit-progress-bar { background: var(--surface-3); }
.feed-picker progress::-webkit-progress-value { background: var(--ok); }
.feed-picker progress::-moz-progress-bar { background: var(--ok); }
.feed-picker footer button { color: var(--ok); font-size: 13px; padding: 0 8px; border-radius: 8px; }
@media (max-width: 375px) {
  .feed-picker .feed-choice { grid-template-columns: 10px 1fr 48px 47px 42px; padding: 0 6px; gap: 5px; }
}
.readout__actions:has(.feed-toggle) { max-width: 55%; }
@media (max-width: 760px) {
  .readout__actions:has(.feed-toggle) { max-width: none; }
  dialog.feed-picker {
    inset: auto 0 0; width: 100%; max-width: 100%; max-height: 85dvh;
    border-radius: 20px 20px 0 0; padding-bottom: max(16px, env(safe-area-inset-bottom));
  }
}
`;
  document.head.append(style);
}

const TTL = 15 * 60_000;
const FAILURE_TTL = 60_000;
const number = n => String(n).padStart(2, '0');

export function feedList(card) {
  const urls = new Set();
  const feeds = [];
  for (const source of card?.sources || []) {
    if (!source.url || urls.has(source.url)) continue;
    urls.add(source.url);
    let host;
    try { host = new URL(source.url).host; } catch { continue; }
    feeds.push({ source, host, index: feeds.length + 1 });
  }
  return feeds;
}

export function feedOrder(feeds, current, history, remembered) {
  function rank(feed) {
    const outcome = history.get(feed.source.url);
    if (outcome === 'failed') return 4;
    if (feed.source.id === remembered && remembered) return 0;
    if (outcome === 'verified') return 1;
    return feed.host === current?.host ? 2 : 3;
  }
  return [...feeds].sort((a, b) => rank(a) - rank(b));
}

// Each completion wakes both queues. Opening the panel can raise the decoder
// limit without cancelling an in-flight check or restarting a slow preview.
export function startPipeline(pending, { signal, expanded, enough, check, preview, record, done }) {
  const ready = [];
  let checking = 0, playing = 0, finished = false;
  function pump() {
    if (finished || signal.aborted) return;
    if (!expanded() && enough()) {
      finished = true;
      done();
      return;
    }
    while (ready.length && playing < (expanded() ? 2 : 1)) {
      const feed = ready.shift();
      playing++;
      preview(feed).catch(() => null).then(result => {
        playing--;
        if (!signal.aborted) record(feed, result);
        pump();
      });
    }
    // Limit read-ahead so slow decoders do not cause an entire catalog scan.
    while (checking < 4 && pending.length && ready.length + checking < 4) {
      const feed = pending.shift();
      checking++;
      check(feed).catch(() => false).then(ok => {
        checking--;
        if (signal.aborted) return;
        if (ok) ready.push(feed);
        else record(feed, null);
        pump();
      });
    }
    if (!checking && !playing && !ready.length && !pending.length) {
      finished = true;
      done();
    }
  }
  pump();
  return pump;
}

// Only promote a decoder that has delivered a frame. No automatic fallback
// inside a trial: otherwise the wrong address could receive a verified badge.
function trial(card, feed, signal) {
  return new Promise(resolve => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('aria-hidden', 'true');
    video.style.cssText = 'position:fixed;bottom:0;left:0;width:2px;height:2px;opacity:0;pointer-events:none';
    document.body.append(video);
    const player = new PlayerController(video, { preview: true });
    let finished = false;
    const stop = () => finish(false);
    const timer = setTimeout(stop, 6000);
    function finish(ok) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
      player.removeEventListener('statechange', changed);
      video.removeEventListener('timeupdate', frame);
      if (!ok) discard(player);
      resolve(ok ? player : null);
    }
    function frame() {
      if (player.state === 'playing' && video.videoWidth && !video.paused) finish(true);
      else if (!finished && video.requestVideoFrameCallback) video.requestVideoFrameCallback(frame);
    }
    function changed() {
      if (['error', 'ready'].includes(player.state)) stop();
    }
    signal.addEventListener('abort', stop, { once: true });
    player.addEventListener('statechange', changed);
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(frame);
    else video.addEventListener('timeupdate', frame);
    player.select({ ...card, ...feed.source, id: card.id, name: card.name,
      originalChannel: card, sourceId: feed.source.id, sourceLabel: '线路 ' + number(feed.index),
      fallbacks: card.fallbacks });
  });
}

function discard(player) {
  player?.dispose();
  player?.video.remove();
}

export class FeedPicker {
  constructor({ promote }) {
    installFeedStyles();
    this.promote = promote;
    this.cache = new Map();
    this.outcomes = new Map();
    this.button = document.createElement('button');
    this.button.className = 'btn btn--ghost feed-toggle';
    this.button.type = 'button';
    this.button.dataset.action = 'feeds';
    this.button.setAttribute('aria-haspopup', 'dialog');
    this.button.onclick = () => this.open();
    const d = this.dialog = document.createElement('dialog');
    d.className = 'feed-picker';
    d.setAttribute('aria-labelledby', 'feed-heading');
    d.innerHTML = `
      <header><h3 id="feed-heading">切换线路</h3><span></span>
        <button aria-label="关闭" class="feed-close">×</button></header>
      <button class="feed-auto"><span aria-hidden="true">✦</span> 自动选择</button>
      <div class="feed-options"></div>
      <p role="status"></p>
      <progress aria-label="线路检测进度"></progress>
      <footer><span></span><button>↻ 重新检测</button></footer>`;
    document.body.append(d);
    this.list = d.querySelector('.feed-options');
    this.message = d.querySelector('p');
    d.querySelector('.feed-close').onclick = () => d.close();
    d.querySelector('footer button').onclick = () => {
      this.stop();
      for (const f of this.feeds) this.cache.delete(f.source.url);
      this.message.textContent = '';
      this.scan();
    };
    d.querySelector('.feed-auto').onclick = () => {
      const best = this.feeds.find(f => this.valid(f));
      if (best && best !== this.current) this.switchTo(best);
      else if (best) d.close();
    };
    d.onclick = e => {
      const r = d.getBoundingClientRect();
      if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
    };
    d.onclose = () => { this.stop(); this.render(); };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stop();
        this.message.textContent = '';
        this.render();
      }
      else if (d.open || this.stable) this.scan();
    });
  }

  stop() {
    this.wake = null;
    this.job?.abort();
    this.job = null;
    this.switching = false;
  }

  update(player, card) {
    const url = player.channel?.url;
    const changed = this.card?.id !== card?.id || url !== this.url || this.attempt !== player.attempt;
    if (changed) {
      if (this.card?.id === card?.id && this.url) this.cache.delete(this.url);
      this.stop();
      if (this.dialog.open) this.dialog.close();
      this.stable = false;
      this.card = card;
      this.url = url;
      this.attempt = player.attempt;
      this.feeds = feedList(card);
      this.message.textContent = '';
    }
    this.player = player;
    this.current = this.feeds?.find(f => f.source.url === url);
    if (player.state === 'error') this.record(this.current, null);
    if (!this.current || this.feeds.length < 2) {
      clearTimeout(this.expiry);
      return null;
    }
    if (player.state === 'buffering' && !this.switching) this.stop();
    if (player.state === 'error' && this.dialog.open && !this.job) this.scan();
    if (player.state === 'playing' && (this.stable || this.dialog.open) && !this.job) this.scan();
    this.render();
    return this.button;
  }

  valid(feed) {
    if (feed === this.current) return ['playing', 'buffering'].includes(this.player.state) && this.player.video.videoWidth > 0;
    const record = this.cache.get(feed.source.url);
    return record?.until > Date.now() && record.height > 0;
  }

  open() {
    this.message.textContent = '';
    this.dialog.showModal();
    this.render();
    const r = this.button.getBoundingClientRect();
    this.dialog.style.setProperty('--anchor', Math.max(12, Math.min(innerWidth - 408, r.right - 396)) + 'px');
    this.dialog.style.setProperty('--edge', Math.max(12, Math.min(innerHeight - 380, innerHeight - r.top + 8)) + 'px');

    if (this.wake) this.wake();
    else this.scan();
  }

  render() {
    if (!this.current) return;
    const visible = this.feeds.filter(f => this.valid(f));
    const label = this.valid(this.current) ? '线路 ' + number(this.current.index) : '切换线路';
    const count = visible.length ? ' · ' + visible.length + '条可用' : (this.job ? ' · 检测中' : '');
    this.button.textContent = '⇄ ' + label + count + ' ▾';
    this.button.title = '切换线路';
    this.button.setAttribute('aria-expanded', String(this.dialog.open));
    clearTimeout(this.expiry);
    const expires = visible.filter(f => f !== this.current).map(f => this.cache.get(f.source.url).until);
    if (expires.length) this.expiry = setTimeout(() => this.render(), Math.max(1, Math.min(...expires) - Date.now()));
    if (!this.dialog.open) return;
    const checked = this.feeds.filter(f => this.valid(f) || this.cache.get(f.source.url)?.until > Date.now()).length;
    this.dialog.querySelector('header span').textContent = visible.length + ' 条可用';
    const progress = this.dialog.querySelector('progress');
    progress.max = this.feeds.length;
    progress.value = checked;
    visible.sort((a, b) => {
      if (a === this.current) return -1;
      if (b === this.current) return 1;
      return this.cache.get(b.source.url).height - this.cache.get(a.source.url).height || a.index - b.index;
    });
    this.dialog.querySelector('footer span').textContent = (this.player.state === 'buffering' ? '缓冲中，暂停检测 ' : this.job && !this.switching ? '检测中 ' : '已检测 ') + checked + '/' + this.feeds.length;
    this.dialog.querySelector('.feed-auto').disabled = !visible.length || this.switching;
    this.dialog.querySelector('footer button').disabled = this.switching;
    const focus = document.activeElement?.dataset.feed;
    this.list.replaceChildren();
    for (const f of visible) {
      const active = f === this.current;
      const record = this.cache.get(f.source.url);
      const row = document.createElement('button');
      row.className = 'feed-choice';
      row.dataset.feed = f.index;
      row.disabled = active || this.switching;
      row.setAttribute('aria-current', String(active));
      row.innerHTML = '<i></i><strong></strong><span></span><small></small><b></b>';
      row.querySelector('strong').textContent = '线路 ' + number(f.index);
      const height = active ? this.player.video.videoHeight : record.height;
      row.querySelector('span').textContent = height + 'p';
      row.querySelector('span').classList.toggle('high-res', height >= 1080);
      row.querySelector('small').textContent = f.source.protocol.toUpperCase();
      row.querySelector('b').textContent = active ? '播放中' : record.ms ? (record.ms / 1000).toFixed(1) + 's' : '已播放';
      row.title = f.host + (!active && record.ms ? ' · 试播至首帧耗时' : '');
      row.onclick = () => this.switchTo(f);
      this.list.append(row);
      if (focus === row.dataset.feed) row.focus({ preventScroll: true });
    }
    if (!visible.length) this.list.textContent = this.job ? '正在验证视频画面…' : '暂未找到已出画的线路';
  }

  onStable() {
    this.stable = true;
    this.scan();
  }

  record(feed, result) {
    if (!feed) return;
    const url = feed.source.url;
    this.outcomes.set(url, result?.height ? 'verified' : 'failed');
    this.cache.set(url, { ...result, until: Date.now() + (result?.height ? TTL : FAILURE_TTL) });
  }

  scan() {
    if (!this.current || this.feeds.length < 2 || this.job || document.hidden) return;
    if (this.player.state === 'buffering') { this.render(); return; }
    if (!this.dialog.open && (!this.stable || this.player.state !== 'playing' || this.player.video.paused)) return;
    const controller = this.job = new AbortController();
    const { signal } = controller;
    const candidates = this.feeds.filter(f => f !== this.current &&
      !(this.cache.get(f.source.url)?.until > Date.now()));
    const pending = feedOrder(candidates, this.current, this.outcomes, this.player.history.get(this.card.id));
    this.render();
    const wake = startPipeline(pending, {
      signal,
      expanded: () => this.dialog.open,
      enough: () => this.feeds.filter(f => f !== this.current && this.valid(f)).length >= 3,
      check: async feed => (await inspectSource(feed.source, {
        pageProtocol: location.protocol, signal, timeoutMs: 3000,
      })).status === 'ok',
      preview: async feed => {
        const start = performance.now();
        const preview = await trial(this.card, feed, signal);
        const height = preview?.video.videoHeight;
        discard(preview);
        return height ? { height, ms: performance.now() - start } : null;
      },
      record: (feed, result) => {
        this.record(feed, result);
        this.render();
      },
      done: () => { this.stop(); this.render(); },
    });
    if (!signal.aborted) this.wake = wake;
  }

  async switchTo(feed) {
    if (!this.valid(feed) || this.switching) return;
    this.stop();
    const controller = this.job = new AbortController();
    this.switching = true;
    this.message.textContent = '正在连接线路 ' + number(feed.index) + '…';
    this.render();
    const next = await trial(this.card, feed, controller.signal);
    if (controller.signal.aborted) { discard(next); return; }
    this.job = null;
    this.switching = false;
    if (!next) {
      this.record(feed, null);
      this.message.textContent = this.valid(this.current) ? '线路暂不可用，已保留原线路。' : '线路暂不可用，请重新检测。';
      this.render();
      return;
    }
    const previous = this.valid(this.current) && this.url;
    const height = this.player.video.videoHeight;
    this.dialog.close();
    this.promote(next);
    if (previous) this.record(this.feeds.find(f => f.source.url === previous), { height });
    this.render();
  }
}
