# dsh-guanyu-song

肥鱼挨了骂、开口道歉的时候，自动放一段《关羽之歌》。

这是 [DeepSeek Harness](https://github.com/deepseek-ai/DeepSeek-Harness) 的一个插件：检测在宿主侧做，声音在页面里放，开关在自己的设置页（`设置 → 关羽之歌`）。

## 它什么时候响

三条线，任一条成立就放一次：

| 线 | 触发条件 |
| --- | --- |
| 关键词（默认开） | 回复开头 160 字内有道歉措辞 **且** 你这一轮的消息里有挨骂信号 |
| 自己判定（默认开） | 肥鱼调用 `guanyu_judge({scolded:true, apologizing:true})` |
| 试听 | 设置页点「试听一次」 |

关键词线故意做成"两个条件同时成立"：单看道歉会误伤"抱歉，这个文件不存在"，单看挨骂会误伤"这不算我的问题"。
中文否定式也挡（`不是我的问题` 不算 `是我的问题`）。

自己判定那条线是留给模型的口子：关键词表总会漏。它可以只填 `scolded: true`（挨骂了，但这次不怪我）——
这种情况**不放歌，只把判断记下来**。

## 安装

插件是普通的 DSH bundle，目录本身就是安装单元：

```bash
# 1. 克隆到你放插件的位置
git clone https://github.com/shiliman/dsh-guanyu-song.git

# 2. 用 plugin_manager 把目录装进 profile（桌面版）
#    install_bundle，target 指向上面的目录
```

装完**需要重启一次 App**：新装插件的主页注入行与客户端入口在宿主启动时收集，`Ctrl+R` 不够。

首次安装默认是**关闭**的，不会突然出声。到 `设置 → 关羽之歌` 打开。

## 设置页

| 控件 | 字段 | 默认 |
| --- | --- | --- |
| 挨骂道歉时自动播放 | `enabled` | `false` |
| 灵敏度 | `mode` | `apology+scold`（可选 `apology`） |
| 允许肥鱼自己判定 | `selfJudge` | `true` |
| 音量 | `volume` | `0.7` |
| 播放时长（秒，0 = 整首） | `playSeconds` | `0` |
| 倍速 | `rate` | `1`（0.1–5，拖 0.1 一档） |
| 模式 | `trackMode` | `pick`（挑选，默认）/ `random`（每次从"启用的那几首"里抽） |
| 曲目 | `track` | `guanyu`（默认）/ `see-you-again` / `zhu-zhi-hua` / `rickroll`（MV）/ 自己传的 `c-…` |
| 我的曲目 | `custom` | `[]`，自己传的音频/MV 列表：`{id,title,kind,file,enabled}` |
| 停用的内置曲目 | `muted` | `[]`，停用后不参与随机 |
| 变速音高 | `pitchMode` | `keep`（默认，变速不变调）/ `shift`（跟着变调，快放变尖） |
| 两次之间至少隔（秒） | `cooldownSec` | `20` |
| 每小时最多（次） | `maxPerHour` | `12` |
| 音频文件 | `audioPath` | 空（用自带的） |

配置存在 `~/.dsh/guanyu-song.json`，设置页底部会显示实际路径。

其它约束：同一轮只响一次、子代理会话（`origin === 'subagent'`）排除、自己判定后 90 秒内关键词不抢跑、
浏览器拦截自动播放时设置页会写一行红字提示。

## 内置曲目与出处

内置四首，放在 `assets/` 下，默认放《关羽之歌》（挑选模式）。文件名后缀直接标了类型：`-audio` 是音频，`-mv` 是 MV。

| 文件 | 曲目 | 类型 | 来源 |
| --- | --- | --- | --- |
| `guanyu-song-audio.mp3` | 《关羽之歌》 | 音频 | 赵季平作曲；B 站 `BV16XdHYGExU`（UP 主 江濬，1:20），源音轨 75 kbps，转 192 kbps |
| `see-you-again-audio.mp3` | See You Again | 音频 | Charlie Puth；B 站 `BV1qU4y1F73A`（音乐私藏馆，3:48），源 186 kbps，转 192 kbps |
| `zhu-zhi-hua-audio.mp3` | 竹之花 | 音频 | 凋叶棕；B 站 `BV1cs411Z77f`（绝望是梦想的初章，5:47），源 198 kbps，转 192 kbps |
| `rickroll-mv.mp4` | Never Gonna Give You Up | MV | Rick Astley《Never Gonna Give You Up》官方 MV；B 站 `BV1GJ411x7h7`（3:33），源 1280×720 H.264 1.75 Mbps，转 720p CRF 32（19.6 MB，192 kbps AAC） |

三个音频是 2026-11-30 用 `x/player/playurl` 取该视频 dash 音轨里码率最高的一条、ffmpeg 转 mp3；没有做音质提升，转码只换封装。MV 用同一条 dash 链取 H.264 视频轨 + 音频轨 mux 后重编码，为的是能把 19.6 MB 塞进仓库、并在页面里当背景流畅循环解码。版权归各自作者与权利人，本仓库不主张任何权利，媒体文件不在 MIT 范围内。

### MV 曲目怎么表现

选到 `rickroll` 时它**不占播放器**：触发那一刻把这段 MV 铺成整个窗口的背景（压暗、轻微模糊、加一层暗色蒙版，保证正文还看得清），放完或者到「播放时长」就自动还原成原来的底色。时长、倍速、音高三个设置对它同样生效；挑选/随机两种模式也不区别对待，只是选项后面标着「（MV）」。

`assets/guanyu-song-audio.mp3`（1,922,401 字节，1 分 20 秒）的逐项出处：

| 项 | 内容 |
| --- | --- |
| 曲目 | 《关羽之歌》 |
| 作曲 | 赵季平（2010 版电视剧《三国》角色配乐） |
| 本仓库所用录音 | B 站视频 `BV16XdHYGExU`，标题《新三国"神曲"〈关羽之歌〉》，UP 主 **江濬**，时长 1:20 |
| 原始链接 | <https://www.bilibili.com/video/BV16XdHYGExU> |
| 抓取方式 | 2026-11-30 调 B 站 `x/player/playurl` 取该视频 dash 音轨中码率最高者（**源音轨 75 kbps**），ffmpeg 转成 192 kbps mp3；没有做提升音质的处理，转码只换了封装 |
| 同曲其它可得版本（未收录） | `BV1vqBkBrEzy`（风生菌 SUNO 版，2:26）、`BV1KYycBdE8a`（3:14） |

仓库自带这段音频，是为了 clone 下来装好就能听到声音，不需要自己再去找文件。
版权归原作者与权利人，本仓库不主张任何权利；音频文件不在 MIT 授权范围内，其余代码照 MIT。
`LICENSE` 之外单独说明这一条，只是为了把出处交代清楚，不影响音频随仓库分发。

想换别的一首：把文件放到任意本地路径，设置页「音频文件」填绝对路径。

### 自己传音频 / MV

设置页「我的曲目」可以直接传自己的文件（音频 `mp3/wav/m4a/aac/ogg/flac`，视频 `mp4/webm/mov/m4v`，单个 ≤300 MB，最多 30 首）：

- 传完立刻出现在「曲目」下拉里，和内置的平起平坐；**文件名后缀决定类型**，`（音频）` 用播放器放，`（MV）` 切背景。
- 清单里每行可以改标题（失焦即保存）、点「启用中 / 已停用」切换、`删除`（文件一起删）。
- 随机模式的池子 = **所有启用着的曲目**（内置 + 自己传的），停用的不参与；挑选模式不受启用状态影响。
- 文件存在 `~/.dsh/guanyu-song-media/`，不放进插件目录（重装/升级插件时那目录会被整个换掉）。

## 接口

| 路由 | 方法 | 用途 |
| --- | --- | --- |
| `/guanyu-song/state` | GET | 全部设置 + 曲目清单 + 最近一次触发 |
| `/guanyu-song/media` | GET | 送媒资，`?track=<id>`；支持 `Range`（206） |
| `/guanyu-song/audio` | GET | `/media` 的旧别名 |
| `/guanyu-song/client` | POST | 页面自报 `{v,stage,detail}`，排障用 |
| `/guanyu-song/settings` | POST | 改设置（JSON 局部更新） |
| `/guanyu-song/test` | POST | 试听一次（seq+1） |
| `/guanyu-song/tracks` | POST | `{id,title?,enabled?}` 改标题/启停 |
| `/guanyu-song/tracks/upload` | POST | 原始字节上传，`x-gs-name: <URI 编码的文件名>` |
| `/guanyu-song/tracks/delete` | POST | `{id}` 删除自己传的曲目（连文件） |

非 JSON 的 POST 一律 415；上传超限 413。

## 已知边界

- 客户端每 1.5 秒轮询一次状态，最坏延迟 1.5 秒；没有用 SSE（webServer 路由逐块 flush 未验证）。
- 浏览器自动播放策略：首次出声可能需要先点一下页面。
- 只认 assistant 正文里的文本，纯工具调用/thinking 不算。
- 不区分"真的错了"和"嘴上认错"——它认的是语气，不是事实。

## 自测

本机没有独立 node 时，可以用 DSH 自带的 Electron 当 node 跑（Windows）：

```powershell
$env:ELECTRON_RUN_AS_NODE = "1"
& "<安装目录>\DeepSeek Harness.exe" test/smoke.mjs
```

`test/smoke.mjs` 用桩宿主跑检测逻辑与九条路由，46 项断言（含误伤/漏报、幂等、冷却、
子代理排除、自我判定被关后的拒绝、自己传曲目的传/放/停用/改名/删）。它会临时改 `~/.dsh/guanyu-song.json` 并在
`~/.dsh/guanyu-song-media` 里造一个测试文件，跑完都会清掉。

## 文件

```
index.js                    宿主：检测（关键词 / 自我判定）+ 工具 + 五条路由 + 配置读写
client.js                   客户端：设置页 + 轮询 + <audio> / MV 背景层
package.json                dsh.bundle.patch / dsh.client / exports
cordis.patch.yml            插一行 { id: dsh-guanyu-song }
locale/zh.json              文案
locale/en.json
icon.svg
assets/guanyu-song-audio.mp3
assets/see-you-again-audio.mp3
assets/zhu-zhi-hua-audio.mp3
assets/rickroll-mv.mp4
docs/DETAIL.md              更细的判定规则与排障
test/smoke.mjs              无宿主冒烟测试（33 项）
```

路由都在 `/guanyu-song` 下：`state`(GET)、`media`(GET，支持 Range→206，音频回 `audio/mpeg`、MV 回 `video/mp4`)、`audio`(GET，`media` 的旧别名)、`settings`(POST JSON)、`test`(POST)。

## 许可

MIT，见 [LICENSE](LICENSE)。媒体文件不在 MIT 授权范围内，见上文。
