(function () {
  "use strict";
  var T = window.CCC_TYPES, G = window.CCC_GROUPS, MOODS = window.CCC_MOODS;
  var TK = Object.keys(T); // 처음부터 있는 종류 (공유 링크 번호 순서)
  var KEY = (window.CHACHACHA_CONFIG || {}).KAKAO_JS_KEY || "";
  var REAL = false; // 카카오 연결 성공 여부
  var ps = null;
  var SAVE_KEY = "chachacha_saved_v1";
  var MODE_KEY = "chachacha_mode_v1";

  function today() {
    var d = new Date(), m = d.getMonth() + 1, dd = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (dd < 10 ? "0" : "") + dd;
  }

  var state = {
    mode: "normal",
    area: "",
    center: null,        // {x,y,name}
    people: 4,
    date: today(),
    start: "18:30",
    mood: "meat",
    own: ["", "", ""],   // 분위기 대신 직접 적은 차수별 종류
    dislikes: [],
    stops: stopsFromMood("meat"),
    planned: false,
    loading: false
  };

  function stopsFromMood(id) {
    var m = MOODS.filter(function (x) { return x.id === id; })[0] || MOODS[0];
    return m.stops.map(newStop);
  }
  // 직접 적은 말 → 종류. 아는 종류면 그대로, 모르면 그 말로 찾는 종류를 새로 만듦.
  // 공유 링크로도 들어오므로 글자·숫자·빈칸만 남김
  function ownType(word, i) {
    word = String(word || "").replace(/[^가-힣a-zA-Z0-9 ]/g, "").replace(/\s+/g, " ").trim().slice(0, 15).trim();
    if (!word) return null;
    var known = TK.filter(function (k) {
      return T[k].label === word || T[k].label.split("·").indexOf(word) >= 0 || (word.length > 1 && T[k].kw.indexOf(word) === 0);
    })[0];
    if (known) return known;
    var key = "x:" + word;
    if (!T[key]) T[key] = { g: i ? "drink" : "food", label: word, emoji: "🍽️", kw: word, price: 25000, dur: i ? 90 : 100, own: true };
    return key;
  }
  function applyOwn() {
    var list = state.own.map(ownType).filter(Boolean);
    if (list.length) state.stops = list.map(newStop);
    return list.length > 0;
  }
  function startPlan() {
    if (state.mode !== "j" && state.mood === "own" && !applyOwn()) {
      toast("1차에 가고 싶은 곳을 적어 주세요");
      var o = document.querySelector("[data-own]"); if (o) o.focus();
      return;
    }
    planFrom(0);
  }
  function newStop(type) { return { type: type, dur: T[type].dur, budget: null, cands: [], pick: 0 }; }

  // ---------- 도구 ----------
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function won(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function manwon(n) { var v = Math.round(n / 1000) / 10; return (v % 1 === 0 ? v.toFixed(0) : v.toFixed(1)) + "만원"; }
  function toMin(hm) { var p = (hm || "18:30").split(":"); return (+p[0]) * 60 + (+p[1] || 0); }
  function hm(min) { min = ((min % 1440) + 1440) % 1440; var h = Math.floor(min / 60), m = min % 60; return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m; }
  function dist(a, b) {
    if (!a || !b) return 0;
    var R = 6371000, toR = Math.PI / 180;
    var dLat = (b.y - a.y) * toR, dLng = (b.x - a.x) * toR;
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.y * toR) * Math.cos(b.y * toR) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return Math.round(2 * R * Math.asin(Math.sqrt(s)));
  }
  function walkMin(m) { return Math.max(1, Math.round(m * 1.25 / 70)); }
  function distLabel(m) { return m >= 1000 ? (m / 1000).toFixed(1) + "km" : "약 " + Math.max(10, Math.round(m / 10) * 10) + "m"; }
  function moveLabel(m) {
    if (m > 2000) return "택시 약 " + Math.max(5, Math.round(m / 400)) + "분 · " + distLabel(m);
    return "도보 " + walkMin(m) + "분 · " + distLabel(m);
  }
  function moveMin(m) { return m > 2000 ? Math.max(5, Math.round(m / 400)) + 5 : walkMin(m); }
  function dateLabel(s) {
    if (!s) return "";
    var d = new Date(s + "T00:00:00");
    if (isNaN(d)) return s;
    return (d.getMonth() + 1) + "/" + d.getDate() + "(" + "일월화수목금토"[d.getDay()] + ")";
  }
  function pickOf(s) { return s.cands[s.pick] || null; }
  function priceOf(s) { return s.budget != null && s.budget !== "" ? +s.budget : T[s.type].price; }

  var toastTimer;
  function toast(msg) {
    var el = document.getElementById("toast");
    el.textContent = msg; el.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2200);
  }
  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
    return Promise.resolve();
  }
  function store(key, val) { try { if (val === undefined) return localStorage.getItem(key); localStorage.setItem(key, val); } catch (e) { return null; } }

  // ---------- 카카오 ----------
  var SITE = "https://cksejin-alt.github.io/chachacha/";
  var OK_HOSTS = ["cksejin-alt.github.io", "sytool.bojang-plan.workers.dev", "localhost:8767"]; // 카카오에 등록한 주소. 등록을 바꾸면 여기도 바꿈
  var connWhy = ""; // 연결 실패 이유: addr 등록 안 된 주소 / slow 응답 느림 / block 막힘·끊김
  function connMsg() {
    if (connWhy === "addr") return "지금 연 주소에서는 지도를 쓸 수 없어요. 아래 '정식 사이트 열기'를 눌러 주세요.";
    if (connWhy === "slow") return "인터넷이 느려서 지도를 못 불러왔어요. 잠시 뒤 다시 시도해 주세요.";
    return "지도 연결이 막혔어요. 와이파이와 데이터를 바꿔서 다시 시도해 주세요.";
  }
  function loadKakao() {
    return new Promise(function (res) {
      var done = false;
      function end(ok, why) {
        if (done) return;
        done = true; clearTimeout(timer); window.removeEventListener("error", lost, true);
        if (!ok) connWhy = OK_HOSTS.indexOf(location.host) < 0 ? "addr" : why || "block";
        res(ok);
      }
      // 카카오가 이어서 받는 파일이 끊기면 바로 알아챔 (카카오는 알려 주지 않음)
      function lost(e) { if (e.target && /kakaocdn\.net\/mapjsapi/.test(e.target.src || "")) end(false); }
      window.addEventListener("error", lost, true);
      var timer = setTimeout(function () { end(false, "slow"); }, 15000);
      // 반쯤 불러온 카카오가 남아 있으면 다시 시작하지 않으므로 지우고 새로 받음
      delete window.kakao; delete window.daum;
      var s = document.createElement("script");
      s.src = "https://dapi.kakao.com/v2/maps/sdk.js?appkey=" + encodeURIComponent(KEY) + "&libraries=services&autoload=false";
      s.onload = function () {
        if (done) return;
        try { kakao.maps.load(function () { if (done) return; try { ps = new kakao.maps.services.Places(); end(true); } catch (e) { end(false); } }); }
        catch (e) { end(false); }
      };
      s.onerror = function () { end(false); };
      document.head.appendChild(s);
    });
  }
  // 연결: 끊기면 3번까지 자동으로 다시 시도. 이미 시도 중이면 그 결과를 같이 기다림
  var connFail = false, connecting = null;
  function connect() {
    if (REAL || !KEY) return Promise.resolve(REAL);
    if (connecting) return connecting;
    function attempt(left) {
      return loadKakao().then(function (ok) {
        if (ok || left <= 1 || connWhy === "addr") return ok;
        return new Promise(function (r) { setTimeout(r, 1000); }).then(function () { return attempt(connWhy === "slow" ? 1 : left - 1); });
      });
    }
    connecting = attempt(3).then(function (ok) {
      connecting = null; REAL = ok; connFail = !ok;
      render();
      if (ok && mc) hydrate().then(function () { var r = document.getElementById("result"); if (r) r.scrollIntoView({ block: "start", behavior: "instant" }); });
      return ok;
    });
    return connecting;
  }
  // 가게를 찾기 전에 부름. 키가 있는데 연결이 안 되면 예시 가게 대신 오류로 알림
  function needKakao() {
    return connect().then(function (ok) {
      if (ok || !KEY) return;
      var e = new Error(connMsg()); e.conn = connWhy; e.site = SITE; throw e;
    });
  }
  function kSearch(q, opt) {
    return new Promise(function (res) {
      ps.keywordSearch(q, function (data, status) {
        res(status === kakao.maps.services.Status.OK ? data : []);
      }, opt || {});
    });
  }
  // 동네 이름 → 지도 위치. "배방"은 카카오가 외곽 유적지(맹씨행단)를 먼저 주므로 시내인 배방역으로 찾음
  function areaSearch(q) { return kSearch(/^(충남\s*)?(아산시?\s*)?배방읍?$/.test(q) ? "배방역 1호선" : q); }
  // 카카오에서 "놀거리"로 찾으면 공원·공연장이 나오므로, 종류별로 찾아 하나씩 번갈아 섞음
  function kFind(q, opt) {
    // 경찰·학교·군부대 사격장은 일반인이 못 가므로 뺌
    if (/사격장$/.test(q)) return kSearch(q, opt).then(function (d) { return d.filter(function (p) { return !/경찰|학교|연수원|예비군|부대/.test(p.place_name + p.category_name); }); });
    if (!/^놀\s*거리$/.test(q)) return kSearch(q, opt);
    return Promise.all(window.CCC_PLAY.map(function (w) { return kFind(w, opt); })).then(function (lists) {
      var out = [], seen = {};
      for (var i = 0; i < 15; i++) lists.forEach(function (l) { if (l[i] && !seen[l[i].id]) { seen[l[i].id] = 1; out.push(l[i]); } });
      return out;
    });
  }
  function fromKakao(d) {
    var cat = (d.category_name || "").split(" > ");
    return { id: d.id, name: d.place_name, cat: cat[cat.length - 1] || "", addr: d.road_address_name || d.address_name || "",
      phone: d.phone || "", url: d.place_url || "", x: +d.x, y: +d.y };
  }

  // ---------- 연습 모드(예시 가게) ----------
  function seeded(seed) { var s = seed % 2147483647; if (s <= 0) s += 2147483646; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }
  function hash(str) { var h = 7; for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return Math.abs(h) + 1; }
  function demoPlaces(type, from) {
    var r = seeded(hash(type + from.x.toFixed(4) + from.y.toFixed(4)));
    var out = [];
    for (var i = 0; i < 6; i++) {
      var m = 90 + r() * 800, ang = r() * Math.PI * 2;
      var dy = m * Math.sin(ang) / 111000, dx = m * Math.cos(ang) / (111000 * Math.cos(from.y * Math.PI / 180));
      out.push({ id: "demo-" + type + "-" + i + "-" + hash(from.x + "" + from.y), name: "(예시) " + T[type].label + " " + "가나다라마바"[i] + "점",
        cat: "", addr: (state.area || "예시 동네") + " 예시로 " + (10 + Math.floor(r() * 90)), phone: "", url: "",
        x: from.x + dx, y: from.y + dy, demo: true });
    }
    return out;
  }

  // ---------- 예약 어려운 집 목록 ----------
  var HOT = window.CCC_HOT || [], HOT_BY_ID = {};
  HOT.forEach(function (h) { HOT_BY_ID[String(h.id)] = h; });
  function markHot(p) { var h = HOT_BY_ID[String(p.id)]; if (h) { p.hot = h.why; p.hotLv = h.lv; } return p; }

  // ---------- 검색 ----------
  function findCenter() {
    var q = (state.area || "").trim();
    if (state.center && state.center.name === q) return Promise.resolve(state.center);
    if (!q) return Promise.reject(new Error("어디서 모이는지 적어 주세요"));
    if (!REAL) { state.center = { x: 127.1135, y: 36.8151, name: q }; return Promise.resolve(state.center); }
    return areaSearch(q).then(function (d) {
      if (!d.length) throw new Error("'" + q + "'을(를) 지도에서 못 찾았어요. 동네 이름이나 역 이름으로 다시 적어 주세요");
      state.center = { x: +d[0].x, y: +d[0].y, name: q };
      return state.center;
    });
  }
  function findCands(type, from, exclude) {
    var get;
    if (!REAL) get = Promise.resolve(demoPlaces(type, from));
    else {
      var kw = T[type].kw;
      var opt = function (r) { return { x: from.x, y: from.y, radius: r, sort: kakao.maps.services.SortBy.ACCURACY }; };
      get = kFind(kw, opt(700)).then(function (d) {
        if (d.length >= 4) return d;
        return kFind(kw, opt(1500)).then(function (d2) { return d2.length >= 3 ? d2 : kFind(kw, opt(4000)); });
      }).then(function (d) { return d.map(fromKakao); });
    }
    return get.then(function (list) {
      list = list.filter(function (p) { return exclude.indexOf(p.id) < 0; }).slice(0, 10);
      // 순서 = 카카오 추천(정확도) 순서 그대로. 인기·정보가 많은 곳이 위로 오는 편 (거리는 따로 표시)
      list.forEach(function (p) { p.d = dist(from, p); markHot(p); });
      // '예약 어려운 집' 목록(popular.js)에서 같은 종류·1.2km 안의 가게를 맨 위로
      if (REAL) HOT.forEach(function (h) {
        if (h.type !== type || exclude.indexOf(String(h.id)) >= 0) return;
        if (list.some(function (p) { return String(p.id) === String(h.id); })) return;
        var dd = dist(from, h); if (dd > 1200) return;
        list.push({ id: String(h.id), name: h.name, cat: "", addr: h.addr || "", phone: h.phone || "", url: "https://place.map.kakao.com/" + h.id, x: h.x, y: h.y, d: dd, hot: h.why, hotLv: h.lv });
      });
      var hot = list.filter(function (p) { return p.hot; }).sort(function (a, b) { return ((a.hotLv === "pop") - (b.hotLv === "pop")) || a.d - b.d; });
      list = hot.concat(list.filter(function (p) { return !p.hot; }));
      return list.slice(0, 6);
    });
  }
  // i번째 차부터 끝까지 다시 찾기
  function planFrom(i) {
    state.ask = false; // 받은 후보 대신 새로 찾으면 단톡방 번호와 달라짐
    state.loading = true; render();
    return needKakao().then(findCenter).then(function (center) {
      var chain = Promise.resolve();
      state.stops.forEach(function (s, k) {
        if (k < i) return;
        chain = chain.then(function () {
          var prev = k === 0 ? center : pickOf(state.stops[k - 1]) || center;
          var used = state.stops.slice(0, k).map(function (x) { var p = pickOf(x); return p ? p.id : ""; });
          return findCands(s.type, prev, used).then(function (c) { s.cands = c; s.pick = 0; });
        });
      });
      return chain;
    }).then(function () {
      state.planned = true; state.loading = false; render();
      var r = document.getElementById("result"); if (r) r.scrollIntoView({ behavior: "smooth", block: "start" });
    }).catch(function (e) { state.loading = false; render(); toast(e.message || "찾다가 문제가 생겼어요"); });
  }

  // ---------- 시간표·예산 ----------
  function schedule() {
    var t = toMin(state.start), prev = state.center;
    return state.stops.map(function (s, i) {
      var p = pickOf(s), d = i === 0 ? 0 : dist(prev, p), mv = i === 0 ? 0 : moveMin(d);
      var arrive = t + mv, end = arrive + (+s.dur);
      t = end; if (p) prev = p;
      return { arrive: arrive, end: end, d: d };
    });
  }
  function perPerson() { return state.stops.reduce(function (a, s) { return a + priceOf(s); }, 0); }

  // ---------- 공유 ----------
  function b64e(str) { return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function b64d(str) { str = str.replace(/-/g, "+").replace(/_/g, "/"); while (str.length % 4) str += "="; return decodeURIComponent(escape(atob(str))); }
  function packPlan() {
    return {
      a: state.area, c: state.center ? [+state.center.x.toFixed(6), +state.center.y.toFixed(6)] : null,
      n: state.people, d: state.date, t: state.start,
      s: state.stops.map(function (s) {
        var p = pickOf(s);
        return { k: s.type, m: +s.dur, b: s.budget == null || s.budget === "" ? null : +s.budget,
          p: p ? { i: p.id, n: p.name, c: p.cat, a: p.addr, h: p.phone, u: p.url, x: +p.x.toFixed(6), y: +p.y.toFixed(6), e: p.demo ? 1 : 0 } : null };
      })
    };
  }
  function unpackPlan(o) {
    state.area = o.a || ""; state.people = o.n || 4; state.date = o.d || today(); state.start = o.t || "18:30";
    state.center = o.c ? { x: o.c[0], y: o.c[1], name: state.area } : null;
    state.stops = (o.s || []).filter(function (s, i) { if (/^x:/.test(s.k)) s.k = ownType(s.k.slice(2), i); return T[s.k]; }).map(function (s) {
      var st = newStop(s.k); st.dur = s.m || st.dur; st.budget = s.b;
      if (s.p) st.cands = [{ id: s.p.i, name: s.p.n, cat: s.p.c, addr: s.p.a, phone: s.p.h, url: s.p.u, x: s.p.x, y: s.p.y, demo: !!s.p.e }];
      return st;
    });
    state.mood = null; state.planned = state.stops.length > 0;
  }
  // 짧은 공유 링크: 가게 번호·좌표만 담고, 이름·주소는 열 때 카카오에서 다시 불러옴
  function b36(n) { n = Math.round(n); return (n < 0 ? "_" : "") + Math.abs(n).toString(36); }
  function u36(s) { return s.charAt(0) === "_" ? -parseInt(s.slice(1), 36) : parseInt(s, 36); }
  // all = true 이면 차수마다 후보 4곳까지 담음 (후보 보내고 물어보기용, 형식 3)
  function packShort(all) {
    if (!state.center) return null;
    var cx = Math.round(state.center.x * 1e5), cy = Math.round(state.center.y * 1e5), parts = [];
    for (var i = 0; i < state.stops.length; i++) {
      var s = state.stops[i], p = pickOf(s);
      var list = all ? [p].concat(s.cands.filter(function (c) { return c !== p; })).slice(0, 4) : [p];
      for (var k = 0; k < list.length; k++) if (!list[k] || list[k].demo || !/^\d+$/.test(String(list[k].id))) return null;
      parts.push([T[s.type].own ? "!" + encodeURIComponent(T[s.type].label) : b36(TK.indexOf(s.type)), b36(s.dur / 10), s.budget == null || s.budget === "" ? "" : b36(s.budget / 100),
        list.map(function (q) { return b36(+q.id) + "!" + b36(Math.round(q.x * 1e5) - cx) + "!" + b36(Math.round(q.y * 1e5) - cy); }).join("~")].join("-"));
    }
    return ["3", b64e(state.area || ""), b36(cx), b36(cy), b36(state.people), (state.date || "").replace(/-/g, "").slice(2), (state.start || "").replace(":", "")].concat(parts).join(".");
  }
  function unpackShort(str) {
    var a = str.split(".");
    if (a[0] === "3") return unpackV3(a);
    if (a[0] !== "2") throw new Error("ver");
    var cx = u36(a[2]), cy = u36(a[3]);
    state.area = b64d(a[1]); state.people = u36(a[4]) || 4;
    state.date = a[5] && a[5].length === 6 ? "20" + a[5].slice(0, 2) + "-" + a[5].slice(2, 4) + "-" + a[5].slice(4) : today();
    state.start = a[6] && a[6].length === 4 ? a[6].slice(0, 2) + ":" + a[6].slice(2) : "18:30";
    state.center = { x: cx / 1e5, y: cy / 1e5, name: state.area };
    state.stops = a.slice(7).map(function (seg) {
      var f = seg.split("-"), type = TK[u36(f[0])];
      if (!T[type]) return null;
      var st = newStop(type); st.dur = u36(f[1]) * 10 || st.dur; st.budget = f[2] === "" ? null : u36(f[2]) * 100;
      var id = String(u36(f[3]));
      st.cands = [{ id: id, name: T[type].label + " 가게", cat: "", addr: "", phone: "", url: "https://place.map.kakao.com/" + id,
        x: (cx + u36(f[4])) / 1e5, y: (cy + u36(f[5])) / 1e5, need: true }];
      return st;
    }).filter(Boolean);
    state.mood = null; state.planned = state.stops.length > 0;
  }
  function unpackV3(a) {
    var cx = u36(a[2]), cy = u36(a[3]);
    state.area = b64d(a[1]); state.people = u36(a[4]) || 4;
    state.date = a[5] && a[5].length === 6 ? "20" + a[5].slice(0, 2) + "-" + a[5].slice(2, 4) + "-" + a[5].slice(4) : today();
    state.start = a[6] && a[6].length === 4 ? a[6].slice(0, 2) + ":" + a[6].slice(2) : "18:30";
    state.center = { x: cx / 1e5, y: cy / 1e5, name: state.area };
    var multi = false;
    state.stops = a.slice(7).map(function (seg, i) {
      var f = seg.split("-"), type = f[0].charAt(0) === "!" ? ownType(f[0].slice(1), i) : TK[u36(f[0])];
      if (!T[type]) return null;
      var st = newStop(type); st.dur = u36(f[1]) * 10 || st.dur; st.budget = f[2] === "" ? null : u36(f[2]) * 100;
      st.cands = (f[3] || "").split("~").filter(Boolean).map(function (q) {
        var g = q.split("!"), id = String(u36(g[0]));
        return { id: id, name: T[type].label + " 가게", cat: "", addr: "", phone: "", url: "https://place.map.kakao.com/" + id,
          x: (cx + u36(g[1])) / 1e5, y: (cy + u36(g[2])) / 1e5, need: true };
      });
      if (st.cands.length > 1) multi = true;
      return st;
    }).filter(Boolean);
    if (multi) { state.mode = "j"; state.ask = true; }
    state.mood = null; state.planned = state.stops.length > 0;
  }
  // 짧은 링크로 연 코스의 가게 이름·주소·전화를 카카오에서 다시 채움
  function hydrate() {
    var jobs = [];
    state.stops.forEach(function (s) {
      s.cands.forEach(function (c, k) {
        if (!c.need) return;
        var find = function (r) { return kFind(T[s.type].kw, { x: c.x, y: c.y, radius: r }).then(function (d) { return d.filter(function (x) { return String(x.id) === c.id; })[0]; }); };
        jobs.push(find(50).then(function (hit) { return hit || find(300); }).then(function (hit) {
          if (hit) { var p = fromKakao(hit); p.id = String(p.id); s.cands[k] = markHot(p); } else c.need = false;
        }));
      });
    });
    return Promise.all(jobs).then(render);
  }
  // 후보 보내고 물어보기: 차수마다 후보를 번호로 적은 글
  var NUM = ["①", "②", "③", "④"];
  function candText() {
    var lines = [];
    lines.push("🍽️ " + [dateLabel(state.date), state.area, state.people + "명"].filter(Boolean).join(" ") + " 모임, 어디 갈까요?");
    state.stops.forEach(function (s, i) {
      var p = pickOf(s), list = [p].concat(s.cands.filter(function (c) { return c !== p; })).filter(Boolean).slice(0, 4);
      if (!list.length) return;
      lines.push("");
      lines.push("[" + (i + 1) + "차 " + T[s.type].label + "] 1인 약 " + manwon(priceOf(s)));
      list.forEach(function (c, k) {
        var prev = i === 0 ? state.center : pickOf(state.stops[i - 1]);
        lines.push(NUM[k] + " " + c.name + (prev ? " · " + (i === 0 ? "모이는 곳에서 " : "") + moveLabel(dist(prev, c)).replace(" · ", " ") : ""));
      });
    });
    lines.push("");
    lines.push("👉 번호로 골라 주세요! 예) 1차 ②, 2차 ①");
    var c = packShort(true);
    lines.push("🔗 후보 같이 보기: " + location.href.split("#")[0].split("?")[0] + (c ? "#c=" + c : "#p=" + b64e(JSON.stringify(packPlan()))));
    return lines.join("\n");
  }
  function shareUrl() {
    var base = location.href.split("#")[0].split("?")[0], c = packShort();
    return base + (c ? "#c=" + c : "#p=" + b64e(JSON.stringify(packPlan())));
  }
  function chatText() {
    var sch = schedule(), lines = [];
    lines.push("🎉 " + [dateLabel(state.date), state.area, state.people + "명"].filter(Boolean).join(" ") + " 일정");
    state.stops.forEach(function (s, i) {
      var p = pickOf(s); if (!p) return;
      lines.push("");
      lines.push(hm(sch[i].arrive) + " " + (i + 1) + "차 " + T[s.type].emoji + " " + T[s.type].label + " · " + p.name + (i ? " (" + moveLabel(sch[i].d) + ")" : ""));
      if (p.addr) lines.push("   " + p.addr);
    });
    lines.push("");
    lines.push("💰 1인 약 " + manwon(perPerson()) + " (총 약 " + manwon(perPerson() * state.people) + ")");
    lines.push("📍 코스 보기: " + shareUrl());
    return lines.join("\n");
  }
  function savedList() { try { return JSON.parse(store(SAVE_KEY) || "[]"); } catch (e) { return []; } }

  // ---------- 화면 ----------
  var app = document.getElementById("app");

  function chip(act, val, label, on, extra) {
    return '<button type="button" class="chip' + (on ? " on" : "") + '" data-act="' + act + '" data-val="' + esc(val) + '"' + (extra || "") + ">" + label + "</button>";
  }
  var AREA_CHIPS = ["천안 두정동", "천안 불당동", "천안 신부동", "아산 배방", "청주 성안길", "대전 둔산동", "강남역", "홍대입구역"];

  function areaBlock(num) {
    return '<section class="q"><h2><span class="n">' + num + '</span>어디서 모여요?</h2>' +
      '<div class="row"><input id="area" class="inp" placeholder="예: 천안 두정동, 강남역" value="' + esc(state.area) + '" autocomplete="off">' +
      '<button type="button" class="btn ghost" data-act="geo">내 위치</button></div>' +
      '<div class="area-row" id="areaRow">' + AREA_CHIPS.map(function (a) { return chip("area", a, a, state.area === a); }).join("") + "</div></section>";
  }
  function peopleBlock(num) {
    return '<section class="q"><h2><span class="n">' + num + '</span>몇 명이에요?</h2>' +
      '<div class="stepper"><button type="button" data-act="ppl" data-val="-1" aria-label="한 명 빼기">−</button>' +
      '<output>' + state.people + '<small>명</small></output><button type="button" data-act="ppl" data-val="1" aria-label="한 명 더하기">+</button></div>' +
      (state.people >= 8 ? '<p class="hint">8명 이상이면 가게에 미리 전화해서 자리를 잡아 두세요.</p>' : "") + "</section>";
  }

  function normalSetup() {
    return areaBlock(1) + peopleBlock(2) +
      '<section class="q"><h2><span class="n">3</span>오늘 분위기는?</h2><div class="moods">' +
      MOODS.map(function (m) {
        return '<button type="button" class="mood' + (state.mood === m.id ? " on" : "") + '" data-act="mood" data-val="' + m.id + '">' +
          '<b>' + m.label + '</b><small>' + m.desc + "</small></button>";
      }).join("") +
      '<button type="button" class="mood' + (state.mood === "own" ? " on" : "") + '" data-act="mood" data-val="own" aria-expanded="' + (state.mood === "own") + '">' +
      '<b>직접 적기</b><small>먹고 싶은 것을 내가 정함</small></button></div>' +
      (state.mood === "own" ? '<div class="own-in">' + state.own.map(function (w, i) {
        return '<label><span>' + (i + 1) + '차</span><input class="inp" data-own="' + i + '" maxlength="15" autocomplete="off" enterkeyhint="' + (i < 2 ? "next" : "go") + '" placeholder="' + ["예: 초밥, 파스타", "예: 와인바 (없으면 비워 두기)", "예: 노래방 (없으면 비워 두기)"][i] + '" value="' + esc(w) + '"></label>';
      }).join("") + "</div>" : "") + "</section>" +
      '<label class="starts">시작 시각 <input type="time" class="inp" data-bind="start" value="' + esc(state.start) + '" step="600"></label>' +
      '<button type="button" class="btn big" data-act="plan"' + (state.loading ? " disabled" : "") + ">" + (state.loading ? "코스 짜는 중…" : "코스 짜 줘") + "</button>";
  }

  function typeOptions(sel) {
    return Object.keys(G).map(function (g) {
      var opts = Object.keys(T).filter(function (k) { return T[k].g === g && (state.dislikes.indexOf(k) < 0 || k === sel); });
      return '<optgroup label="' + G[g].label + " (" + G[g].hint + ')">' + opts.map(function (k) {
        return '<option value="' + k + '"' + (k === sel ? " selected" : "") + ">" + T[k].label + "</option>";
      }).join("") + "</optgroup>";
    }).join("");
  }
  function durOptions(sel) {
    var o = "";
    for (var m = 30; m <= 240; m += 10) o += '<option value="' + m + '"' + (+sel === m ? " selected" : "") + ">" + (m >= 60 ? Math.floor(m / 60) + "시간" + (m % 60 ? " " + (m % 60) + "분" : "") : m + "분") + "</option>";
    return o;
  }

  function jSetup() {
    var foods = Object.keys(T).filter(function (k) { return T[k].g === "food" && !T[k].own; });
    return '<section class="q"><h2><span class="n">1</span>언제 시작해요?</h2><div class="row two">' +
      '<label class="fld"><span>날짜</span><input type="date" class="inp" data-bind="date" value="' + esc(state.date) + '"></label>' +
      '<label class="fld"><span>시작 시각</span><input type="time" class="inp" data-bind="start" value="' + esc(state.start) + '" step="600"></label></div></section>' +
      areaBlock(2) + peopleBlock(3) +
      '<section class="q"><h2><span class="n">4</span>못 먹거나 싫은 건 빼요</h2><div class="chips">' +
      foods.map(function (k) { return chip("dislike", k, (state.dislikes.indexOf(k) >= 0 ? "✕ " : "") + T[k].label, state.dislikes.indexOf(k) >= 0, ' data-x="1"'); }).join("") +
      '</div></section>' +
      '<section class="q"><h2><span class="n">5</span>몇 차까지, 어디로?</h2><div class="stops">' +
      state.stops.map(function (s, i) {
        return '<div class="stop-ed"><div class="se-h"><b>' + (i + 1) + '차</b>' +
          (state.stops.length > 1 ? '<button type="button" class="x" data-act="rmstop" data-val="' + i + '" aria-label="' + (i + 1) + '차 빼기">빼기</button>' : "") + "</div>" +
          '<div class="se-g"><label class="fld wide"><span>종류</span><select class="inp" data-stop="' + i + '" data-f="type">' + typeOptions(s.type) + "</select></label>" +
          '<label class="fld"><span>머무는 시간</span><select class="inp" data-stop="' + i + '" data-f="dur">' + durOptions(s.dur) + "</select></label>" +
          '<label class="fld"><span>1인 예산(원)</span><input class="inp" inputmode="numeric" data-stop="' + i + '" data-f="budget" placeholder="보통 ' + won(T[s.type].price) + '원" value="' + (s.budget == null ? "" : esc(s.budget)) + '"></label></div></div>';
      }).join("") +
      (state.stops.length < 5 ? '<button type="button" class="btn ghost add" data-act="addstop">+ ' + (state.stops.length + 1) + "차 추가</button>" : "") +
      '</div><p class="hint">예산을 비워 두면 그 종류의 보통 금액으로 계산해요.</p></section>' +
      '<button type="button" class="btn big" data-act="plan"' + (state.loading ? " disabled" : "") + ">" + (state.loading ? "후보 찾는 중…" : "차수별 후보 찾기") + "</button>";
  }

  // 인기 근거 글에서 대표 음식만 떼어 냄: "캐치테이블 평점 4.9 · 후기 2,388개 · 스시 오마카세" → 음식 + 나머지
  function tasteOf(why) {
    var a = why.split(" · "), last = a[a.length - 1];
    var food = a.length > 1 && !/\d|평점|후기|대기|웨이팅|예약|캐치테이블|다이닝코드/.test(last) ? a.pop() : "";
    return { food: food, proof: a.join(" · ").replace(/평점 (\d)/, "★ $1") };
  }

  // 가게 앞 미리보기(카카오 거리뷰). 화면에 들어온 가게만 불러오고, 휴대폰이 버겁지 않게 4곳까지만 살려 둠
  var RV = [], rvClient = null, rvEye = null;
  function rvShow(el) {
    if (!el.isConnected || el.querySelector(".rv")) return;
    var id = el.dataset.pv, hit = RV.filter(function (r) { return r.id === id; })[0];
    if (hit) { // 화면을 다시 그려도 이미 받은 사진은 그대로 옮겨 씀
      RV.push(RV.splice(RV.indexOf(hit), 1)[0]);
      el.appendChild(hit.box); el.classList.toggle("ok", hit.ok); if (hit.ok) hit.rv.relayout();
      return;
    }
    var pos = new kakao.maps.LatLng(+el.dataset.y, +el.dataset.x), box = document.createElement("div");
    box.className = "rv"; box.inert = true; el.appendChild(box);
    var me = { id: id, box: box, ok: false };
    function none() { var c = box.parentNode; if (c && !me.ok) c.classList.add("none"); }
    RV.push(me);
    if (RV.length > 4) { var old = RV.shift(); if (old.box.parentNode) old.box.parentNode.classList.remove("ok"); old.box.remove(); }
    rvClient = rvClient || new kakao.maps.RoadviewClient();
    rvClient.getNearestPanoId(pos, 100, function (pano) {
      if (!pano) return none();
      if (RV.indexOf(me) < 0) return;
      me.rv = new kakao.maps.Roadview(box);
      kakao.maps.event.addListener(me.rv, "init", function () {
        var v = me.rv.getProjection().viewpointFromCoords(pos, 0);
        me.rv.setViewpoint({ pan: v.pan, tilt: 0, zoom: -3 }); // -3 = 가장 넓게
        me.ok = true;
        if (box.parentNode) { box.parentNode.classList.remove("none"); box.parentNode.classList.add("ok"); }
      });
      me.rv.setPanoId(pano, pos);
      setTimeout(none, 15000);
    });
  }
  window.CCC_PV = function () {
    var els = document.querySelectorAll(".pv");
    if (!els.length) return;
    if (!REAL || !window.IntersectionObserver || !kakao.maps.RoadviewClient || (navigator.connection && navigator.connection.saveData)) {
      els.forEach(function (el) { el.classList.add("none"); });
      return;
    }
    if (rvEye) rvEye.disconnect();
    rvEye = new IntersectionObserver(function (list) {
      list.forEach(function (e) {
        clearTimeout(e.target.rvT); // 휙 지나가는 가게는 받지 않음
        if (e.isIntersecting) e.target.rvT = setTimeout(function () { rvShow(e.target); }, 300);
      });
    }, { threshold: 0.4 });
    els.forEach(function (el) { rvEye.observe(el); });
  };

  // from = 거리 글("1차에서 도보 5분"), num = 지도 핀 번호, pick = 눌러서 고르는 후보(미리보기를 눌러도 링크로 나가지 않음)
  function placeCard(p, from, num, pick) {
    var acts = "", more = "";
    if (p.phone) acts += '<a href="tel:' + esc(p.phone) + '">전화 ' + esc(p.phone) + "</a>";
    if (p.url) acts += '<a href="' + esc(p.url) + '" target="_blank" rel="noopener">카카오맵 ↗</a>';
    if (!p.demo && p.addr) {
      var area2 = (p.addr.split(" ")[1] || "").replace(/(시|군|구)$/, "");
      // 지점 이름(…점)이 있으면 가게 이름만, 없으면 도시 이름을 앞에 붙여 검색
      var kw = encodeURIComponent((/점$/.test(p.name) || !area2 ? "" : area2 + " ") + p.name);
      more += '<a href="https://map.naver.com/p/search/' + kw + '" target="_blank" rel="noopener">네이버지도 ↗</a>';
      more += '<a href="https://app.catchtable.co.kr/ct/map/search-map?showTabs=true&serviceType=INTEGRATION&keyword=' + kw + "&keywordSearch=" + kw + '&isInitSearch=1" target="_blank" rel="noopener">캐치테이블 ↗</a>';
      more += '<a href="https://www.diningcode.com/list.dc?query=' + kw + '" target="_blank" rel="noopener">다이닝코드 ↗</a>';
    }
    var t = p.hot ? tasteOf(p.hot) : null, own = HOT_BY_ID[String(p.id)], tag = pick || !p.url ? "div" : "a";
    var badge = t ? '<span class="hot' + (p.hotLv === "pop" ? ' pop">⭐ 동네 인기' : '">🔥 예약 어려운 집') + "</span>" : "";
    var pv = p.demo || p.x == null ? badge : "<" + tag + ' class="pv" data-pv="' + esc(String(p.id)) + '" data-x="' + p.x + '" data-y="' + p.y + '"' +
      (tag === "a" ? ' href="' + esc(p.url) + '" target="_blank" rel="noopener" aria-label="' + esc(p.name) + ' 사진·메뉴 보기"' : "") + ">" +
      '<span class="pv-w">가게 앞 모습 불러오는 중</span>' + badge + (tag === "a" ? '<span class="pv-go">사진·메뉴 보기 ↗</span>' : "") + "</" + tag + ">";
    return '<div class="pname">' + (num ? '<span class="no">' + num + "</span>" : "") + esc(p.name) + (p.cat && p.name.indexOf(p.cat) < 0 ? ' <span class="cat">' + esc(p.cat) + "</span>" : "") + "</div>" + pv +
      (t ? '<div class="taste">' + "<b>" + esc(t.food || (own && T[own.type] ? T[own.type].label : "")) + "</b>" + "<span>" + esc(t.proof) + "</span></div>" : "") +
      (from ? '<div class="dd">' + from + "</div>" : "") + (p.addr ? '<div class="addr">' + esc(p.addr) + "</div>" : "") +
      (acts ? '<div class="acts">' + acts + "</div>" : "") + (more ? '<div class="more">' + more + "</div>" : "");
  }

  function result() {
    if (!state.planned) return "";
    var sch = schedule(), J = state.mode === "j", pp = perPerson();
    var anyDemo = state.stops.some(function (s) { var p = pickOf(s); return p && p.demo; });
    var hasMany = state.stops.some(function (s) { return s.cands.length > 1; });
    var askFirst = J && hasMany; // 파워J는 후보를 물어보는 것이, 일반은 정한 코스를 보내는 것이 먼저
    function sendBtn(cands, cls) {
      return '<button type="button" class="btn' + cls + '" data-act="' + (cands ? 'copycands">후보 보내고 물어보기' : 'copytext">정한 코스 단톡방에 보내기') + "</button>";
    }
    var h = '<section id="result" class="result"><div class="side">' +
      (state.ask ? '<div class="ask in-r"><b>친구가 보낸 후보예요</b><span>차수마다 마음에 드는 곳을 눌러 보고, 단톡방에 번호로 답해 주세요. 예) 1차 ②, 2차 ①</span></div>' : "") +
      '<div class="sum"><div class="sum-h"><div class="sum-t">' + esc([dateLabel(state.date), state.area, state.people + "명"].filter(Boolean).join(" · ")) + "</div>" +
      '<button type="button" class="link-btn" data-act="edit">조건 바꾸기</button></div>' +
      '<div class="sum-n"><div><small>1인</small><b>' + manwon(pp) + '</b></div><div><small>총</small><b>' + manwon(pp * state.people) + "</b></div>" +
      '<div><small>끝나는 시각</small><b>' + (sch.length ? hm(sch[sch.length - 1].end) : "-") + "</b></div></div>" +
      '<p class="hint">금액은 그 종류 가게의 보통 수준으로 잡은 대략값이에요.' +
      (state.stops.some(function (s) { return T[s.type].own && (s.budget == null || s.budget === ""); }) ? " 직접 적은 종류는 1인 2.5만원으로 어림했어요." : "") + "</p></div>" +
      (state.ask ? "" : sendBtn(askFirst, " send")) +
      (anyDemo ? "" : '<div id="map" class="map" role="img" aria-label="코스 지도"></div>') + '</div><div class="main">';

    h += '<ol class="tl">';
    state.stops.forEach(function (s, i) {
      var p = pickOf(s), t = T[s.type];
      h += '<li class="tl-i">';
      if (i > 0 && p) h += '<div class="move">' + moveLabel(sch[i].d) + "</div>";
      h += '<div class="card"><div class="c-h"><span class="time">' + hm(sch[i].arrive) + "–" + hm(sch[i].end) + '</span><span class="ord">' + (i + 1) + "차</span>" +
        '<span class="kind">' + t.label + '</span><span class="won">1인 ' + manwon(priceOf(s)) + "</span></div>";
      if (!p) h += '<div class="empty">근처에서 ' + t.label + '을(를) 못 찾았어요. 종류를 바꿔 보세요.</div>';
      else if (!J) {
        h += placeCard(p) + (s.cands.length > 1 ? '<button type="button" class="btn ghost wide" data-act="next" data-val="' + i + '">다른 곳 보기 (' + (s.pick + 1) + "/" + s.cands.length + ")</button>" : "");
      } else {
        h += '<div class="cands">' + s.cands.slice(0, 4).map(function (c, k) {
          var prev = i === 0 ? state.center : pickOf(state.stops[i - 1]);
          var dd = dist(prev, c);
          return '<label class="cand' + (k === s.pick ? " on" : "") + '"><input type="radio" name="c' + i + '" data-act="pick" data-stop="' + i + '" data-val="' + k + '"' + (k === s.pick ? " checked" : "") + ">" +
            placeCard(c, (i === 0 ? "모이는 곳에서 " : i + "차에서 ") + moveLabel(dd), state.ask ? k + 1 : 0, true) + "</label>";
        }).join("") + "</div>";
        if (i < state.stops.length - 1) h += '<button type="button" class="btn ghost wide" data-act="refind" data-val="' + (i + 1) + '">이 가게 근처로 ' + (i + 2) + "차부터 다시 찾기</button>";
      }
      if (state.people >= 8 && p && t.g !== "play") h += '<div class="warn">' + state.people + "명이라 미리 전화해서 자리를 잡아 두세요.</div>";
      h += "</div></li>";
    });
    h += "</ol>";
    h += '<p class="hint">가게는 근처에서 카카오 지도 추천 순서(인기·정보가 많은 곳이 위)로 골랐어요. 사진은 가게 앞 거리 모습이라 옆 건물이 보일 수도 있어요.</p>';
    if (hasMany) h += '<div class="ask"><b>정하기 전에 친구들한테 물어볼까요?</b><span>차수마다 후보를 번호로 정리해서 복사해 드려요. 단톡방에 붙여 넣고 "뭐 먹을래?" 물어보세요.</span>' +
      sendBtn(true, askFirst ? "" : " ghost") + "</div>";
    h += '<div class="share">' + sendBtn(false, askFirst ? " ghost" : "") +
      '<button type="button" class="btn ghost" data-act="copylink">링크만 복사</button>' +
      '<button type="button" class="btn ghost" data-act="save">이 코스 저장</button></div>';
    h += '<p class="hint">영업시간·휴무일은 가게마다 달라요. 출발 전에 카카오맵에서 한 번 확인하세요.</p>';
    h += "</div></section>";
    return h;
  }

  function savedBlock() {
    var list = savedList();
    if (!list.length) return "";
    return '<section class="saved"><h3>저장한 코스</h3>' + list.map(function (it, i) {
      return '<div class="sv"><button type="button" class="sv-o" data-act="load" data-val="' + i + '"><b>' + esc(it.title) + "</b><small>" + esc(it.sub) + "</small></button>" +
        '<button type="button" class="x" data-act="unsave" data-val="' + i + '" aria-label="저장한 코스 지우기">지우기</button></div>';
    }).join("") + "</section>";
  }

  function render() {
    var J = state.mode === "j";
    var keepFocus = document.activeElement && document.activeElement.id === "area";
    var y = window.scrollY, row = document.getElementById("areaRow"), rowX = row ? row.scrollLeft : 0;
    app.innerHTML =
      '<div class="modes" role="tablist">' +
      '<button type="button" role="tab" aria-selected="' + !J + '" data-act="mode" data-val="normal"><b>일반</b><small>3번 누르면 끝</small></button>' +
      '<button type="button" role="tab" aria-selected="' + J + '" data-act="mode" data-val="j"><b>파워J</b><small>분 단위로 내가 정함</small></button></div>' +
      (!KEY ? '<div class="demo top">지금은 연습 화면이라 가게를 예시로 보여 드려요.</div>' : connFail ? '<div class="demo top" role="alert">' + connMsg().replace("아래 ", "") + ' ' + (connWhy === "addr" ? '<a class="chip" href="' + SITE + '">정식 사이트 열기</a>' : '<button type="button" class="chip" data-act="reconn">다시 시도</button>') + '</div>' : "") +
      '<div class="setup">' + (J ? jSetup() : normalSetup()) + "</div>" + result() + (J ? savedBlock() : "");
    var ft = document.querySelector("footer");
    if (ft) ft.textContent = KEY ? "가게 정보: 카카오 지도 · 금액은 대략값이에요" : "연습 화면 · 가게와 주소는 모두 예시예요";
    window.scrollTo({ top: y, behavior: "instant" });
    row = document.getElementById("areaRow"); if (row) row.scrollLeft = rowX;
    if (keepFocus) { var a = document.getElementById("area"); a.focus(); a.setSelectionRange(a.value.length, a.value.length); }
    if (REAL && state.planned && !state.loading) drawMap();
    window.CCC_PV();
  }

  function drawMap() {
    var el = document.getElementById("map"); if (!el) return;
    var pts = state.stops.map(pickOf).filter(Boolean);
    if (!pts.length) return;
    var map = new kakao.maps.Map(el, { center: new kakao.maps.LatLng(pts[0].y, pts[0].x), level: 4 });
    var bounds = new kakao.maps.LatLngBounds(), path = [];
    state.stops.forEach(function (s, i) {
      var p = pickOf(s); if (!p) return;
      var ll = new kakao.maps.LatLng(p.y, p.x); bounds.extend(ll); path.push(ll);
      new kakao.maps.CustomOverlay({ map: map, position: ll, yAnchor: 1.1, content: '<div class="pin">' + (i + 1) + "차 " + T[s.type].label + "</div>" });
    });
    if (path.length > 1) new kakao.maps.Polyline({ map: map, path: path, strokeWeight: 4, strokeColor: "#c8401a", strokeOpacity: 0.9, strokeStyle: "shortdash" });
    if (state.center && state.center.name === "내 위치") {
      var mll = new kakao.maps.LatLng(state.center.y, state.center.x); bounds.extend(mll);
      new kakao.maps.CustomOverlay({ map: map, position: mll, xAnchor: 0.5, yAnchor: 0.5, zIndex: 9, content: '<div class="me-dot" title="내 위치"></div>' });
      map.setBounds(bounds, 50, 60, 30, 60);
    } else if (path.length > 1) map.setBounds(bounds, 50, 60, 30, 60);
  }

  // ---------- 동작 ----------
  function readArea() { var a = document.getElementById("area"); if (a) state.area = a.value.trim(); }

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]"); if (!b || b.tagName === "INPUT") return;
    var act = b.getAttribute("data-act"), val = b.getAttribute("data-val");
    readArea();
    switch (act) {
      case "mode":
        if (val === "j" && state.mode !== "j" && state.mood === "own" && !state.planned) applyOwn(); // 적은 내용을 파워J로 이어 감
        state.mode = val; store(MODE_KEY, val);
        if (val === "j") state.mood = state.mood; // 고른 내용 그대로 둠
        render(); break;
      case "area": state.area = val; state.center = null; render(); break;
      case "geo":
        if (!navigator.geolocation) return toast("이 기기에서는 내 위치를 쓸 수 없어요");
        toast("내 위치를 찾는 중…");
        window.CCC_HERE(function (h) {
          state.area = "내 위치"; state.center = { x: h.x, y: h.y, name: "내 위치" }; render(); toast("내 위치로 정했어요");
        }, function (err) { toast((err && err.code === 1 ? "위치 권한이 없어서" : "지금 위치를 못 잡아서") + " 못 찾았어요. 동네 이름을 적어 주세요"); });
        break;
      case "ppl": state.people = Math.max(2, Math.min(50, state.people + (+val))); render(); break;
      case "mood":
        state.mood = val; state.planned = false;
        if (val !== "own") state.stops = stopsFromMood(val);
        render();
        if (val === "own") document.querySelector("[data-own]").focus();
        break;
      case "dislike":
        var k = state.dislikes.indexOf(val);
        if (k >= 0) state.dislikes.splice(k, 1); else state.dislikes.push(val);
        render(); break;
      case "addstop":
        var last = state.stops[state.stops.length - 1], g = last ? T[last.type].g : "food";
        var ng = !last ? "food" : g === "food" ? "drink" : "play";
        var usedT = state.stops.map(function (x) { return x.type; });
        var pickT = Object.keys(T).filter(function (k) { return T[k].g === ng && usedT.indexOf(k) < 0 && state.dislikes.indexOf(k) < 0; })[0] || "arcade";
        state.stops.push(newStop(pickT)); state.mood = null; render(); break;
      case "rmstop": state.stops.splice(+val, 1); state.mood = null; if (!state.stops.length) state.planned = false; render(); break;
      case "plan": startPlan(); break;
      case "edit": app.scrollIntoView({ block: "start" }); break;
      case "reconn":
        b.disabled = true; b.textContent = "연결하는 중…"; connect(); break;
      case "next":
        var s = state.stops[+val]; s.pick = (s.pick + 1) % s.cands.length;
        if (+val < state.stops.length - 1) planFrom(+val + 1); else render();
        break;
      case "refind": planFrom(+val); break;
      case "copytext": copy(chatText()).then(function () { toast("복사했어요. 단톡방에 붙여 넣으세요"); }); break;
      case "copycands": copy(candText()).then(function () { toast("후보 목록을 복사했어요. 단톡방에 붙여 넣으세요"); }); break;
      case "copylink": copy(shareUrl()).then(function () { toast("링크를 복사했어요"); }); break;
      case "save":
        var list = savedList();
        list.unshift({ title: [dateLabel(state.date), state.area].filter(Boolean).join(" ") + " " + state.stops.length + "차 코스",
          sub: state.stops.map(function (x) { var p = pickOf(x); return T[x.type].label + (p ? "·" + p.name : ""); }).join(" → "), plan: packPlan() });
        store(SAVE_KEY, JSON.stringify(list.slice(0, 20)));
        toast(state.mode === "j" ? "저장했어요. 아래 '저장한 코스'에 있어요" : "저장했어요. 파워J 화면 아래에서 다시 볼 수 있어요");
        render(); break;
      case "load":
        var it = savedList()[+val]; if (it) { unpackPlan(it.plan); render(); var r = document.getElementById("result"); if (r) r.scrollIntoView({ block: "start" }); }
        break;
      case "unsave":
        var l2 = savedList(); l2.splice(+val, 1); store(SAVE_KEY, JSON.stringify(l2)); render(); break;
    }
  });

  document.addEventListener("change", function (e) {
    var el = e.target;
    if (el.getAttribute("data-act") === "pick") {
      state.stops[+el.getAttribute("data-stop")].pick = +el.getAttribute("data-val"); render(); return;
    }
    if (el.hasAttribute("data-bind")) { state[el.getAttribute("data-bind")] = el.value; render(); return; }
    if (el.hasAttribute("data-stop")) {
      var s = state.stops[+el.getAttribute("data-stop")], f = el.getAttribute("data-f");
      if (f === "type") { s.type = el.value; s.dur = T[el.value].dur; s.cands = []; s.pick = 0; state.mood = null; }
      else if (f === "dur") s.dur = +el.value;
      else if (f === "budget") { var v = el.value.replace(/[^0-9]/g, ""); s.budget = v === "" ? null : +v; }
      render();
    }
  });
  document.addEventListener("input", function (e) {
    if (e.target.id === "area") { state.area = e.target.value; state.center = null; }
    if (e.target.hasAttribute("data-own")) state.own[+e.target.getAttribute("data-own")] = e.target.value;
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target.id === "area") { e.preventDefault(); readArea(); startPlan(); }
    if (e.key === "Enter" && !e.isComposing && e.target.hasAttribute("data-own")) {
      e.preventDefault();
      var nx = document.querySelector('[data-own="' + (+e.target.getAttribute("data-own") + 1) + '"]');
      if (nx) nx.focus(); else startPlan();
    }
  });

  // ---------- 시작 ----------
  var savedMode = store(MODE_KEY); if (savedMode === "j" || savedMode === "normal") state.mode = savedMode;
  var qm = location.search.match(/[?&]mode=(j|normal)/); if (qm) state.mode = qm[1];
  var m = location.hash.match(/#p=([\w-]+)/);
  if (m) { try { unpackPlan(JSON.parse(b64d(m[1]))); } catch (e) { toast("링크가 깨져서 코스를 못 불러왔어요"); } }
  var mc = location.hash.match(/#c=([\w.\-!~%]+)/);
  if (mc) mc[1] = decodeURIComponent(mc[1]);
  if (mc) { try { unpackShort(mc[1]); m = mc; } catch (e) { toast("링크가 깨져서 코스를 못 불러왔어요"); } }
  render();
  // ---------- 가게 바로 찾기 (코스 없이 한 곳만) ----------
  window.CCC_FIND = function (area, what, here) {
    area = (area || "").trim(); what = (what || "").trim();
    if (!what && here) what = "맛집";
    if (!what) return Promise.reject(new Error("무엇을 찾을지 적어 주세요 (예: 삼겹살)"));
    return needKakao().then(function () {
      if (!REAL) {
        var from = { x: 127.1135, y: 36.8151 };
        return { center: area || "예시 동네", list: [0, 1, 2, 3, 4, 5].map(function (i) {
          return { name: "(예시) " + what + " " + "가나다라마바"[i] + "점", cat: "", addr: (area || "예시 동네") + " 예시로 " + (12 + i * 7), phone: "", url: "", d: 120 + i * 140, demo: true };
        }) };
      }
      var getC = here ? Promise.resolve({ x: here.x, y: here.y }) : area ? areaSearch(area).then(function (d) {
        if (!d.length) throw new Error("'" + area + "'을(를) 지도에서 못 찾았어요");
        return { x: +d[0].x, y: +d[0].y };
      }) : Promise.resolve(null);
      return getC.then(function (c) {
        var opt = c ? { x: c.x, y: c.y, radius: here ? 1500 : 2000, sort: here ? kakao.maps.services.SortBy.DISTANCE : kakao.maps.services.SortBy.ACCURACY } : {};
        var go = kFind(what, opt);
        // 내 위치: 1.5km 안에 3곳도 안 나오면 3km까지 넓힘
        if (here) go = go.then(function (d) { return d.length >= 3 ? d : kFind(what, { x: c.x, y: c.y, radius: 3000, sort: kakao.maps.services.SortBy.DISTANCE }); });
        // 사격장처럼 드문 곳: 하나도 없으면 10km까지
        if (c) go = go.then(function (d) { return d.length ? d : kFind(what, { x: c.x, y: c.y, radius: 10000, sort: kakao.maps.services.SortBy.DISTANCE }); });
        return go.then(function (d) {
          var list = d.map(fromKakao).slice(0, /^놀\s*거리$/.test(what) ? 16 : 10);
          list.forEach(markHot);
          // 목록(예약 어려운 집)에서 검색어와 맞는 종류·이름이고 2km 안이면 끼워 넣음
          var SYN = { "초밥": "japanese", "스시": "japanese", "오마카세": "japanese", "일식": "japanese", "회": "hoe", "횟집": "hoe", "고기": "samgyup", "고깃집": "samgyup", "돼지": "samgyup", "파스타": "western", "피자": "western", "양식": "western", "냉면": "hansik" };
          var best = what === "맛집"; // 맛집은 종류를 가리지 않고 목록의 가게를 모두 후보로
          if (c) HOT.forEach(function (h) {
            var t = T[h.type], hit = best || h.name.indexOf(what) >= 0 || SYN[what] === h.type || (t && (t.kw.indexOf(what) >= 0 || t.label.indexOf(what) >= 0 || what.indexOf(t.kw) >= 0));
            if (!hit || list.some(function (p) { return String(p.id) === String(h.id); })) return;
            if (dist(c, h) > (here ? 1000 : 2000)) return;
            list.push({ id: String(h.id), name: h.name, cat: "", addr: h.addr || "", phone: h.phone || "", url: "https://place.map.kakao.com/" + h.id, x: h.x, y: h.y, hot: h.why, hotLv: h.lv });
          });
          if (c) list.forEach(function (p) { p.d = dist(c, p); });
          if (best) { // 예약 어려운 집 → 동네 인기(가까운 순, 10곳까지) → 나머지
            var top = list.filter(function (p) { return p.hot; }).sort(function (a, b) { return ((a.hotLv === "pop") - (b.hotLv === "pop")) || a.d - b.d; }).slice(0, 10);
            var rest = list.filter(function (p) { return !p.hot; });
            if (here) rest.sort(function (a, b) { return a.d - b.d; });
            list = top.concat(rest);
          } else if (here) list.sort(function (a, b) { return a.d - b.d; });
          else list = list.filter(function (p) { return p.hot; }).concat(list.filter(function (p) { return !p.hot; }));
          return { center: area, list: list, here: !!here };
        });
      });
    });
  };
  window.CCC_PLACE_HTML = function (p, here, num) {
    return placeCard(p, p.d != null ? (here ? "내 위치에서 " : "입력한 동네에서 ") + moveLabel(p.d) : "", num);
  };
  window.CCC_DIST = dist;
  // 내 위치: 빠른 위치(와이파이·기지국)와 정밀 위치(위성)를 같이 물어봄.
  // 오차 300m 안이면 바로 쓰고, 아니면 3초까지만 더 나은 위치를 기다림
  var lastFix = null;
  window.CCC_HERE = function (ok, fail) {
    if (lastFix && lastFix.acc <= 300 && Date.now() - lastFix.at < 60000) return ok(lastFix);
    var best = null, done = false, late = false, left = 2;
    function finish() { if (done || !best) return; done = true; clearTimeout(timer); lastFix = best; ok(best); }
    function good(pos) {
      var c = pos.coords; left--;
      if (!best || c.accuracy < best.acc) best = { x: c.longitude, y: c.latitude, acc: c.accuracy, at: Date.now() };
      if (done) lastFix = best; // 뒤늦게 온 더 정확한 위치는 다음에 씀
      else if (late || !left || best.acc <= 300) finish();
    }
    function bad(err) {
      left--;
      if (best && !left) finish();
      else if (!done && !best && !left) { done = true; clearTimeout(timer); if (fail) fail(err); }
    }
    var timer = setTimeout(function () { late = true; finish(); }, 3000);
    navigator.geolocation.getCurrentPosition(good, bad, { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 });
    navigator.geolocation.getCurrentPosition(good, bad, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  };
  // 전에 위치를 허용한 기기면 화면이 열릴 때 미리 잡아 둠 (허용 전이면 묻지 않음)
  if (navigator.geolocation && navigator.permissions && navigator.permissions.query) {
    navigator.permissions.query({ name: "geolocation" }).then(function (p) { if (p.state === "granted") window.CCC_HERE(function () {}); }).catch(function () {});
  }
  // 내 위치 지도: 파란 점(나) + 번호 핀(가게). move(x, y)로 파란 점을 옮김
  window.CCC_NEAR_MAP = function (el, here, list) {
    if (!REAL || !el) return null;
    var LL = function (y, x) { return new kakao.maps.LatLng(y, x); };
    var map = new kakao.maps.Map(el, { center: LL(here.y, here.x), level: 4 });
    var bounds = new kakao.maps.LatLngBounds(); bounds.extend(LL(here.y, here.x));
    list.slice(0, 6).forEach(function (p, i) {
      if (p.x == null) return;
      var ll = LL(p.y, p.x); if (i < 4) bounds.extend(ll);
      new kakao.maps.CustomOverlay({ map: map, position: ll, yAnchor: 1.1, zIndex: 8 - i, content: '<a class="pin pn" href="#near' + i + '" title="' + esc(p.name) + '">' + (i + 1) + "</a>" });
    });
    var me = new kakao.maps.CustomOverlay({ map: map, position: LL(here.y, here.x), xAnchor: 0.5, yAnchor: 0.5, zIndex: 9, content: '<div class="me-dot" title="내 위치"></div>' });
    // 지도 칸 크기가 바뀌면(화면 회전·첫 표시) 다시 맞춤
    var fit = function () { map.relayout(); if (list.length) map.setBounds(bounds, 30, 30, 30, 30); else map.setCenter(LL(here.y, here.x)); };
    fit(); setTimeout(fit, 300);
    if (window.ResizeObserver) { var lastW = el.offsetWidth; new ResizeObserver(function () { if (el.offsetWidth !== lastW) { lastW = el.offsetWidth; fit(); } }).observe(el); }
    return {
      move: function (x, y) { me.setPosition(LL(y, x)); },
      center: function (x, y) { map.panTo(LL(y, x)); }
    };
  };

  connect().then(function () {
    if (m) { var r = document.getElementById("result"); if (r) r.scrollIntoView({ block: "start", behavior: "instant" }); }
  });
})();
