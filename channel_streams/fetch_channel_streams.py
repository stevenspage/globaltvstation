"""给定 iptv-org 频道编号，列出全部信号、台标和直播地址。

用法:
    python fetch_channel_streams.py BBCNews.uk
    python fetch_channel_streams.py BloombergTV.us --json
    python fetch_channel_streams.py BBCNews.uk --refresh
"""

import argparse
import json
import urllib.error
import urllib.request
from pathlib import Path

API = "https://iptv-org.github.io/api"
CACHE = Path(__file__).resolve().parent / "_api_cache"


def load_json(name, refresh):
    path = CACHE / name
    if refresh or not path.exists():
        CACHE.mkdir(exist_ok=True)
        url = f"{API}/{name}"
        last_error = None
        for _ in range(3):
            try:
                urllib.request.urlretrieve(url, path)
                last_error = None
                break
            except (urllib.error.URLError, TimeoutError) as error:
                last_error = error
                if path.exists():
                    path.unlink()
        if last_error:
            raise last_error
    return json.loads(path.read_text(encoding="utf-8"))


def category_index(refresh):
    names = {
        item.get("id"): item.get("name") or item.get("id")
        for item in load_json("categories.json", refresh)
    }
    index = {}
    for channel in load_json("channels.json", refresh):
        labels = [names.get(item, item) for item in (channel.get("categories") or [])]
        index[channel.get("id")] = labels
    return index


def collect(channel_id, refresh):
    feeds = [item for item in load_json("feeds.json", refresh) if item.get("channel") == channel_id]
    streams = [item for item in load_json("streams.json", refresh) if item.get("channel") == channel_id]
    logos = [item for item in load_json("logos.json", refresh) if item.get("channel") == channel_id]
    feeds.sort(key=lambda item: (not item.get("is_main"), item.get("id") or ""))
    by_feed = {}
    for stream in streams:
        by_feed.setdefault(stream.get("feed"), []).append(stream)
    known = {item.get("id") for item in feeds}
    extra = sorted((feed for feed in by_feed if feed not in known), key=lambda item: item or "")
    return feeds, by_feed, extra, logos


def pick_logo(logos, feed_id):
    candidates = []
    for logo in logos:
        logo_feed = logo.get("feed")
        if logo_feed not in (None, "", feed_id):
            continue
        score = 0
        if logo.get("in_use"):
            score += 4
        if logo_feed == feed_id:
            score += 2
        elif not logo_feed:
            score += 1
        candidates.append((score, logo.get("width") or 0, logo.get("url")))
    if not candidates:
        return None
    candidates.sort(key=lambda item: (item[0], item[1]), reverse=True)
    return candidates[0][2]


def as_record(channel_id, feeds, by_feed, extra, logos, categories):
    def stream_view(stream):
        return {
            "title": stream.get("title"),
            "url": stream.get("url"),
            "quality": stream.get("quality"),
            "labels": stream.get("labels") or [],
            "user_agent": stream.get("user_agent"),
            "referrer": stream.get("referrer"),
        }

    rows = []
    for feed in feeds:
        feed_id = feed.get("id")
        rows.append(
            {
                "feed": feed_id,
                "name": feed.get("name"),
                "is_main": bool(feed.get("is_main")),
                "languages": feed.get("languages") or [],
                "logo": pick_logo(logos, feed_id),
                "streams": [stream_view(item) for item in by_feed.get(feed_id, [])],
            }
        )
    for feed_id in extra:
        rows.append(
            {
                "feed": feed_id,
                "name": None,
                "is_main": False,
                "languages": [],
                "logo": pick_logo(logos, feed_id),
                "streams": [stream_view(item) for item in by_feed.get(feed_id, [])],
            }
        )
    return {"channel": channel_id, "categories": categories, "feeds": rows}


def print_text(record):
    feeds = record["feeds"]
    stream_count = sum(len(item["streams"]) for item in feeds)
    categories = ";".join(record.get("categories") or []) or "没有"
    print(f"{record['channel']}：{len(feeds)} 路信号，{stream_count} 条直播地址，类别 {categories}")
    if not feeds:
        print("频道库里没有这个频道编号的信号。")
        return
    for feed in feeds:
        flag = "主信号" if feed["is_main"] else "信号"
        name = feed["name"] or "信号表中没有这一路"
        print(f"\n[{flag}] {record['channel']}@{feed['feed']}  {name}")
        print(f"  台标 {feed['logo'] or '没有'}")
        if not feed["streams"]:
            print("  没有直播地址")
            continue
        for index, stream in enumerate(feed["streams"], 1):
            quality = stream["quality"] or "清晰度未知"
            labels = " ".join(stream["labels"])
            suffix = f"  {labels}" if labels else ""
            print(f"  {index}. {quality}{suffix}")
            print(f"     {stream['url']}")


def main():
    parser = argparse.ArgumentParser(description="按 iptv-org 频道编号获取全部信号和直播地址")
    parser.add_argument("channel_id", help="频道编号，例如 BBCNews.uk")
    parser.add_argument("--refresh", action="store_true", help="重新下载频道、类别、信号、直播地址和台标")
    parser.add_argument("--json", action="store_true", help="输出 JSON")
    args = parser.parse_args()
    feeds, by_feed, extra, logos = collect(args.channel_id, args.refresh)
    categories = category_index(args.refresh).get(args.channel_id, [])
    record = as_record(args.channel_id, feeds, by_feed, extra, logos, categories)
    if args.json:
        print(json.dumps(record, ensure_ascii=False, indent=2))
    else:
        print_text(record)


if __name__ == "__main__":
    main()
