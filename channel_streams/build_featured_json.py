"""按 iptv-org-feeds/1_featured（精选频道）.md 生成精选 JSON。

只写入频道编号，顺序与清单一致。

用法:
    python channel_streams/build_featured_json.py
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "iptv-org-feeds" / "1_featured（精选频道）.md"
DEST = ROOT / "iptv-org-feeds" / "selected_playlist_by_region" / "1_featured.json"
ITEM_RE = re.compile(r"^- .+ `([^`]+)`\s*$")


def featured_ids(path):
    ids = []
    for line in path.read_text(encoding="utf-8").splitlines():
        item = ITEM_RE.match(line)
        if item:
            ids.append(item.group(1).split("@", 1)[0])
    return ids


def main():
    ids = featured_ids(SOURCE)
    DEST.parent.mkdir(exist_ok=True)
    DEST.write_text(json.dumps(ids, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{DEST.name}: channels {len(ids)}")


if __name__ == "__main__":
    main()
