// guanyu-song, browser half.
//
// 设置页（设置 → 关羽之歌）：一个主开关、灵敏度、音量、冷却、每小时上限、音频路径、试听。
// 自动播放由这里负责：每 1.5s 问一次宿主路由 /guanyu-song/state，seq 变了就放一次。
// 检测在宿主侧（见 index.js）——客户端看不到消息流，只能看宿主算好的结果。
window.__ModuleLoader__.load({
  id: 'dsh-guanyu-song',
  factory: (require) => {
    var react = null;
    function R() {
      if (react === null) react = require('react');
      return react;
    }

    var ROUTE = '/guanyu-song';
    var STYLE_ID = 'guanyu-song-style';

    // 只用主题 token（字面色是旧宿主的兜底），跟设置页其余控件同一套观感。
    var CSS = [
      '.gs-page{display:flex;flex-direction:column;gap:12px;padding:4px 0 8px;max-width:760px;color:var(--dsw-alias-label-primary,#1f2329);font-size:13px;line-height:1.55}',
      '.gs-lead{margin:0;color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.gs-card{display:flex;gap:14px;align-items:flex-start;justify-content:space-between;padding:13px 15px;border:1px solid var(--dsw-alias-border-l1,#e3e6eb);border-radius:10px;background:var(--dsw-alias-bg-overlay,#fff)}',
      '.gs-card+.gs-card{margin-top:0}',
      '.gs-main{display:flex;flex-direction:column;gap:3px;min-width:0}',
      '.gs-title{font-weight:600;display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
      '.gs-desc{color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.gs-hint{color:var(--dsw-alias-label-tertiary,#8b93a1);font-size:12px;word-break:break-all}',
      '.gs-pill{font-size:11px;font-weight:500;padding:1px 8px;border-radius:999px;border:1px solid transparent}',
      '.gs-pill.on{color:#1a7f37;background:rgba(26,127,55,.12);border-color:rgba(26,127,55,.25)}',
      '.gs-pill.off{color:#8b93a1;background:rgba(139,147,161,.12);border-color:rgba(139,147,161,.25)}',
      'body[data-ds-dark-theme] .gs-pill.on{color:#4ade80;background:rgba(74,222,128,.14);border-color:rgba(74,222,128,.32)}',
      'body[data-ds-dark-theme] .gs-pill.off{color:#c3c9d1;background:rgba(195,201,209,.14);border-color:rgba(195,201,209,.28)}',
      '.gs-acts{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:2px}',
      '.gs-act{font:inherit;font-size:12px;padding:3px 11px;border-radius:6px;cursor:pointer;border:1px solid var(--dsw-alias-border-l1,#d0d5dd);background:var(--dsw-alias-bg-overlay,#fff);color:inherit}',
      '.gs-act[disabled]{opacity:.5;cursor:not-allowed}',
      '.gs-act.gs-act-on{border-color:var(--dsw-alias-accent,#356b78);box-shadow:inset 0 0 0 1px var(--dsw-alias-accent,#356b78)}',
      '.gs-field{display:flex;flex-direction:column;gap:5px;width:100%;max-width:300px}',
      '.gs-label{font-size:12px;color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.gs-input,.gs-select{font:inherit;font-size:12px;height:28px;padding:0 8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1,#d0d5dd);background:var(--dsw-alias-bg-overlay,#fff);color:inherit;box-sizing:border-box;width:100%}',
      '.gs-range{width:100%;accent-color:var(--dsw-alias-accent,#4d7cfe)}',
      '.gs-foot{color:var(--dsw-alias-label-tertiary,#8b93a1);font-size:12px;margin:0}',
      '.gs-warn{color:#b42318;font-size:12px}',
      // ---- 我的曲目（上传 / 清单）----
      '.gs-file{display:none}',
      '.gs-filelabel{display:inline-flex;align-items:center;gap:6px}',
      '.gs-rows{display:flex;flex-direction:column;gap:6px;margin-top:4px}',
      '.gs-row{display:flex;gap:10px;align-items:center;padding:5px 0;border-top:1px solid var(--dsw-alias-border-l1,#e9ecf1)}',
      '.gs-row:first-child{border-top:none}',
      '.gs-row-name{display:flex;align-items:center;gap:6px;min-width:0;flex:1;word-break:break-all}',
      '.gs-row-input{max-width:230px}',
      // ---- MV 背景层 ----
      // 铺在整窗最底下（z-index:-1），把应用底色临时改成透明才看得见；播完把底色还原。
      '.gs-mv{position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;background:#000;opacity:0;transition:opacity .45s ease}',
      '.gs-mv.gs-mv-on{opacity:1}',
      '.gs-mv>[data-gs-video]{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:brightness(.52) saturate(.92) blur(1.5px)}',
      '.gs-mv>[data-gs-scrim]{position:absolute;inset:0;background:rgba(8,11,15,.42)}',
      'html[data-gs-mv] body{background:transparent!important}',
    ].join('\n');

    function ensureStyle() {
      if (typeof document === 'undefined') return;
      var el = document.getElementById(STYLE_ID);
      if (el) {
        if (el.textContent !== CSS) el.textContent = CSS;
        return;
      }
      el = document.createElement('style');
      el.id = STYLE_ID;
      el.textContent = CSS;
      document.head.appendChild(el);
    }

    // ---- 共享状态：一个轮询器，设置页订阅它 ----
    var state = null;
    var subs = [];
    // 用触发时刻 at 判断"有没有新的一次"，不用 seq：插件重挂后 seq 会从头数，
    // 页面里留着旧 seq 的客户端就会一直等不到"变大"。
    var lastAt = null;
    var audio = null;
    var stopTimer = null;
    var notice = '';

    function emit() {
      var snapshot = state;
      subs.slice().forEach(function (fn) {
        try {
          fn(snapshot);
        } catch (error) {
          console.warn('[guanyu-song] panel update failed: ' + error);
        }
      });
    }

    function call(path, method, body) {
      return fetch(ROUTE + path, {
        method: method,
        headers: body ? { 'content-type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
      }).then(function (res) {
        return res.json().then(function (data) {
          return { status: res.status, data: data };
        });
      });
    }

    // ---- 出声：用 <audio> 元素，保住音高 ----
    // WebAudio 的 playbackRate 是重采样：4× 会变成花栗鼠（音高跟着升）。
    // <audio> 元素的 playbackRate 走浏览器的变速不变调（WSOLA），尖不尖的差别就在这。
    var primed = false;
    var manualAt = 0;

    // 自动放歌发生在轮询回调里，没有用户手势。先趁任意一次真实点击用静音播一下，
    // 把这条媒体元素"喂"给浏览器的自动播放策略，之后音量打开也能放。
    function prime() {
      if (primed) return;
      try {
        var warm = new Audio(mediaUrl((state && state.currentTrack) || 'guanyu'));
        warm.muted = true;
        var started = warm.play();
        if (started && typeof started.then === 'function') {
          started.then(function () {
            try {
              warm.pause();
              warm.removeAttribute('src');
            } catch (error) {
              /* 元素丢了也无所谓 */
            }
            primed = true;
          }).catch(function () {
            primed = false;
          });
        }
      } catch (error) {
        primed = false;
      }
      // MV 曲目也提前喂一次（静音）：否则轮询回调里那次带声音的 play() 会被策略拦掉。
      try {
        var list = state && Array.isArray(state.tracks) ? state.tracks : [];
        var videoTrack = null;
        for (var i = 0; i < list.length; i += 1) if (list[i].kind === 'video') videoTrack = list[i];
        if (videoTrack) {
          ensureMv();
          mvVideo.muted = true;
          mvVideo.preload = 'auto';
          mvVideo.src = mediaUrl(videoTrack.id);
          var vstarted = mvVideo.play();
          if (vstarted && typeof vstarted.then === 'function') {
            vstarted.then(function () {
              try {
                mvVideo.pause();
                mvVideo.currentTime = 0;
                mvVideo.muted = false;
              } catch (error) {
                /* 忽略 */
              }
            }).catch(function () {
              mvVideo.muted = false;
            });
          }
        }
      } catch (error) {
        /* 喂不上就算了，真播时再报 */
      }
    }

    function unlock() {
      prime();
    }

    function stopCurrent() {
      if (stopTimer) {
        clearTimeout(stopTimer);
        stopTimer = null;
      }
      if (audio) {
        try {
          audio.pause();
        } catch (error) {
          /* 已经停了 */
        }
      }
      stopMv();
    }

    function mediaUrl(trackId) {
      return ROUTE + '/media?track=' + encodeURIComponent(trackId) + '&t=' + Date.now();
    }

    // 页面自报：宿主把它记在 /state.client 里。排障时能一眼看出"新客户端有没有加载、MV 卡在哪一步"。
    var CLIENT_VERSION = '0.4.0';
    function report(stage, detail) {
      try {
        call('/client', 'POST', { v: CLIENT_VERSION, stage: stage, detail: detail || '' }).catch(function () {});
      } catch (error) {
        /* 上报失败不影响播放 */
      }
    }

    function trackMeta(trackId) {
      var list = state && Array.isArray(state.tracks) ? state.tracks : [];
      for (var i = 0; i < list.length; i += 1) if (list[i].id === trackId) return list[i];
      return null;
    }

    // ---- MV 曲目：把这段视频临时铺成整窗背景，播完（或到时长）还原 ----
    var mvLayer = null;
    var mvVideo = null;
    var mvTimer = null;
    var mvPrevBase = null;
    var mvActive = false;
    /** 被临时清掉底色的元素（原值，收尾时逐条还原）。 */
    var mvPaint = [];

    // 宿主的底色不一定挂在 html/body 上：可能在某层 wrapper 的 background-color，也可能是渐变图。
    // 与其猜选择器，不如动手前把"大的不透明块"全找出来，临时清掉、收尾时原样写回。
    function clearPaint() {
      var touched = [];
      function consider(el) {
        if (!el || el === mvLayer || touched.indexOf(el) >= 0) return;
        var cs = null;
        try { cs = window.getComputedStyle(el); } catch (error) { return; }
        if (!cs) return;
        var bg = cs.backgroundColor;
        var img = cs.backgroundImage;
        var opaque = bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent';
        var hasImage = img && img !== 'none';
        if (!opaque && !hasImage) return;
        touched.push(el);
        mvPaint.push({
          el: el,
          bg: el.style.getPropertyValue('background-color'),
          bgPri: el.style.getPropertyPriority('background-color'),
          img: el.style.getPropertyValue('background-image'),
          imgPri: el.style.getPropertyPriority('background-image'),
        });
        el.style.setProperty('background-color', 'transparent', 'important');
        if (hasImage) el.style.setProperty('background-image', 'none', 'important');
      }
      // 1) 从内容区一路往上（含 html）
      var el = document.getElementById('root') || document.body;
      var guard = 0;
      while (el && guard < 60) {
        consider(el);
        el = el.parentElement;
        guard += 1;
      }
      // 2) 页面上覆盖整屏的大块（有的主题单独铺一层背景）
      var w = window.innerWidth || 0;
      var h = window.innerHeight || 0;
      if (w > 0 && h > 0) {
        var all = document.body ? document.body.getElementsByTagName('*') : [];
        for (var i = 0; i < all.length && touched.length < 40; i += 1) {
          var node = all[i];
          if (!node || node === mvLayer || node.contains(mvLayer)) continue;
          var rect = null;
          try { rect = node.getBoundingClientRect(); } catch (error) { continue; }
          if (!rect || rect.width < w * 0.5 || rect.height < h * 0.4) continue;
          consider(node);
        }
      }
      return touched.length;
    }

    function restorePaint() {
      mvPaint.forEach(function (item) {
        try {
          if (item.bg) item.el.style.setProperty('background-color', item.bg, item.bgPri || '');
          else item.el.style.removeProperty('background-color');
          if (item.img) item.el.style.setProperty('background-image', item.img, item.imgPri || '');
          else if (item.img !== '') item.el.style.removeProperty('background-image');
        } catch (error) {
          /* 元素已卸载 */
        }
      });
      mvPaint = [];
    }

    function ensureMv() {
      if (mvLayer && mvLayer.isConnected) return mvLayer;
      mvLayer = document.createElement('div');
      mvLayer.className = 'gs-mv';
      mvVideo = document.createElement('video');
      mvVideo.setAttribute('data-gs-video', '');
      mvVideo.playsInline = true;
      mvVideo.preload = 'auto';
      var scrim = document.createElement('div');
      scrim.setAttribute('data-gs-scrim', '');
      mvLayer.appendChild(mvVideo);
      mvLayer.appendChild(scrim);
      document.body.appendChild(mvLayer);
      return mvLayer;
    }

    function restoreBase() {
      var root = document.documentElement;
      try { restorePaint(); } catch (error) { /* 清场失败也要继续还原 */ }
      root.removeAttribute('data-gs-mv');
      try {
        if (mvPrevBase) root.style.setProperty('--dsw-alias-bg-base', mvPrevBase);
        else root.style.removeProperty('--dsw-alias-bg-base');
      } catch (error) {
        /* 样式表不认这个变量也无所谓 */
      }
      mvPrevBase = null;
    }

    function stopMv() {
      if (mvTimer) {
        clearTimeout(mvTimer);
        mvTimer = null;
      }
      if (mvVideo) {
        try {
          mvVideo.pause();
        } catch (error) {
          /* 已经停了 */
        }
      }
      if (mvActive) {
        mvActive = false;
        restoreBase();
        report('mv-stop', 'restored');
      }
      if (mvLayer) mvLayer.classList.remove('gs-mv-on');
    }

    function playMv(snapshot, trackId, rate, secs, keepPitch, volume) {
      ensureMv();
      var root = document.documentElement;
      if (!mvActive) {
        mvPrevBase = root.style.getPropertyValue('--dsw-alias-bg-base') || null;
        mvActive = true;
      }
      root.style.setProperty('--dsw-alias-bg-base', 'transparent');
      root.setAttribute('data-gs-mv', '1');
      clearPaint();
      mvVideo.src = mediaUrl(trackId);
      mvVideo.volume = volume;
      mvVideo.preservesPitch = keepPitch;
      mvVideo.webkitPreservesPitch = keepPitch;
      mvVideo.mozPreservesPitch = keepPitch;
      mvVideo.playbackRate = rate;
      mvLayer.classList.add('gs-mv-on');
      mvVideo.onended = function () {
        report('mv-ended', trackId);
        stopMv();
      };
      report('mv-start', trackId);
      var started = mvVideo.play();
      if (started && typeof started.catch === 'function') {
        started.then(function () {
          report('mv-playing', trackId);
        }).catch(function (error) {
          var why = error && error.message ? error.message : String(error);
          report('mv-blocked', why);
          notice = '浏览器拦了自动播放（' + why + '），背景没切、点一次页面后再试。';
          stopMv();
          emit();
        });
      }
      if (secs > 0) {
        mvTimer = setTimeout(function () {
          mvTimer = null;
          stopMv();
        }, secs * 1000);
      }
    }

    function play(snapshot) {
      var track = snapshot && snapshot.currentTrack ? snapshot.currentTrack : 'guanyu';
      var volume = typeof snapshot.volume === 'number' ? snapshot.volume : 0.7;
      var rate = typeof snapshot.rate === 'number' && snapshot.rate > 0 ? snapshot.rate : 1;
      var secs = typeof snapshot.playSeconds === 'number' ? snapshot.playSeconds : 0;
      stopCurrent();
      // 变速不变调：三个前缀都写，Chromium / WebKit / 老 Gecko 各认一个。
      // 设置里切到"变调"时把这三个关掉，就是老式快放（音高跟着升）。
      var keepPitch = snapshot && snapshot.pitchMode !== 'shift';
      var meta = trackMeta(track);
      if (meta && meta.kind === 'video') {
        playMv(snapshot, track, rate, secs, keepPitch, volume);
        return;
      }
      try {
        if (!audio) {
          audio = new Audio();
          audio.preload = 'auto';
        }
        audio.src = mediaUrl(track);
        audio.volume = volume;
        audio.preservesPitch = keepPitch;
        audio.webkitPreservesPitch = keepPitch;
        audio.mozPreservesPitch = keepPitch;
        audio.playbackRate = rate;
        var started = audio.play();
        if (started && typeof started.catch === 'function') {
          started.catch(function (error) {
            notice = '浏览器拦了自动播放（' + (error && error.message ? error.message : '需要先点一下页面') + '），点一次页面后再试。';
            emit();
          });
        }
        if (secs > 0) {
          stopTimer = setTimeout(function () {
            try {
              audio.pause();
            } catch (error) {
              /* 已经停了 */
            }
            stopTimer = null;
          }, secs * 1000);
        }
      } catch (error) {
        notice = '播放失败：' + error;
        emit();
      }
    }

    function poll() {
      return call('/state', 'GET')
        .then(function (res) {
          if (!res || res.status !== 200 || !res.data || res.data.ok !== true) return;
          var next = res.data;
          var at = typeof next.at === 'number' && next.at > 0 ? next.at : null;
          // 首轮 lastAt 是 null：把"从没有触发过"到"刚触发"也算一次跳变，否则页面加载后的第一次永远被吞掉。
          var bumped = at !== null && (lastAt === null ? Date.now() - at < 10000 : at > lastAt);
          lastAt = at;
          state = next;
          emit();
          if (bumped && next.enabled === true) {
            // 手动试听那一刻已经在手势里起播了，这里别再放一遍。
            if (!(next.source === 'manual' && Date.now() - manualAt < 4000)) play(next);
          }
        })
        .catch(function () {
          /* 宿主路由还没起来：下一个周期再问 */
        });
    }

    // 设置页里的每个动作都先打宿主，再把宿主回执当成新的真值。
    function save(patch) {
      return call('/settings', 'POST', patch).then(function (res) {
        if (!res || res.status !== 200 || !res.data || res.data.ok !== true) {
          notice = '保存失败：' + ((res && res.data && res.data.error) || res && res.status || '未知错误');
          emit();
          return;
        }
        notice = '';
        state = res.data;
        emit();
      }).catch(function (error) {
        notice = '保存失败：' + error;
        emit();
      });
    }

    function Switch(props) {
      var h = R().createElement;
      var on = props.on === true;
      var disabled = props.disabled === true;
      return h('button', {
        type: 'button',
        role: 'switch',
        'aria-checked': on,
        'aria-label': props.label || '',
        disabled: disabled,
        onClick: disabled ? undefined : props.onClick,
        style: {
          position: 'relative', flex: 'none', width: 44, height: 24, padding: 0,
          borderRadius: 12, border: 'none', cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.45 : 1,
          background: on ? 'var(--dsw-alias-accent,#4d7cfe)' : 'var(--dsw-alias-border-l1,#c9cfd8)',
          transition: 'background .15s ease,opacity .15s ease',
        },
      }, h('span', {
        style: {
          position: 'absolute', top: 3, left: on ? 23 : 3, width: 18, height: 18,
          borderRadius: 9, background: '#fff', boxShadow: '0 1px 2px rgba(0,0,0,.28)',
          transition: 'left .15s ease',
        },
      }));
    }

    function when(ms) {
      if (!ms) return '还没响过';
      var d = new Date(ms);
      var pad = function (n) { return (n < 10 ? '0' : '') + n; };
      return pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    }

    function sourceLabel(source) {
      if (source === 'self') return '肥鱼自己判的';
      if (source === 'keyword') return '关键词命中';
      if (source === 'manual') return '试听';
      return '原因未记录';
    }

    // 自己传一首：文件原始字节直接当请求体，文件名走头，省掉 multipart。
    function uploadTrack(file) {
      return fetch(ROUTE + '/tracks/upload', {
        method: 'POST',
        headers: { 'x-gs-name': encodeURIComponent(file.name) },
        body: file,
      }).then(function (res) {
        return res.json().then(function (data) { return { status: res.status, data: data }; });
      });
    }

    // 改标题 / 启停 / 删除：都走同一个回执口径（宿主回的 state 就是新真值）。
    function trackAction(path, body) {
      return call(path, 'POST', body).then(function (res) {
        if (!res || res.status !== 200 || !res.data || res.data.ok !== true) {
          notice = '操作失败：' + ((res && res.data && res.data.error) || (res && res.status) || '未知错误');
          emit();
          return;
        }
        notice = '';
        state = res.data;
        emit();
      }).catch(function (error) {
        notice = '操作失败：' + error;
        emit();
      });
    }

    function Panel() {
      var h = R().createElement;
      var pair = R().useState(state);
      var view = pair[0];
      var setView = pair[1];
      var draftPair = R().useState({ cooldownSec: '', maxPerHour: '', audioPath: '', playSeconds: '' });
      // 上传中的提示（"上传中 2/3：xxx.mp4"）：空串 = 没在传。
      var upPair = R().useState('');
      var uploadNote = upPair[0];
      var setUploadNote = upPair[1];
      var draft = draftPair[0];
      var setDraft = draftPair[1];

      R().useEffect(function () {
        var fn = function (next) { setView(next); };
        subs.push(fn);
        if (state) setView(state);
        poll();
        return function () {
          var i = subs.indexOf(fn);
          if (i >= 0) subs.splice(i, 1);
        };
      }, []);

      var s = view || {};
      var enabled = s.enabled === true;
      var coldown = draft.cooldownSec !== '' ? draft.cooldownSec : (s.cooldownSec == null ? '' : String(s.cooldownSec));
      var cap = draft.maxPerHour !== '' ? draft.maxPerHour : (s.maxPerHour == null ? '' : String(s.maxPerHour));
      var path = draft.audioPath !== '' ? draft.audioPath : (s.audioPath || '');
      var dur = draft.playSeconds !== '' ? draft.playSeconds : (s.playSeconds == null ? '0' : String(s.playSeconds));
      var rateValue = typeof s.rate === 'number' ? String(s.rate) : '1';
      var trackMode = s.trackMode === 'random' ? 'random' : 'pick';
      var pitchMode = s.pitchMode === 'shift' ? 'shift' : 'keep';
      var trackId = typeof s.track === 'string' && s.track ? s.track : 'guanyu';
      var tracks = Array.isArray(s.tracks) && s.tracks.length
        ? s.tracks
        : [
          { id: 'guanyu', title: '关羽之歌', kind: 'audio', builtin: true, enabled: true, label: '关羽之歌（音频）', file: 'guanyu-song-audio.mp3' },
          { id: 'see-you-again', title: 'See You Again', kind: 'audio', builtin: true, enabled: true, label: 'See You Again（音频）', file: 'see-you-again-audio.mp3' },
          { id: 'zhu-zhi-hua', title: '竹之花', kind: 'audio', builtin: true, enabled: true, label: '竹之花（音频）', file: 'zhu-zhi-hua-audio.mp3' },
          { id: 'rickroll', title: 'Never Gonna Give You Up', kind: 'video', builtin: true, enabled: true, label: 'Never Gonna Give You Up（MV）', file: 'rickroll-mv.mp4' },
        ];
      var selMeta = null;
      for (var ti = 0; ti < tracks.length; ti += 1) if (tracks[ti].id === trackId) selMeta = tracks[ti];
      var lastTitle = s.currentTitle || '关羽之歌';

      return h('div', { className: 'gs-page' },
        h('p', { className: 'gs-lead' },
          '肥鱼挨骂、开口道歉的时候，自动放一段《关羽之歌》——"关二爷，保佑他别再审我了"。检测在宿主侧做，放歌在页面里做，开关就是下面这个。'),

        h('div', { className: 'gs-card' },
          h('div', { className: 'gs-main' },
            h('div', { className: 'gs-title' },
              '挨骂道歉时自动播放',
              h('span', { className: 'gs-pill ' + (enabled ? 'on' : 'off') }, enabled ? '已开启' : '已关闭')),
            h('div', { className: 'gs-desc' },
              '判定 = 回复开头在道歉（对不起/抱歉/我错了/是我的问题…）+ 这一轮你的话里有挨骂信号。两样都成立才响，避免"抱歉这个文件不存在"这种正常礼貌被误伤。'),
            h('div', { className: 'gs-acts' },
              h('button', {
                type: 'button', className: 'gs-act',
                onClick: function () {
                  // 先在手势里起播（浏览器只认这一下），再让宿主记一次、把状态同步回来。
                  manualAt = Date.now();
                  play(state);
                  call('/test', 'POST', {}).then(function (res) {
                    if (res && res.data) { state = res.data; emit(); }
                  }).catch(function () {});
                },
              }, '试听一次'),
              h('span', { className: 'gs-hint' },
                '上次：' + when(s.at) + (s.reason ? '（' + s.reason + '）' : '') + ' · ' + sourceLabel(s.source)
                + ' · 《' + lastTitle + '》'
                + ' · 本小时 ' + (s.hourCount || 0) + '/' + (s.maxPerHour || '-'))),
            notice ? h('div', { className: 'gs-warn' }, notice) : null),
          h(Switch, {
            on: enabled, label: '挨骂道歉时自动播放',
            onClick: function () { save({ enabled: !enabled }); },
          })),

        h('div', { className: 'gs-card' },
          h('div', { className: 'gs-main' },
            h('div', { className: 'gs-title' }, '灵敏度'),
            h('div', { className: 'gs-desc' }, '只认道歉最安静；道歉+挨骂更准，但你说得比较客气时可能不响。'),
            h('select', {
              className: 'gs-select',
              value: s.mode === 'apology' ? 'apology' : 'apology+scold',
              onChange: function (e) { save({ mode: e.target.value }); },
            },
              h('option', { value: 'apology+scold' }, '道歉 + 挨骂（推荐）'),
              h('option', { value: 'apology' }, '只要道歉就响'))),
          null),

        h('div', { className: 'gs-card' },
          h('div', { className: 'gs-main' },
            h('div', { className: 'gs-title' }, '允许肥鱼自己判定'),
            h('div', { className: 'gs-desc' }, '关键词表总会漏——人骂人的花样是无穷的。开着的时候，肥鱼可以在回复里调 guanyu_judge，用一句话说清「这轮挨骂了、我在道歉」，也算一次触发。它也可以只记「挨骂了但这次不怪我」，不放歌。'),
            h('div', { className: 'gs-hint' }, '两条线同时成立时，自己判定优先，90 秒内关键词不再抢跑。')),
          h(Switch, {
            on: s.selfJudge !== false, label: '允许肥鱼自己判定',
            onClick: function () { save({ selfJudge: s.selfJudge === false }); },
          })),

        h('div', { className: 'gs-card' },
          h('div', { className: 'gs-main' },
            h('div', { className: 'gs-title' }, '音量 ', h('span', { className: 'gs-hint' }, Math.round((s.volume == null ? 0.7 : s.volume) * 100) + '%')),
            h('input', {
              className: 'gs-range', type: 'range', min: 0, max: 100, step: 5,
              value: Math.round((s.volume == null ? 0.7 : s.volume) * 100),
              onChange: function (e) {
                var v = Number(e.target.value) / 100;
                state = Object.assign({}, state, { volume: v });
                emit();
              },
              onPointerUp: function (e) { save({ volume: Number(e.target.value) / 100 }); },
            })),
          null),

        h('div', { className: 'gs-card' },
          h('div', { className: 'gs-main' },
            h('div', { className: 'gs-title' }, '放哪一首'),
            h('div', { className: 'gs-desc' }, '挑选模式固定放下面选中的那首（默认《关羽之歌》）；随机模式每次触发从「启用着的那几首」里抽——内置的、自己传的都算一个池子，停用的不参与，抽到哪首看上面「上次」那行。'),
            h('div', { className: 'gs-acts' },
              h('label', { className: 'gs-field' },
                h('span', { className: 'gs-label' }, '模式'),
                h('select', {
                  className: 'gs-select',
                  value: trackMode,
                  onChange: function (e) { save({ trackMode: e.target.value }); },
                },
                  h('option', { value: 'pick' }, '挑选模式（默认）'),
                  h('option', { value: 'random' }, '随机模式'))),
              h('label', { className: 'gs-field' },
                h('span', { className: 'gs-label' }, '曲目'),
                h('select', {
                  className: 'gs-select',
                  value: trackId,
                  disabled: trackMode === 'random',
                  onChange: function (e) { save({ track: e.target.value }); },
                },
                  tracks.map(function (t) {
                    return h('option', { key: t.id, value: t.id }, t.label || t.title);
                  })))),
            h('div', { className: 'gs-hint' }, '标着（MV）的那首不出声卡：触发时把它临时铺成这个窗口的背景，放完（或到时长）自动还原；音频与 MV 共用同一套时长、倍速、音高设置。'),
            selMeta && selMeta.kind === 'video'
              ? h('div', { className: 'gs-hint' }, '当前曲目：' + (selMeta.file || '') + ' —— 会切背景。')
              : null),
          null),

        h('div', { className: 'gs-card' },
          h('div', { className: 'gs-main' },
            h('div', { className: 'gs-title' }, '我的曲目',
              h('span', { className: 'gs-hint' }, '内置 + 自己传的，共 ' + tracks.length + ' 首')),
            h('div', { className: 'gs-desc' },
              '传自己的音频或 MV（mp3/wav/m4a/aac/ogg/flac、mp4/webm/mov/m4v，单个 ≤300 MB）。传完出现在上面「曲目」下拉里；下面「停用」的不参与随机模式，随机模式就是从启用着的那几首里抽。'),
            h('div', { className: 'gs-acts' },
              h('label', { className: 'gs-act gs-filelabel' },
                uploadNote || '上传音频 / MV',
                h('input', {
                  className: 'gs-file', type: 'file', multiple: true,
                  accept: 'audio/*,video/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.mp4,.webm,.mov,.m4v',
                  onClick: function (e) { e.target.value = ''; },
                  onChange: function (e) {
                    var files = Array.prototype.slice.call(e.target.files || []);
                    e.target.value = '';
                    if (!files.length) return;
                    var i = 0;
                    var step = function () {
                      if (i >= files.length) { setUploadNote(''); return; }
                      var file = files[i];
                      i += 1;
                      setUploadNote('上传中 ' + i + '/' + files.length + '：' + file.name);
                      uploadTrack(file).then(function (res) {
                        if (!res || !res.data || res.data.ok !== true) {
                          notice = '上传失败：' + ((res && res.data && res.data.error) || (res && res.status) || '未知错误');
                          setUploadNote('');
                          emit();
                          return;
                        }
                        notice = '';
                        state = res.data;
                        emit();
                        step();
                      }).catch(function (error) {
                        notice = '上传失败：' + error;
                        setUploadNote('');
                        emit();
                      });
                    };
                    step();
                  },
                })),
              uploadNote ? h('span', { className: 'gs-hint' }, '正在写盘，别关页面') : null),
            h('div', { className: 'gs-rows' },
              tracks.map(function (t) {
                return h('div', { className: 'gs-row', key: t.id },
                  h('span', { className: 'gs-row-name' },
                    t.builtin
                      ? t.title
                      : h('input', {
                        className: 'gs-input gs-row-input', type: 'text', value: t.title, maxLength: 60,
                        onChange: function (e) {
                          var v = e.target.value;
                          var next = tracks.map(function (x) { return x.id === t.id ? Object.assign({}, x, { title: v }) : x; });
                          state = Object.assign({}, state, { tracks: next });
                          emit();
                        },
                        onBlur: function (e) {
                          var v = String(e.target.value || '').trim();
                          if (v) trackAction('/tracks', { id: t.id, title: v });
                        },
                      }),
                    h('span', { className: 'gs-hint' }, ' ' + (t.kind === 'video' ? 'MV' : '音频') + (t.builtin ? ' · 内置' : ''))),
                  h('button', {
                    type: 'button',
                    className: 'gs-act' + (t.enabled ? ' gs-act-on' : ''),
                    onClick: function () { trackAction('/tracks', { id: t.id, enabled: !t.enabled }); },
                  }, t.enabled ? '启用中' : '已停用'),
                  t.builtin ? null : h('button', {
                    type: 'button', className: 'gs-act',
                    onClick: function () {
                      if (typeof window !== 'undefined' && window.confirm && !window.confirm('删掉《' + t.title + '》？文件会一起删。')) return;
                      trackAction('/tracks/delete', { id: t.id });
                    },
                  }, '删除'));
              })),
            h('div', { className: 'gs-hint' }, '文件存在：' + (s.customDir || '~/.dsh/guanyu-song-media') + '（插件目录不放，升级时会被换掉）')),
          null),

        h('div', { className: 'gs-card' },
          h('div', { className: 'gs-main' },
            h('div', { className: 'gs-title' }, '播放时长与倍速'),
            h('div', { className: 'gs-desc' }, '时长按钟表算：填 20 就是放 20 秒后停；填 0 是整首放完（约 1\'20"）。倍速 0.1×–5×，拖动即时改；2× 时同样 20 秒能听到第 40 秒的内容。'),
            h('div', { className: 'gs-acts' },
              h('label', { className: 'gs-field' },
                h('span', { className: 'gs-label' }, '播放时长（秒，0 = 整首）'),
                h('input', {
                  className: 'gs-input', type: 'number', min: 0, max: 600, value: dur,
                  onChange: function (e) { setDraft(Object.assign({}, draft, { playSeconds: e.target.value })); },
                  onBlur: function (e) {
                    setDraft(Object.assign({}, draft, { playSeconds: '' }));
                    save({ playSeconds: Number(e.target.value) });
                  },
                })),
              h('label', { className: 'gs-field' },
                h('span', { className: 'gs-label' }, '倍速 ', h('span', { className: 'gs-hint' }, rateValue + '×')),
                h('input', {
                  className: 'gs-range', type: 'range', min: 0.1, max: 5, step: 0.1,
                  value: rateValue,
                  onChange: function (e) {
                    var v = Number(e.target.value);
                    state = Object.assign({}, state, { rate: v });
                    emit();
                  },
                  onPointerUp: function (e) { save({ rate: Number(e.target.value) }); },
                })))),
            h('div', { className: 'gs-acts' },
              h('span', { className: 'gs-label' }, '变速时的音高'),
              h('button', {
                type: 'button',
                className: 'gs-act' + (pitchMode === 'keep' ? ' gs-act-on' : ''),
                onClick: function () { save({ pitchMode: 'keep' }); },
              }, '保持音高（不变调）'),
              h('button', {
                type: 'button',
                className: 'gs-act' + (pitchMode === 'shift' ? ' gs-act-on' : ''),
                onClick: function () { save({ pitchMode: 'shift' }); },
              }, '跟着变调（快放变尖）')),
            h('div', { className: 'gs-hint' },
              pitchMode === 'keep'
                ? '当前：2× 只是时间变短，音高不变（浏览器 WSOLA）。'
                : '当前：老式快放，音高随倍速升——2× 高一个八度，4× 高两个八度。'),
          null),

        h('div', { className: 'gs-card' },
          h('div', { className: 'gs-main' },
            h('div', { className: 'gs-title' }, '冷却与上限'),
            h('div', { className: 'gs-acts' },
              h('label', { className: 'gs-field' },
                h('span', { className: 'gs-label' }, '两次之间至少隔（秒）'),
                h('input', {
                  className: 'gs-input', type: 'number', min: 0, max: 600, value: coldown,
                  onChange: function (e) { setDraft(Object.assign({}, draft, { cooldownSec: e.target.value })); },
                  onBlur: function (e) {
                    setDraft(Object.assign({}, draft, { cooldownSec: '' }));
                    save({ cooldownSec: Number(e.target.value) });
                  },
                })),
              h('label', { className: 'gs-field' },
                h('span', { className: 'gs-label' }, '每小时最多（次）'),
                h('input', {
                  className: 'gs-input', type: 'number', min: 1, max: 120, value: cap,
                  onChange: function (e) { setDraft(Object.assign({}, draft, { maxPerHour: e.target.value })); },
                  onBlur: function (e) {
                    setDraft(Object.assign({}, draft, { maxPerHour: '' }));
                    save({ maxPerHour: Number(e.target.value) });
                  },
                })))),
          null),

        h('div', { className: 'gs-card' },
          h('div', { className: 'gs-main' },
            h('div', { className: 'gs-title' }, '音频文件'),
            h('div', { className: 'gs-desc' }, '留空就用插件自带的那段 1\'20"（BV16XdHYGExU）。填绝对路径可换成你自己的版本。'),
            h('div', { className: 'gs-acts' },
              h('input', {
                className: 'gs-input', style: { maxWidth: 420 },
                placeholder: s.bundledAudio || '',
                value: path,
                onChange: function (e) { setDraft(Object.assign({}, draft, { audioPath: e.target.value })); },
                onBlur: function (e) {
                  setDraft(Object.assign({}, draft, { audioPath: '' }));
                  save({ audioPath: e.target.value });
                },
              })),
            h('div', { className: 'gs-hint' }, '当前生效：' + (s.resolvedAudio || '（未知）')),
            h('div', { className: 'gs-hint' }, '偏好存：' + (s.settingsPath || ''))),
          null),

        h('p', { className: 'gs-foot' },
          '宿主侧监听的是 assistant 流（开口就触发，不等整轮跑完）+ 你的上一条消息；子代理会话已排除，不会四重合唱。'
          + '浏览器首次播放可能需要你先点一下页面（自动播放策略），之后就不用了。'));
    }

    function apply(ctx) {
      ensureStyle();
      report('boot', typeof window !== 'undefined' ? String(window.location.pathname) : '');
      try {
        ctx.slots.inject('settings.section', function () {
          return ctx.slots.register(
            {
              name: 'settings.section',
              id: 'guanyu-song',
              order: 37,
              label: function () { return '关羽之歌'; },
            },
            Panel,
          );
        });
      } catch (error) {
        console.warn('[guanyu-song] settings page unavailable: ' + error);
      }

      // 任意一次真实点击/按键都解开 AudioContext：自动放歌发生在轮询回调里，没有手势。
      try {
        if (typeof document !== 'undefined' && document.addEventListener) {
          ctx.effect(function () {
            document.addEventListener('pointerdown', unlock, true);
            document.addEventListener('keydown', unlock, true);
            return function () {
              document.removeEventListener('pointerdown', unlock, true);
              document.removeEventListener('keydown', unlock, true);
              stopCurrent();
            };
          }, 'guanyu-song: 解锁音频');
        }
      } catch (error) {
        console.warn('[guanyu-song] unlock unavailable: ' + error);
      }

      // 轮询只起一个；页面关掉时 ctx.effect 的清理函数会把它停掉。
      try {
        ctx.effect(function () {
          poll();
          var id = setInterval(poll, 1500);
          return function () { clearInterval(id); };
        }, 'guanyu-song: 轮询触发');
      } catch (error) {
        console.warn('[guanyu-song] poller unavailable: ' + error);
      }
    }

    return { name: 'dsh-guanyu-song', inject: ['slots'], apply: apply };
  },
});
