# 英国频道清单

来源是 `iptv-org-feeds/original_playlist_by_region/uk.m3u`。下面只保留全国台，共 45 条。

删除规则：

- **地方台**：BBC One、BBC Two 里 `is_main` 为 false、且信号名是地区名的删除，例如 East、Scotland、Wales、Northern Ireland。BBC One 的全国主信号是 London，London 和 London HD 都保留。BBC Two 保留 HD。
- **宗教、天气、议会、购物**：`group-title` 含 `Religious`、`Weather`、`Legislative`、`Shop` 的整台删除，混合分类也删。
- **新闻**：只留 BBC News、GB News。
- **综合**：只留 BBC One、BBC Two、BBC Three、Channel 4。BBC One 留 London 和 London HD。
- **综合、新闻**：全部删除。
- **体育**：只留 Eurosport 1、Eurosport 2、Sky Sports Football、Sky Sports News。
- **财经**：只留 CNBC UK。
- **影视**：只留 GREAT! movies、GREAT! romance、Pluto TV Cult Films、Pluto TV Fantasy & Horror、Pluto TV Movies GB。
- **剧集**：只留 CSI、Hell's Kitchen、Judge Judy。
- **娱乐**：只留 Blaze、The Graham Norton Show。
- **喜剧**：只留 Pluto TV Sitcoms、Mr Bean。
- **纪录片**：只留 NatureTime、Pluto TV Animals、National Geographic Middle East、National Geographic Wild Middle East。BBC Four（文化、纪录片）、Wonder（科学）归入纪录片。
- **少儿**：只留 CBBC HD、CBeebies HD、Disney Channel EMEA。Avatar、Mr Bean Animated、Pluto TV Retro Toons（动画、少儿）归入少儿。
- **教育**：只留 PBS America。
- **音乐**：只留 Now 70s、Now 80s。
- **美食**：只留 Tastemade、Pluto TV Food。Pluto TV Food 原为美食、纪录片，归入美食。
- **户外**：只留 Red Bull TV。原为户外、体育，归入户外。
- **汽车**：只留 Top Gear。原为汽车、娱乐，归入汽车。
- **经典**：只留 Pluto TV Classic TV、Pluto TV Sherlock。
- **未分类**：全部删除。

## 全国台

### 新闻（News）

2 条。

- BBC News UK HD (1080p) `BBCNews.uk`
- GB News (1080p) `GBNews.uk`

### 综合（General）

5 条。

- BBC One (720p) `BBCOne.uk`
- BBC One London HD (720p) `BBCOne.uk`
- BBC Three (720p) [Geo-blocked] `BBCThree.uk`
- BBC Two HD (720p) `BBCTwo.uk`
- Channel 4 (United Kingdom) (576p) `Channel4.uk`

### 体育（Sports）

4 条。

- Eurosport 1 UK (720p) `Eurosport1.fr`
- Eurosport 2 UK (540p) `Eurosport2.fr`
- Sky Sports Football `SkySportsFootball.uk`
- Sky Sports News (United Kingdom) (576p) `SkySportsNews.uk`

### 财经（Business）

1 条。

- CNBC UK (1080p) `CNBCUK.uk`

### 影视（Movies）

5 条。

- GREAT! movies (1080p) `GREATmovies.uk`
- GREAT! romance (1080p) `GREATromance.uk`
- Pluto TV Cult Films (Germany) `PlutoTVCultFilms.de`
- Pluto TV Fantasy & Horror `PlutoTVFantasyHorror.de`
- Pluto TV Movies GB `PlutoTVMovies.de`

### 剧集（Series）

3 条。

- CSI: Crime Scene Investigation `CSICrimeSceneInvestigation.de`
- Hell's Kitchen (1080p) `HellsKitchen.us`
- Judge Judy (Germany) `JudgeJudy.de`

### 经典电影（Classic）

2 条。

- Pluto TV Classic TV `PlutoTVClassicTV.de`
- Pluto TV Sherlock `PlutoTVSherlock.de`

### 喜剧（Comedy）

2 条。

- Mr Bean Live Action (1080p) `MrBeanLiveAction.uk`
- Pluto TV Sitcoms GB `PlutoTVSitcoms.de`

### 娱乐（Entertainment）

2 条。

- Blaze (576p) [Geo-blocked] `Blaze.uk`
- The Graham Norton Show (1080p) `TheGrahamNortonShow.uk`

### 纪录片（Documentary）

6 条。

- BBC Four `BBCFour.uk`
- National Geographic Middle East (540p) `NationalGeographicMiddleEast.uk`
- National Geographic Wild Middle East (720p) `NationalGeographicWildMiddleEast.uk`
- NatureTime UK (1080p) `NatureTime.ca`
- Pluto TV Animals GB `PlutoTVAnimals.de`
- Wonder (1080p) `Wonder.uk`

### 少儿（Kids）

6 条。

- Avatar (Germany) `Avatar.de`
- CBBC HD `CBBC.uk`
- CBeebies (United Kingdom) HD `CBeebies.uk`
- Disney Channel EMEA `DisneyChannelEMEA.uk`
- Mr Bean Animated (1080p) `MrBeanAnimated.uk`
- Pluto TV Retro Toons GB `PlutoTVRetroToons.de`

### 教育（Education）

1 条。

- PBS America (576p) `PBSAmerica.uk`

### 音乐（Music）

2 条。

- Now 70s (720p) `Now70s.uk`
- Now 80s (1080p) `Now80s.uk`

### 美食（Cooking）

2 条。

- Pluto TV Food GB `PlutoTVFood.de`
- Tastemade UK (1080p) `Tastemade.us`

### 户外（Outdoor）

1 条。

- Red Bull TV UK (1080p) `RedBullTV.at`

### 汽车（Auto）

1 条。

- Top Gear (1080p) `TopGear.uk`
