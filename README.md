# SIGNAL DESK · 世界信号台

> 把世界，调到眼前。

一个纯静态的国际电视直播目录与浏览器播放器：直接读取本目录 `selected_playlist_by_region/` 下的 11 个地区 M3U 列表，在浏览器里直连播放 HLS、DASH、MPEG-TS、FLV 与常见原生视频源。没有后端、没有数据库、没有打包步骤、没有运行时下载的 CDN 依赖。

![SIGNAL DESK 首页](docs/preview-home.png)

![频道目录](docs/preview-guide.png)

## 主题

**ON AIR · 世界信号台**，设计灵感来自国际广播总控台，而不是常见的黑红流媒体首页：

- **颜色**：演播室黑 `#090b0e`、奶油节目牌 `#e8e1d2`、Tally 红 `#ff4d38`、已连接绿 `#83d9a8`、警告琥珀 `#f2b84b`。
- **字体**：Barlow Condensed（标题与数字）+ IBM Plex Mono（遥测与小标签），中文回退到 PingFang SC / Microsoft YaHei / Noto Sans SC；字体与许可随站分发。
- **语言**：频道是一路“信号（FEED）”，左侧是 16:9 监看屏，右侧是编号 01–10 的“国际主流”播出单。没有信号、正在调谐、准备就绪、信号中断都是播控台状态；占位符是测试卡风格的设计元素，而不是空白补丁。
- **占位优先**：频道卡和播出单先用本地生成的奶油色占位牌（地区码 + 频道缩写/单字）显示，只有远端台标真正加载成功后才覆盖上去；台标失败时继续保留占位牌。播放器在画面开始播放之前始终显示占位层。
- 详细状态、键盘焦点与 reduced-motion 支持见下文。

## 快速开始

站点必须通过 HTTP 打开；直接双击 `index.html`（`file://`）会因为浏览器安全策略读不到 M3U，页面会显示一段自包含的提示。

在项目目录运行任意静态文件服务，例如：

```bash
python -m http.server 8000
```

然后访问 <http://localhost:8000/>。也可以使用任意其他静态服务器（IIS、nginx、Caddy、VS Code Live Server、对象存储静态托管等）。`npm start` 只是 `python -m http.server 8000` 的别名。

无需安装依赖，无需构建；本项目没有 `node_modules` 运行时依赖。

## 功能

- **首页固定 10 路国际主流频道**：`BBCNews.uk@UKHD` → `CNN.us@SD` → `FoxNewsChannel.us@SD` → `BloombergOriginals.us@US` → `CNA.sg@SD` → `BBCDrama.uk@US` → `SkySportsFootball.uk@SD` → `NationalGeographic.us@East` → `BBCEarth.uk@US` → `AnimalPlanet.us@East`。匹配 `tvg-id`，名称、清晰度与 `[Geo-blocked]`、`[Not 24/7]` 标签来自 M3U。
- **11 个地区、约 500 个频道**：美国、英国、新加坡、澳大利亚、日本、韩国、印度、中国大陆、中国香港、中国台湾、中国澳门，全部来自现有 M3U，不改写源文件。
- **方便筛选**：地区 chips、频道类型下拉（合并 `group-title`，支持一个频道多类型）、全文搜索；地区 / 类型 / 搜索以 AND 组合。搜索覆盖频道名、原始标题、`tvg-id`、地区中英文、类型中英文、清晰度、标签与协议。
- **两行首屏**：首屏左侧是监看屏，右侧是“国际主流”播出单；目录在下方。长目录每次渲染 48 张卡片，“显示更多”继续追加。
- **只连接当前选中的一路**：页面加载时不会建立任何直播连接；同一时刻只有一个播放引擎。
- **按需可用性检测（不自动全量检测）**：
  - 点选 / 播放频道时只做“连接播放”这一件事，不额外发起任何探测请求；失败原因由播放引擎自己的错误给出。
  - “检测当前可见频道”按钮：只检测此刻目录里显示的那批频道（首页首屏 48 个），最多 4 个并发，带进度与“停止检测”，完成后在面板中给出可访问 / 已失效 / 浏览器限制 / 无法播放 / 未确认 / 已取消的逐项结果。结果不会改写卡片标签，也不会默认在打开页面时自动运行。
  - 结果缓存 5 分钟（localStorage，`signal-desk:availability`），刷新后自动恢复；超时、未确认、已取消的结果不缓存。切换地区 / 类型 / 搜索后会立即放弃旧结果，只显示新可见集合的缓存结果。
  - 该检测反映的是“当前浏览器能否访问该源”（CORS、HTTPS 混合内容、协议、请求头限制都会影响结论），不等同于源本身的可用性。
- **清晰的占位与失败状态**：待选、READY、连接中、已连接 / 缓冲中、连接失败各有独立视觉；失败时同时显示原因和下一步操作。
- **可恢复的状态**：地区、类型、搜索词与选中频道写入 URL；刷新 / 分享链接后恢复。带 `ch` 的深链只显示 READY，不自动播放。
- **键盘与辅助技术**：语义化按钮、可见焦点、`aria-live` 状态播报、`aria-current` 选中标记、跳过导航链接、reduced-motion 降级；焦点会在“播放 → 取消 / 重试 → 播放器”之间交接，不会掉到 `body`。
- **零跟踪**：没有 Cookie、分析脚本或账户系统；字体与播放库都在本地。localStorage 只保存检测结果缓存（`signal-desk:availability`，5 分钟过期，可点“关闭检测结果”清除），不保存播放记录或个人信息。
- **桌面、平板、手机**：1440 / 1024 / 768 / 520 / 390 / 320 宽度都有对应布局；窄屏上频道卡变为紧凑的横向条目，不必滚动十几屏看 48 张卡。

手机预览：

![手机首页](docs/preview-mobile.png)

## 数据与配置

```
data/site.json                    站点品牌、地区映射、精选频道 ID（唯一的新增元数据）
selected_playlist_by_region/*.m3u 现有 11 个播放列表，运行时读取，不改写
```

`data/site.json` 的结构：

```json
{
  "brand": {
    "name": "SIGNAL DESK",
    "label": "世界信号台",
    "tagline": "把世界，调到眼前。"
  },
  "regions": [
    { "code": "us", "label": "美国", "en": "United States", "file": "selected_playlist_by_region/us_selected.m3u" }
  ],
  "featured": [
    "BBCNews.uk@UKHD",
    "CNN.us@SD",
    "…"
  ]
}
```

- **地区归属以文件为准**，不根据 `tvg-id` 的国家码推断。例如 US 文件里的 `BBCDrama.uk@US` 归入美国，`BBCNews.uk@UKHD` 在英国列表中归入英国。
- 当前地区顺序：`us, uk, sg, au, jp, kr, in, cn, hk, tw, mo`。
- 精选匹配只比较 `tvg-id`（不区分大小写），同名 `tvg-id` 以配置地区顺序中首次出现者为准；未找到的 ID 会跳过，并在“国际主流”面板底部提示，不阻塞页面。
- 新增地区：把一个 `<code>_selected.m3u` 放进 `selected_playlist_by_region/`，并在 `regions` 中加一项即可，刷新立即生效，无需构建或生成快照。
- 修改频道：直接改 M3U，刷新即可。站点不缓存生成后的频道数据。

### M3U 解析

`assets/js/m3u.js` 在浏览器里解析列表，支持：

- BOM、CRLF / LF、注释与空行。
- 带引号属性值中的逗号；标题从第一个引号外的逗号开始，所以标题可包含逗号。
- `tvg-id`、`tvg-logo`、`group-title`（用 `;` 分隔的多类型；空值 / `Undefined` 归一为“其他”）以及额外的 `#EXTGRP`。
- 尾部清晰度标记 `(1080p)` / `(576i)` 与已知状态标记 `[Geo-blocked]`、`[Not 24/7]`（可任意顺序、可组合），拆成独立标签。
- `#EXTVLCOPT:http-referrer=...`、`http-user-agent=...` 与 `#EXTINF` 上的请求头属性：解析并标记“需请求头”，但**不会也不能**在浏览器中伪造这些头。
- 无 URL 的 `#EXTINF`、未归属到条目的 URL、无效协议等残行会被跳过并记入解析警告；重复条目保留。
- 每个频道 ID 由地区、`tvg-id` / 名称与源 URL 的稳定哈希组成，重复完全相同的条目才追加序号；插入/删除无关条目不会改变已有 ID。因此 `?ch=` 深链稳定。

### URL 参数

| 参数 | 含义 |
| --- | --- |
| `region` | 地区代码，如 `us`、`uk` |
| `group` | 原始 `group-title` 键，如 `News`、`Sports` |
| `q` | 搜索词（最多 200 字符） |
| `ch` | 选中频道的稳定 ID |

只保留非默认值；非法 / 未知值在启动时丢弃并把地址栏整理干净。筛选与选台通过 `history.replaceState` 更新，不产生大量历史记录。深链带 `ch` 时只显示 READY 占位与“播放”按钮，必须再点播放才会建立连接。

## 播放内核与边界

所有播放库都在 `vendor/` 中自托管，只在实际需要时加载：

| 源 URL | 处理 |
| --- | --- |
| `.m3u8`（路径或查询串内） | HLS：支持 MSE 时用 hls.js；否则在原生 HLS 可用的浏览器（如桌面 Safari / iOS）用 `<video>` 原生播放 |
| `.mpd` | DASH：dash.js（需要 MSE） |
| `.ts` / `.m2ts` / `.flv` | mpegts.js（需要 MSE） |
| `.mp4` / `.webm` / `.m4v` / `.mov` / `.ogv` | `<video>` 原生播放 |
| `rtmp://`、`rtsp://`、`udp://`、`rtp://` 等 | 不发起请求，立即显示“浏览器无法播放该协议” |
| 无扩展名、`.php` 或未知形态路径 | 先按 HLS；仅当 hls.js 报告清单解析错误（不是网络 / CORS 错误）时，降级尝试一次 MPEG-TS。当前数据中的 `http://45.153.96.44:8001` 等属于这一类 |

### 状态机

`idle → ready → connecting → playing ⇄ buffering`，任意阶段可进入 `error` 或回到 `ready`。

- 连接 watchdog 15 秒：从点击播放到首次 `playing` 超时即失败；连接中可“取消连接”回到 READY。
- 播放中若连续 20 秒没有时间推进（暂停 / 页面隐藏不计），进入可重试的“信号中断”错误。
- `playing` 事件发生前，视频原生控件禁用，播放器始终显示占位层；成功后才移除占位并启用原生控件。
- 播放中只显示小型“缓冲中”角标，不会再次遮住画面和控件。
- 切换频道或重试时使用递增 attempt token 并销毁旧引擎：旧 HLS / DASH / MPEG-TS 的迟到事件不会影响新连接，也不会串音。
- `play()` 被自动播放策略拒绝时进入 READY +“播放”按钮状态，而不是报错或无限转圈。
- 进入错误时如果处于全屏，会先退出全屏，保证错误层可见。
- 错误类别：协议不支持、HTTPS 混合内容、HTTP 403/404 等状态、CORS / 网络不可达、清单无法解析、需要请求头、超时、缓冲停滞、媒体解码失败、DRM、源播放结束、MSE / 引擎不可用。错误信息旁会给出可操作提示，并保留“重试连接”（可重试时）与“复制源地址”。

### 为什么有些源在浏览器里播不了

这是纯静态站点的固有限制，不是隐藏的 bug：

- **CORS**：HLS.js、dash.js、mpegts.js 用 XHR/fetch 读取清单与分片；源的服务器必须允许本站跨域。否则会显示“无法读取直播源：可能被跨域策略（CORS）拒绝…”并停止。
- **HTTPS 混合内容**：HTTPS 页面不能请求 HTTP 直播源。连接前就会提示；当前列表中约 200 个 HTTP 源在 HTTPS 托管下会被这样拦截。若想尝试它们，用 HTTP 地址打开本站，或换用 HTTPS 源。
- **自定义 Referer / User-Agent**：浏览器 JS 无法设置这两个头；带相关指令的源只标记“需请求头”并在失败提示里说明，仍会尝试一次。
- **地区限制 / 非全天**：`[Geo-blocked]`、`[Not 24/7]` 只是源列表里的文字，站点不验证、不绕过；Geo-blocked 源仍可点击尝试。
- **源本身不可用**：页面没有后端代理、转码或抓取，也不做全量健康检查；可选的“检测当前可见频道”只按需、低并发地检查当前显示的那批频道，不能作为源健康的权威结论。

本站不内置 CORS 代理；如未来需要接近浏览器原生播放器的成功率，需要另行引入代理或服务端转发，那会改变“纯静态”的部署模型。

## 代码结构

```
index.html                     语义化页面结构、静态占位内容、字体与 favicon 引用
assets/css/app.css             主题变量、全部布局与状态样式、响应式与 reduced-motion
assets/js/app.js               启动加载、DOM 渲染、筛选、URL 状态、焦点管理与事件
assets/js/m3u.js               纯函数：M3U 解析、归一化、协议分类、预检错误
assets/js/catalog.js           纯函数：精选匹配、排序、筛选、分页、URL 编解码
assets/js/labels.js            分类 / 标记 / 协议的中文显示词典
assets/js/availability.js      纯函数：手动批量检测单源判定、限并发任务、结果缓存与汇总（仅“检测当前可见频道”使用）
assets/js/player.js            播放器状态机、hls.js / dash.js / mpegts.js / 原生适配
data/site.json                 品牌、11 个地区与 10 个精选 ID
vendor/                        hls.min.js、dash.all.min.js、mpegts.min.js 与许可证文本
assets/fonts/                  Barlow Condensed、IBM Plex Mono WOFF2 与 OFL 许可证
tests/                         Node 单元测试与真实数据校验
docs/                          README 预览截图
```

排序规则固定为：精选按 `featured` 配置顺序 → 地区按 `regions` 配置顺序 → 文件内原始顺序；筛选不会改变这个顺序。

## 测试

```bash
node --test
```

需要 Node 20+（只用于测试，运行站点本身不需要 Node）。当前 34 个测试覆盖：

- `#EXTINF` 属性与标题中的逗号、清晰度 / 状态标记、未知方括号、`#EXTGRP`、BOM / CRLF、重复条目、损坏行。
- 播放协议分类（HLS / DASH / MPEG-TS / FLV / 原生 / RTMP / 无效协议）、扩展名探测 HLS/TS 路径、HTTPS 混合内容预检。
- 精选匹配与缺失提示、多重类型、筛选组合、搜索归一化、URL 参数往返、未知值丢弃、分页。
- 真实数据校验：配置覆盖全部 11 个 M3U 且文件存在；所有列表可解析且无警告；10 个指定精选 ID 按顺序全部命中；名称 / 清晰度 / 标记与源列表一致；频道 ID 唯一。
- 可用性检测：HLS / DASH / MPEG-TS / FLV 清单与字节判定、HTTP 错误 / HTML 响应 / 坏清单分类、RTMP 与混合内容不发请求、CORS 失败归为“浏览器限制”、超时与取消、限并发批量任务的顺序与错误隔离、缓存 TTL / 持久化 / 损坏存储容错与强制刷新。

此外在无头 Chrome 中做过浏览器级验证，包括：加载时零直播请求、地区 / 类型 / 搜索 / 空态 / 加载更多、URL 深链不自动播放、点选频道只连接一路（HLS 只请求一次清单，无额外探测）、键盘激活与焦点交接、RTMP 的即时错误、file:// 自包含警告、配置失败与单列表失败降级、HTTPS 页面下的混合内容拦截提示，以及真实的 HLS（CNA Singapore）、DASH（meWATCH LIVE 1）播放。可用性检测面板也做过浏览器验证：首屏 48 个频道最多 4 个并发请求、进度与取消、结果汇总、5 分钟缓存刷新恢复、筛选后只保留新可见集合的结果。第三方源的可用性会随时间变化，这些验证不代表某个频道永久可播。

## 第三方组件与许可

| 组件 | 版本 | 许可 | 本地文件 / 许可文本 |
| --- | --- | --- | --- |
| hls.js | 1.7.5 | Apache-2.0 | `vendor/hls.min.js`、`vendor/LICENSE-hls.js.txt` |
| dash.js | 5.3.0 | BSD-3-Clause | `vendor/dash.all.min.js`、`vendor/LICENSE-dash.js.txt` |
| mpegts.js | 1.8.2 | Apache-2.0 | `vendor/mpegts.min.js`、`vendor/LICENSE-mpegts.js.txt` |
| Barlow Condensed | 5.3.1（latin 600/700） | SIL OFL 1.1 | `assets/fonts/` |
| IBM Plex Mono | 5.3.2（latin 400/500） | SIL OFL 1.1 | `assets/fonts/` |

`dash.js` 的 UTC 时间同步已在初始化时关闭，因此播放 DASH 源时不会额外请求第三方校时服务器。

## 隐私与外部请求

- 不设置 Cookie，不加载分析或广告代码；localStorage 只存检测结果缓存（5 分钟 TTL）。
- 站点自己的 HTML / CSS / JS / 字体 / vendor 库 / 配置 / M3U 全部来自同源。
- 外部请求只发生在：为你看到的频道卡与“国际主流”列表加载台标图片；播放当前选中的直播源（以及它自己的分片 / 清单）；点击“检测当前可见频道”时对可见频道的清单探测；你点了“复制源地址”不会发起网络请求。打开页面本身不会请求任何直播源。
- 台标是 M3U 里的第三方链接，浏览器会直接连接对应图片服务器；加载失败时自动保留本地占位牌。

## 已知边界

- 不是直播源托管方，也不提供频道内容；频道与源地址均来自 `selected_playlist_by_region/` 中的第三方列表。请自行确认使用场景的合规性。
- 不实现 EPG、收藏 / 账号、评论、通知、PWA 离线播放、播放源在线订阅；不做自动全量健康检查，可用性检测仅在点击“检测当前可见频道”或选中频道时按需执行。
- 浏览器兼容目标：当前版本的 Chrome / Edge / Firefox / Safari。DASH、MPEG-TS、FLV 与 hls.js 依赖 MSE；iOS 上是否可用取决于系统版本与引擎能力，不支持时会明确报错。
- 台标与直播源是外部资源，页面无法控制它们的可用性、证书、CORS 配置或地区策略。
- 仅通过 HTTP/HTTPS 访问；`file://` 会显示启动说明页。
