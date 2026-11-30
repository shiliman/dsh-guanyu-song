# 关羽之歌

肥鱼挨了骂、开口道歉的时候，自动放一段《关羽之歌》。

内核就一句话：**检测在宿主侧做，声音在页面里放，开关在设置里。**

## 它什么时候响

两个条件同时成立，才会响一次：

1. **这一轮你的话里有挨骂信号**——语气词与贬义词同现（"你怎么""为什么又""废物""笨蛋""错""服了你"…），
   或者很短的一句指责（"你又搞错了"）。问句本身不算，光说"错了"也不算。
2. **回复开口就在道歉**——assistant 流式文本的前 160 个字里出现道歉措辞：
   `对不起` `抱歉` `我错了` `是我的问题` `我搞错了` `我马上改` `我再改` `不好意思` `疏忽了` `确实是我`。

这样设计是为了避开误伤：正常干活时那句"抱歉，这个文件不存在"里有抱歉、但你的话里没有挨骂信号，
不会响。反过来你骂了一句、它顶回来一句"这不算我的问题"，也不会响——没道歉就不放歌。

灵敏度可以在设置里调成「只要道歉就响」（只看第二条）。

### 第三条线：肥鱼自己判

关键词表总会漏——人骂人的花样是无穷的。所以留了一个工具 `guanyu_judge`，让肥鱼自己说：

```json
{ "scolded": true, "apologizing": true, "reason": "主人说'又错了'，我在开头认错" }
```

- `scolded` 与 `apologizing` 分开填，两个都为 true 才放歌；
- `scolded: true` + `apologizing: false` **不放歌，但记下这次判断**——这是它表达「这轮确实被骂了，但这次不怪我」的位置；
- 用 `reason` 留一句话依据，显示在设置页「上次」那一行。

自己判定优先：它触发之后 90 秒内，关键词线不再抢跑，避免一轮放两遍。设置页有单独开关
「允许肥鱼自己判定」（`selfJudge`），关掉后工具会拒绝（`refused: "self-judge-off"`）。


## 它会响几次

- 每次触发之间有冷却（默认 20 秒）。
- 每小时最多 12 次（默认）。
- 一轮只响一次：同一条回复里道十次歉也只放一遍。
- 子代理会话（`origin === 'subagent'`）直接排除，不会几个子代理一起合唱。
- 主开关默认**关闭**，装上不会突然出声。

## 设置页

`设置 → 关羽之歌`（插件自带的分区，不在别人的页面里挤）。

| 控件 | 落库字段 | 说明 |
| --- | --- | --- |
| 挨骂道歉时自动播放 | `enabled` | 主开关，默认 false |
| 灵敏度 | `mode` | `apology+scold`（默认）/ `apology` |
| 允许肥鱼自己判定 | `selfJudge` | 默认 true；关掉后 `guanyu_judge` 被拒 |
| 音量 | `volume` | 0–1，默认 0.7 |
| 播放时长（秒，0 = 整首） | `playSeconds` | 默认 0；按钟表时间停，夹在 0–600 |
| 倍速 | `rate` | 默认 1；拖动调，夹在 0.1–5.0、按 0.1 取整 |
| 模式 | `trackMode` | `pick`（挑选模式，默认）/ `random`（每次触发从**所有启用的曲目**——内置 + 自己传的——随机抽一首；抽中的那首记在 `currentTrack`，设置页「上次」那行能看到） |
| 曲目 | `track` | 挑选模式下放哪首：`guanyu`（默认《关羽之歌》）/ `see-you-again` / `zhu-zhi-hua` / `rickroll`（MV，会切背景）/ 自己传的 `c-…`；不认识的值回落到 `guanyu` |
| 我的曲目 | `custom` | 自己传的列表 `{id,title,kind,file,enabled}`；每行可改标题（失焦保存）、启停、删除（连文件） |
| 停用的内置曲目 | `muted` | 内置曲目 id 数组；停用后随机模式不抽它，挑选模式仍可指定 |
| 音高 | `pitchMode` | 默认 `keep`＝变速不变调（`<audio>.preservesPitch=true`）；`shift`＝关掉它，音高随倍速升（2× 高八度、4× 高两个八度） |
| 两次之间至少隔（秒） | `cooldownSec` | 默认 20 |
| 每小时最多（次） | `maxPerHour` | 默认 12 |
| 音频文件 | `audioPath` | 留空用插件自带的 |
| 试听一次 | — | 只让 `seq` +1，走的是真实的播放链路 |

配置存在 `~/.dsh/guanyu-song.json`，设置页底部会显示实际路径。

## 音频

自带的是 `assets/guanyu-song-audio.mp3`——曲目《关羽之歌》，赵季平为 2010 版电视剧《三国》所作配乐；
本仓库用的是 B 站 `BV16XdHYGExU` 那段（江濬《新三国"神曲"〈关羽之歌〉》，
<https://www.bilibili.com/video/BV16XdHYGExU>），1 分 20 秒、1,922,401 字节。
**源音轨只有 75 kbps**，转成 192k 只是封装变了，声音补不回来；要更好的版本在设置页填绝对路径。
版权归原作者与权利人，本仓库不主张任何权利；音频随仓库一起分发，也可以填 `audioPath` 换成你自己的文件。

想换别的一首（比如 B 站 3:14 那版赵季平的角色配乐）：
把文件放到任意本地路径 → 设置页「音频文件」填那个路径 → 生效路径会显示在下面一行。

## 自己传的曲目

设置页「我的曲目」里可以拖拽/选择文件上传，规则：

- 认的扩展名：音频 `mp3/wav/m4a/aac/ogg/oga/flac`，视频 `mp4/webm/mov/m4v/ogv`；按扩展名判类型（不看 MIME），不认识的直接 400 并把允许的扩展名列出来。
- 单个 ≤300 MB（超过 413）、最多 30 首（超过 409）。
- 落盘 `~/.dsh/guanyu-song-media/`，文件名 `<id>.<ext>`；`id` 形如 `c-<36 进制时间戳>-<6 位随机>`，只用来自动命名，和磁盘路径无关（`file` 字段只存文件名，挡掉路径穿越）。
- 传完就是一条普通曲目：挑选模式能选，随机模式的池子也包含它（除非停用）。
- 删一条会连磁盘文件一起删；如果删的正好是挑选模式选中的那首，回落 `guanyu`。内置曲目不能删，只能停用。

## 接口

| 路由 | 方法 | 说明 |
| --- | --- | --- |
| `/guanyu-song/state` | GET | 设置 + 曲目清单（`tracks`）+ 最近触发（`seq/at/reason/source`）+ 页面自报 |
| `/guanyu-song/media` | GET | `?track=<id>` 送媒资，按曲目给 `audio/mpeg` 或 `video/mp4`，支持 `Range`（206 / 416） |
| `/guanyu-song/audio` | GET | `/media` 的旧别名（0.2.x 页面还在用） |
| `/guanyu-song/client` | POST | 页面自报 `{v,stage,detail}`，只读状态，排障用 |
| `/guanyu-song/settings` | POST | JSON 局部更新 |
| `/guanyu-song/test` | POST | 试听一次（`seq`+1，`source=manual`） |
| `/guanyu-song/tracks` | POST | `{id,title?,enabled?}`；内置的只接受 `enabled`（写进 `muted`） |
| `/guanyu-song/tracks/upload` | POST | 请求体就是文件字节；`x-gs-name: <URI 编码的文件名>` |
| `/guanyu-song/tracks/delete` | POST | `{id}`，删记录 + 文件 |

一律 `cache-control: no-store`；非 JSON 的 POST 回 415。

## 已知边界

- **浏览器自动播放策略**：首次出声可能需要你先点一下页面（任意位置）。被拦时设置页会写一行红字说明，
  点一次之后本会话内不再拦。
- **检测靠轮询**：页面每 1.5 秒问一次宿主状态，最坏延迟 1.5 秒。为了不挤占主线程没有做成推送。
- **只认文本**：道歉措辞在 assistant 的正文流里找；纯工具调用、纯 thinking 不算。
- **第三条线要模型主动调**：`guanyu_judge` 不调就不走这条路；它判错了也算它的判断（这本来就是设计的一部分——
  留痕优先于拦它）。
- **不区分"真的错了"和"嘴上认错"**：这是刻意为之——它认的是语气，不是事实。

## 文件

```
guanyu-song/
  index.js            宿主：检测 + 五条路由 + 配置读写
  client.js           客户端：设置页 + 轮询 + <audio>
  package.json        dsh.bundle.patch / dsh.client / exports
  cordis.patch.yml    插一行 { id: dsh-guanyu-song }
  locale/zh.json      文案（title/description/detail 指到本文件）
  locale/en.json
  icon.svg
  assets/guanyu-song-audio.mp3
  assets/see-you-again-audio.mp3
  assets/zhu-zhi-hua-audio.mp3
  assets/rickroll-mv.mp4
  docs/DETAIL.md      本文件
```

路由都在 `/guanyu-song` 下：`state`（GET）、`media`（GET，支持 Range，返回 206；音频 `audio/mpeg`、MV `video/mp4`，`audio` 是它的旧别名）、
`settings`（POST，JSON 局部更新）、`test`（POST，把 `seq` +1 用于试听）。

## 卸载

设置里关掉即可静音；要彻底移除就把 `guanyu-song/` 目录删掉、再从 bundle 里摘掉那一行，
然后重启 App——不会留注册表项、不会留后台进程。
