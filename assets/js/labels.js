/**
 * Human-readable labels for the source vocabulary.
 * Unknown categories fall back to their raw group-title so new playlists
 * keep working without a code change.
 */

export const OTHER_GROUP = '其他';

export const CATEGORY_LABELS = Object.freeze({
  News: '新闻',
  General: '综合',
  Sports: '体育',
  Business: '商业',
  Documentary: '纪实',
  Movies: '电影',
  Series: '剧集',
  Classic: '经典',
  Comedy: '喜剧',
  Entertainment: '娱乐',
  Family: '家庭',
  Animation: '动画',
  Kids: '少儿',
  Science: '科学',
  Education: '教育',
  Music: '音乐',
  Travel: '旅游',
  Lifestyle: '生活',
  Cooking: '美食',
  Outdoor: '户外',
  Auto: '汽车',
  Culture: '文化',
  Religious: '宗教',
  Weather: '天气',
  Shop: '购物',
  Relax: '休闲',
  History: '历史',
  Nature: '自然',
  Fashion: '时尚',
  Food: '美食',
  BusinessNews: '财经新闻',
});

export const FLAG_LABELS = Object.freeze({
  geo: '地区限制',
  not24: '非全天',
});

export const FLAG_HINTS = Object.freeze({
  geo: '源列表标注：受地区限制，可能需要对应地区的网络。',
  not24: '源列表标注：非全天播出，部分时段可能没有画面。',
});

/** Chinese label for a raw group-title. */
export function categoryLabel(raw) {
  if (!raw || raw === 'Undefined' || raw === 'undefined') return OTHER_GROUP;
  return CATEGORY_LABELS[raw] ?? raw;
}

/** Label for a <select> option: "新闻 News" for known groups, raw text otherwise. */
export function categoryChoiceLabel(raw) {
  const label = categoryLabel(raw);
  if (!raw || raw === 'Undefined' || !CATEGORY_LABELS[raw] || raw === OTHER_GROUP) return label;
  return `${label} ${raw}`;
}

export function flagLabel(flag) {
  return FLAG_LABELS[flag] ?? flag;
}

/** Protocol badge text. Unknown/extensionless endpoints are shown as HLS/TS. */
export function displayProtocol(channel) {
  if (!channel) return '';
  if (channel.protocol === 'unsupported') return channel.protocolLabel || 'UNSUPPORTED';
  if (channel.probeTs) return 'HLS/TS';
  return channel.protocolLabel || String(channel.protocol || '').toUpperCase();
}

/** HLS is the default; show a badge for anything that is not plain HLS. */
export function hasNonDefaultProtocol(channel) {
  if (!channel) return false;
  return channel.protocol !== 'hls' || Boolean(channel.probeTs);
}
