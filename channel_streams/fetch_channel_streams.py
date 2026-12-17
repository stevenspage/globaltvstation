"""给定 iptv-org 频道编号，列出全部信号，以及每路信号的直播地址。

用法:
    python fetch_channel_streams.py BBCNews.uk
    python fetch_channel_streams.py BloombergTV.us --json
    python fetch_channel_streams.py BBCNews.uk --refresh
"""

import argparse
import json
import urllib.request
from pathlib import Path

API = "https://iptv-org.github.io/api"
CACHE = Path(__file__).resolve().parent / "_api_cache"


def load_json(name, refresh):
    path = CACHE / name
    if refresh or not path.exists():
        CACHE.mkdir(exist_ok=True)
        urllib.request.urlretrieve(f"{API}/{name}", path)
    return json.loads(path.read_text(encoding="utf-8"))


def collect(channel_id, refresh):
    feeds = [item for item in load_json("feeds.json", refresh) if item.get("channel") == channel_id]
    streams = [item for item in load_json("streams.json", refresh) if item.get("channel") == channel_id]
    feeds.sort(key=lambda item: (not item.get("is_main"), item.get("id") or ""))
    by_feed = {}
    for stream in streams:
        by_feed.setdefault(stream.get("feed"), []).append(stream)
    known = {item.get("id") for item in feeds}
    extra = sorted((feed for feed in by_feed if feed not in known), key=lambda item: item or "")
    return feeds, by_feed, extra


def as_record(channel_id, feeds, by_feed, extra):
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
                "streams": [stream_view(item) for item in by_feed.get(feed_id, [])],
            }
        )
    return {"channel": channel_id, "feeds": rows}


def print_text(record):
    feeds = record["feeds"]
    stream_count = sum(len(item["streams"]) for item in feeds)
    print(f"{record['channel']}：{len(feeds)} 路信号，{stream_count} 条直播地址")
    if not feeds:
        print("频道库里没有这个频道编号的信号。")
        return
    for feed in feeds:
        flag = "主信号" if feed["is_main"] else "信号"
        name = feed["name"] or "信号表中没有这一路"
        print(f"\n[{flag}] {record['channel']}@{feed['feed']}  {name}")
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
    parser.add_argument("--refresh", action="store_true", help="重新下载 feeds.json 和 streams.json")
    parser.add_argument("--json", action="store_true", help="输出 JSON")
    args = parser.parse_args()
    feeds, by_feed, extra = collect(args.channel_id, args.refresh)
    record = as_record(args.channel_id, feeds, by_feed, extra)
    if args.json:
        print(json.dumps(record, ensure_ascii=False, indent=2))
    else:
        print_text(record)


if __name__ == "__main__":
    main()
