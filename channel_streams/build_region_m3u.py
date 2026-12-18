"""按 iptv-org-feeds 里的频道清单，生成地区 m3u。

每个频道编号会展开成 iptv-org 的全部信号和直播地址，并附上 free-tv 总表里对得上的地址。
只有 BBC Earth（`BBCEarth.uk`）固定只取 `US` 这一路。其他频道仍展开全部信号。
free-tv 先查 `free-tv id映射到iptv-org.md`；编号本身相同的也会收进来。没有地址的信号不写入。iptv-org 条目带上 `tvg-logo`，优先用该信号正在使用的台标。`group-title` 用频道类别，多类用分号连接；信号名写在 `tvg-feed`。

用法:
    python channel_streams/build_region_m3u.py
    python channel_streams/build_region_m3u.py uk
    python channel_streams/build_region_m3u.py uk us --refresh
"""

import argparse
import re
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fetch_channel_streams as api

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "iptv-org-feeds"
OUT = DOCS / "selected_playlist_by_region"
MAP_PATH = ROOT / "free-tv-feeds" / "free-tv id映射到iptv-org.md"
FREE_TV_URL = "https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8"
FREE_TV_CACHE = api.CACHE / "free-tv-playlist.m3u8"
ID_RE = re.compile(r"`([^`]+)`\s*$")
BACKTICK_RE = re.compile(r"`([^`]+)`")
TVG_RE = re.compile(r'tvg-id="([^"]*)"')
FEED_ONLY = {"bbcearth.uk": "US"}

REGIONS = {
    "us": "us_playlist.selected（美国）.md",
    "uk": "uk_playlist.selected（英国）.md",
    "jp": "jp_playlist.selected（日本）.md",
    "kr": "kr_playlist.selected（韩国）.md",
    "in": "in_playlist.selected（印度）.md",
    "cn": "cn_playlist（中国大陆）.md",
    "au": "au_playlist（澳大利亚）.md",
    "tw": "tw_playlist（台湾）.md",
    "hk": "hk_playlist（香港）.md",
    "mo": "mo_playlist（澳门）.md",
    "sg": "sg_playlist（新加坡）.md",
}


def channel_ids(path):
    seen = []
    found = set()
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.startswith("- ") or line.startswith("- **"):
            continue
        match = ID_RE.search(line)
        if not match:
            continue
        channel_id = match.group(1).split("@", 1)[0]
        if channel_id not in found:
            found.add(channel_id)
            seen.append(channel_id)
    return seen


def index_by_channel(items):
    grouped = {}
    for item in items:
        grouped.setdefault(item.get("channel"), []).append(item)
    return grouped


def load_free_tv(refresh):
    if refresh or not FREE_TV_CACHE.exists():
        api.CACHE.mkdir(exist_ok=True)
        urllib.request.urlretrieve(FREE_TV_URL, FREE_TV_CACHE)
    return FREE_TV_CACHE.read_text(encoding="utf-8")


def free_tv_entries(text):
    entries = {}
    pending = None
    for line in text.splitlines():
        if line.startswith("#EXTINF"):
            pending = line
            continue
        if pending and line and not line.startswith("#"):
            match = TVG_RE.search(pending)
            tvg = match.group(1).strip() if match else ""
            if tvg:
                entries.setdefault(tvg, []).append((pending, line.strip()))
            pending = None
    return entries


def channel_key(tvg_id):
    return tvg_id.split("@", 1)[0].casefold()


def mapping_index(path):
    """iptv-org 频道编号 -> free-tv tvg-id。跳过未找到和空编号。"""
    index = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.startswith("| ") or line.startswith("| ---") or "free-tv 编号" in line:
            continue
        cells = [cell.strip() for cell in line.split("|")[1:-1]]
        if len(cells) < 6 or cells[5] == "未找到":
            continue
        free_ids = [item for item in BACKTICK_RE.findall(cells[2]) if item and " " not in item and "](" not in item]
        org_ids = BACKTICK_RE.findall(cells[3])
        for org_id in org_ids:
            key = channel_key(org_id)
            index.setdefault(key, [])
            for free_id in free_ids:
                if free_id not in index[key]:
                    index[key].append(free_id)
    return index


def attr(value):
    return (value or "").replace('"', "'")


def playlist_lines(channel_ids_list, feeds_by, streams_by, logos_by, categories_by, free_index, free_by_id):
    lines = ["#EXTM3U"]
    written = 0
    free_written = 0
    empty = []
    for channel_id in channel_ids_list:
        feed_id = FEED_ONLY.get(channel_id.casefold())
        channel_feeds = list(feeds_by.get(channel_id, []))
        if feed_id:
            channel_feeds = [
                item for item in channel_feeds if (item.get("id") or "").casefold() == feed_id.casefold()
            ]
        channel_feeds.sort(key=lambda item: (not item.get("is_main"), item.get("id") or ""))
        by_feed = {}
        for stream in streams_by.get(channel_id, []):
            by_feed.setdefault(stream.get("feed"), []).append(stream)
        known = {item.get("id") for item in channel_feeds}
        for extra_feed in sorted((feed for feed in by_feed if feed not in known), key=lambda item: item or ""):
            if feed_id and (extra_feed or "").casefold() != feed_id.casefold():
                continue
            channel_feeds.append({"id": extra_feed, "name": None, "is_main": False})
        count = 0
        seen_urls = set()
        group = ";".join(categories_by.get(channel_id) or []) or "Undefined"
        for feed in channel_feeds:
            feed_name = feed.get("name") or feed.get("id") or ""
            for stream in by_feed.get(feed.get("id"), []):
                title = stream.get("title") or feed_name or channel_id
                quality = stream.get("quality")
                if quality and quality not in title:
                    title = f"{title} ({quality})"
                labels = stream.get("labels") or []
                if labels:
                    title += " [" + ";".join(labels) + "]"
                tvg = f"{channel_id}@{feed.get('id')}" if feed.get("id") else channel_id
                logo = api.pick_logo(logos_by.get(channel_id, []), feed.get("id"))
                logo_attr = f' tvg-logo="{attr(logo)}"' if logo else ""
                feed_attr = f' tvg-feed="{attr(feed_name)}"' if feed_name else ""
                lines.append(
                    f'#EXTINF:-1 tvg-id="{tvg}"{logo_attr}{feed_attr} group-title="{attr(group)}",{title}'
                )
                lines.append(stream.get("url") or "")
                written += 1
                count += 1
                seen_urls.add(stream.get("url") or "")
        matched_ids = list(free_index.get(channel_id.casefold(), []))
        for tvg_id in free_by_id:
            if channel_key(tvg_id) == channel_id.casefold() and tvg_id not in matched_ids:
                matched_ids.append(tvg_id)
        for tvg_id in matched_ids:
            for extinf, url in free_by_id.get(tvg_id, []):
                if url in seen_urls:
                    continue
                seen_urls.add(url)
                lines.append(extinf)
                lines.append(url)
                written += 1
                free_written += 1
                count += 1
        if count == 0:
            empty.append(channel_id)
    return lines, written, free_written, empty


def build(codes, refresh):
    feeds_by = index_by_channel(api.load_json("feeds.json", refresh))
    streams_by = index_by_channel(api.load_json("streams.json", refresh))
    logos_by = index_by_channel(api.load_json("logos.json", refresh))
    categories_by = api.category_index(refresh)
    free_by_id = free_tv_entries(load_free_tv(refresh))
    free_index = mapping_index(MAP_PATH)
    OUT.mkdir(exist_ok=True)
    for code in codes:
        src = DOCS / REGIONS[code]
        ids = channel_ids(src)
        lines, written, free_written, empty = playlist_lines(
            ids, feeds_by, streams_by, logos_by, categories_by, free_index, free_by_id
        )
        dest = OUT / f"{code}_selected.m3u"
        dest.write_text("\n".join(lines) + "\n", encoding="utf-8")
        print(f"{dest.name}: channels {len(ids)}, streams {written}, free-tv {free_written}, no-url {len(empty)}")
        if empty:
            print("  " + ", ".join(empty))


def main():
    parser = argparse.ArgumentParser(description="按频道清单生成地区 m3u")
    parser.add_argument("regions", nargs="*", choices=sorted(REGIONS), help="不填则生成全部地区")
    parser.add_argument("--refresh", action="store_true", help="重新下载 iptv-org 接口和 free-tv 总表")
    args = parser.parse_args()
    build(args.regions or list(REGIONS), args.refresh)


if __name__ == "__main__":
    main()
