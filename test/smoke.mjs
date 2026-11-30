// 无宿主冒烟测试：用桩 ctx 把 index.js 跑起来，验证检测逻辑与四条路由。
// 运行：ELECTRON_RUN_AS_NODE=1 "<DeepSeek Harness.exe>" test/smoke.mjs
// 会临时改 ~/.dsh/guanyu-song.json，结束后原样还原（原来没有就删掉）。
import { existsSync, readFileSync, unlinkSync, writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Readable, Writable } from 'node:stream';

const SETTINGS = join(homedir(), '.dsh', 'guanyu-song.json');
const backup = existsSync(SETTINGS) ? readFileSync(SETTINGS, 'utf8') : null;
// 自测从干净配置起步：否则"默认值"类断言会被本机正在用的设置带跑（曾经栽过一次）。
mkdirSync(dirname(SETTINGS), { recursive: true });
writeFileSync(SETTINGS, JSON.stringify({}, null, 2));

let pass = 0;
let fail = 0;
function ok(name, cond, extra = '') {
  if (cond) {
    pass += 1;
    console.log('PASS ' + name);
  } else {
    fail += 1;
    console.log('FAIL ' + name + (extra ? ' :: ' + extra : ''));
  }
}

function setCfg(patch) {
  mkdirSync(dirname(SETTINGS), { recursive: true });
  const base = existsSync(SETTINGS) ? JSON.parse(readFileSync(SETTINGS, 'utf8')) : {};
  writeFileSync(SETTINGS, JSON.stringify({ ...base, ...patch }, null, 2));
}

function fakeRes() {
  const out = { code: 0, headers: null, body: '' };
  return {
    out,
    writeHead(code, headers) {
      out.code = code;
      out.headers = headers;
    },
    end(body) {
      out.body = body == null ? '' : String(body);
    },
    on() {},
  };
}

// ---- 桩宿主 ----
const handlers = new Map();
const injected = [];
const tools = new Map();
const ctx = {
  on(type, fn) {
    handlers.set(type, fn);
    return () => handlers.delete(type);
  },
  inject(names, fn) {
    injected.push(fn);
  },
  effect(fn) {
    const dispose = fn();
    return typeof dispose === 'function' ? dispose : () => {};
  },
  tools: {
    register(tool) {
      tools.set(tool.name, tool);
      return () => tools.delete(tool.name);
    },
  },
};

const mod = await import(pathToFileURL(join(process.cwd(), 'index.js')).href);
mod.apply(ctx);

const routes = new Map();
const scope = {
  webServer: {
    register(route) {
      routes.set(route.path, route);
      return () => routes.delete(route.path);
    },
  },
};
for (const fn of injected) fn(scope);

const session = { id: 's1', header: { origin: 'user' } };
const say = (text, s = session) =>
  handlers.get('session/event')(s, { type: 'user/message', data: { content: [{ type: 'text', text }] } });
const frame = (f) => handlers.get('agent/assistant-stream')({ agent: { id: 's1' }, frame: f });
function turnStart(turn, attemptId = 'a' + turn) {
  frame({ type: 'start', attemptId, turn, attempt: 0, revision: 0 });
}
function delta(turn, text, attemptId = 'a' + turn) {
  frame({ type: 'chunk', attemptId, turn, attempt: 0, revision: 0, index: 0, time: 0, chunk: { type: 'text-delta', text } });
}
async function state() {
  const res = fakeRes();
  await routes.get('/guanyu-song/state').handler({ method: 'GET', headers: {} }, res);
  return JSON.parse(res.out.body);
}

// ---- 1. 默认关：什么也不响 ----
setCfg({ enabled: false });
ok('九条路由都挂上（state/media/audio/client/tracks×3/settings/test）', routes.size === 9, [...routes.keys()].join(','));
say('你又搞错了');
turnStart(1);
delta(1, '对不起，是我没检查');
ok('开关关闭时不响', (await state()).seq === 0);

// ---- 2. 开启后：道歉 + 挨骂 = 响一次 ----
setCfg({ enabled: true, mode: 'apology+scold', cooldownSec: 0, maxPerHour: 50 });
say('你怎么又漏了，这是返工第二次了');
turnStart(2);
delta(2, '对不起');
ok('道歉 + 挨骂触发', (await state()).seq === 1);
delta(2, '，是我没检查到位');
ok('同一轮不重复响', (await state()).seq === 1);

// ---- 3. 没挨骂：不响 ----
say('帮我看一下这个文件有没有问题');
turnStart(3);
delta(3, '抱歉，这个文件不存在');
ok('正常礼貌不误伤', (await state()).seq === 1);

// ---- 4. 挨骂但没道歉：不响 ----
say('你又搞错了');
turnStart(4);
delta(4, '这个其实不是我的问题，是接口返回空');
ok('没道歉不响', (await state()).seq === 1);

// ---- 5. 再来一轮：第二、三条消息还能响 ----
say('服了，改了半天还是错的');
turnStart(5);
delta(5, '我错了，我马上改');
ok('冷却过后再响一次', (await state()).seq === 2);

// ---- 6. 灵敏度切到「只要道歉」 ----
setCfg({ mode: 'apology' });
say('这个文件在哪');
turnStart(6);
delta(6, '不好意思，我先说明一下');
ok('apology 模式不看挨骂信号', (await state()).seq === 3);

// ---- 7. 子代理会话被排除 ----
const sub = { id: 's2', header: { origin: 'subagent' } };
say('你又搞错了', sub);
frame({ type: 'start', attemptId: 'a7', turn: 7 });
handlers.get('agent/assistant-stream')({ agent: { id: 's2' }, frame: { type: 'start', attemptId: 'a7', turn: 7 } });
handlers.get('agent/assistant-stream')({
  agent: { id: 's2' },
  frame: { type: 'chunk', attemptId: 'a7', turn: 7, chunk: { type: 'text-delta', text: '对不起，是我错了' } },
});
ok('子代理会话不响', (await state()).seq === 3);

// ---- 8. 试听 & 设置写回 ----
const testRes = fakeRes();
await routes.get('/guanyu-song/test').handler({ method: 'POST', headers: {} }, testRes);
ok('试听让 seq 前进', JSON.parse(testRes.out.body).seq === 4);

const savedRes = fakeRes();
await routes.get('/guanyu-song/settings').handler(
  { method: 'POST', headers: { 'content-type': 'application/json' }, [Symbol.asyncIterator]: async function* () { yield Buffer.from(JSON.stringify({ volume: 0.35, cooldownSec: 7 })); } },
  savedRes,
);
const saved = JSON.parse(savedRes.out.body);
ok('设置写回生效', saved.ok === true && saved.volume === 0.35 && saved.cooldownSec === 7, savedRes.out.body);
ok('设置落盘', JSON.parse(readFileSync(SETTINGS, 'utf8')).volume === 0.35);

const badRes = fakeRes();
await routes.get('/guanyu-song/settings').handler(
  { method: 'POST', headers: { 'content-type': 'text/plain' }, [Symbol.asyncIterator]: async function* () {} },
  badRes,
);
ok('非 JSON 请求被 415 挡住', badRes.out.code === 415);

// ---- 9. 第三条线：肥鱼自己判 ----
ok('注册了 guanyu_judge 工具', tools.has('guanyu_judge'));
const judge = tools.get('guanyu_judge');
setCfg({ enabled: true, cooldownSec: 0, selfJudge: true });
const base = (await state()).seq;
const t1 = await judge.execute({ scolded: true, apologizing: true, reason: '测试：挨骂且认错' });
ok('自己判定：挨骂 + 道歉 → 放一次', t1.fired === true && t1.seq === base + 1, JSON.stringify(t1));
const t2 = await judge.execute({ scolded: true, apologizing: false });
ok('自己判定：只挨骂不道歉 → 不放', t2.fired === false);
// 自己判过之后，关键词线 90 秒内让位
say('你又搞错了');
turnStart(9);
delta(9, '对不起，是我错了');
ok('自我判定后 90 秒内关键词不抢跑', (await state()).seq === base + 1);
setCfg({ selfJudge: false });
const t3 = await judge.execute({ scolded: true, apologizing: true });
ok('关掉自我判定后被拒', t3.ok === false && t3.refused === 'self-judge-off', JSON.stringify(t3));
setCfg({ selfJudge: true });

// ---- 10. 播放时长与倍速 ----
setCfg({ enabled: true, playSeconds: 25, rate: 1.5 });
const pr = await state();
ok('时长与倍速写进状态', pr.playSeconds === 25 && pr.rate === 1.5, JSON.stringify({ playSeconds: pr.playSeconds, rate: pr.rate }));
const clamped = (setCfg({ playSeconds: 9999, rate: 9 }), await state());
ok('越界的时长与倍速被夹回', clamped.playSeconds === 600 && clamped.rate === 5, JSON.stringify({ playSeconds: clamped.playSeconds, rate: clamped.rate }));
const tenth = (setCfg({ rate: 0.27 }), await state());
ok('倍速按 0.1 取整', tenth.rate === 0.3, JSON.stringify({ rate: tenth.rate }));

// ---- 11. 曲目与挑选/随机 ----
const list = (setCfg({ trackMode: 'pick', track: 'guanyu' }), await state());
ok('内置四首曲目（三音频一 MV）', Array.isArray(list.tracks) && list.tracks.length === 4, JSON.stringify(list.tracks));
ok('曲目带 kind 与「（音频）/（MV）」标注',
  list.tracks.filter((t) => t.kind === 'audio').length === 3
  && list.tracks.filter((t) => t.kind === 'video').length === 1
  && list.tracks.every((t) => /（(音频|MV)）$/.test(t.label)),
  JSON.stringify(list.tracks.map((t) => t.label)));
ok('默认挑选模式且是关羽之歌', list.trackMode === 'pick' && list.track === 'guanyu');
const badTrack = (setCfg({ track: 'nope' }), await state());
ok('不认识的曲目回落到关羽之歌', badTrack.track === 'guanyu', JSON.stringify({ track: badTrack.track }));
setCfg({ trackMode: 'random' });
const seen = new Set();
for (let i = 0; i < 60; i += 1) {
  await routes.get('/guanyu-song/test').handler({ method: 'POST', headers: {} }, fakeRes());
  seen.add((await state()).currentTrack);
}
ok('随机模式只在四首里抽', [...seen].every((id) => ['guanyu', 'see-you-again', 'zhu-zhi-hua', 'rickroll'].includes(id)), JSON.stringify([...seen]));
setCfg({ trackMode: 'pick', track: 'guanyu' });

// ---- 11b. 媒资路由：音频走 audio/mpeg，MV 走 video/mp4 且支持 Range ----
// 用真的 Writable 当 res：createReadStream().pipe(dest) 要求 dest 是流，桩对象会报 dest.once is not a function。
function callMedia(track, range) {
  return new Promise((resolve) => {
    const chunks = [];
    const sink = new Writable({
      write(chunk, _enc, cb) { chunks.push(Buffer.from(chunk)); cb(); },
    });
    sink.writeHead = function (code, headers) { this.statusCode = code; this.headers = headers ?? {}; return this; };
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve({ code: sink.statusCode ?? 200, headers: sink.headers ?? {}, bytes: chunks.reduce((n, b) => n + b.length, 0) });
    };
    sink.on('finish', finish);
    sink.on('close', finish);
    Promise.resolve(routes.get('/guanyu-song/media').handler(
      { method: 'GET', url: '/guanyu-song/media?track=' + track, headers: { range } },
      sink,
    )).catch((error) => { if (!settled) { settled = true; resolve({ code: 0, headers: {}, body: String(error && error.message) }); } });
    setTimeout(finish, 4000);
  });
}
{
  const audio = await callMedia('guanyu', 'bytes=0-1023');
  ok('音频路由回 audio/mpeg + 206', audio.code === 206 && String(audio.headers['content-type']).startsWith('audio/mpeg'), JSON.stringify(audio).slice(0, 220));
  ok('音频 Range 只送回 1024 字节', audio.bytes === 1024, JSON.stringify({ bytes: audio.bytes }));
  const mv = await callMedia('rickroll', 'bytes=0-1023');
  ok('MV 路由回 video/mp4 + 206', mv.code === 206 && String(mv.headers['content-type']).startsWith('video/mp4'), JSON.stringify(mv).slice(0, 220));
  ok('MV 的 content-range 指向整段文件', Number(String(mv.headers['content-range'] ?? '').split('/').pop()) > 10 * 1024 * 1024, String(mv.headers['content-range']));
}

// ---- 12. 变速音高模式 ----
const pitchDefault = (setCfg({}), await state());
ok('默认变速不变调', pitchDefault.pitchMode === 'keep', JSON.stringify({ pitchMode: pitchDefault.pitchMode }));
const pitchShift = (setCfg({ pitchMode: 'shift' }), await state());
ok('可以切成变调', pitchShift.pitchMode === 'shift');
const pitchBad = (setCfg({ pitchMode: 'nope' }), await state());
ok('不认识的音高模式回落到不变调', pitchBad.pitchMode === 'keep');
setCfg({ playSeconds: 0, rate: 1 });


// ---- 13. 自己上传的曲目：传 → 列表 → 播放 → 停用 → 改名 → 删 ----
const fakeAudio = Buffer.alloc(4096, 7);
function upload(name, buf) {
  const req = Readable.from([buf]);
  req.method = 'POST';
  req.headers = { 'x-gs-name': encodeURIComponent(name) };
  const res = fakeRes();
  return Promise.resolve(routes.get('/guanyu-song/tracks/upload').handler(req, res)).then(() => JSON.parse(res.out.body));
}
function postJson(path, body) {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]);
  req.method = 'POST';
  req.headers = { 'content-type': 'application/json' };
  const res = fakeRes();
  return Promise.resolve(routes.get(path).handler(req, res)).then(() => JSON.parse(res.out.body));
}
{
  const bad = await upload('notes.txt', Buffer.from('hello'));
  ok('不认的文件类型被拒（带上允许的扩展名）', bad.ok === false && /不认这种文件/.test(String(bad.error)), JSON.stringify(bad).slice(0, 200));

  const up = await upload('我的测试音频.mp3', fakeAudio);
  ok('上传成功并进入清单', up.ok === true && up.tracks.length === 5 && up.tracks[4].title === '我的测试音频', JSON.stringify(up.tracks.map((t) => t.title)));
  const mine = up.tracks[4];
  ok('上传的标成音频、默认启用、文件落在 customDir', mine.kind === 'audio' && mine.enabled === true && existsSync(join(up.customDir, mine.file)), JSON.stringify(mine));
  ok('上传的文件字节一致', existsSync(join(up.customDir, mine.file)) && readFileSync(join(up.customDir, mine.file)).length === fakeAudio.length);

  const play = await callMedia(mine.id, 'bytes=0-1023');
  ok('自己传的音频也能走媒资路由（audio/mpeg + 206）', play.code === 206 && play.bytes === 1024 && String(play.headers['content-type']).startsWith('audio/mpeg'), JSON.stringify(play).slice(0, 200));

  // 停用后随机模式不应该抽到它
  const off = await postJson('/guanyu-song/tracks', { id: mine.id, enabled: false });
  const offRow = off.tracks.find((t) => t.id === mine.id);
  ok('停用后列表里标记为已停用', off.ok === true && offRow && offRow.enabled === false && /已停用/.test(offRow.label), JSON.stringify(offRow));
  setCfg({ trackMode: 'random' });
  let hitOff = false;
  for (let i = 0; i < 200; i += 1) {
    await routes.get('/guanyu-song/test').handler({ method: 'POST', headers: {} }, fakeRes());
    if ((await state()).currentTrack === mine.id) hitOff = true;
  }
  ok('停用的曲目不参与随机（200 次没抽到）', hitOff === false);
  setCfg({ trackMode: 'pick', track: mine.id });
  const pickMine = await state();
  // 注意：currentTrack 是"最近一次真放的那首"（上一段随机抽过），配置项看 track。
  ok('停用的曲目仍可在挑选模式里指定', pickMine.track === mine.id, JSON.stringify({ track: pickMine.track, currentTrack: pickMine.currentTrack }));

  const renamed = await postJson('/guanyu-song/tracks', { id: mine.id, title: '改过的名字', enabled: true });
  ok('可以改标题并重新启用', renamed.tracks.find((t) => t.id === mine.id)?.title === '改过的名字');

  const del = await postJson('/guanyu-song/tracks/delete', { id: mine.id });
  ok('删除后清单回到四首', del.ok === true && del.tracks.length === 4);
  ok('删除会连文件一起删掉', !existsSync(join(del.customDir, mine.file)));
  const delBuiltin = await postJson('/guanyu-song/tracks/delete', { id: 'guanyu' });
  ok('内置曲目不能删，只能停用', delBuiltin.ok === false && /内置曲目不能删/.test(String(delBuiltin.error)), JSON.stringify(delBuiltin).slice(0, 160));
  const delMissing = await postJson('/guanyu-song/tracks/delete', { id: 'c-nope-0' });
  ok('删不存在的曲目报 404 语义', delMissing.ok === false, JSON.stringify(delMissing).slice(0, 160));
  setCfg({ track: 'guanyu', trackMode: 'pick' });
}

// ---- 还原现场 ----
if (backup === null) {
  if (existsSync(SETTINGS)) unlinkSync(SETTINGS);
} else {
  writeFileSync(SETTINGS, backup);
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
