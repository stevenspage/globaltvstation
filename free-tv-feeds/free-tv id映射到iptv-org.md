# free-tv 编号到 iptv-org 的映射

各国源表只列出 EPG id 在 iptv-org 频道库里对不上的频道。`zz_news_en.m3u` 的条目全部列在后面，包括编号已经一致的。

建议编号优先写成播放列表里的 `频道@信号`。依据末尾注明该信号是否出现在已下载的 iptv-org m3u 里。把握为低的只是最接近的候选。未找到表示频道库里没有足够对应的条目。

| 国家 | free-tv 频道 | free-tv 编号 | 建议 iptv-org 编号 | iptv-org 频道名 | 把握 | 依据 |
| --- | --- | --- | --- | --- | --- | --- |
| 美国 | Retro TV | `RetroTVEast.us` | `RetroTV.us@East` | Retro TV | 高 | 频道名与库里的名称或别名一致。播放列表编号用 RetroTV.us@East，原始播放列表里的信号。RetroTV.us@East 在本地 m3u |
| 美国 | Heartland | `HeartlandEastern.us` | `Heartland.us@Eastern` | Heartland | 高 | 频道名与库里的名称或别名一致。播放列表编号用 Heartland.us@Eastern，原始播放列表里的主信号。Heartland.us@Eastern 在本地 m3u |
| 美国 | Rev'n | `RevnTV.us` | `REVNAction.us@SD` | REV'N Action | 高 | 频道名与库里的名称或别名一致，原编号 REVN.us 已替换，该频道记录于 2026-05-04 停播，现用名是 REV'N Action。播放列表编号用 REVNAction.us@SD，原始播放列表里的信号。REVNAction.us@SD 在本地 m3u |
| 美国 | Bloomberg | `BloombergTelevision.us` | `BloombergTV.us@US` | Bloomberg TV | 高 | 频道库没有 BloombergTelevision.us。free-tv 这条地址是 bloomberg.com 的 streams/us.m3u8，iptv-org 把它挂在 BloombergTV.us 的 US 信号上，是同一路。BloombergTV.us@US 在本地 m3u |
| 美国 | ABC News | `ABCNews.us` | `ABCNewsLive.us@SD` | ABC News Live | 中 | 不是同一个频道编号。库里没有 ABCNews.us，这条对上的是新闻直播频道 ABC News Live。ABCNewsLive.us@SD 不在已下载的 m3u |
| 美国 | CBS News | `CBSNews.us` | `CBSNews247.us@SD` | CBS News 24/7 | 中 | 不是同一个频道编号。库里没有 CBSNews.us，这条对上的是新闻直播频道 CBS News 24/7。CBSNews247.us@SD 在本地 m3u |
| 美国 | NBC News | `NBCNewsNow.us` | `NBCNewsNOW.us@SD` | NBC News NOW | 高 | 与库里的编号只有大小写不同。播放列表编号用 NBCNewsNOW.us@SD，原始播放列表里的信号。NBCNewsNOW.us@SD 在本地 m3u |
| 美国 | BBC Home | `BBCHome.us` |  |  | 未找到 |  |
| 美国 | Drybar Comedy | `DryBarComedy.us` |  |  | 未找到 |  |
| 美国 | Music Channel | `Boni-Records.com.us` |  |  | 未找到 |  |
| 美国 | FOX Live Now | `FOXLiveNow.us` | `LiveNOWfromFOX.us@SD` | LiveNOW from FOX | 高 | 库里的名称是 LiveNOW from FOX。播放列表编号用 LiveNOWfromFOX.us@SD，原始播放列表里的信号。LiveNOWfromFOX.us@SD 在本地 m3u |
| 美国 | Cheddar | `Cheddar.us` | `CheddarNews.us@SD` | Cheddar News | 中 | 现用名是 Cheddar News，另有 Cheddar Business。播放列表编号用 CheddarNews.us@SD，原始播放列表里的信号。CheddarNews.us@SD 在本地 m3u |
| 美国 | Newsmax TV | `Newsmax.us` | `NewsmaxTV.us@SD` | Newsmax TV | 高 | 频道名与库里的名称或别名一致。播放列表编号用 NewsmaxTV.us@SD，原始播放列表里的信号。NewsmaxTV.us@SD 在本地 m3u |
| 美国 | Botflix TV | `` | `BotflixTV.us@HD` | Botflix TV | 高 | 频道名与库里的名称或别名一致。播放列表编号用 BotflixTV.us@HD，原始播放列表里的信号。BotflixTV.us@HD 在本地 m3u |
| 美国 | Botflix Radioo | `` | `BotflixRadioo.us@HD` | Botflix Radioo | 高 | 频道名与库里的名称或别名一致。播放列表编号用 BotflixRadioo.us@HD，原始播放列表里的信号。BotflixRadioo.us@HD 在本地 m3u |
| 英国 | Quest UK | `QuestUK.uk` | `Quest.uk@SD` | Quest | 高 | 频道名与库里的名称或别名一致。播放列表编号用 Quest.uk@SD，频道库里的主信号。Quest.uk@SD 不在已下载的 m3u |
| 英国 | QVC UK | `QVCUK.uk` | `QVC.uk@SD` | QVC | 高 | 频道名与库里的名称或别名一致。播放列表编号用 QVC.uk@SD，原始播放列表里的信号。QVC.uk@SD 在本地 m3u |
| 英国 | W | `W.uk` | `UW.uk@SD` | U&W | 高 | 频道名与库里的名称或别名一致，现用名是 U&W。播放列表编号用 UW.uk@SD，频道库里的主信号。UW.uk@SD 不在已下载的 m3u |
| 英国 | Yesterday | `Yesterday.uk` | `UYesterday.uk@SD` | U&Yesterday | 高 | 频道名与库里的名称或别名一致，现用名是 U&Yesterday。播放列表编号用 UYesterday.uk@SD，频道库里的主信号。UYesterday.uk@SD 不在已下载的 m3u |
| 英国 | 5Star | `5Star.uk` | `5STAR.uk@SD` | 5STAR | 高 | 与库里的编号只有大小写不同。播放列表编号用 5STAR.uk@SD，频道库里的主信号。5STAR.uk@SD 不在已下载的 m3u |
| 英国 | Great! Movies | `GreatMovies.uk` | `GREATmovies.uk@UK` | GREAT! movies | 高 | 与库里的编号只有大小写不同。播放列表编号用 GREATmovies.uk@UK，原始播放列表里的信号。GREATmovies.uk@UK 在本地 m3u |
| 英国 | DMAX | `DMAXUK.uk` | `DMAX.uk@UK` | DMAX | 高 | 频道名与库里的名称或别名一致。播放列表编号用 DMAX.uk@UK，频道库里的主信号。DMAX.uk@UK 不在已下载的 m3u |
| 英国 | Great! Action | `GreatAction.uk` | `GREATaction.uk@SD` | GREAT! action | 高 | 与库里的编号只有大小写不同。播放列表编号用 GREATaction.uk@SD，频道库里的主信号。GREATaction.uk@SD 不在已下载的 m3u |
| 英国 | 5Select | `5Select.uk` | `5SELECT.uk@SD` | 5SELECT | 高 | 与库里的编号只有大小写不同。播放列表编号用 5SELECT.uk@SD，频道库里的主信号。5SELECT.uk@SD 不在已下载的 m3u |
| 英国 | Great! TV | `GreatTV.uk` | `GREATtv.uk@SD` | GREAT! tv | 高 | 与库里的编号只有大小写不同。播放列表编号用 GREATtv.uk@SD，频道库里的主信号。GREATtv.uk@SD 不在已下载的 m3u |
| 英国 | Great! Romance | `GreatRomance.uk` | `GREATromance.uk@UK` | GREAT! romance | 高 | 与库里的编号只有大小写不同。播放列表编号用 GREATromance.uk@UK，原始播放列表里的信号。GREATromance.uk@UK 在本地 m3u |
| 英国 | CBS reality UK | `CBSRealityUK.uk` | `TrueCrime.uk@SD` | True Crime | 高 | 频道名与库里的名称或别名一致，原编号 CBSReality.uk 已替换，该频道记录于 2023-11-22 停播，现用名是 True Crime。播放列表编号用 TrueCrime.uk@SD，原始播放列表里的信号。TrueCrime.uk@SD 在本地 m3u |
| 英国 | LegendXtra | `LegendXtra.uk` |  |  | 未找到 |  |
| 英国 | EarthXTV | `EarthXUK.uk` |  |  | 未找到 | 只在美国找到 EarthxTV.us，不能确定是同一个台，不再映射 |
| 英国 | Court TV UK | `CourtTVUK.uk` | `CourtTV.uk@SD` | Court TV | 高 | 频道名与库里的名称或别名一致。播放列表编号用 CourtTV.uk@SD，频道库里的主信号。CourtTV.uk@SD 不在已下载的 m3u |
| 英国 | France 24 | `France24English.fr` | `France24.fr@English` | France 24 | 中 | 这条记在英国列表里，频道编号属于法国。free-tv 这条是英语版，对应 English 信号；主信号是 French。France24.fr@English 不在已下载的 m3u |
| 英国 | Bloomberg TV | `BloombergTVEurope.uk` | `BloombergTV.us@Europe` | Bloomberg TV | 中 | 没有单独的欧洲频道，对应 Bloomberg TV 的 Europe 信号。BloombergTV.us@Europe 不在本地 m3u，同频道已有 BloombergTV.us@Australia、BloombergTV.us@LiveEvent、BloombergTV.us@PoliticsLiveEvent、BloombergTV.us@US |
| 英国 | The Box | `TheBoxUK.uk` | `TheBox.uk@SD` | The Box | 高 | 频道名与库里的名称或别名一致，该频道记录于 2024-07-01 停播。播放列表编号用 TheBox.uk@SD，频道库里的主信号。TheBox.uk@SD 不在已下载的 m3u |
| 英国 | KISS | `KissTVUK.uk` | `KissTV.uk@SD` | Kiss TV | 高 | 库里的名称是 Kiss TV。播放列表编号用 KissTV.uk@SD，频道库里的主信号。KissTV.uk@SD 不在已下载的 m3u |
| 英国 | Inspiration TV UK | `InspirationTV.uk` |  |  | 未找到 |  |
| 英国 | QVC Beauty | `QVCBeautyUK.uk` | `QVCBeauty.uk@SD` | QVC Beauty | 高 | 频道名与库里的名称或别名一致。播放列表编号用 QVCBeauty.uk@SD，原始播放列表里的信号。QVCBeauty.uk@SD 在本地 m3u |
| 英国 | QVC Extra | `QVCExtraUK.uk` | `QVCExtra.uk@SD` | QVC Extra | 高 | 频道名与库里的名称或别名一致。播放列表编号用 QVCExtra.uk@SD，原始播放列表里的信号。QVCExtra.uk@SD 在本地 m3u |
| 英国 | QVC Style | `QVCStyleUK.uk` | `QVCStyle.uk@SD` | QVC Style | 高 | 频道名与库里的名称或别名一致。播放列表编号用 QVCStyle.uk@SD，原始播放列表里的信号。QVCStyle.uk@SD 在本地 m3u |
| 英国 | Now Rock | `NowRock.uk` | `NOWRock.uk@SD` | NOW Rock | 高 | 与库里的编号只有大小写不同。播放列表编号用 NOWRock.uk@SD，原始播放列表里的信号。NOWRock.uk@SD 在本地 m3u |
| 英国 | Ginx eSports TV | `GINXEsportsTV.uk` | `GINXTV.uk@SD` | GINX TV | 高 | 频道名与库里的名称或别名一致，现用名是 GINX TV。播放列表编号用 GINXTV.uk@SD，频道库里的主信号。GINXTV.uk@SD 不在已下载的 m3u |
| 英国 | BBC Radio 1 | `BBCRadio1.uk` |  |  | 未找到 |  |
| 英国 | BBC Radio 2 | `BBCRadio2.uk` |  |  | 未找到 |  |
| 英国 | BBC Radio 3 | `BBCRadio3.uk` |  |  | 未找到 |  |
| 英国 | BBC Radio 4 | `BBCRadio4FM.uk` |  |  | 未找到 |  |
| 英国 | BBC Radio 5 Live | `BBCRadio5Live.uk` |  |  | 未找到 |  |
| 英国 | BBC Radio 6 Music | `BBCRadio6Music.uk` |  |  | 未找到 |  |
| 英国 | BBC Radio 1Xtra | `BBCRadio1Xtra.uk` |  |  | 未找到 |  |
| 英国 | BBC Radio 4 Extra | `BBCRadio4Extra.uk` |  |  | 未找到 |  |
| 英国 | BBC Radio 5 Sports Extra | `BBCRadio5SportsExtra.uk` |  |  | 未找到 |  |
| 英国 | BBC Asian Network | `BBCRadioAsianNetwork.uk` |  |  | 未找到 |  |
| 英国 | BBC World Service | `BBCRadioWorldService.uk` |  |  | 未找到 |  |
| 日本 | NHK総合 (東京) | `JOAKDTV.jp` | `NHKGeneralTV.jp@JOJGDTV` | NHK General TV | 高 | 东京主信号，呼号 JOAK。播放列表编号用 NHKGeneralTV.jp@JOJGDTV，原始播放列表里的信号。NHKGeneralTV.jp@JOJGDTV 在本地 m3u |
| 日本 | 日本テレビ | `JOAXDTV.jp` | `NipponTV.jp@JOAXDTV` | Nippon TV | 高 | 频道名与库里的名称或别名一致，现用名是 Nippon TV。播放列表编号用 NipponTV.jp@JOAXDTV，原始播放列表里的信号。NipponTV.jp@JOAXDTV 在本地 m3u |
| 日本 | テレビ朝日 | `JOEXDTV.jp` | `TVAsahi.jp@JOEXDTV` | TV Asahi | 高 | 频道名与库里的名称或别名一致，现用名是 TV Asahi。播放列表编号用 TVAsahi.jp@JOEXDTV，原始播放列表里的信号。TVAsahi.jp@JOEXDTV 在本地 m3u |
| 日本 | TBSテレビ | `JORXDTV.jp` | `TBSTV.jp@JORXDTV` | TBS TV | 高 | 频道名与库里的名称或别名一致，现用名是 TBS TV。播放列表编号用 TBSTV.jp@JORXDTV，频道库里的主信号。TBSTV.jp@JORXDTV 不在已下载的 m3u |
| 日本 | テレビ東京 | `JOTXDTV.jp` | `TVTokyo.jp@JOTXDTV` | TV Tokyo | 高 | 频道名与库里的名称或别名一致，现用名是 TV Tokyo。播放列表编号用 TVTokyo.jp@JOTXDTV，原始播放列表里的信号。TVTokyo.jp@JOTXDTV 在本地 m3u |
| 日本 | フジテレビ | `JOCXDTV.jp` | `FujiTV.jp@JOCXDTV` | Fuji TV | 高 | 频道名与库里的名称或别名一致，现用名是 Fuji TV。播放列表编号用 FujiTV.jp@JOCXDTV，原始播放列表里的信号。FujiTV.jp@JOCXDTV 在本地 m3u |
| 日本 | アニマックス | `AnimaxAsia.sg@Japan` | `AnimaxAsia.sg@Japan` | Animax Asia | 中 | 这是 Animax Asia 的日本信号，不是日本国内频道 Animax.jp。AnimaxAsia.sg@Japan 不在已下载的 m3u |
| 日本 | ウェザーニュースLiVE | `rch_45` | `Weathernews.jp@SD` | Weathernews | 高 | 对应 Weathernews。播放列表编号用 Weathernews.jp@SD，原始播放列表里的信号。Weathernews.jp@SD 在本地 m3u |
| 日本 | TOKYO MX チャンネル | `` | `TokyoMX.jp@JOMXDTV` | Tokyo MX | 高 | 对应 Tokyo MX。播放列表编号用 TokyoMX.jp@JOMXDTV，频道库里的主信号。TokyoMX.jp@JOMXDTV 不在已下载的 m3u |
| 日本 | 日テレNEWS | `rch_47` | `NTVNEWS24.jp@SD` | NTV NEWS24 | 高 | 对应 NTV NEWS24。播放列表编号用 NTVNEWS24.jp@SD，频道库里的主信号。NTVNEWS24.jp@SD 不在已下载的 m3u |
| 日本 | FNNプライムオンライン | `rch_108` |  |  | 未找到 |  |
| 日本 | MBSニュース | `rch_115` | `MBSNews.jp@SD` | MBS News | 高 | 对应 MBS News。播放列表编号用 MBSNews.jp@SD，频道库里的主信号。MBSNews.jp@SD 不在已下载的 m3u |
| 日本 | NHK Eテレ（東京） | `JOABDTV.jp` | `NHKEducationalTV.jp@SD` | NHK Educational TV | 高 | 东京教育台，呼号 JOAB。播放列表编号用 NHKEducationalTV.jp@SD，频道库里的主信号。NHKEducationalTV.jp@SD 不在已下载的 m3u |
| 日本 | BS10 | `jcom_120_110_4` | `StarBS10.jp@SD` | Star BS10 | 中 | 库里的名称是 Star BS10。播放列表编号用 StarBS10.jp@SD，频道库里的主信号。StarBS10.jp@SD 不在已下载的 m3u |
| 日本 | BS10スターチャンネル | `jcom_120_200_4` | `StarChannel.jp@SD` | Star Channel | 中 | 更接近 Star Channel，库里还有 Star Channel 2 和 3。播放列表编号用 StarChannel.jp@SD，频道库里的主信号。StarChannel.jp@SD 不在已下载的 m3u |
| 韩国 | SBS TV | `SBSTV.kr` | `SBS.kr@SD` | SBS | 高 | 主频道 SBS，不是 SBS M。播放列表编号用 SBS.kr@SD，频道库里的主信号。SBS.kr@SD 不在已下载的 m3u |
| 韩国 | KNN TV | `KNNTV.kr` | `HLDGDTV.kr@SD` | HLDG-DTV | 高 | 频道名与库里的名称或别名一致，现用名是 HLDG-DTV。播放列表编号用 HLDGDTV.kr@SD，原始播放列表里的信号。HLDGDTV.kr@SD 在本地 m3u |
| 韩国 | TBC TV | `TBCTV.kr` | `HLDEDTV.kr@SD` | HLDE-DTV | 高 | 频道名与库里的名称或别名一致，现用名是 HLDE-DTV。播放列表编号用 HLDEDTV.kr@SD，原始播放列表里的信号。HLDEDTV.kr@SD 在本地 m3u |
| 韩国 | KBC TV | `KBCTV.kr` | `HLDHDTV.kr@SD` | HLDH-DTV | 高 | 频道名与库里的名称或别名一致，现用名是 HLDH-DTV。播放列表编号用 HLDHDTV.kr@SD，原始播放列表里的信号。HLDHDTV.kr@SD 在本地 m3u |
| 韩国 | TJB TV | `TJBTV.kr` | `HLDFDTV.kr@SD` | HLDF-DTV | 高 | 频道名与库里的名称或别名一致，现用名是 HLDF-DTV。播放列表编号用 HLDFDTV.kr@SD，频道库里的主信号。HLDFDTV.kr@SD 不在已下载的 m3u |
| 韩国 | UBC TV | `UBCTV.kr` | `HLDPDTV.kr@SD` | HLDP-DTV | 高 | 频道名与库里的名称或别名一致，现用名是 HLDP-DTV。播放列表编号用 HLDPDTV.kr@SD，原始播放列表里的信号。HLDPDTV.kr@SD 在本地 m3u |
| 韩国 | CJB TV | `CJBTV.kr` | `HLDRDTV.kr@SD` | HLDR-DTV | 高 | 频道名与库里的名称或别名一致，现用名是 HLDR-DTV。播放列表编号用 HLDRDTV.kr@SD，原始播放列表里的信号。HLDRDTV.kr@SD 在本地 m3u |
| 韩国 | G1 TV | `G1TV.kr` | `HLCGDTV.kr@SD` | HLCG-DTV | 高 | 频道名与库里的名称或别名一致，现用名是 HLCG-DTV。播放列表编号用 HLCGDTV.kr@SD，原始播放列表里的信号。HLCGDTV.kr@SD 在本地 m3u |
| 韩国 | JIBS TV | `JIBSTV.kr` | `HLKJDTV.kr@SD` | HLKJ-DTV | 高 | 频道名与库里的名称或别名一致，现用名是 HLKJ-DTV。播放列表编号用 HLKJDTV.kr@SD，原始播放列表里的信号。HLKJDTV.kr@SD 在本地 m3u |
| 韩国 | OBS TV | `OBSGyeonginTV.kr` | `HLQSDTV.kr@SD` | HLQS-DTV | 高 | 别名是 OBS Gyeongin TV。播放列表编号用 HLQSDTV.kr@SD，原始播放列表里的信号。HLQSDTV.kr@SD 在本地 m3u |
| 印度 | ABP News | `[ABP News](https://abplive.com)` | `ABPNews.in@SD` | ABP News | 高 | 频道名与库里的名称或别名一致。播放列表编号用 ABPNews.in@SD，原始播放列表里的信号。ABPNews.in@SD 在本地 m3u |
| 印度 | ABP Ananda | `[ABP Ananda](https://bengali.abplive.com/)` | `ABPAnanda.in@SD` | ABP Ananda | 高 | 频道名与库里的名称或别名一致。播放列表编号用 ABPAnanda.in@SD，原始播放列表里的信号。ABPAnanda.in@SD 在本地 m3u |
| 印度 | NDTV Profit | `NDTVProfit.com` | `NDTVProfit.in@SD` | NDTV Profit | 高 | 频道名与库里的名称或别名一致。播放列表编号用 NDTVProfit.in@SD，原始播放列表里的信号。NDTVProfit.in@SD 在本地 m3u |
| 印度 | Asianet News | `AsianetNews.com` | `AsianetNews.in@SD` | Asianet News | 高 | 频道名与库里的名称或别名一致。播放列表编号用 AsianetNews.in@SD，原始播放列表里的信号。AsianetNews.in@SD 在本地 m3u |
| 印度 | Asianet Suvarna News | `Kannada.AsianetNews.com` | `AsianetSuvarnaNews.in@SD` | Asianet Suvarna News | 高 | 频道名与库里的名称或别名一致。播放列表编号用 AsianetSuvarnaNews.in@SD，原始播放列表里的信号。AsianetSuvarnaNews.in@SD 在本地 m3u |
| 印度 | Asianet News Telugu | `Telugu.AsianetNews.com` |  |  | 未找到 |  |
| 印度 | News18 India | `News18.com` | `News18India.in@SD` | News18 India | 高 | 频道名与库里的名称或别名一致。播放列表编号用 News18India.in@SD，原始播放列表里的信号。News18India.in@SD 在本地 m3u |
| 印度 | CNN-News18 | `News18.com` | `CNNNews18.in@SD` | CNN News 18 | 高 | 频道名与库里的名称或别名一致。播放列表编号用 CNNNews18.in@SD，原始播放列表里的信号。CNNNews18.in@SD 在本地 m3u |
| 印度 | News18 UP Uttarakhand | `News18.com` | `News18UttarPradeshUttarakhand.in@SD` | News18 Uttar Pradesh Uttarakhand | 高 | UP 即 Uttar Pradesh。播放列表编号用 News18UttarPradeshUttarakhand.in@SD，原始播放列表里的信号。News18UttarPradeshUttarakhand.in@SD 在本地 m3u |
| 印度 | News18 Kannada | `News18.com` | `News18Kannada.in@SD` | News18 Kannada | 高 | 频道名与库里的名称或别名一致。播放列表编号用 News18Kannada.in@SD，原始播放列表里的信号。News18Kannada.in@SD 在本地 m3u |
| 印度 | News18 Telugu | `News18.com` |  |  | 未找到 |  |
| 印度 | News18 Marathi | `News18.com` | `News18Marathi.in@SD` | News18 Marathi | 高 | 频道名与库里的名称或别名一致。播放列表编号用 News18Marathi.in@SD，原始播放列表里的信号。News18Marathi.in@SD 在本地 m3u |
| 印度 | News18 Lokmat | `News18.com` | `News18Marathi.in@SD` | News18 Marathi | 中 | 不是同一个台。News18Lokmat.in 已于 2026-01-11 停播，库里记的后继频道是 News18 Marathi。News18Marathi.in@SD 在本地 m3u |
| 印度 | ABP Majha | `[ABP Majha](https://marathi.abplive.com)` | `ABPMajha.in@SD` | ABP Majha | 高 | 频道名与库里的名称或别名一致。播放列表编号用 ABPMajha.in@SD，原始播放列表里的信号。ABPMajha.in@SD 在本地 m3u |
| 印度 | ABP Ganga | `[ABP Ganga](https://www.abplive.com/tv/ganga)` | `ABPGanga.in@SD` | ABP Ganga | 高 | 频道名与库里的名称或别名一致。播放列表编号用 ABPGanga.in@SD，原始播放列表里的信号。ABPGanga.in@SD 在本地 m3u |
| 印度 | WION | `wionews.com` | `WION.in@SD` | WION | 高 | 频道名与库里的名称或别名一致。播放列表编号用 WION.in@SD，频道库里的主信号。WION.in@SD 不在已下载的 m3u |
| 印度 | Mirror Now | `timesnownews.com` | `MirrorNow.in@SD` | Mirror Now | 高 | 频道名与库里的名称或别名一致。播放列表编号用 MirrorNow.in@SD，原始播放列表里的信号。MirrorNow.in@SD 在本地 m3u |
| 印度 | ZEE News | `zeenews.india.com` | `ZeeNews.in@SD` | Zee News | 高 | 对应印地语 Zee News 的主信号 SD。Zee Kannada News 是另一个频道。ZeeNews.in@SD 在本地 m3u |
| 印度 | News24 | `news24online.com` | `News24.in@SD` | News 24 | 高 | 频道名与库里的名称或别名一致。播放列表编号用 News24.in@SD，原始播放列表里的信号。News24.in@SD 在本地 m3u |
| 印度 | Good News Today | `gnttv.com` | `GoodNewsToday.in@SD` | Good News Today | 高 | 频道名与库里的名称或别名一致。播放列表编号用 GoodNewsToday.in@SD，原始播放列表里的信号。GoodNewsToday.in@SD 在本地 m3u |
| 中国大陆 | FZTV-1 News 新闻综合频道 | `FZTV1.cn` | `FuzhouNewsComprehensiveChannel.cn@SD` | Fuzhou News Comprehensive Channel | 高 | 别名含 FZTV-1。播放列表编号用 FuzhouNewsComprehensiveChannel.cn@SD，频道库里的主信号。FuzhouNewsComprehensiveChannel.cn@SD 不在已下载的 m3u |
| 中国大陆 | FZTV-3 Lifestyle Channel 生活频道 | `FZTV3.cn` | `FuzhouLifestyleChannel.cn@SD` | Fuzhou Lifestyle Channel | 高 | 别名含 FZTV-3。播放列表编号用 FuzhouLifestyleChannel.cn@SD，频道库里的主信号。FuzhouLifestyleChannel.cn@SD 不在已下载的 m3u |
| 中国大陆 | FZTV-4 Children 少儿频道 | `FZTVkids.cn` | `FuzhouChildrensChannel.cn@SD` | Fuzhou Children's Channel | 高 | 别名含 FZTV-少儿。播放列表编号用 FuzhouChildrensChannel.cn@SD，频道库里的主信号。FuzhouChildrensChannel.cn@SD 不在已下载的 m3u |
| 中国大陆 | FZTV-2 Movie & Drama Channel 影视频道 | `FZTV2.cn` | `FuzhouMovieDramaChannel.cn@SD` | Fuzhou Movie & Drama Channel | 高 | 别名含 FZTV-2。播放列表编号用 FuzhouMovieDramaChannel.cn@SD，频道库里的主信号。FuzhouMovieDramaChannel.cn@SD 不在已下载的 m3u |
| 澳大利亚 | 10 HD | `10Sydney.au` | `10.au@Sydney` | 10 | 高 | 频道名与库里的名称或别名一致。播放列表编号用 10.au@Sydney，频道库里的主信号。10.au@Sydney 不在已下载的 m3u |
| 澳大利亚 | SBS | `SBSTV.au` | `SBS.au@Sydney` | SBS | 高 | 频道名与库里的名称或别名一致。播放列表编号用 SBS.au@Sydney，频道库里的主信号。SBS.au@Sydney 不在已下载的 m3u |
| 澳大利亚 | Seven | `SevenNetwork.au` | `Channel7.au@Sydney` | Channel 7 | 高 | 频道名与库里的名称或别名一致，现用名是 Channel 7。播放列表编号用 Channel7.au@Sydney，频道库里的主信号。Channel7.au@Sydney 不在已下载的 m3u |
| 澳大利亚 | Nine | `NineNetwork.au` | `Channel9.au@Sydney` | Channel 9 | 高 | 库里的名称是 Channel 9。播放列表编号用 Channel9.au@Sydney，原始播放列表里的主信号。Channel9.au@Sydney 在本地 m3u |
| 澳大利亚 | ABC Me | `ABCMe.au` | `ABCEntertains.au@Sydney` | ABC Entertains | 高 | 频道名与库里的名称或别名一致，现用名是 ABC Entertains。播放列表编号用 ABCEntertains.au@Sydney，原始播放列表里的信号。ABCEntertains.au@Sydney 在本地 m3u |
| 澳大利亚 | M4TV | `M4TV.au` |  |  | 未找到 |  |
| 台湾 | TaiwanPlus | `TaiwanPlus.tv` | `TaiwanPlusTV.tw@SD` | Taiwan Plus TV | 高 | 编号后缀 .tv 与库里的 .tw 不同。播放列表编号用 TaiwanPlusTV.tw@SD，频道库里的主信号。TaiwanPlusTV.tw@SD 不在已下载的 m3u |
| 香港 | HOY TV | `HKIBC.hk` |  |  | 未找到 | 编号 HKIBC 在频道库里是香港国际财经台。频道名和地址却是 HOY 的 ch78。两边不是同一个台，不再映射到 HOYTV.hk |

共 108 条对不上。高 77，中 9，低 0，未找到 22。

## zz_news_en

来源是 `free-tv-feeds/original_playlist_by_region/zz_news_en.m3u`。和上面编号相同的条目不再重复解释，这里按这份列表原样保留。

| 分类 | free-tv 频道 | free-tv 编号 | 建议 iptv-org 编号 | iptv-org 频道名 | 把握 | 依据 |
| --- | --- | --- | --- | --- | --- | --- |
| News | Sky News (UK) Ⓨ | `SkyNewsInternational.uk` | `SkyNewsInternational.uk@SD` | Sky News International | 高 | 编号与频道库一致，信号取主信号或 SD。SkyNewsInternational.uk@SD 不在已下载的 m3u |
| News | Euronews Ⓨ | `EuronewsEnglish.fr` | `EuronewsEnglish.fr@SD` | Euronews English | 高 | 编号与频道库一致，信号取主信号或 SD。EuronewsEnglish.fr@SD 不在已下载的 m3u |
| News | Africanews Ⓨ | `Africanews.cg` | `AfricanewsEnglish.fr@SD` | Africanews English | 中 | 国家码写成了 cg，库里的英语频道是 AfricanewsEnglish.fr。AfricanewsEnglish.fr@SD 不在已下载的 m3u |
| News | France 24 Ⓨ | `France24English.fr` | `France24.fr@English` | France 24 | 中 | 按频道名对应 France 24。France24.fr@English 不在已下载的 m3u |
| News | DW | `DWEnglish.de` | `DW.de@English` | DW | 中 | 按频道名对应 DW。DW.de@English 不在已下载的 m3u |
| News | Al Jazeera | `AlJazeeraEnglish.qa` | `AlJazeera.qa@English` | Al Jazeera | 中 | 按频道名对应 Al Jazeera。AlJazeera.qa@English 不在已下载的 m3u |
| News | CGTN | `CGTN.cn` | `CGTN.cn@SD` | CGTN | 高 | 编号与频道库一致，信号取主信号或 SD。CGTN.cn@SD 不在已下载的 m3u |
| News | BBC News Ⓖ | `BBCNews.uk` | `BBCNews.uk@UK`、`BBCNews.uk@UKHD` | BBC News | 高 | 同一频道两路信号。UK 是频道库里的主信号，UKHD 是下载的英国播放列表里的高清信号。BBCNews.uk@UK 不在本地 m3u，同频道已有 BBCNews.uk@UKHD；BBCNews.uk@UKHD 在本地 m3u |
| News | NBC News NOW | `NBCNewsNOW.us` | `NBCNewsNOW.us@SD` | NBC News NOW | 高 | 编号与频道库一致，信号取主信号或 SD。NBCNewsNOW.us@SD 在本地 m3u |
| News | Reuters | `ReutersTV.us` | `ReutersTV.us@SD` | Reuters TV | 高 | 编号与频道库一致，信号取主信号或 SD。ReutersTV.us@SD 在本地 m3u |
| News | The Guardian | `TheGuardian.uk` | `TheGuardian.uk@SD` | The Guardian | 高 | 编号与频道库一致，信号取主信号或 SD。TheGuardian.uk@SD 不在已下载的 m3u |
| News | CBS News | `CBSNews.us` | `CBSNews247.us@SD` | CBS News 24/7 | 中 | 不是同一个频道编号。库里没有 CBSNews.us，这条对上的是新闻直播频道 CBS News 24/7。CBSNews247.us@SD 在本地 m3u |
| News | ABC News Live | `ABCNewsLive.us` | `ABCNewsLive.us@SD` | ABC News Live | 高 | 编号与频道库一致，信号取主信号或 SD。ABCNewsLive.us@SD 不在已下载的 m3u |
| News | LiveNOW from FOX | `LiveNOWFromFOX.us` | `LiveNOWfromFOX.us@SD` | LiveNOW from FOX | 高 | 只有大小写不同。LiveNOWfromFOX.us@SD 在本地 m3u |
| News | CBC News Network | `CBCNewsNetwork.ca` | `CBCNewsNetwork.ca@SD` | CBC News Network | 高 | 编号与频道库一致，信号取主信号或 SD。CBCNewsNetwork.ca@SD 不在已下载的 m3u |
| News | Ticker News | `tickerNews.au` | `tickerNews.au@SD` | ticker News | 高 | 编号与频道库一致，信号取主信号或 SD。tickerNews.au@SD 在本地 m3u |
| News | India Today | `IndiaToday.in` | `IndiaToday.in@SD` | India Today | 高 | 编号与频道库一致，信号取主信号或 SD。IndiaToday.in@SD 在本地 m3u |
| News | Channel News Asia Ⓨ | `CNAInternational.sg` | `CNAInternational.sg@SD` | CNA International | 高 | 编号与频道库一致，信号取主信号或 SD。CNAInternational.sg@SD 不在已下载的 m3u |
| News | ABC News (AU) Ⓨ | `ABCNews.au` | `ABCNews.au@Sydney` | ABC News | 高 | 编号与频道库一致，信号取主信号或 SD。ABCNews.au@Sydney 在本地 m3u |
| News | NDTV 24x7 Ⓨ | `NDTV24x7.in` | `NDTV24x7.in@SD` | NDTV 24x7 | 高 | 编号与频道库一致，信号取主信号或 SD。NDTV24x7.in@SD 在本地 m3u |
| News | TRT World Ⓨ | `TRTWorld.tr` | `TRTWorld.tr@SD` | TRT World | 高 | 编号与频道库一致，信号取主信号或 SD。TRTWorld.tr@SD 不在已下载的 m3u |
| News | NHK World Japan Ⓨ | `NHKWorldJapan.jp` | `NHKWorldJapan.jp@SD` | NHK World-Japan | 高 | 编号与频道库一致，信号取主信号或 SD。NHKWorldJapan.jp@SD 不在已下载的 m3u |
| News | DD India Ⓨ | `DDIndia.in` | `DDIndia.in@SD` | DD India | 高 | 编号与频道库一致，信号取主信号或 SD。DDIndia.in@SD 在本地 m3u |
| News | WION Ⓨ | `WION.in` | `WION.in@SD` | WION | 高 | 编号与频道库一致，信号取主信号或 SD。WION.in@SD 不在已下载的 m3u |
| News | Taiwan+ | `TaiwanPlusTV.tw` | `TaiwanPlusTV.tw@SD` | Taiwan Plus TV | 高 | 编号与频道库一致，信号取主信号或 SD。TaiwanPlusTV.tw@SD 不在已下载的 m3u |
| News | Metro Globe Network | `MetroGlobeNetwork.id` | `MetroGlobeNetwork.id@SD` | Metro Globe Network | 高 | 编号与频道库一致，信号取主信号或 SD。MetroGlobeNetwork.id@SD 不在已下载的 m3u |
| News | i24 News | `i24NEWSEnglishWorld.il` | `i24NEWSEnglishWorld.il@SD` | i24NEWS English World | 高 | 编号与频道库一致，信号取主信号或 SD。i24NEWSEnglishWorld.il@SD 不在已下载的 m3u |
| News | Scripps News | `ScrippsNews.us` | `ScrippsNews.us@SD` | Scripps News | 高 | 编号与频道库一致，信号取主信号或 SD。ScrippsNews.us@SD 在本地 m3u |
| News | USA Today | `USATODAY.us` | `USATODAY.us@SD` | USA TODAY | 高 | 编号与频道库一致，信号取主信号或 SD。USATODAY.us@SD 在本地 m3u |
| News | TVC News Ⓨ | `TVCNews.ng` | `TVCNews.ng@SD` | TVC News | 高 | 编号与频道库一致，信号取主信号或 SD。TVCNews.ng@SD 不在已下载的 m3u |
| News | Channels 24 Ⓨ | `Channels24.ng` | `Channels24.ng@SD` | Channels 24 | 高 | 编号与频道库一致，信号取主信号或 SD。Channels24.ng@SD 不在已下载的 m3u |
| News | Sky News Now (AU) | `SkyNewsAustralia.au` | `SkyNewsAustralia.au@SD` | Sky News Australia | 高 | 编号与频道库一致，信号取主信号或 SD。SkyNewsAustralia.au@SD 不在已下载的 m3u |
| News | Global News | `GlobalNews.ca` | `GlobalNews.ca@SD` | Global News | 高 | 编号与频道库一致，信号取主信号或 SD。GlobalNews.ca@SD 不在已下载的 m3u |
| News | Russia Today Ⓖ | `RT.ru` | `RT.ru@SD` | RT | 高 | 编号与频道库一致，信号取主信号或 SD。RT.ru@SD 不在已下载的 m3u |
| News | GB News Ⓨ | `GBNews.uk` | `GBNews.uk@SD` | GB News | 高 | 编号与频道库一致，信号取主信号或 SD。GBNews.uk@SD 在本地 m3u |
| News | TalkTV | `TalkTV.uk` | `TalkTV.uk@SD` | TalkTV | 高 | 编号与频道库一致，信号取主信号或 SD。TalkTV.uk@SD 在本地 m3u |
| News | Joy News Ⓨ | `JoyNews.gh` | `JoyNews.gh@SD` | Joy News | 高 | 编号与频道库一致，信号取主信号或 SD。JoyNews.gh@SD 不在已下载的 m3u |
| News | SABC News | `SABCNews.gh` | `SABCNews.za@SD` | SABC News | 中 | 国家码写成了 gh，库里的编号是南非 SABCNews.za。SABCNews.za@SD 不在已下载的 m3u |
| Business | Cheddar News | `CheddarNews.us` | `CheddarNews.us@SD` | Cheddar News | 高 | 编号与频道库一致，信号取主信号或 SD。CheddarNews.us@SD 在本地 m3u |
| Business | Bloomberg TV+ | `BloombergTVPlus.us` | `BloombergTV.us@Plus` | Bloomberg TV | 中 | 没有单独频道，对应 Bloomberg TV 的 + 信号。BloombergTV.us@Plus 不在本地 m3u，同频道已有 BloombergTV.us@Australia、BloombergTV.us@LiveEvent、BloombergTV.us@PoliticsLiveEvent、BloombergTV.us@US |
| Business | Bloomberg Television (US) | `BloombergTV.us` | `BloombergTV.us@US` | Bloomberg TV | 高 | 编号与频道库一致，信号取主信号或 SD。BloombergTV.us@US 在本地 m3u |
| Business | Bloomberg Television (Europe) | `BloombergTVEurope.uk` | `BloombergTV.us@Europe` | Bloomberg TV | 中 | 没有单独的欧洲频道，对应 Bloomberg TV 的 Europe 信号。BloombergTV.us@Europe 不在本地 m3u，同频道已有 BloombergTV.us@Australia、BloombergTV.us@LiveEvent、BloombergTV.us@PoliticsLiveEvent、BloombergTV.us@US |
| Business | Yahoo! Finance | `YahooFinance.us` | `YahooFinance.us@SD` | Yahoo! Finance | 高 | 编号与频道库一致，信号取主信号或 SD。YahooFinance.us@SD 在本地 m3u |
| Business | CNBC Europe | `CNBCEurope.uk` | `CNBCEurope.uk@SD` | CNBC Europe | 高 | 编号与频道库一致，信号取主信号或 SD。CNBCEurope.uk@SD 不在已下载的 m3u |
| Business | CNBC Indonesia | `CNBCIndonesia.id` | `CNBCIndonesia.id@SD` | CNBC Indonesia | 高 | 编号与频道库一致，信号取主信号或 SD。CNBCIndonesia.id@SD 不在已下载的 m3u |
| Business | Ausbiz | `AusbizTV.au` | `AusbizTV.au@SD` | Ausbiz TV | 高 | 编号与频道库一致，信号取主信号或 SD。AusbizTV.au@SD 在本地 m3u |
| Business | Moconomy | `MoconomyEconomyFinanceInfotainment.us` | `MoconomyEconomyFinanceInfotainment.us@SD` | Moconomy Economy & Finance Infotainment | 高 | 编号与频道库一致，信号取主信号或 SD。MoconomyEconomyFinanceInfotainment.us@SD 不在已下载的 m3u |
| Weather | AccuWeather NOW | `AccuWeatherNOW.us` | `AccuWeatherNOW.us@SD` | AccuWeather NOW | 高 | 编号与频道库一致，信号取主信号或 SD。AccuWeatherNOW.us@SD 在本地 m3u |
| Weather | Fox Weather | `FoxWeather.us` | `FoxWeather.us@SD` | Fox Weather | 高 | 编号与频道库一致，信号取主信号或 SD。FoxWeather.us@SD 在本地 m3u |
| Weather | KTCA-DT5 | `KTCADT5.us` |  |  | 未找到 | 库里只有 KTCA-TV，没有 DT5 这一路 |
| Weather | WeatherNation | `WeatherNation.us` | `WeatherNation.us@SD` | WeatherNation | 高 | 编号与频道库一致，信号取主信号或 SD。WeatherNation.us@SD 在本地 m3u |
| Weather | The Weather Network | `TheWeatherNetwork.ca` | `TheWeatherNetwork.ca@SD` | The Weather Network | 高 | 编号与频道库一致，信号取主信号或 SD。TheWeatherNetwork.ca@SD 不在已下载的 m3u |
| Weather | Sky News Weather Ⓖ | `SkyNewsWeather.uk` | `SkyNewsWeather.uk@SD` | Sky News Weather | 高 | 编号与频道库一致，信号取主信号或 SD。SkyNewsWeather.uk@SD 在本地 m3u |

共 53 条。高 44，中 8，未找到 1。
