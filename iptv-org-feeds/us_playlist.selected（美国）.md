# 美国频道清单

来源是 `iptv-org-feeds/original_playlist_by_region/us.m3u`。下面只保留全国台，共 107 条。East、West 这类时区版仍算全国台。

删除规则：

- **地方台**：`tvg-id` 里 `@` 后面是美国电视台呼号（K 或 W 开头，如 `KAAL`、`WBAYTV`）的整条删除。用 API 时，用这个 feed id 查 [feeds.json](https://iptv-org.github.io/api/feeds.json)，`broadcast_area` 为 `ct/`（城市）或 `s/`（州）的是地方台；`c/US` 是全国台。
- **宗教、天气、议会、购物**：播放列表 `group-title` 里含 `Religious`、`Weather`、`Legislative`、`Shop` 的整台删除，混合分类也删。用 API 时，查 [channels.json](https://iptv-org.github.io/api/channels.json) 的 `categories`，含 `religious`、`weather`、`legislative`、`shop` 即删除。
- **新闻**：`group-title` 恰好是 `News` 的只留 ABC News Live 1、CBS News 24/7、CNN International、Fox News Channel、NBC News NOW、USA TODAY，其余删除。用 API 时，`categories` 为 `["news"]` 且频道 `name` 不是 `ABC News Live`、`CBS News 24/7`、`CNN International`、`Fox News Channel`、`NBC News NOW`、`USA TODAY` 的删除。
- **综合**：`group-title` 恰好是 `General` 的只留 ABC、Fox (United States) West、Guangdong TV America、NBC，其余删除。用 API 时，`categories` 为 `["general"]` 且频道 `name` 不是 `ABC`、`Fox`、`Guangdong TV America`、`NBC` 的删除。Fox 只留 West 这一路。
- **综合、新闻**：`group-title` 为 `General;News` 的全部删除。用 API 时，`categories` 同时含 `general` 和 `news` 的删除。
- **体育**：`group-title` 恰好是 `Sports` 的只留 CBS Sports HQ、ESPN (United States) HD、ESPN 2 HD、Fox Sports 1、NBC Sports NOW、NFL Network，其余删除。用 API 时，`categories` 为 `["sports"]` 且频道 `name` 不是这 6 个的删除。ESPN 只留 HD 这一路。
- **财经**：`group-title` 恰好是 `Business` 的只留 Bloomberg TV、Fox Business Network，其余删除。用 API 时，`categories` 为 `["business"]` 且频道 `name` 不是 `Bloomberg TV`、`Fox Business Network` 的删除。
- **西语**：全部频道里，信号语言为西班牙语的删除。用 API 时，查 [feeds.json](https://iptv-org.github.io/api/feeds.json)，该路信号的 `languages` 含 `spa` 且不含 `eng` 即删除。同时含 `eng` 和 `spa` 的英语大台保留，包括 HBO、Cinemax、Disney Channel、Disney Junior、Cartoon Network、Adult Swim、Boomerang、Starz。
- **影视**：`group-title` 恰好是 `Movies` 的只留白名单，其余删除。白名单：00s Replay、70s Cinema、80s Rewind、90s Throwback、AMC Thrillers、Cinemax（West、Classics、Hits）、Hallmark Movies & More、IFC、Paramount Movie Channel、Paramount+ Picks、Sony Movies、Pluto TV Action、Crime Drama、Crime Movies、Cult Films、Drama、Franchise Favorites、Icons、Reaction、Spotlight、Staff Picks、Thrillers、Trending Now、Westerns。
- **影视、剧集**：`group-title` 恰好是 `Movies;Series` 的只留 HBO、HBO Hits、SYFY（归入影视）、Paramount Network、Star Trek: The Next Generation（归入剧集），其余删除。
- **剧集**：`group-title` 恰好是 `Series` 的只留 CSI、Survivor、The Amazing Race、The Walking Dead Universe、BBC Drama US、PBS Nature、The Judge Judy Channel，其余删除。
- **娱乐**：`group-title` 恰好是 `Entertainment` 的只留 Discovery Channel、FX、E! East、MTV、Lifetime、ION TV、Adult Swim，其余删除。Adult Swim 只留主信号这一路。
- **喜剧**：`group-title` 恰好是 `Comedy` 的只留 Comedy Central、SNL Vault、Cheers + Frasier、Starz Comedy，其余删除。
- **喜剧之后**：按题材白名单保留，未分类全部删除。留下 USA Network、National Geographic、BBC Earth、Animal Planet、History、Investigation Discovery、Disney Channel、Disney Junior、Nickelodeon、Nick Jr.、Cartoon Network HD East、PBS Kids、Crunchyroll、Naruto、One Piece、Rick and Morty、PBS、HGTV、OWN、PBS Travel、Food Network、Cooking Channel、America's Test Kitchen、Gordon Ramsay's Hell's Kitchen、Destination America、Outdoor Channel HD、Red Bull TV、Discovery Turbo、Freeform、Smithsonian Channel Selects、TCM、I Love Lucy、The Carol Burnett Show、The Andy Griffith Show、Pluto TV The Twilight Zone。
- **音乐**：`group-title` 恰好是 `Music` 的只留 MTV Live 和 VH1，其余删除。用 API 时，`categories` 为 `["music"]` 且频道 `name` 不是 `MTV Live`、`VH1` 的删除。同时带有其他类型的混合分类不在这条规则里。

## 全国台

### 新闻（News）

6 条。

- ABC News Live 1 (1080p) `ABCNewsLive1.us`
- CBS News 24/7 (720p) `CBSNews247.us`
- CNN International `CNNInternational.us`
- Fox News Channel (1080p) `FoxNewsChannel.us`
- NBC News NOW (1080p) `NBCNewsNOW.us`
- USA TODAY (1080p) `USATODAY.us`

### 综合（General）

4 条。

- ABC (1080p) `ABC.us`
- Fox (United States) West (720p) `Fox.us`
- Guangdong TV America `GuangdongTVAmerica.us`
- NBC (1080p) `NBC.us`

### 体育（Sports）

6 条。

- CBS Sports HQ (720p) `CBSSportsHQ.us`
- ESPN (United States) HD (720p) `ESPN.us`
- ESPN 2 HD (720p) `ESPN2.us`
- Fox Sports 1 (720p) `FoxSports1.us`
- NBC Sports NOW (1080p) `NBCSportsNOW.us`
- NFL Network (576p) `NFLNetwork.us`

### 财经（Business）

4 条。

- Bloomberg Originals (1080p) `BloombergOriginals.us`
- Bloomberg Originals SD (1080p) `BloombergOriginals.us`
- Bloomberg TV (1080p) `BloombergTV.us`
- Fox Business Network (576p) `FoxBusinessNetwork.us`

### 影视（Movies）

29 条。

- 00s Replay `00sReplay.us`
- 70s Cinema `70sCinema.us`
- 80s Rewind `80sRewind.us`
- 90s Throwback `90sThrowback.us`
- AMC Thrillers (1080p) `AMCThrillers.us`
- Cinemax (United States) West (720p) `Cinemax.us`
- Cinemax Classics (1080p) `CinemaxClassics.us`
- Cinemax Hits (1080p) `CinemaxHits.us`
- Hallmark Movies & More (1080p) `HallmarkMoviesMore.us`
- HBO (United States) (720p) `HBO.us`
- HBO Hits (720p) `HBOHits.us`
- IFC (1080p) `IFC.us`
- Paramount Movie Channel `ParamountMovieChannel.us`
- Paramount+ Picks `ParamountPlusPicks.us`
- Pluto TV Action `PlutoTVAction.us`
- Pluto TV Crime Drama `PlutoTVCrimeDrama.us`
- Pluto TV Crime Movies `PlutoTVCrimeMovies.us`
- Pluto TV Cult Films (United States) `PlutoTVCultFilms.us`
- Pluto TV Drama `PlutoTVDrama.us`
- Pluto TV Franchise Favorites `PlutoTVFranchiseFavorites.us`
- Pluto TV Icons `PlutoTVIcons.us`
- Pluto TV Reaction `PlutoTVReaction.us`
- Pluto TV Spotlight `PlutoTVSpotlight.us`
- Pluto TV Staff Picks `PlutoTVStaffPicks.us`
- Pluto TV Thrillers `PlutoTVThrillers.us`
- Pluto TV Trending Now `PlutoTVTrendingNow.us`
- Pluto TV Westerns `PlutoTVWesterns.us`
- Sony Movies (United States) (720p) `SonyMovies.us`
- SYFY (720p) `SYFY.us`

### 剧集（Series）

9 条。

- BBC Drama US (1080p) `BBCDrama.uk`
- CSI `CSI.us`
- Paramount Network (United States) (1080p) `ParamountNetwork.us`
- PBS Nature (1080p) `PBSNature.us`
- Star Trek: The Next Generation `StarTrekTheNextGeneration.us`
- Survivor (1080p) `Survivor.us`
- The Amazing Race `TheAmazingRace.us`
- The Judge Judy Channel (720p) `TheJudgeJudyChannel.us`
- The Walking Dead Universe (1080p) `TheWalkingDeadUniverse.us`

### 经典电影（Classic）

5 条。

- I Love Lucy `ILoveLucy.us`
- Pluto TV The Twilight Zone `PlutoTVTheTwilightZone.us`
- TCM (720p) [Geo-blocked] `TCM.us`
- The Andy Griffith Show `TheAndyGriffithShow.us`
- The Carol Burnett Show (1080p) `TheCarolBurnettShow.us`

### 喜剧（Comedy）

5 条。

- Cheers + Frasier `CheersPlusFrasier.us`
- Comedy Central (United States) (1080p) `ComedyCentral.us`
- SNL Vault (1080p) `SNLVault.us`
- Starz Comedy (1080p) `StarzComedy.us`
- USA Network (720p) `USANetwork.us`

### 娱乐（Entertainment）

7 条。

- Adult Swim (1080p) [Not 24/7;Geo-blocked] `AdultSwim.us`
- Discovery Channel (United States) (1080p) `DiscoveryChannel.us`
- E! East (1080p) `E.us`
- FX (United States) (720p) `FX.us`
- ION TV (1080p) `IONTV.us`
- Lifetime `Lifetime.us`
- MTV (United States) (1080p) `MTV.us`

### 家庭（Family）

1 条。

- Freeform (720p) `Freeform.us`

### 动漫（Animation）

4 条。

- Adult Swim Rick and Morty (1080p) [Geo-blocked] `AdultSwimRickandMorty.us`
- Crunchyroll (720p) `Crunchyroll.us`
- Naruto (1080p) `Naruto.us`
- One Piece `OnePiece.us`

### 纪录片（Documentary）

7 条。

- Animal Planet (United States) (720p) `AnimalPlanet.us`
- BBC Earth US (1080p) `BBCEarth.uk`
- CNN Originals `CNNOriginals.us`
- History (United States) (720p) `History.us`
- Investigation Discovery (United States) (1080p) [Geo-blocked] `InvestigationDiscovery.us`
- National Geographic (United States) (720p) `NationalGeographic.us`
- Smithsonian Channel Selects `SmithsonianChannelSelects.us`

### 少儿（Kids）

6 条。

- Cartoon Network (United States) HD East (1080p) [Not 24/7;Geo-blocked] `CartoonNetwork.us`
- Disney Channel (United States) (720p) `DisneyChannel.us`
- Disney Junior (United States) (480p) `DisneyJunior.us`
- Nick Jr. (United States) (720p) `NickJr.us`
- Nickelodeon (United States) `Nickelodeon.us`
- PBS Kids (720p) `PBSKids.us`

### 教育（Education）

1 条。

- PBS (1080p) [Geo-blocked] `PBS.us`

### 音乐（Music）

2 条。

- MTV Live (1080p) `MTVLive.us`
- VH1 (1080p) `VH1.us`

### 生活（Lifestyle）

4 条。

- Destination America (720p) `DestinationAmerica.us`
- HGTV (United States) (720p) `HGTV.us`
- OWN (720p) `OWN.us`
- PBS Travel (1080p) `PBSTravel.us`

### 美食（Cooking）

4 条。

- America's Test Kitchen (720p) `AmericasTestKitchen.us`
- Cooking Channel (720p) `CookingChannel.us`
- Food Network (United States) (720p) `FoodNetwork.us`
- Gordon Ramsay's Hell's Kitchen `GordonRamsaysHellsKitchen.us`

### 户外（Outdoor）

2 条。

- Outdoor Channel HD (720p) `OutdoorChannel.us`
- Red Bull TV US (1080p) `RedBullTV.at`

### 汽车（Auto）

1 条。

- Discovery Turbo (United States) (720p) `DiscoveryTurbo.us`
