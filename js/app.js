// N2 文法ドリル: screens, quiz flow and storage.
// Content comes from js/data.js (window.N2, built by tools/bundle.mjs) and scheduling from
// js/srs.js (window.SRS). Classic scripts, no build step, so the page also works from file://.
(function () {
  "use strict";
  const D = window.N2;
  const S = window.SRS;
  const G = window.Sync || null; // gist sync (js/sync.js). Missing means sync stays off.
  // This build. version.json on the site holds the newest; a page left open on an older build stops
  // syncing and reloads itself, so old sync code never runs against newer progress. Bump both together.
  const APP_VERSION = "2026-12-10.2";
  const app = document.getElementById("app");
  const KEYS = { state: "n2drill.state.v2", settings: "n2drill.settings.v2", sync: "n2drill.sync.v1", wk: "n2drill.wk.v1", pack: "n2drill.pack.v1", shiori: "n2drill.shiori.v1" };
  // rlFrom: the day reading and listening join Today. Before it they show as optional blocks.
  const DEFAULTS = { upto: "all", size: 20, newPerDay: 12, maxReviews: 40, timer: true, eink: false, sound: false, missPause: 1500, examDate: "", wk: 27, kNew: 10, kSize: 30, vNew: 10, vSize: 20, rlFrom: "2026-11-16", lDaily: 8 };
  // Seconds the real paper allows, roughly: 問題7 and 問題8 per item, 問題9 per passage, vocab per item,
  // reading per text (with its questions).
  const MOCK_SECS = { p7: 25, p8: 50, p9: 360, v3: 20, v4: 25, v5: 25, v6: 45, r10: 150, r11: 360, r12: 420, r13: 600, r14: 420 };
  const TYPE_NAME = {
    p7: "問題7 · 文法形式の判断",
    p8: "問題8 · 文の組み立て",
    p9: "問題9 · 文章の文法",
    kr: "漢字 · 読み (like 問題1)",
    kw: "漢字 · 表記 (like 問題2)",
    km: "漢字 · 意味",
    kn: "漢字 · new",
    v3: "問題3 · 語形成",
    v4: "問題4 · 文脈規定",
    v5: "問題5 · 言い換え類義",
    v6: "問題6 · 用法",
    r14: "問題14 · 情報検索",
    r10: "問題10 · 内容理解（短文）",
    r11: "問題11 · 内容理解（中文）",
    r12: "問題12 · 統合理解",
    r13: "問題13 · 主張理解（長文）",
    l1: "聴解 問題1 · 課題理解",
    l2: "聴解 問題2 · ポイント理解",
    l3: "聴解 問題3 · 概要理解",
    l4: "聴解 問題4 · 即時応答",
    l5: "聴解 問題5 · 統合理解",
  };
  // Reading and listening types: short name and what it is.
  const RNAME = {
    r10: ["短文", "Short texts (問題10)"],
    r11: ["中文", "Mid-length texts (問題11)"],
    r12: ["統合理解", "Two texts, A and B (問題12)"],
    r13: ["長文", "Long opinion essay (問題13)"],
    r14: ["情報検索", "Information search (問題14)"],
  };
  const LNAME = {
    l1: ["課題理解", "What to do next (問題1)"],
    l2: ["ポイント理解", "The point asked (問題2)"],
    l3: ["概要理解", "The main point (問題3)"],
    l4: ["即時応答", "Quick response (問題4)"],
    l5: ["統合理解", "Comparing options (問題5)"],
  };
  // What the learner does before pressing play, per listening type.
  const LHOW = {
    l1: "Read the four choices. Then press play, close your eyes and listen once. Who does what next?",
    l2: "Read the four choices. Then press play, close your eyes and listen once for the one point asked.",
    l3: "Nothing is printed. Listen for the main point. The question and four choices come at the end.",
    l4: "One line, then three replies. Pick the reply that fits.",
    l5: "A longer talk. Read any printed choices first, then listen once.",
  };
  const RTYPES = ["r10", "r11", "r12", "r13", "r14"];
  const LTYPES = ["l1", "l2", "l3", "l4", "l5"];
  const CIRCLED = "①②③④⑤⑥";
  // Time logged by hand, for the weekly hours goal.
  // `video` entries are written by the lesson video page, not the form.
  const HOUR_CATS = { imm: "Immersion", tutor: "Tutor lesson", book: "Textbook or Try N2", mock: "Mock paper", other: "Other", video: "Lesson video" };
  const WEEK_GOAL = 18;
  // Vocab types: short name, what it asks, and the instruction shown above the choices.
  const VNAME = {
    v3: ["語形成", "Word formation (問題3)", "Which goes in the blank to make one word?"],
    v4: ["文脈規定", "Context (問題4)", "Which word fits the blank?"],
    v5: ["言い換え", "Closest meaning (問題5)", "Which is closest in meaning to the underlined words?"],
    v6: ["用法", "Usage (問題6)", "Which sentence uses this word correctly?"],
  };
  const STATUS = {
    new: ["○", "New"],
    learning: ["◔", "Learning"],
    solid: ["◑", "Solid"],
    auto: ["●", "Automatic"],
    weak: ["✕", "Weak"],
  };
  const REPO = "https://github.com/Daiwa-Scholars-Two-Thousand-Twenty-VIBE/n2-grammar-drill";

  // ---------- storage ----------
  function load(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }
  function save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      // Private windows can refuse storage. Progress then lasts for this tab only.
    }
  }
  // `state` stays one object for the whole visit (import, reset and sync refill it in place),
  // so nothing that holds it ever goes stale.
  const state = Object.assign(S.emptyState(), load(KEYS.state) || {});
  function replaceState(next) {
    if (next === state) return;
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, S.emptyState(), next);
  }
  const storedSettings = load(KEYS.settings);
  const migrate = (s) => (G && G.migrateSettings ? G.migrateSettings(s) : s);
  // Fresh devices start already migrated with no `_ts`, so connecting sync never overwrites the gist with defaults.
  let settings = storedSettings ? migrate(Object.assign({}, DEFAULTS, storedSettings)) : Object.assign({}, DEFAULTS, { cap40: true, try5: true });
  const saveState = () => save(KEYS.state, state);
  // `_ts` says which device changed settings last, so sync keeps the newer ones.
  const saveSettings = () => {
    settings._ts = Date.now();
    save(KEYS.settings, settings);
  };
  // Persist one-off migrations locally without bumping `_ts`, so an older device never clobbers
  // newer settings on another device, and a fresh device never overwrites the gist with defaults.
  if (storedSettings && (!storedSettings.cap40 || !storedSettings.try5)) save(KEYS.settings, settings);
  // This device's sync link. It holds the token, so it never goes into the synced file.
  // `seenAt` is GitHub's time on the newest copy of the gist this device has seen: a read older than
  // that is a stale copy and must never be merged and written back.
  const sync = Object.assign({ token: "", gist: "", login: "", last: 0, reset: 0, seenAt: "" }, load(KEYS.sync) || {});
  const saveSync = () => save(KEYS.sync, sync);
  // Minutes read in Shiori (the Android reader) per day, taken from its reading log in the gist at
  // each sync. Kept apart from `state`: it is never written back, so it can never be counted twice.
  // `at` is when it was last read. A log that cannot be read leaves the last good copy in place.
  const shiori = Object.assign({ days: {}, at: 0 }, load(KEYS.shiori) || {});
  function takeShiori(log) {
    const days = G && G.shioriMinutes ? G.shioriMinutes(log) : null;
    if (!days) return false;
    const changed = G.stableStringify(days) !== G.stableStringify(shiori.days || {});
    Object.assign(shiori, { days, at: Date.now() });
    save(KEYS.shiori, shiori);
    return changed;
  }

  // ---------- indexes ----------
  const pointById = new Map(D.points.map((p) => [p.id, p]));
  const setById = new Map(D.sets.map((s) => [s.id, s]));
  const qById = new Map(D.questions.map((q) => [q.id, q]));
  const lessonKeys = Object.keys(D.lessons);
  const setsOf = new Map();
  for (const s of D.sets) {
    for (const id of s.members) {
      if (!setsOf.has(id)) setsOf.set(id, []);
      setsOf.get(id).push(s);
    }
  }
  const pointsOfQ = (q) => (q.type === "p9" ? q.qs.map((b) => b.point) : [q.point]);
  const K = D.kanji || [];
  const kanjiOf = new Map(K.map((x) => [x.k, x]));
  const SOUND = window.N2_SOUND || {}; // js/sound.js, the sound part of each gap kanji that has one
  const isK = (q) => q.type[0] === "k";
  const V = D.vocab || [];
  const vById = new Map(V.map((q) => [q.id, q]));
  const R = D.passages || [];
  const rById = new Map(R.map((p) => [p.id, p]));
  const isV = (q) => q.type[0] === "v";
  // Reading texts (問題10 to 13), listening items (聴解 問題1 to 5), their audio and the reading tips.
  const RT = D.texts || [];
  const tById = new Map(RT.map((p) => [p.id, p]));
  const RALL = [...RT, ...R]; // every reading text, 情報検索 included
  const AUD = D.audio || {};
  // Lesson videos (tools/build_videos.py): one per 第2部 and 第3部 point, in book order.
  const VID = D.videos || {};
  const VIDS = D.points.filter((p) => VID[p.id]);
  const LALL = D.listen || [];
  const lById = new Map(LALL.map((x) => [x.id, x]));
  // Listening items that can be played: only those with recorded audio. There is no synthetic fallback.
  let L = [];
  const refreshL = () => (L = LALL.filter((x) => AUD[x.id]));
  refreshL();
  const TIPS = D.tips || { techniques: [], types: [], listening: [], listenGeneral: [] };
  const tipById = new Map([...(TIPS.techniques || []), ...(TIPS.types || []), ...(TIPS.listening || [])].map((t) => [t.id, t]));
  if (TIPS.intro) tipById.set("intro", TIPS.intro);
  for (const t of TIPS.extra || []) tipById.set(t.id, t);
  // Skills that belong to a whole exam part rather than a Part 1 technique map onto that part's guide.
  const TIP_ALIAS = { compare: "r12", gist: "intro" };
  const tipFor = (id) => tipById.get(id) || tipById.get(TIP_ALIAS[id]);
  const skillName = (id) => {
    const t = tipById.get(id);
    return t ? `${t.ja} · ${t.en}` : { gist: "全体 · Main point", compare: "統合 · Comparing A and B" }[id] || id;
  };
  const isR = (q) => q.type[0] === "r"; // r10 to r14
  // Reading notes (content/notes_*.json): the lesson shown after a text's questions.
  const NOTES = D.notes || {};
  // Mock #3 Revision Pack (content/revision_pack.json): separate study area with local checklist/quiz progress.
  const PACK = D.pack || null;
  const packModById = new Map(((PACK && PACK.modules) || []).map((m) => [m.id, m]));
  const packState = Object.assign({ done: {}, days: {}, checks: {}, tries: {}, engineDays: {}, engineMiss: {} }, load(KEYS.pack) || {});
  if (!packState.engineDays) packState.engineDays = {};
  if (!packState.engineMiss) packState.engineMiss = {};
  const savePack = () => save(KEYS.pack, packState);
  const packUI = { cat: "all", selfTest: false };
  const ENGINE_DAILY = 12;
  // The traps the paper builds wrong choices from: a short name, and the check that beats it.
  const TRAPS = {
    opposite: ["Opposite of the text", "Check the direction: ない, わけではない, 逆に, かえって."],
    elsewhere: ["True, but not the answer", "It is in the text, but it answers another question. Read the stem again."],
    notsaid: ["Not in the text", "It sounds sensible. If you cannot point to the line, cross it out."],
    half: ["Half right", "Read the choice to its last word. One part was changed or added."],
    swap: ["Right words, wrong owner", "Check who, or which side, each part belongs to."],
    rejected: ["The view the writer rejects", "What comes before しかし, or after 確かに, is there to be answered."],
    extreme: ["Stronger than the text", "The text hedges (かもしれない, とは限らない). The choice does not."],
    narrow: ["Too narrow", "One example or detail is not the main point."],
    literal: ["Read literally", "It is a figure of speech. Ask what it stands for."],
    oneonly: ["Only one text says it", "Test the choice against A, then against B."],
    cond: ["Fails a condition", "List the person's conditions and tick each one off."],
    note: ["Misses a ※ note", "Read every ※, exception and deadline before you choose."],
  };
  const ROLES = { topic: "Topic", view: "Others' view", turn: "Turn", claim: "Writer's point", reason: "Reason", example: "Example", restate: "Said again", question: "Writer's question", ask: "The request", fact: "" };
  // Where the answer usually sits, by technique. Shown beside each question before the text is read.
  const WHERE = {
    contrast: "Find the two sides. The point comes after しかし, 一方 or それに対して.",
    rephrase: "Find where the text says it again: つまり, 要するに, 〜ということだ.",
    metaphor: "A likeness. The sentence after it says what the picture stands for.",
    question: "Find the writer's own question (〜だろうか). The answer follows it.",
    claim: "Hunt the endings: 〜べきだ, 〜のではないだろうか, 〜と思う. Usually near the end.",
    ref: "Pointing word. Look backward one or two sentences, then put your answer in its place.",
    who: "Who or what. The subject is often left out: carry it over from the sentence before.",
    meaning: "Read one sentence before the underline and one after. One of them re-words it.",
    reason: "Read just before and just after the underline: から, ので, ため, 〜のだ.",
    example: "The cases in the choices are new: none is in the text. Find the writer's rule, then pick the case that fits it.",
    gist: "Main point. The last paragraph, and whatever follows しかし.",
    purpose: "What must the reader do? Look for 〜てください and 〜をお願いします, near the end.",
    compare: "Decide what A says and what B says, then test each choice against both.",
    r14: "Note the person's conditions: day, time, age, where they live, what they have.",
  };
  // One line on how to attack each part of the paper.
  const TYPE_PLAN = {
    r10: "One question. Read it, then find the writer's point: the last sentence, or what follows しかし or ところが.",
    r11: "The questions follow the order of the text. Read to the first underline, answer it, then read on.",
    r12: "Two short texts on one topic. For each, decide: for, against, or a condition? Then test each choice against both.",
    r13: "Long. The claim sits in the paragraphs around the story, often the last ones. The questions follow the order of the text: answer each one when you reach its underline.",
    r14: "Do not read the whole notice. Take the conditions from the question, cut the table by them, then check every ※. If the choices name four things, check only those four rows.",
    practical: "A practical text. Who writes to whom, and what must the reader do? The request usually comes near the end.",
  };
  const planFor = (q) => (["メール", "お知らせ", "メモ"].includes(q.genre) ? TYPE_PLAN.practical : TYPE_PLAN[q.type] || "");
  // Signal words: a connective at the head of a sentence, and the ending that carries a claim or a reason.
  const SIG_HEAD = /^(しかしながら|しかし|ところが|けれども|だが|でも|それでも|それなのに|とはいえ|とはいっても|一方で|一方|それに対して|これに対して|逆に|反対に|むしろ|つまり|すなわち|要するに|言い換えれば|いわば|なぜなら|というのは|というのも|だから|ですから|そのため|このため|したがって|その結果|これにより|こうして|そこで|それで|果たして|そもそも|たとえば|例えば|実際|実は|確かに|たしかに|もちろん|なるほど|また|さらに|そのうえ|しかも|それに|ただし|ただ|もっとも|それでは|では)(?=[、，　 ]|[^ぁ-ん])/;
  const SIG_TAIL = /(のではないだろうか|のではないでしょうか|ではないだろうか|ではないでしょうか|のではないか|べきではない|べきである|べきだろう|べきだ|なければならない|必要がある|必要だろう|に違いない|にちがいない|はずだ|わけではない|わけにはいかない|とは限らない|とはかぎらない|かもしれない|かもしれません|と思うのです|と思う|と思います|気がする|はしないか|必要である|と考える|と考えている|と言えるだろう|と言える|といえる|てほしい|たいものだ|のである|のです|んです|のだ|だろう|でしょう|からだ|からである|ためだ|ためである)([。」）]*)$/;
  const isL = (q) => q.type[0] === "l";
  // 問題9 passages, reading texts and 問題5 listening items hold several questions, answered one at a time.
  const isMulti = (q) => q.type === "p9" || isR(q) || q.type === "l5";
  const itemById = (id) => qById.get(id) || vById.get(id) || rById.get(id) || tById.get(id) || lById.get(id);
  const storeOf = (q) => (isK(q) ? "kanji" : isV(q) ? "vocab" : isR(q) ? "reading" : isL(q) ? "listen" : "points");
  // Listening choices read aloud (問題3, 4 and one-question 問題5) keep the order they were recorded in.
  const spokenOf = (q) => q.type === "l3" || q.type === "l4" || (q.type === "l5" && q.qs.length === 1);
  const orderOf = (q) => (AUD[q.id] && AUD[q.id].order) || S.spokenOrder(q.id, q.type === "l4" ? 3 : 4);
  const readCount = (p) => seenQ(`${p.id}#1`);
  const lstatus = (it) => S.status(state.listen[it.type === "l5" ? `${it.id}#1` : it.id], S.TARGET[it.type]);

  const today = () => S.dayStr(new Date());
  // The exam the countdown aims at: the date set in Settings while it is still ahead, otherwise the next JLPT
  // (first Sunday of July or December). So a sat exam never leaves the header on "passed".
  const examDay = () => (settings.examDate && settings.examDate >= today() ? settings.examDate : S.nextExam());
  // The revision pack was built for one exam (PACK.summary.exam); its banner and day plan stop after it.
  const packLive = () => !!PACK && today() <= PACK.summary.exam;
  const status = (id) => S.status(state.points[id]);
  const kstatus = (k) => S.status(state.kanji[k], S.TARGET.kr);
  const vstatus = (q) => S.status(state.vocab[q.id], S.TARGET[q.type]);
  // Kanji your WaniKani level already covers are left out of new introductions.
  const inGap = (x) => !(x.wk && x.wk <= settings.wk);

  // Which lessons count, from the "I have studied up to" setting. null means everything.
  function covered() {
    if (settings.upto === "all") return null;
    const i = lessonKeys.indexOf(settings.upto);
    return i < 0 ? null : new Set(lessonKeys.slice(0, i + 1));
  }
  function scopedPoints() {
    const cov = covered();
    return D.points.filter((p) => !cov || cov.has(p.l));
  }
  // Questions for scheduled modes (today, mock, passage): every point they test must be in scope.
  function pool() {
    const cov = covered();
    return D.questions.filter((q) => pointsOfQ(q).every((id) => !cov || cov.has(pointById.get(id).l)));
  }

  // ---------- small helpers ----------
  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  function fmtDate(ds) {
    const [y, m, d] = ds.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  function fmtSecs(secs) {
    const s = Math.round(secs);
    return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : `${s} s`;
  }
  const lessonLabel = (l) => (/^\d+$/.test(l) ? `Lesson ${l}` : { IV: "Section IV", P2: "第2部", P3: "第3部", X: "敬語", T: "TRY! N2" }[l] || l);
  const glyph = (st) => `<span class="st ${st}" title="${STATUS[st][1]}">${STATUS[st][0]}</span>`;
  function chip(id) {
    const p = pointById.get(id);
    return p ? `<button class="chip jp" data-act="point" data-id="${esc(id)}">${esc(p.form)}</button>` : "";
  }
  const seenQ = (id) => (state.qs[id] ? state.qs[id].seen : 0);

  function toast(msg) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  let audio = null;
  function beep(ok) {
    if (!settings.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = ok ? 880 : 196;
      g.gain.setValueAtTime(0.08, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.18);
      o.connect(g).connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + 0.2);
    } catch (e) {
      // No audio available; stay silent.
    }
  }

  function download(name, text, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 500);
  }

  // Sentence or passage to HTML: blanks become boxes (or the filled answer) and cue words are marked.
  function rich(text, { cues = [], fill = {}, current = null } = {}) {
    const ranges = [];
    const re = /（　　）|\{(\d+)\}/g;
    let m;
    while ((m = re.exec(text))) ranges.push({ s: m.index, e: m.index + m[0].length, blank: m[1] || "" });
    for (const c of cues) {
      if (!c) continue;
      let from = 0;
      let at;
      while ((at = text.indexOf(c, from)) >= 0) {
        ranges.push({ s: at, e: at + c.length });
        from = at + c.length;
      }
    }
    ranges.sort((a, b) => a.s - b.s);
    let out = "";
    let pos = 0;
    for (const r of ranges) {
      if (r.s < pos) continue;
      out += esc(text.slice(pos, r.s));
      if (r.blank !== undefined) {
        const f = fill[r.blank];
        const cls = r.blank === current ? " current" : "";
        out += f !== undefined
          ? `<span class="blank filled${cls}">${esc(f)}</span>`
          : `<span class="blank${cls}">${r.blank ? `<span class="n">${r.blank}</span>` : "　"}</span>`;
      } else {
        out += `<mark class="cue">${esc(text.slice(r.s, r.e))}</mark>`;
      }
      pos = r.e;
    }
    return out + esc(text.slice(pos));
  }

  // ---------- routing ----------
  let sess = null; // the running quiz
  let last = null; // the finished quiz, for the results screen
  const browse = { q: "", f: "all" };
  const setFilter = { f: "all" };
  const kbrowse = { q: "", f: "all" };

  // The four tabs. A page opened from a tab (sets, custom, settings) goes back to that tab.
  const TAB_NAME = { home: "Today", practice: "Practice", progress: "Progress", library: "Library" };
  let fromTab = "library";

  function screenOf() {
    return location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
  }
  function nav(to) {
    const target = "#/" + to;
    if (location.hash === target) render();
    else location.hash = target;
  }
  function paint(html, tabs = false) {
    app.innerHTML = html;
    document.body.classList.toggle("has-tabs", tabs);
  }
  // `keepScroll` is for a background refresh (a sync brought new progress): stay where the reader is.
  function render(keepScroll) {
    closeModal();
    leaveVideo();
    refreshL();
    document.body.classList.toggle("eink", !!settings.eink);
    const [screen, arg] = screenOf();
    let html;
    let tab = null;
    switch (screen) {
      case "quiz":
        if (!sess) return nav("home");
        return paintQuiz(true);
      case "results":
        if (!last) return nav("home");
        html = viewResults();
        break;
      case "practice":
        tab = screen;
        html = viewPractice();
        break;
      case "progress":
        tab = screen;
        html = viewProgress();
        break;
      case "library":
        tab = screen;
        html = viewLibrary();
        break;
      case "sets":
        html = viewSets();
        break;
      case "set":
        html = setById.has(arg) ? viewSet(setById.get(arg)) : viewSets();
        break;
      case "browse":
        html = viewBrowse();
        break;
      case "rules":
        html = viewRules(arg);
        break;
      case "custom":
        html = viewCustom();
        break;
      case "kanji":
        html = viewKanji();
        break;
      case "vocab":
        html = viewVocab();
        break;
      case "settings":
        html = viewSettings();
        break;
      case "tips":
        html = viewTips();
        break;
      case "tip":
        html = viewTip(arg);
        break;
      case "videos":
        html = viewVideos();
        break;
      case "video":
        html = VID[arg] ? viewVideo(arg) : viewVideos();
        break;
      case "pack": {
        const [, sub, sub2] = screenOf();
        if (!PACK) {
          tab = "home";
          html = viewToday();
        } else if (sub === "autopsy") {
          html = viewPackAutopsy(sub2);
        } else if (sub && packModById.has(sub)) {
          html = viewPackModule(packModById.get(sub));
        } else {
          html = viewPack();
        }
        break;
      }
      default:
        tab = "home";
        html = viewToday();
    }
    if (tab) fromTab = tab;
    paint(html, !!tab);
    if (screen === "video" && VID[arg]) wireVideo(arg);
    if (keepScroll !== true) window.scrollTo(0, 0);
  }

  function header() {
    const exam = examDay();
    const days = exam ? S.daysBetween(today(), exam) : null;
    return `<header class="top">
      <button class="brand" data-act="nav" data-to="home"><h1>N2 文法ドリル</h1><small>pick the right form, fast</small></button>
      ${exam ? `<div class="exam">JLPT ${esc(fmtDate(exam))}<b>${days >= 0 ? `${days} days` : "passed"}</b></div>` : ""}
    </header>`;
  }
  const back = (to = fromTab, label = TAB_NAME[to] || "Back") => `<p><button class="linkish" data-act="nav" data-to="${to}">← ${label}</button></p>`;

  // ---------- daily counts ----------
  function todayCounts() {
    const t = today();
    const byPoint = S.indexByPoint(pool());
    const pts = scopedPoints().filter((p) => byPoint.has(p.id));
    const ps = (id) => state.points[id];
    const dueAll = pts.filter((p) => ps(p.id) && ps(p.id).seen && ps(p.id).due <= t).length;
    // At most `maxReviews` reviews a day (0 means no cap). The rest stay due and come first tomorrow,
    // because Today takes the oldest due date first.
    const cap = Number(settings.maxReviews) > 0 ? Number(settings.maxReviews) : Infinity;
    const due = Math.min(dueAll, Math.max(0, cap - S.reviewsToday(state, t)));
    const held = dueAll - due;
    const fresh = pts.filter((p) => !ps(p.id) || !ps(p.id).seen).length;
    const newLeft = Math.min(fresh, Math.max(0, settings.newPerDay - S.newToday(state, t)));
    const tomorrow = pts.filter((p) => ps(p.id) && ps(p.id).seen && ps(p.id).due === S.addDays(t, 1)).length;
    // Due points come first when there is a backlog, but a quarter of the session stays open for new ones.
    const n = Math.min(settings.size, due + newLeft);
    const nNew = Math.min(newLeft, Math.max(n - due, Math.floor(n / 4)));
    return { due, held, fresh, newLeft, tomorrow, n, nNew, left: due + newLeft };
  }

  function dayStreak() {
    const studied = (d) => state.days[d] || state.kdays[d] || state.vdays[d] || state.rdays[d] || state.ldays[d];
    let d = today();
    if (!studied(d)) d = S.addDays(d, -1);
    let n = 0;
    while (studied(d)) {
      n++;
      d = S.addDays(d, -1);
    }
    return n;
  }

  // The day as three blocks: grammar, then vocab, then kanji. `left` is all a block has left today
  // (due plus new); it runs in rounds of the session size, and `n` is the next round. Rounds never add
  // to the day: a point answered in one round is not due again until tomorrow at the earliest.
  function dayPlan() {
    const t = today();
    const g = todayCounts();
    const rounds = (c, size, about) => {
      const parts = [c.due ? `${c.due} to review` : "", c.newLeft ? `${c.newLeft} new` : ""].filter(Boolean).join(" + ");
      const r = Math.ceil(c.left / size);
      const held = c.held ? ` · ${c.held} wait for tomorrow` : "";
      return { n: c.n, left: c.left, rounds: r, sub: c.left ? `${parts}${r > 1 ? ` · ${r} rounds` : ""}${held}` : c.held ? `Daily cap reached${held}` : about };
    };
    const plan = [{ id: "grammar", name: "Grammar", ...rounds(g, settings.size, "問題7 and 8: the right form, fast"), mins: (g.left * 40) / 60, done: (state.days[t] || {}).n || 0, act: "today", unit: "questions" }];
    if (V.length) {
      const v = vocabCounts();
      plan.push({ id: "vocab", name: "Vocab", ...rounds(v, settings.vSize, "語形成, 文脈規定, 言い換え, 用法"), mins: (v.left * 35) / 60, done: (state.vdays[t] || {}).n || 0, act: "vocab-today", unit: "items" });
    }
    if (K.length) {
      const k = kanjiCounts();
      plan.push({ id: "kanji", name: "Kanji", ...rounds(k, settings.kSize, `Exam kanji past WaniKani ${settings.wk}`), mins: (k.left * 15 + k.newLeft * 20) / 60, done: (state.kdays[t] || {}).n || 0, act: "kanji-today", unit: "kanji" });
    }
    // Reading and listening: optional blocks until settings.rlFrom, then part of the day.
    const optional = t < settings.rlFrom;
    const until = optional ? `Optional until ${fmtDay(settings.rlFrom)} · ` : "";
    if (RALL.length) {
      const read = readToday();
      const next = read ? [] : S.buildReadingDaily({ state, texts: RALL, today: t, rng: () => 0 });
      const type = next.length ? next[0].type : "r10";
      plan.push({ id: "reading", name: "Reading", sub: `${until}${next.length ? `${RNAME[type][0]}, timed` : "one timed text set"}`, n: read ? 0 : 1, mins: next.reduce((a, p) => a + S.PACE[p.type], 0) / 60, done: (state.rdays[t] || {}).n || 0, act: "read-today", unit: "set", optional });
    }
    if (L.length) {
      const heard = (state.ldays[t] || {}).n || 0;
      const n = Math.max(0, Math.min(settings.lDaily, L.length) - heard);
      plan.push({ id: "listening", name: "Listening", sub: `${until}one play each, eyes closed`, n, mins: n * 1.3, done: heard, act: "listen-today", unit: "items", optional });
    }
    for (const b of plan) b.mins = b.n ? Math.max(1, Math.round(b.mins)) : 0;
    return plan;
  }
  const fmtDay = (ds) => {
    const [y, m, d] = ds.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  };
  // A reading text finished today, in any mode.
  const readToday = () => Object.values(state.rlog || {}).some((e) => !e.del && e.d === today());
  const nextBlock = () => dayPlan().find((b) => b.n > 0 && !b.optional);

  // Today, Practice, Progress and Library. The quiz and the screens under Library have no tab bar.
  function tabbar(active) {
    const tabs = [["home", "今日", "Today"], ["practice", "練習", "Practice"], ["progress", "記録", "Progress"], ["library", "資料", "Library"]];
    return `<nav class="tabbar" aria-label="Sections">${tabs
      .map(([to, jp, en]) => `<button class="${to === active ? "on" : ""}" data-act="nav" data-to="${to}"${to === active ? ' aria-current="page"' : ""}><span class="jp">${jp}</span>${en}</button>`)
      .join("")}</nav>`;
  }

  // One stacked bar for a group of statuses: automatic, solid, learning, weak, then not met.
  function statusBar(label, sts) {
    const k = { auto: 0, solid: 0, learning: 0, weak: 0, new: 0 };
    sts.forEach((s) => k[s]++);
    const w = (x) => ((x / sts.length) * 100).toFixed(1);
    return `<div><div class="lab"><span>${esc(label)}</span><span>${k.auto + k.solid}/${sts.length}</span></div>
      <div class="bar">${["auto", "solid", "learning", "weak", "new"].map((s) => (k[s] ? `<span class="${s}" style="width:${w(k[s])}%"></span>` : "")).join("")}</div></div>`;
  }
  const legend = () =>
    `<div class="legend">${["auto", "solid", "learning", "weak"].map((s) => `<span><i class="st-${s}"></i>${STATUS[s][1]}</span>`).join("")}<span><i style="border:1px solid var(--line)"></i>Not met</span></div>`;

  // ---------- today ----------
  function viewToday() {
    const plan = dayPlan();
    const next = plan.find((b) => b.n > 0 && !b.optional);
    const left = plan.filter((b) => !b.optional).reduce((a, b) => a + b.mins, 0);
    const answered = plan.reduce((a, b) => a + b.done, 0);
    const rows = plan
      .map((b) => {
        const done = !b.n;
        const right = done ? (b.done ? `${b.done === true ? "" : `${b.done} `}done` : "Nothing due") : `${b.unit === "set" ? "1 set" : b.left || b.n} · ${b.mins} min`;
        const inner = `<span class="tick${done ? " on" : ""}" aria-hidden="true">${done ? "✓" : ""}</span><span><b>${b.name}</b><small>${esc(b.sub)}</small></span><span class="meta">${right}</span>`;
        const cls = `block${b.optional ? " opt" : ""}`;
        return done ? `<div class="${cls} done">${inner}</div>` : `<button class="${cls}" data-act="${b.act}">${inner}</button>`;
      })
      .join("");
    const date = new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
    const main = next
      ? `<button class="btn primary wide go" data-act="${next.act}">Start ${next.name.toLowerCase()}: ${next.left > next.n ? `the first ${next.n} of ${next.left} ${next.unit}` : `${next.n} ${next.unit}, about ${next.mins} min`}</button>`
      : `<button class="btn wide" data-act="nav" data-to="practice">Extra practice</button>`;
    const ever = [state.days, state.kdays, state.vdays, state.rdays, state.ldays].some((l) => Object.keys(l).length);
    const req = plan.filter((b) => !b.optional).length;
    const blocks = req === 1 ? "one short block" : `${req} short blocks, grammar first`;
    const firstTime = ever
      ? ""
      : `<div class="card"><h3>How this works</h3><ul class="small" style="margin:0;padding-left:18px">
          <li>Do <b>Today</b> once a day: ${blocks}. Each item comes back just before you would forget it.</li>
          <li>After each answer, read the one-line <b>tell</b>. That is the thing to learn.</li>
          <li>Right but slow counts as not learned yet, so it comes back tomorrow.${settings.maxReviews > 0 ? ` Grammar reviews stop at ${settings.maxReviews} a day; the rest wait.` : ""}</li>
          <li>Mocks${R.length ? ", look-alike sets and 情報検索" : " and look-alike sets"} are in <b>Practice</b>.</li>
          ${RALL.length || L.length ? `<li>Reading and listening are optional until ${esc(fmtDay(settings.rlFrom))}, then part of Today.</li>` : ""}
          <li>Still working through the book? Set how far you have got in <button class="linkish" data-act="nav" data-to="settings">Settings</button>.</li>
        </ul></div>`;
    const streak = dayStreak();
    const engineCard = (() => {
      const all = enginePool("mixed");
      if (!all.length) return "";
      const rec = packState.engineDays[today()] || { n: 0, right: 0 };
      const leftN = Math.max(0, ENGINE_DAILY - rec.n);
      const done = leftN === 0;
      const misses = all.filter((q) => (packState.engineMiss[q.id] || 0) > 0).length;
      const mins = Math.max(1, Math.round(((leftN || ENGINE_DAILY) * 25) / 60));
      const pill = done
        ? `<span class="pack-pill ok">✓ ${rec.n} done today (${rec.right} right)</span>`
        : `<span class="pack-pill">${rec.n}/${ENGINE_DAILY} today</span>`;
      return `<div class="card pack-banner">
        <div class="row">
          <div><span class="kicker">Daily weak-spot drill · ${all.length} mixed questions</span><h3 class="jp" style="margin:2px 0 0">自他動詞 × 受身・使役</h3></div>
          ${pill}
        </div>
        <p class="muted small" style="margin:0">Alternates transitive/intransitive (が vs を, 〜てある/ている/ように) and passive/causative/causative-passive so you check subject &amp; particle every time${misses ? ` · ${misses} missed queued first` : ""}.</p>
        <div class="row">
          <button class="btn ${done ? "" : "primary"}" data-act="engine-drill" data-t="mixed">${done ? `Do another ${ENGINE_DAILY} mixed` : `Start ${leftN} mixed (~${mins} min)`}</button>
          <button class="btn" data-act="engine-drill" data-t="jita">自他動詞 (10)</button>
          <button class="btn" data-act="engine-drill" data-t="voice">受身・使役 (10)</button>
        </div>
      </div>`;
    })();
    const packCard = packLive()
      ? (() => {
          const doneMods = PACK.modules.filter((m) => packState.done[m.id]).length;
          const totalChecks = PACK.modules.reduce((a, m) => a + m.quiz.length, 0);
          const rightChecks = PACK.modules.reduce((a, m) => a + m.quiz.filter((q) => packState.checks[q.id] && packState.checks[q.id].ok).length, 0);
          return `<div class="card pack-banner">
            <div class="row">
              <div><span class="kicker">Separate study area · Mock #3 → 6 Dec</span><h3 style="margin:2px 0 0">${esc(PACK.title)}</h3></div>
              <span class="pack-pill${doneMods === PACK.modules.length ? " ok" : ""}">${doneMods}/${PACK.modules.length} modules</span>
            </div>
            <p class="muted small" style="margin:0">In-depth N3 core-engine gap lessons, all 31 Mock #3 wrong answers with Self-Test mode, reading traps, and listening note grids${rightChecks ? ` · ${rightChecks}/${totalChecks} checks right` : ""}.</p>
            <div class="row">
              <button class="btn primary" data-act="nav" data-to="pack">Open revision pack</button>
              <button class="btn" data-act="nav" data-to="pack/autopsy">Mock #3 misses (31)</button>
            </div>
          </div>`;
        })()
      : "";
    return `${header()}
      <div class="card today">
        <div><span class="kicker">Today · ${esc(date)}</span><h2>${next ? `About ${left} min` : "Done for today"}</h2>
        ${next ? "" : `<p class="muted small" style="margin:0">Everything due today is done. Extra drills are in Practice.</p>`}</div>
        <div class="blocks">${rows}</div>
        ${main}
      </div>
      ${engineCard}
      ${packCard}
      <p class="muted small center" style="margin:0 0 2px">${streak ? `${streak}-day streak · ` : ""}${answered} answered today</p>
      ${syncNote()}
      ${firstTime}
      ${tabbar("home")}`;
  }

  // ---------- practice ----------
  function viewPractice() {
    const row = (act, title, sub, data = "") =>
      `<button class="item two" data-act="${act}" ${data}><span><span class="form">${title}</span><span class="sub">${sub}</span></span><span class="meta">›</span></button>`;
    const section = (title, rows) => (rows ? `<div class="lesson-h">${title}</div>${rows}` : "");
    const has = (t) => V.filter((q) => q.type === t).length;
    const exam = [
      row("mock", "Grammar section", "問題7 ×12, 問題8 ×5 and one 問題9 passage · about 15 min"),
      S.VTYPES.every((t) => has(t) >= 5) ? row("vocab-mock", "Vocab section", "問題3 to 6, five of each · about 10 min") : "",
      row("passage", "One passage (問題9)", "A short text with five blanks"),
    ].join("");
    const mix = S.mixups(state, 3).filter((x) => pointById.has(x.a) && pointById.has(x.b));
    const weak = [
      row("engine-drill", `<span class="jp">自他動詞 × 受身・使役</span> (daily weak-spot mix)`, `${enginePool("mixed").length} mixed questions · prioritizes misses & least-seen`, 'data-t="mixed"'),
      ...mix.map((x) => row("pair", `<span class="jp">${esc(pointById.get(x.a).form)}</span> <span class="muted">not</span> <span class="jp">${esc(pointById.get(x.b).form)}</span>`, `Your mix-up, ${x.n}× · drill the pair`, `data-a="${esc(x.a)}" data-b="${esc(x.b)}"`)),
      row("nav", "Confusable sets", `${D.sets.length} look-alike groups and the rule that splits them`, 'data-to="sets"'),
      row("weakest", "Weakest grammar", `Your ${settings.size} weakest points`),
      V.length ? row("vocab-weak", "Weakest vocab", "Items you missed or answered slowly") : "",
      K.length ? row("kanji-weak", "Weakest kanji", "Kanji you missed or answered slowly") : "",
    ].join("");
    const byType = [
      ...S.VTYPES.filter(has).map((t) => row("vocab-type", VNAME[t][1], `Ten ${VNAME[t][0]} items: due, then new, then weakest`, `data-t="${t}"`)),
      row("nav", "Custom grammar drill", "Pick lessons and question types", 'data-to="custom"'),
    ].join("");
    const ahead = [
      row("more-new", "10 new grammar points", "On top of today's plan"),
      V.length ? row("vocab-more", "6 new vocab items", "On top of today's plan") : "",
      K.length ? row("kanji-more", "5 new kanji", "On top of today's plan") : "",
    ].join("");
    const readDone = (t) => RALL.filter((p) => p.type === t && readCount(p)).length;
    const reading = RALL.length
      ? [
          row("read-today", "Today's reading set", "One timed set, the type taken in turn"),
          row("read-tour", "One of each part, with its lesson", `問題14, 10, 11, 12, then 13, in the order of the exam plan · about ${Math.round(RTYPES.reduce((a, t) => a + S.PACE[t], 0) / 60)} min at paper pace`),
          RALL.length >= 8 ? row("read-mock", "Reading section, full", "問題10 to 14: 11 texts, 21 questions · 55 min · no answers until the end") : "",
          row("read-half", "Reading section, half", "Two short texts, one mid-length, one long · about 25 min"),
          ...RTYPES.filter((t) => RALL.some((p) => p.type === t)).map((t) => row("read-type", RNAME[t][1], `${readDone(t)}/${RALL.filter((p) => p.type === t).length} read · about ${Math.round((S.PACE[t] * (t === "r10" ? 3 : 1)) / 60)} min`, `data-t="${t}"`)),
          row("nav", "By technique", "対比, 言い換え, 指示語, 理由…: the tips, your accuracy and a drill for each", 'data-to="tips"'),
        ].join("")
      : "";
    const heardOf = (t) => L.filter((x) => x.type === t && lstatus(x) !== "new").length;
    // A timed listening section only once there is recorded audio for a whole one (see buildListenMock).
    const lHas = (t, n) => L.filter((x) => x.type === t).length >= n;
    const l5Has = (two) => L.some((x) => x.type === "l5" && x.qs.length > 1 === two);
    const lFull = lHas("l1", 5) && lHas("l2", 6) && lHas("l3", 5) && lHas("l4", 12) && l5Has(false) && l5Has(true);
    const lHalf = lHas("l1", 2) && lHas("l2", 3) && lHas("l3", 2) && lHas("l4", 6) && lHas("l5", 1);
    const listening = L.length
      ? [
          row("listen-today", `${Math.min(settings.lDaily, L.length)} listening items`, "Mixed types, one play each"),
          lFull ? row("listen-mock", "Listening section, full", "問題1 to 5 in paper order · about 50 min · answer inside the time") : "",
          lHalf ? row("listen-half", "Listening section, half", "About 25 min") : "",
          ...LTYPES.filter((t) => L.some((x) => x.type === t)).map((t) => row("listen-type", LNAME[t][1], `${heardOf(t)}/${L.filter((x) => x.type === t).length} heard`, `data-t="${t}"`)),
        ].join("")
      : "";
    const noAudio = LALL.filter((x) => !AUD[x.id]).length;
    const audioNote = noAudio
      ? `<p class="muted small">${LALL.length - noAudio} of ${LALL.length} listening items have their recording so far. The rest appear here as their recordings are made${lFull ? "" : ", and the timed listening section appears once a whole section has audio"}.</p>`
      : "";
    const packRow = PACK
      ? section("Revision pack", row("nav", PACK.title, `${PACK.modules.length} N3/N2 deep-dive modules + all ${PACK.autopsy.items.length} Mock #3 misses with Self-Test`, 'data-to="pack"'))
      : "";
    return `${header()}
      <h2>Practice</h2>
      <p class="muted small">Extra drills on top of Today. As the exam gets close, do a timed section twice a week.</p>
      <div class="list">${packRow}${section("Timed exam sections", exam)}${section("Reading 読解", reading)}${section("Listening 聴解", listening + audioNote)}${section("Weak spots", weak)}${section("One question type", byType)}${section("Get ahead", ahead)}</div>
      ${tabbar("practice")}`;
  }

  // ---------- progress ----------
  // Answers per day for the last 14 days. One series, so no legend; each bar carries its numbers on hover.
  function activityChart(days) {
    const max = Math.max(10, ...days.map((x) => x.n));
    const peak = days.reduce((a, x) => (x.n > a.n ? x : a), days[0]);
    const label = (x) => `${fmtDate(x.d)}: ${x.n} answered${x.n ? `, ${Math.round((x.right / x.n) * 100)}% right, ${Math.round(x.secs / 60)} min` : ""}`;
    const letter = (ds) => {
      const [y, m, d] = ds.split("-").map(Number);
      return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "narrow" });
    };
    const cols = days
      .map((x, i) => {
        const h = x.n ? Math.max(3, Math.round((x.n / max) * 85)) : 0;
        const show = x.n && (i === days.length - 1 || x === peak);
        return `<div class="col" title="${esc(label(x))}" role="img" aria-label="${esc(label(x))}">${show ? `<span class="v">${x.n}</span>` : ""}<span class="b" style="height:${h}%"></span></div>`;
      })
      .join("");
    const ticks = days.map((x, i) => `<span${i === days.length - 1 ? ' class="today"' : ""}>${letter(x.d)}</span>`).join("");
    const rows = days
      .slice()
      .reverse()
      .map((x) => `<tr><td>${esc(fmtDate(x.d))}</td><td>${x.n}</td><td>${x.n ? `${Math.round((x.right / x.n) * 100)}%` : ""}</td><td>${x.n ? Math.round(x.secs / 60) : ""}</td></tr>`)
      .join("");
    return `<div class="chart">${cols}</div><div class="chart-days">${ticks}</div>
      <details class="small" style="margin-top:8px"><summary>Show as a table</summary>
        <table><thead><tr><th>Day</th><th>Answered</th><th>Right</th><th>Minutes</th></tr></thead><tbody>${rows}</tbody></table></details>`;
  }

  // ---------- reading, listening, hours and mocks on the Progress tab ----------
  const pct = (right, seen) => (seen ? `${Math.round((right / seen) * 100)}%` : "–");
  const sumRecs = (recs) => recs.reduce((a, r) => ({ seen: a.seen + r.seen, right: a.right + r.right }), { seen: 0, right: 0 });
  const rlog = () => Object.values(state.rlog || {}).filter((e) => !e.del).sort((a, b) => a.ts - b.ts);
  // Characters per minute over a text and its questions. Exam pace is the text length over S.PACE.
  const cpm = (e) => (e.secs ? Math.round(e.chars / (e.secs / 60)) : 0);

  function readingCard() {
    if (!RALL.length) return "";
    const log = rlog();
    const rows = RTYPES.filter((t) => RALL.some((p) => p.type === t))
      .map((t) => {
        const texts = RALL.filter((p) => p.type === t);
        const recs = texts.flatMap((p) => p.qs.map((_, k) => state.reading[`${p.id}#${k + 1}`]).filter(Boolean));
        const a = sumRecs(recs);
        const last = log.filter((e) => e.type === t).slice(-5);
        const pace = last.length ? S.median(last.map((e) => e.secs / S.PACE[t])) : null;
        return `<tr><td><b class="jp">${RNAME[t][0]}</b><div class="small muted">${t.replace("r", "問題")}</div></td><td>${texts.filter((p) => readCount(p)).length}/${texts.length}</td><td>${pct(a.right, a.seen)}</td>
          <td class="${pace !== null && pace > 1.15 ? "slow" : ""}">${pace === null ? "–" : `${pace.toFixed(1)}×`}</td></tr>`;
      })
      .join("");
    // Speed: your first five texts against your last five, in characters a minute.
    const withChars = log.filter((e) => e.chars && e.secs);
    const first = withChars.slice(0, 5);
    const lastFive = withChars.slice(-5);
    const speed = withChars.length >= 2
      ? `<p class="small">Reading speed, text and questions together: <b>${S.median(lastFive.map(cpm))} characters a minute</b> over your last ${lastFive.length} texts${withChars.length >= 6 ? ` (first ${first.length}: ${S.median(first.map(cpm))})` : ""}. Exam pace is about ${Math.round((RALL.reduce((a, p) => a + (p.chars || 0), 0) / RALL.reduce((a, p) => a + S.PACE[p.type], 0)) * 60)}.</p>`
      : "";
    // Technique table: weakest first, tap to drill.
    const skills = new Map();
    for (const p of RT) p.qs.forEach((q, k) => {
      const r = state.reading[`${p.id}#${k + 1}`];
      const x = skills.get(q.skill) || { seen: 0, right: 0, n: 0 };
      x.n++;
      if (r) {
        x.seen += r.seen;
        x.right += r.right;
      }
      skills.set(q.skill, x);
    });
    const tech = [...skills.entries()]
      .filter(([, x]) => x.seen)
      .sort((a, b) => a[1].right / a[1].seen - b[1].right / b[1].seen)
      .map(([id, x]) => `<button data-act="read-skill" data-id="${esc(id)}"><span class="form">${esc(skillName(id))}</span><span class="muted small">${pct(x.right, x.seen)} of ${x.seen}</span></button>`)
      .join("");
    const re = log.filter((e) => e.re && e.chars).slice(-5);
    const reread = re.length ? `<p class="small">Second reads: <b>${S.median(re.map((e) => cpmOf(e.chars, e.re)))} characters a minute</b> over your last ${re.length}. Aim for 300 or more.</p>` : "";
    const traps = trapCounts();
    const trapRows = traps.length
      ? `<h3 style="margin-top:14px">Traps you fall for</h3><ul class="tiplist">${traps.map(([t, n]) => `<li><b>${esc(TRAPS[t][0])}</b> ×${n}. ${esc(TRAPS[t][1])}</li>`).join("")}</ul>`
      : "";
    return `<div class="card"><h3>Reading 読解</h3>
      <table class="mini"><thead><tr><th>Type</th><th>Read</th><th>Right</th><th>Time</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="small muted">Time is your last five texts against exam pace: 1.0× is on pace, above 1.0× is slower.</p>
      ${speed}${reread}${trapRows}
      ${tech ? `<h3 style="margin-top:14px">By technique, weakest first</h3><div class="mix">${tech}</div>` : ""}</div>`;
  }

  function listeningCard() {
    if (!LALL.length) return "";
    const rows = LTYPES.filter((t) => LALL.some((x) => x.type === t))
      .map((t) => {
        const items = LALL.filter((x) => x.type === t);
        const recs = items.flatMap((x) => (x.type === "l5" ? x.qs.map((_, k) => state.listen[`${x.id}#${k + 1}`]) : [state.listen[x.id]])).filter(Boolean);
        const a = sumRecs(recs);
        const times = recs.flatMap((r) => r.times || []);
        return `<tr><td><b class="jp">${LNAME[t][0]}</b><div class="small muted">問題${t.slice(1)}</div></td><td>${items.filter((x) => lstatus(x) !== "new").length}/${items.length}</td><td>${pct(a.right, a.seen)}</td><td>${times.length ? fmtSecs(S.median(times)) : "–"}</td></tr>`;
      })
      .join("");
    const t = today();
    const week = Array.from({ length: 7 }, (_, i) => state.ldays[S.addDays(t, -i)]).filter(Boolean);
    const w = week.reduce((a, d) => ({ n: a.n + d.n, right: a.right + d.right }), { n: 0, right: 0 });
    return `<div class="card"><h3>Listening 聴解</h3>
      <table class="mini"><thead><tr><th>Type</th><th>Heard</th><th>Right</th><th>To answer</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="small muted">${w.n ? `This week: ${w.n} answered, ${pct(w.right, w.n)} right. ` : ""}"To answer" is the usual time from the end of the audio to your answer. The paper gives about 12 seconds, 8 for 問題4.</p></div>`;
  }

  // Minutes a day: answer time in the drill (plus the audio heard), time logged by hand, and
  // reading in Shiori (from its own file in the gist, see `shiori`).
  function minutesOn(d) {
    const drill = [state.days, state.kdays, state.vdays, state.rdays, state.ldays].reduce((a, l) => a + ((l[d] || {}).secs || 0), 0) / 60;
    const logged = Object.values(state.hours || {}).filter((e) => !e.del && e.d === d).reduce((a, e) => a + e.min, 0);
    const read = Number((shiori.days || {})[d]) || 0;
    return { drill, logged, shiori: read > 0 ? read : 0 };
  }
  function weekHours(end) {
    let drill = 0;
    let logged = 0;
    let read = 0;
    for (let i = 0; i < 7; i++) {
      const m = minutesOn(S.addDays(end, -i));
      drill += m.drill;
      logged += m.logged;
      read += m.shiori;
    }
    return { drill: drill / 60, logged: logged / 60, shiori: read / 60, total: (drill + logged + read) / 60 };
  }
  const hrs = (h) => (h >= 10 ? Math.round(h) : h.toFixed(1));

  function hoursCard() {
    const t = today();
    // The Shiori column shows once Shiori has sent any reading time.
    const withShiori = Object.keys(shiori.days || {}).length > 0;
    const rows = [0, 1, 2, 3]
      .map((k) => {
        const end = S.addDays(t, -7 * k);
        const w = weekHours(end);
        return `<tr><td>${k ? `to ${esc(fmtDate(end))}` : "Last 7 days"}</td><td>${hrs(w.drill)}</td><td>${hrs(w.logged)}</td>${withShiori ? `<td>${hrs(w.shiori)}</td>` : ""}<td><b>${hrs(w.total)}</b> / ${WEEK_GOAL}</td></tr>`;
      })
      .join("");
    const recent = Object.entries(state.hours || {})
      .filter(([, e]) => !e.del && e.min > 0 && e.d >= S.addDays(t, -6))
      .sort((a, b) => (a[1].d < b[1].d ? 1 : -1))
      .map(([id, e]) => `<li>${esc(fmtDay(e.d))} · ${esc(HOUR_CATS[e.cat] || e.cat)}${e.vid && pointById.has(e.vid) ? ` <span class="jp">${esc(pointById.get(e.vid).form)}</span>` : ""} · ${e.min} min <button class="linkish small" data-act="hours-del" data-id="${esc(id)}" aria-label="Delete">✕</button></li>`)
      .join("");
    const cats = Object.entries(HOUR_CATS).filter(([k]) => k !== "video").map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
    return `<div class="card" id="hours-card"><h3>Hours of Japanese</h3>
      <p class="small muted">The goal is ${WEEK_GOAL} hours a week. Drill time counts by itself (answer time and audio), lesson videos log themselves, and so does reading in Shiori once its Study Sync is on. Log the rest: immersion, tutors, the textbook, mocks.</p>
      <table class="mini"><thead><tr><th>Week</th><th>Drill</th><th>Logged</th>${withShiori ? "<th>Shiori</th>" : ""}<th>Total</th></tr></thead><tbody>${rows}</tbody></table>
      ${withShiori ? `<p class="small muted">Shiori reading: ${hrs(weekHours(t).shiori)} h in the last 7 days, read from Shiori's log at the last sync (${esc(ago(shiori.at))}). It counts by itself, so do not log that reading again.</p>` : ""}
      <div class="hform">
        <select id="h-cat" aria-label="What">${cats}</select>
        <input id="h-min" type="number" min="5" max="600" step="5" value="30" aria-label="Minutes">
        <input id="h-day" type="date" value="${t}" max="${t}" aria-label="Day">
        <button class="btn primary" data-act="hours-add">Log</button>
      </div>
      ${recent ? `<ul class="hlist small">${recent}</ul>` : ""}</div>`;
  }

  // Full mock scores, as scaled scores out of 60 per section. Pass: 90 of 180 and 19 in each section.
  function mocksCard() {
    const list = Object.entries(state.mocks || {})
      .filter(([, m]) => !m.del)
      .sort((a, b) => (a[1].d < b[1].d ? 1 : -1));
    const cell = (x) => (x === null || x === undefined || x === "" ? "–" : x);
    const rows = list
      .map(([id, m]) => {
        const parts = [m.lang, m.read, m.listen];
        const known = parts.filter((x) => typeof x === "number");
        const total = known.reduce((a, x) => a + x, 0);
        const low = known.some((x) => x < 19);
        const verdict = known.length === 3 ? (total >= 90 && !low ? "Pass" : "Below") : low ? "Below cutoff" : `${total}/${known.length * 60}`;
        return `<tr><td>${esc(fmtDate(m.d))}${m.note ? `<div class="small muted">${esc(m.note)}</div>` : ""}</td><td>${cell(m.lang)}</td><td>${cell(m.read)}</td><td>${cell(m.listen)}</td><td><b>${known.length === 3 ? total : "–"}</b></td><td class="${verdict === "Pass" ? "good" : "bad"}">${verdict}</td>
          <td><button class="linkish small" data-act="mock-del" data-id="${esc(id)}" aria-label="Delete">✕</button></td></tr>`;
      })
      .join("");
    return `<div class="card" id="mocks-card"><h3>Mock papers</h3>
      <p class="small muted">Scaled scores out of 60. To pass: 90 of 180 in all, and at least 19 in each section.</p>
      ${rows ? `<div class="twrap"><table class="mini"><thead><tr><th>Date</th><th>言語</th><th>読解</th><th>聴解</th><th>Total</th><th></th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="small">No mocks logged yet.</p>`}
      <details class="small" style="margin-top:8px"><summary>Log a mock</summary>
        <div class="hform">
          <input id="m-day" type="date" value="${today()}" aria-label="Date">
          <input id="m-lang" type="number" min="0" max="60" placeholder="言語知識" aria-label="Language knowledge, out of 60">
          <input id="m-read" type="number" min="0" max="60" placeholder="読解" aria-label="Reading, out of 60">
          <input id="m-listen" type="number" min="0" max="60" placeholder="聴解" aria-label="Listening, out of 60">
          <input id="m-note" type="text" placeholder="Paper, e.g. 2016-07" aria-label="Note">
          <button class="btn primary" data-act="mock-add">Save</button>
        </div></details></div>`;
  }

  function addHours() {
    const min = Number(document.getElementById("h-min").value);
    const d = document.getElementById("h-day").value || today();
    if (!Number.isFinite(min) || min < 1 || min > 900) return toast("Minutes, from 1 to 900.");
    const id = `h${Date.now().toString(36)}`;
    state.hours[id] = { d, cat: document.getElementById("h-cat").value, min: Math.round(min), ts: Date.now() };
    saveState();
    syncSoon();
    toast(`Logged ${Math.round(min)} min.`);
    render(true);
  }
  function addMock() {
    const num = (id) => {
      const v = document.getElementById(id).value;
      if (v === "") return null;
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 && n <= 60 ? Math.round(n) : NaN;
    };
    const m = { d: document.getElementById("m-day").value || today(), lang: num("m-lang"), read: num("m-read"), listen: num("m-listen"), note: document.getElementById("m-note").value.trim().slice(0, 60), ts: Date.now() };
    if ([m.lang, m.read, m.listen].some(Number.isNaN)) return toast("Scores are out of 60.");
    if ([m.lang, m.read, m.listen].every((x) => x === null)) return toast("Enter at least one score.");
    state.mocks[`m${Date.now().toString(36)}`] = m;
    saveState();
    syncSoon();
    render(true);
  }
  // Deleting keeps a marked entry, so the deletion syncs to other devices.
  function delEntry(store, id) {
    const e = state[store][id];
    if (!e || !confirm("Delete this entry?")) return;
    state[store][id] = { ...e, del: true, ts: Date.now() };
    saveState();
    syncSoon();
    render(true);
  }

  function viewProgress() {
    const t = today();
    const logs = [state.days, state.kdays, state.vdays, state.rdays, state.ldays];
    const dayTotal = (d) =>
      logs.reduce(
        (a, l) => {
          const x = l[d];
          if (x) {
            a.n += x.n;
            a.right += x.right;
            a.secs += x.secs;
          }
          return a;
        },
        { d, n: 0, right: 0, secs: 0 }
      );
    const days14 = Array.from({ length: 14 }, (_, i) => dayTotal(S.addDays(t, i - 13)));
    const week = days14.slice(7).reduce((a, x) => ({ n: a.n + x.n, right: a.right + x.right, secs: a.secs + x.secs }), { n: 0, right: 0, secs: 0 });
    const exam = examDay();
    const left = exam ? S.daysBetween(t, exam) : null;

    const cov = covered();
    const grammar = D.sections
      .map((sec) => {
        const ids = D.points.filter((p) => sec.lessons.includes(p.l) && (!cov || cov.has(p.l))).map((p) => p.id);
        return ids.length ? statusBar(sec.name, ids.map(status)) : "";
      })
      .join("");
    const vocab = S.VTYPES.filter((ty) => V.some((q) => q.type === ty))
      .map((ty) => statusBar(VNAME[ty][1], V.filter((q) => q.type === ty).map(vstatus)))
      .join("");
    const gap = K.filter(inGap);
    const kanji = (D.kanjiTiers || [])
      .map((tier) => {
        const xs = gap.filter((x) => x.tier === tier.id);
        return xs.length ? statusBar(tier.name, xs.map((x) => kstatus(x.k))) : "";
      })
      .join("");
    const mix = S.mixups(state, 5).filter((x) => pointById.has(x.a) && pointById.has(x.b));
    const mixCard = mix.length
      ? `<div class="card"><h3>Your top mix-ups</h3><p class="muted small">The answer was the first form; you reached for the second. Tap to drill the pair.</p>
          <div class="mix">${mix
            .map((x) => `<button data-act="pair" data-a="${esc(x.a)}" data-b="${esc(x.b)}"><span class="form">${esc(pointById.get(x.a).form)} <span class="muted">not</span> ${esc(pointById.get(x.b).form)}</span><span class="muted small">${x.n}×</span></button>`)
            .join("")}</div></div>`
      : "";
    const pts = scopedPoints();
    const gMet = pts.filter((p) => status(p.id) !== "new").length;
    const vMet = V.filter((q) => vstatus(q) !== "new").length;
    const kMet = gap.filter((x) => kstatus(x.k) !== "new").length;
    return `${header()}
      <h2>Progress</h2>
      <div class="stats">
        <div><b>${dayStreak()}</b>day streak</div>
        <div><b>${week.n}</b>answered this week</div>
        <div><b>${hrs(weekHours(t).total)} h</b>of ${WEEK_GOAL} h this week</div>
        <div><b>${week.n ? `${Math.round((week.right / week.n) * 100)}%` : "–"}</b>right this week</div>
      </div>
      <div class="card"><h3>Answers per day, last 14 days</h3>${activityChart(days14)}</div>
      <div class="card"><h3>Met so far${left !== null && left >= 0 ? `, ${left} days to the exam` : ""}</h3>
        <div class="stats tight">
          <div><b>${gMet}/${pts.length}</b>grammar points</div>
          ${V.length ? `<div><b>${vMet}/${V.length}</b>vocab items</div>` : ""}
          ${K.length ? `<div><b>${kMet}/${gap.length}</b>kanji</div>` : ""}
          ${RALL.length ? `<div><b>${RALL.filter((p) => readCount(p)).length}/${RALL.length}</b>reading texts</div>` : ""}
          ${LALL.length ? `<div><b>${LALL.filter((x) => lstatus(x) !== "new").length}/${LALL.length}</b>listening items</div>` : ""}
        </div></div>
      ${hoursCard()}
      ${mocksCard()}
      ${readingCard()}
      ${listeningCard()}
      <div class="card"><h3>Grammar by section</h3><div class="bars">${grammar}</div>${legend()}</div>
      ${vocab ? `<div class="card"><h3>Vocab by question type</h3><div class="bars">${vocab}</div>${legend()}</div>` : ""}
      ${kanji ? `<div class="card"><h3>Kanji by tier</h3><div class="bars">${kanji}</div>${legend()}</div>` : ""}
      ${mixCard}
      ${syncNote()}
      ${tabbar("progress")}`;
  }

  // ---------- library ----------
  function viewLibrary() {
    const row = (to, title, sub) =>
      `<button class="item two" data-act="nav" data-to="${to}"><span><span class="form">${title}</span><span class="sub">${sub}</span></span><span class="meta">›</span></button>`;
    return `${header()}
      <h2>Library</h2>
      <p class="muted small">Look things up. Nothing here is scheduled.</p>
      <div class="list">
        ${PACK ? row("pack", PACK.title, `Mock #3 autopsy (${PACK.autopsy.items.length} misses) + ${PACK.modules.length} N3/N2 deep-dive modules`) : ""}
        ${row("browse", "Grammar points", `${D.points.length} points: connection, register, restrictions and an example`)}
        ${row("sets", "Confusable sets", "Look-alike forms and the one-line rule for each")}
        ${row("rules", "Cheat sheets", "Locked endings, connectives, register, もの・こと・わけ")}
        ${K.length ? row("kanji", "Kanji gap", `${K.length} exam kanji WaniKani teaches after level 27, with words and look-alikes`) : ""}
        ${VIDS.length ? row("videos", "Lesson videos", `${VIDS.length} narrated explainers for 第2部 and 第3部, ${Math.round(VIDS.reduce((a, p) => a + VID[p.id].secs, 0) / 60)} min in all`) : ""}
        ${TIPS.techniques.length ? row("tips", "Reading and listening tips", "新完全マスター読解 N2 technique by technique, each part of the paper, and how each 聴解 question works") : ""}
        ${V.length || R.length ? row("vocab", V.length ? "Vocab and 情報検索" : "情報検索", V.length ? "Word lists by question type, and how to scan a notice" : "How to scan a notice for the answer") : ""}
        ${row("settings", "Settings, sync and backup", "Daily amounts, sync between devices, export")}
      </div>
      <p class="foot">${D.points.length} points · ${D.questions.length} questions${K.length ? ` · ${K.length} kanji` : ""}${V.length ? ` · ${V.length} vocab` : ""}${R.length ? ` · ${R.length} notices` : ""} · data ${esc(D.version)}${settings.upto !== "all" ? ` · studying up to ${esc(lessonLabel(settings.upto))}` : ""}<br>
        <a href="${REPO}" target="_blank" rel="noopener">Source</a></p>
      ${tabbar("library")}`;
  }

  // ---------- reading and listening tips (新完全マスター読解 N2, in our own words) ----------
  // Accuracy on reading questions that test one technique.
  function skillAcc(id) {
    const a = { seen: 0, right: 0 };
    for (const p of RT)
      p.qs.forEach((b, k) => {
        const r = b.skill === id && state.reading[`${p.id}#${k + 1}`];
        if (r) {
          a.seen += r.seen;
          a.right += r.right;
        }
      });
    return a;
  }
  function tipBody(t) {
    const list = (title, xs, cls = "") => (xs && xs.length ? `<h3>${title}</h3><ul class="tiplist ${cls}">${xs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
    const sig = t.signals && t.signals.length
      ? `<h3>Words that signal it</h3><table class="mini sig"><tbody>${t.signals.map(([j, e]) => `<tr><td class="jp">${esc(j)}</td><td>${esc(e)}</td></tr>`).join("")}</tbody></table>`
      : "";
    const ex = t.ex ? `<h3>Example</h3><div class="ex jp">${esc(t.ex.ja)}</div><p class="small muted">${esc(t.ex.en)}</p>${t.ex.note ? `<p class="small">${esc(t.ex.note)}</p>` : ""}` : "";
    return `${t.gist ? `<p>${esc(t.gist)}</p>` : ""}${t.what ? `<p>${esc(t.what)}</p>` : ""}${t.time ? `<p class="small"><b>Time:</b> ${esc(t.time)}</p>` : ""}
      ${sig}${list("Steps", t.steps)}${list("Tips", t.tips)}${list("Traps", t.traps)}${list("How the question is asked", t.q, "jp")}${ex}`;
  }
  function tipHead(t) {
    const where = [t.part, t.book ? `SKM 読解 ${t.book}` : ""].filter(Boolean).join(" · ");
    return `${where ? `<span class="kicker">${esc(where)}</span>` : ""}<h2><span class="jp">${esc(t.ja)}</span> · ${esc(t.en)}</h2>${t.title ? `<p class="jp muted" style="margin-top:-6px">${esc(t.title)}</p>` : ""}`;
  }
  function viewTips() {
    const row = (t, sub) =>
      `<button class="item two" data-act="nav" data-to="tip/${esc(t.id)}"><span><span class="form"><span class="jp">${esc(t.ja)}</span> · ${esc(t.en)}</span><span class="sub">${sub}</span></span><span class="meta">›</span></button>`;
    const you = (id) => {
      const a = skillAcc(id);
      return a.seen ? ` · you: ${pct(a.right, a.seen)} of ${a.seen}` : "";
    };
    const tech = (from) => TIPS.techniques.filter((t) => (t.part || "").startsWith(from)).map((t) => row(t, `${esc(t.title || "")}${you(t.id)}`)).join("");
    const section = (title, rows) => (rows ? `<div class="lesson-h">${title}</div>${rows}` : "");
    const types = (TIPS.types || []).filter((t) => RTYPES.includes(t.id)).sort((a, b) => RTYPES.indexOf(a.id) - RTYPES.indexOf(b.id)).map((t) => row(t, esc(t.id.replace("r", "問題")))).join("");
    const listen = (TIPS.listening || []).map((t) => row(t, esc(t.id.replace("l", "聴解 問題")))).join("");
    const general = (TIPS.listenGeneral || []).length ? `<div class="card"><h3>Listening, every part</h3><ul class="tiplist">${TIPS.listenGeneral.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : "";
    return `${header()}${back("library", "Library")}
      <h2>Reading and listening tips</h2>
      <p class="muted small">The method of 新完全マスター読解 N2, summed up in our own words, with the book's pages so you can look things up. Your accuracy shows once you have answered questions on a technique.</p>
      ${(TIPS.extra || []).length ? `<div class="list">${section("Start here · our own advice", TIPS.extra.map((t) => row(t, esc(t.title || ""))).join(""))}</div>` : ""}
      ${TIPS.intro ? `<div class="list">${row(TIPS.intro, "Read for the shape first, then the details")}</div>` : ""}
      <div class="list">${section("How texts are built · 第1部 1", tech("第1部 1"))}${section("Question types · 第1部 2", tech("第1部 2"))}${section("Practical texts · 第2部", tech("第2部"))}${section("Each part of the paper", types)}${section("Listening, part by part", listen)}</div>
      ${general}`;
  }
  function viewTip(id) {
    const t = tipFor(id);
    if (!t) return viewTips();
    const a = skillAcc(t.id === "r12" ? "compare" : id);
    const isTech = TIPS.techniques.some((x) => x.id === t.id);
    let drill = "";
    if (isTech && RT.some((p) => p.qs.some((b) => b.skill === t.id))) drill = `<button class="btn primary wide" data-act="read-skill" data-id="${esc(t.id)}">Drill it: two texts with a ${esc(t.ja)} question</button>`;
    else if (RTYPES.includes(t.id) && RALL.some((p) => p.type === t.id)) drill = `<button class="btn primary wide" data-act="read-type" data-t="${t.id}">Read one now, timed</button>`;
    else if (LTYPES.includes(t.id) && L.some((x) => x.type === t.id)) drill = `<button class="btn primary wide" data-act="listen-type" data-t="${t.id}">Listen to some now</button>`;
    return `${header()}${back("tips", "Tips")}
      ${tipHead(t)}
      ${a.seen ? `<p class="small">You: ${pct(a.right, a.seen)} right over ${a.seen} questions on this.</p>` : ""}
      <div class="card tip">${tipBody(t)}</div>
      ${drill}`;
  }
  // The same tip as a sheet over the quiz, so a session is never left mid-way.
  function openTip(id) {
    const t = tipFor(id);
    if (!t) return;
    closeModal();
    const el = document.createElement("div");
    el.className = "overlay";
    el.dataset.act = "close-modal";
    el.innerHTML = `<div class="card sheet tip" role="dialog" aria-label="${esc(t.en)}">
      <div class="row" style="justify-content:flex-end"><button class="linkish" data-act="close-modal">Close</button></div>
      ${tipHead(t)}${tipBody(t)}</div>`;
    document.body.appendChild(el);
  }

  // ---------- Mock #3 Revision Pack (#/pack) ----------
  function packLinkBtn(ln) {
    const attrs = [];
    if (ln.to) attrs.push(`data-to="${esc(ln.to)}"`);
    if (ln.id) attrs.push(`data-id="${esc(ln.id)}"`);
    if (ln.t) attrs.push(`data-t="${esc(ln.t)}"`);
    return `<button class="btn" data-act="${esc(ln.act)}" ${attrs.join(" ")}>${esc(ln.label)}</button>`;
  }

  function viewPack() {
    const P = PACK;
    const doneMods = P.modules.filter((m) => packState.done[m.id]).length;
    const totalChecks = P.modules.reduce((a, m) => a + m.quiz.length, 0);
    const rightChecks = P.modules.reduce((a, m) => a + m.quiz.filter((q) => packState.checks[q.id] && packState.checks[q.id].ok).length, 0);
    const triedAutopsy = P.autopsy.items.filter((it) => packState.tries[it.q] !== undefined).length;
    const rightAutopsy = P.autopsy.items.filter((it) => packState.tries[it.q] === it.ans).length;

    const scores = P.summary.scores
      .map((s) => `<div class="pack-stat"><span class="k">${esc(s.label)}</span><b>${esc(s.raw)} <span class="muted small" style="font-weight:500">${esc(s.pct)}</span></b><small>${esc(s.note)}</small></div>`)
      .join("");

    const levers = P.summary.levers.map((x) => `<li>${esc(x)}</li>`).join("");

    const days = P.plan
      .map((d) => {
        const on = !!packState.days[d.id];
        return `<div class="pack-day${on ? " done" : ""}">
          <button class="tick${on ? " on" : ""}" data-act="pack-day" data-id="${esc(d.id)}" aria-label="Toggle ${esc(d.day)}">${on ? "✓" : ""}</button>
          <div>
            <b>${esc(d.day)} · ${esc(d.focus)}</b>
            <ul>${d.tasks.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
          </div>
        </div>`;
      })
      .join("");

    const modRows = P.modules
      .map((m) => {
        const done = !!packState.done[m.id];
        const qRight = m.quiz.filter((q) => packState.checks[q.id] && packState.checks[q.id].ok).length;
        const qSeen = m.quiz.filter((q) => packState.checks[q.id]).length;
        const meta = done
          ? `<span class="st auto" title="Done">✓</span>`
          : qSeen
          ? `${qRight}/${m.quiz.length}`
          : "›";
        const refs = m.mockRefs && m.mockRefs.length ? ` · ${m.mockRefs.join(", ")}` : "";
        return `<button class="item two" data-act="nav" data-to="pack/${esc(m.id)}">
          <span>
            <span class="form">${m.num}. <span class="jp">${esc(m.jp)}</span></span>
            <span class="sub">${esc(m.title)} · ${esc(m.tag)}${esc(refs)}</span>
          </span>
          <span class="meta">${meta}</span>
        </button>`;
      })
      .join("");

    return `${header()}${back()}
      <span class="kicker">Separate revision area · does not alter Today's SRS</span>
      <h2 style="margin-top:2px">${esc(P.title)}</h2>
      <p class="muted small">${esc(P.subtitle)}</p>

      <div class="card">
        <div class="row" style="justify-content:space-between;margin-bottom:6px">
          <h3 style="margin:0">Mock #3 Snapshot</h3>
          <span class="pack-pill${doneMods === P.modules.length ? " ok" : ""}">${doneMods}/${P.modules.length} modules · ${rightChecks}/${totalChecks} checks</span>
        </div>
        <p class="muted small" style="margin:0 0 8px">${esc(P.summary.paper)}</p>
        <div class="pack-grid">${scores}</div>
        <h3 style="margin:10px 0 4px">How to cross 90 / 180</h3>
        <ol class="tiplist small">${levers}</ol>
      </div>

      <div class="card pack-banner">
        <div class="row">
          <div>
            <span class="kicker">Every question you missed on Mock #3</span>
            <h3 style="margin:2px 0 0">Wrong-Answer Autopsy (${P.autopsy.items.length} questions)</h3>
          </div>
          ${triedAutopsy ? `<span class="pack-pill ok">Retried ${rightAutopsy}/${triedAutopsy}</span>` : ""}
        </div>
        <p class="muted small" style="margin:0">All 16 Vocab, 10 Grammar, and 5 Reading misses — exact Japanese, what you picked vs right answer, trap breakdown, and a Self-Test toggle to retry them blind.</p>
        <div class="row">
          <button class="btn primary" data-act="nav" data-to="pack/autopsy">Open all ${P.autopsy.items.length} misses</button>
          <button class="btn" data-act="nav" data-to="pack/autopsy/grammar">Grammar (10)</button>
          <button class="btn" data-act="nav" data-to="pack/autopsy/reading">Reading (5)</button>
        </div>
      </div>

      <div class="lesson-h">Deep-Dive Teaching Modules (${P.modules.length})</div>
      <p class="muted small" style="margin:0 0 8px">Each module teaches the rule deeply, maps it to your Mock #3 miss, and ends with an interactive exam-style check.</p>
      <div class="list">${modRows}</div>

      ${packLive() ? `<div class="lesson-h" style="margin-top:18px">6-Day Countdown Plan (Mon 30 Nov → Sat 5 Dec)</div>
      <p class="muted small" style="margin:0 0 8px">Tick off each day as you finish it. Stored locally on this device.</p>
      ${days}` : ""}`;
  }

  function viewPackModule(m) {
    const idx = PACK.modules.findIndex((x) => x.id === m.id);
    const prev = idx > 0 ? PACK.modules[idx - 1] : null;
    const next = idx < PACK.modules.length - 1 ? PACK.modules[idx + 1] : null;
    const done = !!packState.done[m.id];

    const secs = m.sections
      .map((s) => {
        const p = s.p ? `<p>${esc(s.p)}</p>` : "";
        const steps = s.steps ? `<ol>${s.steps.map((x) => `<li class="jp">${esc(x)}</li>`).join("")}</ol>` : "";
        const list = s.list ? `<ul>${s.list.map((x) => `<li class="jp">${esc(x)}</li>`).join("")}</ul>` : "";
        const tbl = s.table
          ? `<div class="twrap"><table><thead><tr>${s.table.cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${s.table.rows
              .map((r) => `<tr>${r.map((c) => `<td class="jp">${esc(c)}</td>`).join("")}</tr>`)
              .join("")}</tbody></table></div>`
          : "";
        const diag = s.diagram
          ? `<div class="pack-diag">
              ${s.diagram.caption ? `<p class="small muted" style="margin:0 0 8px">${esc(s.diagram.caption)}</p>` : ""}
              <div class="pack-frames">${s.diagram.frames
                .map(
                  (fr) => `<div class="pack-frame">
                    <div class="pf-head"><b>${esc(fr.step)}</b>${fr.target ? `<span class="pf-target jp">${esc(fr.target)}</span>` : ""}</div>
                    ${fr.hear ? `<div class="pf-hear jp">${esc(fr.hear)}</div>` : ""}
                    <div class="pack-paper">${fr.rows
                      .map(
                        (r) => `<div class="pf-row ${esc(r.st || "idle")}">
                          <span class="pf-n">${esc(r.n)}</span>
                          <span class="pf-txt jp">${esc(r.txt)}</span>
                          ${r.tag ? `<span class="pf-tag jp">${esc(r.tag)}</span>` : ""}
                        </div>`,
                      )
                      .join("")}</div>
                  </div>`,
                )
                .join("")}</div>
            </div>`
          : "";
        const note = s.note ? `<p class="small muted" style="margin-top:8px">${esc(s.note)}</p>` : "";
        const callout = s.callout ? `<div class="pack-callout jp">${esc(s.callout)}</div>` : "";
        return `<div class="card pack-sec"><h3>${esc(s.h)}</h3>${p}${steps}${diag}${tbl}${list}${note}${callout}</div>`;
      })
      .join("");

    const links = m.links && m.links.length ? `<div class="pack-links">${m.links.map(packLinkBtn).join("")}</div>` : "";

    const qSeen = m.quiz.filter((q) => packState.checks[q.id]).length;
    const qRight = m.quiz.filter((q) => packState.checks[q.id] && packState.checks[q.id].ok).length;
    const checks = m.quiz
      .map((q, qi) => {
        const rec = packState.checks[q.id];
        const opts = q.c
          .map((txt, i) => {
            let cls = "pack-opt";
            let badge = "";
            if (rec) {
              if (i === q.ans) {
                cls += " right";
                badge = `<span class="badge">✓ Correct</span>`;
              } else if (i === rec.picked) {
                cls += " wrong";
                badge = `<span class="badge">✕ Your pick</span>`;
              }
            }
            return `<button class="${cls}" data-act="pack-check" data-qid="${esc(q.id)}" data-i="${i}"${rec ? " disabled" : ""}><span class="n">${i + 1}</span><span>${esc(txt)}</span>${badge}</button>`;
          })
          .join("");
        const fb = rec
          ? `<div class="pack-fb">
              <p class="small muted">${esc(q.en)}</p>
              <p class="tell">${rec.ok ? "✓ " : "✕ "}${esc(q.tell)}</p>
              <ul>${q.why.map((w, i) => `<li><b>${i + 1}.</b> ${esc(w)}</li>`).join("")}</ul>
            </div>`
          : "";
        return `<div class="pack-q">
          <div class="kicker">Check ${qi + 1} of ${m.quiz.length}</div>
          <div class="prompt jp">${esc(q.s)}</div>
          <div class="pack-choices">${opts}</div>
          ${fb}
        </div>`;
      })
      .join("");

    const refs = m.mockRefs && m.mockRefs.length ? ` · Mock #3: ${m.mockRefs.join(", ")}` : "";

    return `${header()}${back("pack", "Revision Pack")}
      <span class="kicker">Module ${m.num} of ${PACK.modules.length} · ${esc(m.tag)}${esc(refs)}</span>
      <h2 style="margin:2px 0 4px"><span class="jp">${esc(m.jp)}</span> · ${esc(m.title)}</h2>
      <div class="pack-why jp"><b>Why this matters from Mock #3:</b> ${esc(m.why)}</div>
      ${links}
      ${secs}
      <div class="row" style="justify-content:space-between;margin:18px 0 8px">
        <h3 style="margin:0">Check Yourself (${qRight}/${m.quiz.length} right${qSeen ? `, ${qSeen} tried` : ""})</h3>
        ${qSeen ? `<button class="linkish small" data-act="pack-check-reset" data-id="${esc(m.id)}">Reset checks</button>` : ""}
      </div>
      ${checks}
      <div class="card">
        <div class="row">
          <button class="btn ${done ? "" : "primary"} wide" data-act="pack-done" data-id="${esc(m.id)}">${done ? "✓ Completed (tap to unmark)" : "Mark Module " + m.num + " Complete"}</button>
        </div>
        <div class="row" style="margin-top:10px">
          ${prev ? `<button class="btn" data-act="nav" data-to="pack/${esc(prev.id)}">← Module ${prev.num}</button>` : `<button class="btn" data-act="nav" data-to="pack">← Pack Hub</button>`}
          ${next ? `<button class="btn" data-act="nav" data-to="pack/${esc(next.id)}">Module ${next.num} →</button>` : `<button class="btn" data-act="nav" data-to="pack/autopsy">Mock #3 Autopsy →</button>`}
        </div>
      </div>`;
  }

  function viewPackAutopsy(catArg) {
    const A = PACK.autopsy;
    const cat = ["all", "vocab", "grammar", "reading"].includes(catArg) ? catArg : "all";
    packUI.cat = cat;
    const counts = {
      all: A.items.length,
      vocab: A.items.filter((x) => x.cat === "vocab").length,
      grammar: A.items.filter((x) => x.cat === "grammar").length,
      reading: A.items.filter((x) => x.cat === "reading").length,
    };
    const list = cat === "all" ? A.items : A.items.filter((x) => x.cat === cat);
    const tabs = [
      ["all", `All (${counts.all})`],
      ["grammar", `Grammar (${counts.grammar})`],
      ["reading", `Reading (${counts.reading})`],
      ["vocab", `Vocab (${counts.vocab})`],
    ]
      .map(([k, lab]) => `<button class="${cat === k ? "on" : ""}" data-act="pack-autopsy-cat" data-cat="${k}">${lab}</button>`)
      .join("");

    const tried = list.filter((it) => packState.tries[it.q] !== undefined).length;
    const right = list.filter((it) => packState.tries[it.q] === it.ans).length;

    const cards = list
      .map((it) => {
        const mod = packModById.get(it.moduleId);
        const myTry = packState.tries[it.q];
        const revealed = !packUI.selfTest || myTry !== undefined;

        const opts = it.c
          .map((txt, i) => {
            let cls = "pack-opt";
            let badge = "";
            if (revealed) {
              if (i === it.ans) {
                cls += " right";
                badge = `<span class="badge">✓ Answer</span>`;
              } else if (packUI.selfTest && myTry === i) {
                cls += " wrong";
                badge = `<span class="badge">✕ Retry pick</span>`;
              } else if (i === it.picked) {
                cls += " wrong";
                badge = `<span class="badge">✕ Mock #3 pick</span>`;
              }
            }
            const tag = packUI.selfTest && !revealed ? `data-act="pack-autopsy-try" data-q="${it.q}" data-i="${i}"` : "disabled";
            return `<button class="${cls}" ${tag}><span class="n">${i + 1}</span><span>${esc(txt)}</span>${badge}</button>`;
          })
          .join("");

        const statusPill = packUI.selfTest && myTry !== undefined
          ? `<span class="pack-pill ${myTry === it.ans ? "ok" : "bad"}">${myTry === it.ans ? "✓ Fixed on retry" : "✕ Missed again"}</span>`
          : `<span class="pack-pill bad">Picked ${it.picked + 1} · Ans ${it.ans + 1}</span>`;

        const fb = revealed
          ? `<div class="pack-fb">
              <p><span class="traptag">${esc(it.trap)}</span></p>
              <p><b>Why #${it.picked + 1} failed:</b> ${esc(it.whyWrong)}</p>
              <p><b>Why #${it.ans + 1} works:</b> ${esc(it.whyRight)}</p>
              <p><b>How to approach:</b> ${esc(it.approach)}</p>
              ${mod ? `<p style="margin-top:4px"><button class="linkish small" data-act="nav" data-to="pack/${esc(mod.id)}">Study Module ${mod.num}: ${esc(mod.title)} →</button></p>` : ""}
            </div>`
          : `<p class="muted small" style="margin:0">Tap a choice above to test yourself before seeing your Mock #3 pick and explanation.</p>`;

        return `<div class="pack-q">
          <div class="row" style="justify-content:space-between;margin-bottom:4px">
            <span class="kicker">Q${it.q} · ${esc(it.part)}</span>
            ${revealed ? statusPill : `<span class="pack-pill">Self-test</span>`}
          </div>
          ${it.excerpt ? `<div class="excerpt jp">${esc(it.excerpt)}</div>` : ""}
          <div class="prompt jp">${esc(it.prompt)}</div>
          <div class="pack-choices">${opts}</div>
          ${fb}
        </div>`;
      })
      .join("");

    const notes = A.notes && A.notes.length
      ? `<div class="card"><h3 style="margin:0 0 6px">Two important paper notes</h3><ul class="tiplist small">${A.notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`
      : "";

    return `${header()}${back("pack", "Revision Pack")}
      <h2>${esc(A.title)}</h2>
      <p class="muted small">${esc(A.intro)}</p>
      <div class="row" style="margin-bottom:10px">
        <button class="btn ${packUI.selfTest ? "primary" : ""}" data-act="pack-autopsy-mode">${packUI.selfTest ? "Self-Test Mode: ON (tap to show all)" : "Turn on Self-Test Mode (hide answers)"}</button>
        ${tried ? `<button class="linkish small" data-act="pack-autopsy-reset">Reset retries (${right}/${tried} right)</button>` : ""}
      </div>
      <div class="tabs">${tabs}</div>
      ${notes}
      ${cards}`;
  }

  // ---------- lesson videos (第2部 and 第3部) ----------
  // Watching time goes into the hours log as one `video` entry per video per day (key v-<point>-<day>),
  // so it syncs like any logged time. `done` marks a video watched to the end. Where you stopped is kept
  // on this device only (VPOS). The files are never cached by sw.js: they need a connection.
  const VPOS = "n2drill.vpos.v1";
  let vw = null; // the video on screen: { id, el, pend (seconds not yet logged), at (last position), done, logged }
  function videoWatch(id) {
    let secs = 0;
    let done = false;
    for (const e of Object.values(state.hours || {}))
      if (!e.del && e.cat === "video" && e.vid === id) {
        secs += e.secs || 0;
        done = done || !!e.done;
      }
    return { secs, done };
  }
  const vmin = (secs) => Math.round(secs / 60);
  function viewVideos() {
    const row = (p) => {
      const v = VID[p.id];
      const w = videoWatch(p.id);
      const meta = w.done ? `<span class="st auto" title="Watched">✓</span>` : w.secs >= 60 ? `${vmin(w.secs)}/${vmin(v.secs)} min` : "›";
      return `<button class="item two" data-act="nav" data-to="video/${esc(p.id)}"><span><span class="form jp">${esc(p.form)}</span><span class="sub">${esc(p.en)} · ${vmin(v.secs)} min</span></span><span class="meta">${meta}</span></button>`;
    };
    const group = (l) => {
      const ps = VIDS.filter((p) => p.l === l);
      return ps.length ? `<div class="lesson-h">${esc(D.lessons[l] || lessonLabel(l))}</div>${ps.map(row).join("")}` : "";
    };
    const total = VIDS.reduce((a, p) => a + VID[p.id].secs, 0);
    const watched = VIDS.filter((p) => videoWatch(p.id).done).length;
    const mb = Math.round(VIDS.reduce((a, p) => a + VID[p.id].mb, 0) / VIDS.length);
    return `${header()}${back("library", "Library")}
      <h2>Lesson videos</h2>
      <p class="muted small">One narrated explainer for each lesson of 第2部 and 第3部 of 新完全マスター N2 文法: the rule, examples read aloud, and a say-it-in-Japanese drill at the end (say the answer in the pause before it shows). ${VIDS.length} videos, ${vmin(total)} min${watched ? `, ${watched} watched` : ""}.</p>
      <p class="muted small">Start with 第3部 4課 to 9課 (自他動詞 to は・が): the core-engine grammar. Videos need a connection, about ${mb} MB each. Time you watch is logged in 記録 Progress.</p>
      <div class="list">${group("P2")}${group("P3")}</div>`;
  }
  function viewVideo(id) {
    const p = pointById.get(id);
    const v = VID[id];
    const i = VIDS.indexOf(p);
    const next = VIDS[i + 1];
    const w = videoWatch(id);
    const drill = S.buildPointDrill({ pointId: id, questions: D.questions, rng: () => 0 }).length;
    const passages = D.questions.filter((q) => q.type === "p9" && q.qs.some((b) => b.point === id)).length;
    return `${header()}${back("videos", "Videos")}
      <span class="kicker">${esc(D.lessons[p.l] || lessonLabel(p.l))} · ${esc(p.id)}</span>
      <h2 class="jp" style="margin-top:2px">${esc(p.form)}</h2>
      <p class="muted small">${esc(p.en)} · ${fmtSecs(v.secs)}${w.done ? " · ✓ watched" : w.secs >= 60 ? ` · ${vmin(w.secs)} min watched` : ""}</p>
      <div class="vid"><video id="vplayer" controls playsinline preload="metadata" poster="video/${esc(id)}.jpg?h=${esc(v.h)}" src="video/${esc(id)}.mp4?h=${esc(v.h)}"></video></div>
      <p class="small muted" id="vnote"></p>
      <div class="tell">${esc(p.tell)}</div>
      ${drill ? `<button class="btn primary wide" data-act="point-drill" data-id="${esc(id)}">Drill it: ${drill} question${drill === 1 ? "" : "s"}</button>` : ""}
      ${passages ? `<button class="btn ${drill ? "" : "primary "}wide" data-act="passage" data-id="${esc(id)}" style="margin-top:8px">A 問題9 passage that tests it</button>` : ""}
      <div class="row" style="justify-content:space-between;margin-top:12px">
        <button class="linkish" data-act="point" data-id="${esc(id)}">Point card</button>
        ${next ? `<button class="linkish" data-act="nav" data-to="video/${esc(next.id)}">Next: <span class="jp">${esc(next.form)}</span> ›</button>` : ""}
      </div>`;
  }
  function savePos(id, t) {
    const m = load(VPOS) || {};
    m[id] = Math.round(t);
    save(VPOS, m);
  }
  function vnote(html) {
    const el = document.getElementById("vnote");
    if (el) el.innerHTML = html;
  }
  function wireVideo(id) {
    const el = document.getElementById("vplayer");
    if (!el) return;
    const me = (vw = { id, el, pend: 0, at: null, done: false, logged: false, saved: 0 });
    const pos = (load(VPOS) || {})[id] || 0;
    el.addEventListener("loadedmetadata", () => {
      if (pos > 10 && pos < el.duration - 20) {
        el.currentTime = pos;
        vnote(`Picks up at ${fmtSecs(pos)}, where you stopped. <button class="linkish" data-act="video-restart">Start over</button>`);
      }
    }, { once: true });
    el.addEventListener("error", () => vnote(navigator.onLine === false ? "You are offline. The videos need a connection." : "The video did not load. Check the connection and try again."));
    el.addEventListener("playing", () => (me.at = el.currentTime));
    el.addEventListener("seeking", () => (me.at = null));
    el.addEventListener("seeked", () => (me.at = el.currentTime));
    // Only time spent playing counts, in real seconds (a 1.5x speed minute is 40 s). A jump is never counted.
    el.addEventListener("timeupdate", () => {
      if (vw !== me) return;
      const t = el.currentTime;
      if (!el.paused && me.at !== null) {
        const d = t - me.at;
        if (d > 0 && d < 3) me.pend += d / (el.playbackRate || 1);
      }
      me.at = t;
      if (el.duration && t >= el.duration - 12) me.done = true;
      if (Math.abs(t - me.saved) >= 5) {
        me.saved = t;
        savePos(id, t);
      }
      if (me.pend >= 60) flushVideo();
    });
    el.addEventListener("pause", () => flushVideo());
    el.addEventListener("ended", () => {
      me.done = true;
      flushVideo();
      savePos(id, 0);
    });
  }
  function flushVideo() {
    const me = vw;
    if (!me) return;
    if (!me.el.ended) savePos(me.id, me.el.currentTime);
    const markDone = me.done && !me.logged;
    if (me.pend < 1 && !markDone) return;
    const add = me.pend;
    me.pend = 0;
    const d = today();
    const key = `v-${me.id}-${d}`;
    const old = state.hours[key] && !state.hours[key].del ? state.hours[key] : { d, cat: "video", vid: me.id, secs: 0 };
    const secs = Math.round(((old.secs || 0) + add) * 10) / 10;
    state.hours[key] = { ...old, secs, min: vmin(secs), ...(me.done || old.done ? { done: true } : {}), ts: Date.now() };
    if (me.done) me.logged = true;
    saveState();
    syncSoon();
  }
  function leaveVideo() {
    if (!vw) return;
    flushVideo();
    try {
      vw.el.pause();
    } catch (e) {
      // Already gone.
    }
    vw = null;
  }
  function restartVideo() {
    if (!vw) return;
    vw.el.currentTime = 0;
    vw.at = 0;
    vnote("");
    const p = vw.el.play();
    if (p && p.catch) p.catch(() => {});
  }
  // Log what was watched before the page is hidden, so the sync that runs then carries it.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushVideo();
  });

  // ---------- starting sessions ----------
  const MOCKS = new Set(["mock", "vmock", "rmock", "lmock"]);
  function begin(mode, title, items) {
    if (!items.length) return toast("No questions match that yet.");
    stopAudio();
    items = items.map((q) => (q.retry ? { ...q, retry: false } : q));
    sess = { mode, title, items, i: 0, res: [], requeued: new Set(), mock: MOCKS.has(mode), started: Date.now() };
    // A listening mock has no overall clock: the audio sets the pace, with a fixed time to answer each item.
    if (sess.mock && mode !== "lmock") sess.deadline = Date.now() + items.reduce((a, q) => a + MOCK_SECS[q.type], 0) * 1000;
    startItem();
    // Started inside this tap, so phones also let the later items play without one.
    if (mode === "lmock") playCurrent(false);
    nav("quiz");
  }

  function enginePool(kind = "mixed") {
    const pts = kind === "jita" ? ["P3-4"] : kind === "voice" ? ["P3-6"] : ["P3-4", "P3-6"];
    return D.questions.filter((q) => q.type === "p7" && pts.includes(q.point));
  }
  function startEngine(kind = "mixed") {
    const rank = (xs) =>
      S.shuffle(xs).sort((a, b) => (packState.engineMiss[b.id] || 0) - (packState.engineMiss[a.id] || 0) || seenQ(a.id) - seenQ(b.id));
    if (kind === "jita" || kind === "voice") {
      const items = rank(enginePool(kind)).slice(0, 10);
      return begin("engine", kind === "jita" ? "自他動詞 drill" : "受身・使役 drill", items);
    }
    const rec = packState.engineDays[today()] || { n: 0 };
    const want = rec.n > 0 && rec.n < ENGINE_DAILY ? ENGINE_DAILY - rec.n : ENGINE_DAILY;
    const jita = rank(enginePool("jita"));
    const voice = rank(enginePool("voice"));
    const half = Math.ceil(want / 2);
    const a = jita.slice(0, half);
    const b = voice.slice(0, want - a.length);
    // Interleave P3-4 and P3-6 so every question forces a fresh transitivity-vs-voice check.
    const items = [];
    const startWithA = Math.random() < 0.5;
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (startWithA) {
        if (a[i]) items.push(a[i]);
        if (b[i]) items.push(b[i]);
      } else {
        if (b[i]) items.push(b[i]);
        if (a[i]) items.push(a[i]);
      }
    }
    return begin("engine", "自他動詞 × 受身・使役", items);
  }

  function startToday(kind) {
    const t = today();
    const args = { state, questions: pool(), points: scopedPoints(), today: t };
    if (kind === "today") {
      const c = todayCounts();
      begin("today", "Today", S.buildDaily({ ...args, size: c.n, newPerDay: c.nNew }).items);
    } else if (kind === "more-new") {
      begin("today", "New points", S.buildDaily({ ...args, size: 10, newPerDay: 10 }).items);
    } else {
      begin("today", "Weakest", S.buildDaily({ ...args, size: settings.size, newPerDay: 0 }).items);
    }
  }

  function kanjiCounts() {
    const t = today();
    const ks = (k) => state.kanji[k];
    const met = K.filter((x) => ks(x.k) && ks(x.k).seen).length;
    const due = K.filter((x) => ks(x.k) && ks(x.k).seen && ks(x.k).due <= t).length;
    const fresh = K.filter((x) => (!ks(x.k) || !ks(x.k).seen) && inGap(x)).length;
    const newLeft = Math.min(fresh, Math.max(0, settings.kNew - S.newToday(state, t, "kanji")));
    const n = Math.min(settings.kSize, due + newLeft);
    const nNew = Math.min(newLeft, Math.max(n - due, Math.floor(n / 4)));
    return { met, due, fresh, newLeft, n, nNew, left: due + newLeft, gap: K.filter(inGap).length };
  }

  function startKanji(kind) {
    const args = { state, kanji: K, today: today(), wkLevel: settings.wk };
    if (kind === "kanji-today") {
      const c = kanjiCounts();
      begin("kanji", "Kanji", S.buildKanjiDaily({ ...args, size: c.n, newPerDay: c.nNew }).items);
    } else if (kind === "kanji-more") {
      begin("kanji", "New kanji", S.buildKanjiDaily({ ...args, size: 5, newPerDay: 5 }).items);
    } else {
      begin("kanji", "Weakest kanji", S.buildKanjiDaily({ ...args, size: settings.kSize, newPerDay: 0, topUp: true }).items);
    }
  }

  function vocabCounts() {
    const t = today();
    const vs = (id) => state.vocab[id];
    const met = V.filter((q) => vs(q.id) && vs(q.id).seen).length;
    const due = V.filter((q) => vs(q.id) && vs(q.id).seen && vs(q.id).due <= t).length;
    const fresh = V.length - met;
    const newLeft = Math.min(fresh, Math.max(0, settings.vNew - S.newToday(state, t, "vocab")));
    const n = Math.min(settings.vSize, due + newLeft);
    const nNew = Math.min(newLeft, Math.max(n - due, Math.floor(n / 4)));
    return { met, due, fresh, newLeft, n, nNew, left: due + newLeft };
  }

  function startVocab(kind, type) {
    const args = { state, items: V, today: today() };
    if (kind === "vocab-today") {
      const c = vocabCounts();
      begin("vocab", "Vocab", S.buildVocabDaily({ ...args, size: c.n, newPerDay: c.nNew }).items);
    } else if (kind === "vocab-more") {
      begin("vocab", "New vocab", S.buildVocabDaily({ ...args, size: 6, newPerDay: 6 }).items);
    } else if (kind === "vocab-weak") {
      begin("vocab", "Weakest vocab", S.buildVocabDaily({ ...args, size: settings.vSize, newPerDay: 0, topUp: true }).items);
    } else if (kind === "vocab-type") {
      // A drill on one type: due ones, then new ones, then the weakest, ten in all.
      begin("vocab", VNAME[type][0], S.buildVocabDaily({ ...args, size: 10, newPerDay: 10, types: new Set([type]), topUp: true }).items);
    } else {
      begin("vmock", "Vocab section", S.buildVocabMock({ state, items: V }));
    }
  }

  function startNotice() {
    const p = S.pickPassage({ state, passages: R });
    if (!p) return toast("No notices yet.");
    begin("read", "情報検索", [p]);
  }

  // Reading: texts are served least-read first, always timed. 問題10 texts are short, so they come in threes.
  function startRead(kind, arg) {
    const args = { state, texts: RALL };
    if (kind === "read-today") return begin("read", "Reading", S.buildReadingDaily({ ...args, today: today() }));
    if (kind === "read-mock") return begin("rmock", "Reading section", S.buildReadingMock(args));
    if (kind === "read-half") return begin("rmock", "Reading, half section", S.buildReadingMock({ ...args, half: true }));
    if (kind === "read-type") return begin("read", RNAME[arg][0], S.leastRead({ state, texts: RALL.filter((p) => p.type === arg), n: arg === "r10" ? 3 : 1 }));
    // One text of each part, in the order the exam plan takes them: the notice first, the long essay last.
    if (kind === "read-tour") return begin("read", "Reading, each part", ["r14", "r10", "r11", "r12", "r13"].flatMap((t) => S.leastRead({ state, texts: RALL.filter((p) => p.type === t), n: 1 })));
    // One technique: two texts that have a question on it.
    const texts = RT.filter((p) => p.qs.some((b) => b.skill === arg));
    begin("read", skillName(arg).split(" · ")[0], S.leastRead({ state, texts, n: 2 }));
  }

  function startListen(kind, type) {
    const args = { state, items: L };
    if (kind === "listen-today") return begin("listen", "Listening", S.buildListenDaily({ ...args, today: today(), size: settings.lDaily }));
    if (kind === "listen-mock") return begin("lmock", "Listening section", S.buildListenMock(args));
    if (kind === "listen-half") return begin("lmock", "Listening, half section", S.buildListenMock({ ...args, half: true }));
    const n = { l4: 8, l5: 2 }[type] || 4;
    begin("listen", LNAME[type][0], S.leastHeard({ state, items: L.filter((x) => x.type === type), n, today: today() }));
  }

  // With a point: a passage with a blank on that point, from the whole bank (the lesson video page uses it).
  function startPassage(pointId) {
    const ps = (pointId ? D.questions : pool()).filter((q) => q.type === "p9" && (!pointId || q.qs.some((b) => b.point === pointId)));
    if (!ps.length) return toast("No passages in your study range yet.");
    const min = Math.min(...ps.map((q) => seenQ(`${q.id}#1`)));
    const fresh = S.shuffle(ps.filter((q) => seenQ(`${q.id}#1`) === min));
    begin("passage", "Passage", [fresh[0]]);
  }

  // ---------- quiz ----------
  const cur = () => sess.items[sess.i];

  function startItem() {
    const q = cur();
    sess.t0 = Date.now();
    // A teaching card has nothing to answer: it is "answered" as soon as it shows, so Next works.
    sess.answered = q.type === "kn" ? { intro: true } : null;
    sess.hint = false;
    // Choices read aloud keep the order they were recorded in; printed ones are shuffled.
    sess.order = spokenL(q) ? orderOf(q).slice() : twoL5(q) ? orderL5(q, 0) : S.shuffle([0, 1, 2, 3]);
    if (q.type === "p8") sess.built = [];
    if (isMulti(q)) sess.blank = 0;
    if (isR(q)) {
      // Outside a timed section a text has three steps: the questions first (pre), the text and its
      // questions (q), then the lesson (study), which can hold a second, fast read (sprint).
      sess.rstep = coached() ? "pre" : "q";
      sess.sprint = null;
      sess.rlogId = null;
      sess.studied = 0;
    }
    if (isL(q)) {
      sess.ls = "ready"; // ready, playing, then answer once the audio ends
      sess.tEnd = 0;
      sess.heard = false;
    }
  }
  const coached = () => !!sess && !sess.mock && sess.mode === "read";
  const spokenL = (q) => isL(q) && spokenOf(q);
  // Two-question 問題5 prints one list of options for both questions, in a fixed order, as the paper does.
  const twoL5 = (q) => q.type === "l5" && q.qs.length > 1;
  function printedL5(q) {
    const base = S.spokenOrder(q.id, 4).map((o) => q.qs[0].c[o]);
    return q.qs.every((b) => b.c.length === 4 && base.every((x) => b.c.includes(x))) ? base : null;
  }
  // Display position → choice index for question k.
  function orderL5(q, k) {
    const base = printedL5(q);
    return base ? base.map((x) => q.qs[k].c.indexOf(x)) : S.spokenOrder(`${q.id}#${k + 1}`, 4);
  }

  function paintQuiz(top) {
    paint(viewQuiz());
    const passage = app.querySelector(".passage");
    const at = passage && passage.querySelector(".blank.current");
    if (at) passage.scrollTop = Math.max(0, at.offsetTop - 60);
    if (top) window.scrollTo(0, 0);
  }

  // Seconds the paper leaves to answer once an item's audio ends.
  const ansWindow = (q) => (q.type === "l4" ? 8 : 12);
  function clockText() {
    const q0 = cur();
    if (isL(q0) && !sess.answered) {
      if (sess.ls === "ready") return "ready";
      if (sess.ls === "playing") return "listening";
      const gone = (Date.now() - sess.tEnd) / 1000;
      if (sess.mode === "lmock") return `${Math.max(0, Math.ceil(ansWindow(q0) - gone))} s`;
      return settings.timer && !settings.eink ? fmtSecs(Math.floor(gone)) : `aim ${fmtSecs(S.TARGET[q0.type])}`;
    }
    if (sess.deadline) {
      const left = Math.max(0, (sess.deadline - Date.now()) / 1000);
      if (settings.eink) return `${Math.ceil(left / 60)} min left`;
      return `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}`;
    }
    const q = cur();
    if (q.type === "kn") return "new";
    if (isR(q) && sess.rstep === "pre") return "ready";
    if (isR(q) && sess.rstep === "study") return "lesson";
    if (isR(q) && sess.rstep === "sprint") return settings.eink ? "timing" : fmtSecs(Math.floor((Date.now() - sess.s0) / 1000));
    if (sess.answered) return fmtSecs(sess.answered.secs);
    if (!settings.timer || settings.eink) return `aim ${fmtSecs(S.TARGET[q.type])}`;
    return fmtSecs(Math.floor((Date.now() - sess.t0) / 1000));
  }

  setInterval(() => {
    if (!sess || screenOf()[0] !== "quiz") return;
    const el = app.querySelector(".clock");
    if (!el) return;
    const q = cur();
    if (isL(q)) {
      if (sess.answered || sess.ls !== "answer") return;
      const gone = (Date.now() - sess.tEnd) / 1000;
      if (sess.mode === "lmock" && gone >= ansWindow(q)) return timeUpListen();
      el.classList.toggle("over", gone > (sess.mode === "lmock" ? ansWindow(q) - 4 : S.TARGET[q.type]));
    } else if (sess.deadline) {
      const left = (sess.deadline - Date.now()) / 1000;
      if (left <= 0) return finishMock();
      el.classList.toggle("over", left < 60);
    } else if (isR(q) && sess.rstep !== "q") {
      el.classList.remove("over");
      if (sess.rstep !== "sprint" || settings.eink) return;
    } else if (sess.answered || !settings.timer || settings.eink) {
      return;
    } else {
      el.classList.toggle("over", (Date.now() - sess.t0) / 1000 > S.TARGET[cur().type]);
    }
    const txt = clockText();
    if (el.textContent !== txt) el.textContent = txt;
  }, 1000);

  // The counter and bar count the questions the session was planned with, so the total never moves.
  // A retry of a miss and a kanji teaching card are extras on top: a retry shows as "Retry", and the
  // retries still to come show as "+1 retry" so the real end is always in view.
  const isExtra = (it) => it.retry || it.type === "kn";
  function counter() {
    const q = cur();
    const total = sess.items.filter((it) => !isExtra(it)).length;
    const done = sess.items.slice(0, sess.i).filter((it) => !isExtra(it)).length;
    const more = sess.items.slice(sess.i).filter((it) => it.retry).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    if (q.retry) return { pct, text: `Retry · ${done}/${total}` };
    const at = q.type === "kn" ? done : done + 1;
    return { pct, text: `${at}/${total}${more ? ` +${more} ${more === 1 ? "retry" : "retries"}` : ""}` };
  }

  function viewQuiz() {
    const q = cur();
    const { pct, text } = counter();
    const canHint = !sess.mock && !sess.answered && !sess.hint && q.type !== "p8" && !isK(q) && !isV(q) && !isL(q) && !(isR(q) && sess.rstep !== "q");
    const body = isK(q) ? qK(q) : isV(q) ? qV(q) : isL(q) ? qL(q) : isR(q) ? qRead(q) : q.type === "p7" ? qP7(q) : q.type === "p8" ? qP8(q) : qP9(q);
    return `<div class="qbar">
        <button class="quit" data-act="quit">✕ ${sess.mock ? "End" : "Stop"}</button>
        <div class="progress"><span style="width:${pct}%"></span></div>
        <span>${text}</span><span class="clock">${clockText()}</span>
      </div>
      <div class="card">
        <div class="qtype"><span class="tag">${TYPE_NAME[q.type]}${sess.answered && q.type !== "kn" ? ` · ${esc(q.id)}` : ""}</span>${canHint ? `<button class="linkish small" data-act="hint">Show the cue <kbd>H</kbd></button>` : ""}</div>
        ${body}
      </div>`;
  }

  function choiceButtons(b, a) {
    return sess.order
      .map((orig, d) => {
        const cls = !a ? "" : orig === 0 ? "right" : orig === a.orig ? "wrong" : "dim";
        return `<button class="choice ${cls}" data-act="answer" data-i="${d}" ${a ? "disabled" : ""}><span class="num">${d + 1}</span><span>${esc(b.c[orig])}</span></button>`;
      })
      .join("");
  }

  function qP7(q) {
    const a = sess.answered;
    const sentence = rich(q.s, { cues: a || sess.hint ? q.cue : [], fill: a ? { "": q.c[0] } : {} });
    return `<div class="sentence">${sentence}</div>
      <div class="choices">${choiceButtons(q, a)}</div>
      ${a ? feedback(q, a, sess.order, { en: q.en, set: q.set, next: true }) : ""}`;
  }

  function qP9(q) {
    const a = sess.answered;
    const k = sess.blank;
    const b = q.qs[k];
    const fill = {};
    if (!sess.mock) for (let j = 0; j < k; j++) fill[String(j + 1)] = q.qs[j].c[0];
    if (a) fill[String(k + 1)] = b.c[0];
    const text = rich(q.text, { cues: a || sess.hint ? b.cue : [], fill, current: String(k + 1) });
    const lastBlank = k === q.qs.length - 1;
    return `<div class="passage"><b>${esc(q.title)}</b>\n${q.intro ? `<span class="intro">${esc(q.intro)}</span>` : ""}${text}</div>
      <p class="small muted">Blank ${k + 1} of ${q.qs.length}: which fits?</p>
      <div class="choices">${choiceButtons(b, a)}</div>
      ${a ? feedback(b, a, sess.order, { en: lastBlank ? q.en : "", next: true, nextLabel: lastBlank ? "Next" : "Next blank", target: S.TARGET.p9 }) : ""}`;
  }

  function qP8(q) {
    const a = sess.answered;
    const slots = [0, 1, 2, 3]
      .map((pos) => {
        const k = sess.built[pos];
        const filled = k !== undefined;
        let cls = filled ? "filled" : "";
        if (pos === q.star) cls += " star";
        if (a) cls += k === pos ? " right" : " wrong";
        return `<button class="slot ${cls}" data-act="slot" data-k="${pos}" ${a || !filled ? "disabled" : ""}>${filled ? esc(q.pieces[k]) : "　"}</button>`;
      })
      .join("");
    const pieces = sess.order
      .map((k, d) => `<button class="piece" data-act="piece" data-i="${d}" ${a || sess.built.includes(k) ? "disabled" : ""}><span class="num">${d + 1}</span>${esc(q.pieces[k])}</button>`)
      .join("");
    const ready = sess.built.length === 4;
    return `<div class="build jp">${esc(q.pre)}<span class="slots">${slots}</span>${esc(q.post)}</div>
      ${a
        ? feedback8(q, a, true)
        : `<p class="small muted">Tap the pieces in order. Tap a placed piece to take it back.</p>
           <div class="pieces">${pieces}</div>
           <div class="tools"><button class="btn" data-act="undo" ${sess.built.length ? "" : "disabled"}>Undo</button>
           <button class="btn primary" data-act="check" ${ready ? "" : "disabled"}>Check <kbd>Enter</kbd></button></div>`}`;
  }

  function setBlock(b, setId) {
    const set = (setId && setById.get(setId)) || (setsOf.get(b.point) || [])[0];
    if (!set) return "";
    const rows = set.members
      .map((id) => `<tr><td>${glyph(status(id))}</td><td>${chip(id)}</td><td>${esc(set.rules[id] || "")}</td></tr>`)
      .join("");
    return `<details class="setrules"><summary>${esc(set.title)}: the rule for each</summary><table>${rows}</table>
      <p class="small"><button class="linkish" data-act="nav" data-to="set/${esc(set.id)}">Open this set</button></p></details>`;
  }

  // Feedback for one 4-choice item (a 問題7 question, one 問題9 blank, a vocab item or a 情報検索 question).
  // `extra` is shown under the tell (the word card for vocab).
  const PACE_NOTE = "slower than the paper allows";
  function feedback(b, a, order, { en = "", set = null, next = false, nextLabel = "Next", target = S.TARGET.p7, extra = "", slow = "slow, so it comes back tomorrow", traps = null } = {}) {
    // A whole sentence (問題6, 情報検索) is named by its number; it is already marked green above.
    const answer = b.c[0].length > 12 ? `number ${order.indexOf(0) + 1}` : esc(b.c[0].replace(/[。.]$/, ""));
    const verdict = a.ok
      ? `<div class="verdict good">Right · ${fmtSecs(a.secs)}${a.secs > target * 1.2 ? ` <span class="muted small">(${slow})</span>` : ""}</div>`
      : a.skipped
        ? `<div class="verdict bad">Not answered. The answer is ${answer}.</div>`
        : `<div class="verdict bad">Not this time. The answer is ${answer}.</div>`;
    const whys = order
      .map((orig, d) => {
        const cls = orig === 0 ? "right" : orig === a.orig ? "chosen" : "";
        const pid = b.cp ? b.cp[orig] : null;
        const showChip = pid && (orig === 0 || pid !== b.point);
        const trap = traps && orig !== 0 && TRAPS[traps[orig]];
        return `<li class="${cls}"><div class="head"><span class="form jp">${d + 1}. ${esc(b.c[orig])}</span>${showChip ? chip(pid) : ""}</div>${trap ? `<div><button class="traptag" data-act="tip" data-id="traps">${esc(trap[0])}</button></div>` : ""}${esc(b.why[orig])}</li>`;
      })
      .join("");
    return `<div class="feedback">
      ${verdict}
      <div class="tell">${esc(b.tell)}</div>
      ${extra}
      ${en ? `<div class="en">${esc(en)}</div>` : ""}
      <ul class="why">${whys}</ul>
      ${setBlock(b, set)}
      ${next ? nextButton(nextLabel) : ""}
    </div>`;
  }

  // After a miss, Next waits a moment (Settings: none to 3 seconds), so a quick second Enter cannot
  // skip past the tell and the reason each choice fails. A bar fills along the button meanwhile.
  const held = { timer: null, end: 0, ms: 0 };
  function holdNext() {
    clearHold();
    const ms = Number(settings.missPause) || 0;
    if (ms <= 0) return;
    held.ms = ms;
    held.end = Date.now() + ms;
    held.timer = setTimeout(() => {
      clearHold();
      const b = app.querySelector(".btn.held");
      if (b) {
        b.classList.remove("held");
        b.removeAttribute("aria-disabled");
      }
    }, ms);
  }
  function clearHold() {
    clearTimeout(held.timer);
    held.timer = null;
  }
  function nextButton(label = "Next") {
    if (!held.timer) return `<button class="btn primary wide" data-act="next">${label} <kbd>Enter</kbd></button>`;
    const at = held.ms - Math.max(0, held.end - Date.now()); // a repaint carries the bar on from here
    return `<button class="btn primary wide held" data-act="next" aria-disabled="true" style="--hold:${held.ms}ms;--hold-at:-${at}ms">${label} <kbd>Enter</kbd></button>`;
  }

  function feedback8(q, a, next) {
    const built = a.built || sess.built;
    const sentence = `${esc(q.pre)}<u>${q.pieces.map((p, i) => (i === q.star ? `<b>[★${esc(p)}]</b>` : esc(p))).join("")}</u>${esc(q.post)}`;
    const yours = built.map((k) => esc(q.pieces[k])).join(" / ");
    const verdict = a.skipped
      ? `<div class="verdict bad">Not answered.</div>`
      : a.ok
        ? `<div class="verdict good">★ right · ${fmtSecs(a.secs)}${a.orderOk ? "" : ` <span class="muted small">(your order: ${yours}; the usual order is below)</span>`}</div>`
        : `<div class="verdict bad">Not this time. Your order: ${yours}</div>`;
    return `<div class="feedback">
      ${verdict}
      <div class="jp">${sentence}</div>
      <div class="tell">${esc(q.tell)}</div>
      <div class="en">${esc(q.en)}</div>
      <p class="small">${esc(q.why)}</p>
      <div>${chip(q.point)}</div>
      ${setBlock(q, q.set)}
      ${next ? nextButton() : ""}
    </div>`;
  }

  // ---------- kanji items ----------
  // The sentence with the target word underlined, in kanji or (for 表記) in kana.
  function kSentence(w, kana) {
    const i = w.s.indexOf(w.t);
    return `${esc(w.s.slice(0, i))}<u class="tgt">${esc(kana ? w.tr : w.t)}</u>${esc(w.s.slice(i + w.t.length))}`;
  }

  // Name the trap a wrong reading fell into, the way the exam builds them.
  function trapName(right, wrong) {
    const plain = (s) => s.normalize("NFD").replace(/[゙゚]/g, "").normalize("NFC");
    const short = (s) => s.replace(/っ/g, "").replace(/(?<=[おこそとのほもよろごぞどぼぽょ])う|(?<=[えけせてねへめれげぜでべぺ])い|ー/g, "");
    if (short(right) === short(wrong)) return right.replace(/[^っ]/g, "") !== wrong.replace(/[^っ]/g, "") ? "Small っ trap: check the double consonant." : "Long vowel trap: check the length.";
    if (plain(right) === plain(wrong)) {
      const i = [...right].findIndex((ch, n) => ch !== [...wrong][n]);
      return `Voicing trap: ${[...right][i]}, not ${[...wrong][i]}.`;
    }
    if (plain(short(right)) === plain(short(wrong))) return "Voicing and length trap.";
    return "A different reading: this one belongs to another word or another kanji.";
  }

  // One kanji at a glance: meaning, readings, where it shows up, its words and its look-alikes.
  function kanjiStrip(x, { words = true } = {}) {
    const st = kstatus(x.k);
    const looks = (x.look || []).filter((g) => D.glyphs[g]).map((g) => `<span class="jp">${esc(g)}</span> ${esc(D.glyphs[g].m)}`).join(" · ");
    return `<div class="kstrip">
        <button class="kglyph jp" data-act="kanji" data-k="${esc(x.k)}" title="Open the card">${esc(x.k)}</button>
        <div><b>${esc(x.mean)}</b>
          <div class="small muted jp">${esc([...x.on, ...x.kun].join("、"))}</div>
          <div class="small muted">${glyph(st)} ${STATUS[st][1]} · WaniKani ${x.wk ? `level ${x.wk}` : "does not teach it"}${x.papers ? ` · in ${x.papers} of 17 past N2 papers` : ""}</div></div>
      </div>
      ${radLine(x)}
      ${words ? `<ul class="kwords">${x.words.map((w) => `<li><span class="jp">${esc(w.w)}</span> <span class="jp muted">${esc(w.r)}</span> ${esc(w.en)}</li>`).join("")}</ul>` : ""}
      ${soundLine(x)}
      ${looks ? `<p class="small"><b>Don't confuse:</b> ${looks}</p>` : ""}`;
  }

  // The other kanji in a compound (染 in 汚染), one line each, so the whole word makes sense.
  // A gap kanji opens its own card; the rest come from content/kanji_info.json with their WaniKani level.
  function wordKanji(w, x) {
    const chars = [...new Set([...w.w].filter((ch) => /[一-鿿]/.test(ch) && ch !== x.k))];
    const rows = chars
      .map((ch) => {
        const y = kanjiOf.get(ch);
        const i = y ? { m: y.mean, on: y.on, kun: y.kun, wk: y.wk } : (D.kanjiInfo || {})[ch];
        if (!i) return "";
        const lvl = !i.wk ? "WaniKani does not teach it" : i.wk <= settings.wk ? `WaniKani level ${i.wk} · you have it` : `WaniKani level ${i.wk} · past your level`;
        const tag = y ? `${glyph(kstatus(ch))} in your kanji gap · ${lvl}` : lvl;
        const g = y
          ? `<button class="kglyph sm jp" data-act="kanji" data-k="${esc(ch)}" title="Open the card">${esc(ch)}</button>`
          : `<span class="kglyph sm jp">${esc(ch)}</span>`;
        return `<div class="kpart">${g}<div><b>${esc(i.m)}</b> <span class="small muted jp">${esc([...i.on, ...i.kun].join("、"))}</span>
          <div class="small muted">${tag}</div></div></div>`;
      })
      .join("");
    return rows ? `<div class="kparts"><p class="small"><b>Also in <span class="jp">${esc(w.w)}</span>:</b></p>${rows}</div>` : "";
  }

  // The sound part (音符): 簡 has 門, read カン as in 間 and 関. Kanji you have reached in WaniKani come
  // first; the rest are muted. It helps with an unknown kanji's on'yomi on the reading questions.
  function soundLine(x) {
    const s = SOUND[x.k];
    if (!s) return "";
    const [part, reads, family] = s;
    const known = (f) => f[2] > 0 && f[2] <= settings.wk;
    const many = reads.length > 1; // 緒 shares ショ and チョ with 者, so each kin shows its reading
    const kin = [...family.filter(known), ...family.filter((f) => !known(f))]
      .slice(0, 6)
      .map((f) => `<span class="jp${known(f) ? "" : " muted"}" title="${esc(f[1])}${f[2] ? ` · WaniKani level ${f[2]}` : ""}">${esc(f[0])}${many ? `<small>${esc(f[1])}</small>` : ""}</span>`)
      .join(" ");
    const r = `<span class="jp">${esc(reads.join("・"))}</span>`;
    const lead = part === x.k ? `<span class="jp">${esc(part)}</span> is one itself, read ${r}` : `<span class="jp">${esc(part)}</span> gives ${r}`;
    return `<p class="small sound"><b>Sound part:</b> ${lead}, as in ${kin}</p>`;
  }

  // ---------- radicals ----------
  // WaniKani's radicals for each gap kanji, so a new kanji shows the parts you already have names
  // (and stories) for. They come from the WaniKani API with your own token and stay in this browser:
  // WaniKani's content is never part of this repo. The token is the one Kanji Desk saved (pages on
  // github.io share one web address), or one pasted in Settings on a copy at another address.
  // Kept apart from settings, because settings sync through the gist and a token must not.
  const WK_API = "https://api.wanikani.com/v2";
  const WK_TOKEN_URL = "https://www.wanikani.com/settings/personal_access_tokens";
  const KD_TOKEN = "kanjidesk.token.v1";
  const RAD_DAYS = 30; // fetched again after this, or when the kanji list changes
  const rad = Object.assign({ token: "", at: 0, map: {}, err: "" }, load(KEYS.wk) || {});
  const kdToken = () => {
    const t = load(KD_TOKEN);
    return typeof t === "string" ? t.trim() : "";
  };
  const wkToken = () => rad.token || kdToken();
  let radBusy = false;

  async function wkGet(path, token) {
    const out = [];
    let url = `${WK_API}${path}`;
    while (url) {
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, "Wanikani-Revision": "20170710" } });
      if (!res.ok) throw Object.assign(new Error(`WaniKani answered ${res.status}`), { status: res.status });
      const body = await res.json();
      out.push(...body.data);
      url = body.pages && body.pages.next_url;
    }
    return out;
  }
  // One radical as [characters, name, WaniKani level, image url]. Some radicals have no character, only a picture.
  function radOf(s) {
    const d = s.data;
    const imgs = d.character_images || [];
    const img = d.characters ? null : imgs.find((x) => x.content_type === "image/svg+xml") || imgs[0];
    const m = d.meanings.find((x) => x.primary) || d.meanings[0];
    return [d.characters || "", m ? m.meaning : d.slug, d.level, img ? img.url : ""];
  }
  async function loadRadicals(force = false) {
    const token = wkToken();
    if (!K.length || !token || radBusy || navigator.onLine === false) return;
    if (!force && rad.at && Date.now() - rad.at < RAD_DAYS * 864e5 && K.every((x) => !x.wk || rad.map[x.k])) return;
    radBusy = true;
    try {
      const kanji = await wkGet(`/subjects?types=kanji&slugs=${encodeURIComponent(K.map((x) => x.k).join(","))}`, token);
      const ids = [...new Set(kanji.flatMap((x) => x.data.component_subject_ids || []))];
      const byId = new Map();
      for (let i = 0; i < ids.length; i += 500) (await wkGet(`/subjects?ids=${ids.slice(i, i + 500).join(",")}`, token)).forEach((x) => byId.set(x.id, x));
      const map = {};
      for (const x of kanji) map[x.data.characters] = (x.data.component_subject_ids || []).map((id) => byId.get(id)).filter(Boolean).map(radOf);
      Object.assign(rad, { at: Date.now(), map, err: "" });
    } catch (e) {
      rad.err = e.status === 401 ? "WaniKani refused the token." : "Could not reach WaniKani. The radicals load the next time the page opens.";
    }
    radBusy = false;
    save(KEYS.wk, rad);
    // Show them where they appear, but never redraw a quiz or a field being typed in.
    const el = document.activeElement;
    if (!sess && ["kanji", "settings"].includes(screenOf()[0]) && !(el && el.matches && el.matches("input, select, textarea"))) render(true);
  }
  function saveWkToken() {
    const input = document.getElementById("wk-token");
    const t = input ? input.value.trim() : "";
    if (!t) return toast("Paste the token first.");
    Object.assign(rad, { token: t, at: 0, err: "" });
    save(KEYS.wk, rad);
    render(true);
    loadRadicals(true);
  }
  function clearWkToken() {
    Object.assign(rad, { token: "", err: "" });
    save(KEYS.wk, rad);
    render(true);
  }

  // The radicals line on a kanji. Radicals WaniKani teaches past your level are muted.
  function radLine(x) {
    const rs = rad.map[x.k];
    if (!rs || !rs.length) return "";
    const one = ([c, name, lvl, img]) => {
      const face = c ? `<span class="jp">${esc(c)}</span>` : img ? `<img class="rad-img" src="${esc(img)}" alt="">` : "";
      return `<span class="rad${lvl > settings.wk ? " muted" : ""}" title="WaniKani level ${lvl}">${face}${face ? " " : ""}${esc(name)}</span>`;
    };
    return `<p class="small rads"><b>Radicals:</b> ${rs.map(one).join(" + ")}</p>`;
  }

  function radCard() {
    const n = Object.keys(rad.map).length;
    const fromKd = !rad.token && kdToken();
    const status = rad.err ? esc(rad.err) : radBusy ? "Loading…" : n ? `Loaded for ${n} kanji${fromKd ? ", with Kanji Desk's token" : ""}.` : wkToken() ? "Not loaded yet." : "";
    const form = `<div class="token-row">
        <input type="password" id="wk-token" placeholder="Paste a WaniKani token" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="WaniKani token">
        <button class="btn primary" data-act="wk-save">Save</button>
      </div>`;
    return `<div class="field-block"><b>Radicals</b>
      <p class="small muted">Each kanji card shows its WaniKani radicals, to build a story from. They load from WaniKani with your token and stay on this device.</p>
      ${status ? `<p class="small">${status}</p>` : ""}
      ${rad.token
        ? `<div class="row"><button class="btn" data-act="wk-reload">Load again</button><button class="btn" data-act="wk-clear">Remove the token</button></div>`
        : `${fromKd ? "" : `<p class="small">Make a token on <a href="${WK_TOKEN_URL}" target="_blank" rel="noopener">WaniKani's token page</a> with no boxes ticked (read only), then paste it here.</p>`}
           ${fromKd ? `<details class="small"><summary>Use a different token</summary>${form}</details>` : form}`}
    </div>`;
  }

  function qK(q) {
    const x = kanjiOf.get(q.k);
    if (q.type === "kn") {
      const w = x.words[0];
      return `<div class="kintro">${kanjiStrip(x)}
          <div class="sentence">${kSentence(w, false)}</div>
          <div class="en">${esc(w.se)}</div>
          ${x.words.map((v) => wordKanji(v, x)).join("")}
          <p class="small muted">Say each word aloud once. Its first question comes in a few items.</p>
          <div class="row"><button class="btn primary" data-act="next">Got it <kbd>Enter</kbd></button>
          <button class="btn" data-act="know">I know this: test me now <kbd>K</kbd></button></div></div>`;
    }
    const w = x.words[q.wi];
    const a = sess.answered;
    const prompt =
      q.type === "km"
        ? `<div class="kword jp">${esc(w.w)}</div><p class="small muted">What does it mean?</p>`
        : `<div class="sentence">${kSentence(w, q.type === "kw")}</div>
           <p class="small muted">${q.type === "kr" ? "How is the underlined word read?" : "Which kanji spell the underlined word?"}</p>`;
    return `${prompt}<div class="choices ${kChoiceClass(q.type)}">${choiceButtons(q, a)}</div>${a ? feedbackK(q, a, true) : ""}`;
  }

  // Spelling and reading choices differ by one stroke or one kana, so they are shown large.
  function kChoiceClass(type) {
    return { km: "en-choices", kw: "k-choices kw-choices", kr: "k-choices" }[type] || "";
  }

  function feedbackK(q, a, next) {
    const x = kanjiOf.get(q.k);
    const w = x.words[q.wi];
    const target = S.TARGET[q.type];
    const verdict = a.ok
      ? `<div class="verdict good">Right · ${fmtSecs(a.secs)}${a.secs > target * 1.2 ? ` <span class="muted small">(slow, so it comes back tomorrow)</span>` : ""}</div>`
      : `<div class="verdict bad">Not this time. The answer is ${esc(q.c[0])}.</div>`;
    let why = "";
    if (!a.ok && a.orig > 0) {
      const wrong = q.c[a.orig];
      if (q.type === "kr") why = trapName(q.c[0], wrong);
      else if (q.type === "kw") {
        const odd = [...wrong].filter((ch) => !w.t.includes(ch) && D.glyphs[ch]);
        why = odd.length ? `${odd.map((ch) => `${ch} is “${D.glyphs[ch].m}” (${D.glyphs[ch].r})`).join("; ")}. The word needs ${[...w.t].filter((ch) => !wrong.includes(ch)).join("")}.` : "Same sound, wrong kanji.";
      } else {
        const owner = K.flatMap((y) => y.words).find((v) => v.en === wrong);
        if (owner) why = `That one is ${owner.w} (${owner.r}).`;
      }
    }
    return `<div class="feedback">
      ${verdict}
      ${why ? `<p class="small">${esc(why)}</p>` : ""}
      <div class="kans"><span class="kword jp">${esc(w.w)}</span><span><b class="jp">${esc(w.r)}</b><br>${esc(w.en)}</span></div>
      <div class="sentence small-s">${kSentence(w, false)}</div>
      <div class="en">${esc(w.se)}</div>
      ${kanjiStrip(x)}
      ${wordKanji(w, x)}
      ${next ? nextButton() : ""}
    </div>`;
  }

  // ---------- vocab items ----------
  // 問題3 and 問題4 show the blank; 問題5 underlines the words to replace; 問題6 shows the word alone.
  function vPrompt(q, answered) {
    if (q.type === "v3" || q.type === "v4") return `<div class="sentence">${rich(q.s, { fill: answered ? { "": q.c[0] } : {} })}</div>`;
    if (q.type === "v5") {
      const i = q.s.indexOf(q.t);
      return `<div class="sentence">${esc(q.s.slice(0, i))}<u class="tgt">${esc(q.t)}</u>${esc(q.s.slice(i + q.t.length))}</div>`;
    }
    return `<div class="kword jp">${esc(q.w)}</div>`;
  }

  function qV(q) {
    const a = sess.answered;
    return `${vPrompt(q, !!a)}<p class="small muted">${VNAME[q.type][2]}</p>
      <div class="choices${q.type === "v6" ? " long-choices" : ""}">${choiceButtons(q, a)}</div>
      ${a ? feedbackV(q, a, sess.order, true) : ""}`;
  }

  function feedbackV(q, a, order, next) {
    const word = `<div class="kans"><span class="kword jp">${esc(q.w)}</span><span><b class="jp">${esc(q.r)}</b><br>${esc(q.m)}</span></div>`;
    return feedback(q, a, order, { en: q.en || "", next, target: S.TARGET[q.type], extra: word });
  }

  // A missed vocab item comes back once, four items later, with the choices in a new order.
  function requeueV(q) {
    if (sess.mock || sess.mode === "review" || sess.requeued.has(q.id)) return;
    sess.requeued.add(q.id);
    sess.items.splice(Math.min(sess.i + 4, sess.items.length), 0, { ...q, retry: true });
  }

  // ---------- 情報検索 ----------
  // The notice as a document: headings, paragraphs, lists, tables and ※ notes. Cue words are marked.
  function noticeHTML(p, cues = []) {
    const r = (t) => rich(t, { cues });
    const body = p.blocks
      .map((b) => {
        if (b.h) return `<h4>${r(b.h)}</h4>`;
        if (b.p) return `<p>${r(b.p)}</p>`;
        if (b.note) return `<p class="note">${r(b.note)}</p>`;
        // Numbered steps (①②③) carry their own marker, so they get no bullet.
        if (b.ul) return `<ul${b.ul.every((x) => /^[①-⑳]/.test(x)) ? ` class="steps"` : ""}>${b.ul.map((x) => `<li>${r(x)}</li>`).join("")}</ul>`;
        const [head, ...rows] = b.table;
        return `<div class="twrap"><table><thead><tr>${head.map((c) => `<th>${r(c)}</th>`).join("")}</tr></thead>
          <tbody>${rows.map((row) => `<tr>${row.map((c) => `<td>${r(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
      })
      .join("");
    return `<div class="notice jp">${p.intro ? `<div class="intro">${esc(p.intro)}</div>` : ""}<div class="doc"><div class="title">${esc(p.title)}</div>${body}</div></div>`;
  }

  // ---------- reading texts (問題10 to 13) ----------
  // One paragraph: [[…]] underlines are numbered ①②③ across the whole text, and cue words are marked,
  // even where a cue runs into or out of an underline.
  function markPara(t, cues, u0) {
    const ul = [];
    let plain = "";
    let from = 0;
    const re = /\[\[(.+?)\]\]/g;
    let m;
    while ((m = re.exec(t))) {
      plain += t.slice(from, m.index);
      ul.push([plain.length, plain.length + m[1].length]);
      plain += m[1];
      from = m.index + m[0].length;
    }
    plain += t.slice(from);
    const on = new Uint8Array(plain.length);
    for (const c of cues) {
      if (!c) continue;
      let at = 0;
      while ((at = plain.indexOf(c, at)) >= 0) {
        on.fill(1, at, at + c.length);
        at += c.length;
      }
    }
    const starts = new Set(ul.map((r) => r[0]));
    const ends = new Set(ul.map((r) => r[1]));
    let out = "";
    let u = u0;
    let cue = false;
    for (let k = 0; k <= plain.length; k++) {
      if (ends.has(k)) out += cue ? '</mark></u><mark class="cue">' : "</u>";
      if (starts.has(k)) out += `${cue ? "</mark>" : ""}<u class="uln"><span class="ulab">${CIRCLED[u++] || ""}</span>${cue ? '<mark class="cue">' : ""}`;
      if (k === plain.length) break;
      if (on[k] && !cue) {
        out += '<mark class="cue">';
        cue = true;
      } else if (!on[k] && cue) {
        out += "</mark>";
        cue = false;
      }
      out += esc(plain[k]);
    }
    return [out + (cue ? "</mark>" : ""), u];
  }
  function readHTML(p, cues = []) {
    let u = 0;
    const paras = (text) =>
      text
        .split("\n")
        .map((line) => {
          const [html, next] = markPara(line, cues, u);
          u = next;
          return `<p>${html}</p>`;
        })
        .join("");
    const head = `<div class="rhead"><span class="tag">${esc(p.genre || "")}</span><span class="small muted">${p.chars ? `${p.chars} 字 · ` : ""}paper pace ${fmtSecs(S.PACE[p.type])}</span></div>${p.title ? `<div class="rtitle">${esc(p.title)}</div>` : ""}`;
    const body = p.texts ? p.texts.map((x) => `<div class="rpart"><div class="rlabel">${esc(x.label)}</div>${paras(x.text)}</div>`).join("") : paras(p.text);
    return `<div class="rtext jp">${head}${body}</div>`;
  }
  const textHTML = (p, cues) => (p.type === "r14" ? noticeHTML(p, cues) : readHTML(p, cues));
  const skillLine = (b, type) => {
    if (!b.skill) return "";
    const tipId = tipById.has(b.skill) ? b.skill : b.skill === "gist" && tipById.has(type) ? type : TIP_ALIAS[b.skill];
    const label = esc(skillName(b.skill));
    return tipId
      ? `<p class="small skill">Technique: <button class="linkish" data-act="tip" data-id="${esc(tipId)}">${label}</button></p>`
      : `<p class="small skill">Technique: ${label}</p>`;
  };

  // What a reading question's notes add to its feedback: the trap behind the choice picked, and how the
  // right choice re-words the text.
  const noteQ = (q, k) => (NOTES[q.id] && NOTES[q.id].qs[k]) || null;
  function readExtra(q, k, a) {
    const n = noteQ(q, k);
    const fell = n && a && !a.ok && a.orig > 0 && TRAPS[n.trap[a.orig]];
    const para = n && n.para && n.para.length
      ? `<p class="small para"><b>The answer re-words the text:</b> ${n.para.map(([t, c]) => `<span class="jp">${esc(t)}</span> → <span class="jp">${esc(c)}</span>`).join(" · ")}</p>`
      : "";
    return `${fell ? `<p class="small fell"><b>Trap: ${esc(fell[0])}.</b> ${esc(fell[1])}</p>` : ""}${para}${skillLine(q.qs[k], q.type)}`;
  }
  // The trap behind each wrong reading answer on record. A reading record keeps the choice last picked
  // wrongly (`pick`), and the text's notes say which trap that choice is. Most common first.
  function trapCounts() {
    const c = {};
    for (const p of RALL) {
      const n = NOTES[p.id];
      if (!n) continue;
      p.qs.forEach((_, k) => {
        const r = state.reading[`${p.id}#${k + 1}`];
        const t = r && r.pick > 0 && n.qs[k] && n.qs[k].trap[r.pick];
        if (t && TRAPS[t]) c[t] = (c[t] || 0) + 1;
      });
    }
    return Object.entries(c).sort((x, y) => y[1] - x[1]);
  }
  const cpmOf = (chars, secs) => (secs ? Math.round(chars / (secs / 60)) : 0);

  // Before the text: the questions, where each answer usually sits, and the plan for this part of the paper.
  function preHTML(q) {
    const said = new Set();
    const stems = q.qs
      .map((b) => {
        let where = WHERE[b.skill] || (q.type === "r14" ? WHERE.r14 : "");
        if (said.has(where)) where = ""; // the same hint is given once
        said.add(where);
        return `<li><span class="jp">${esc(b.q)}</span>${where ? `<div class="small muted">${esc(where)}</div>` : ""}</li>`;
      })
      .join("");
    const worst = trapCounts()[0];
    return `<div class="pre">
      <span class="kicker">Before you read${q.chars ? ` · ${q.chars} 字` : ""} · paper pace ${fmtSecs(S.PACE[q.type])}</span>
      <p>${esc(planFor(q))}</p>
      <h3>${q.qs.length > 1 ? "The questions. Read them first" : "The question. Read it first"}</h3>
      <ol class="stems">${stems}</ol>
      ${worst && worst[1] > 1 ? `<p class="small fell"><b>Your most common trap: ${esc(TRAPS[worst[0]][0])}</b> (${worst[1]} times). ${esc(TRAPS[worst[0]][1])}</p>` : ""}
      <button class="btn primary wide" data-act="read-go">Start reading, the clock starts now <kbd>Enter</kbd></button>
    </div>`;
  }
  function startReading() {
    if (!sess || !isR(cur()) || sess.rstep !== "pre") return;
    sess.rstep = "q";
    sess.t0 = Date.now();
    paintQuiz(true);
  }

  // A sentence with its signal words marked: the connective it opens with and the ending that carries a claim.
  function sigHTML(s) {
    let head = "";
    let tail = "";
    let end = "";
    const h = SIG_HEAD.exec(s);
    if (h) {
      head = h[1];
      s = s.slice(head.length);
    }
    const t = SIG_TAIL.exec(s);
    if (t) {
      tail = t[1];
      end = t[2] || "";
      s = s.slice(0, t.index);
    }
    return `${head ? `<b class="sig">${esc(head)}</b>` : ""}${esc(s)}${tail ? `<b class="sig end">${esc(tail)}</b>` : ""}${esc(end)}`;
  }

  // After the last question: the lesson. The shape of the text, each sentence with its role (tap one for
  // the English), the hard sentences cut into chunks, the words, and a second read against the clock.
  function studyHTML(q) {
    const n = NOTES[q.id];
    const mine = sess.res.slice(-q.qs.length).filter((x) => x.qid === q.id);
    const ok = mine.filter((x) => x.ok).length;
    const secs = mine.reduce((a, x) => a + x.secs, 0);
    const head = `<div class="verdict ${ok === mine.length ? "good" : "bad"}">${ok} of ${mine.length} right · ${fmtSecs(secs)} <span class="muted small">(paper pace ${fmtSecs(S.PACE[q.type])})</span></div>`;
    let sents = "";
    if (n.sents) {
      let key = null;
      for (const x of n.sents) {
        const k = `${x.t || ""}${x.p}`;
        if (k !== key) {
          sents += `${key === null ? "" : "</div>"}<div class="spara">${x.t && x.p === 1 ? `<div class="rlabel">${esc(x.t)}</div>` : ""}`;
          key = k;
        }
        const role = ROLES[x.role] || "";
        sents += `<details class="sent ${esc(x.role)}"><summary>${role ? `<span class="role">${role}</span>` : ""}<span class="jp">${sigHTML(x.s)}</span></summary><div class="en">${esc(x.en)}</div></details>`;
      }
      sents += "</div>";
    }
    const hard = (n.hard || [])
      .map((h) => `<div class="hard"><div class="chunks jp">${h.chunks.map((c) => `<span>${esc(c)}</span>`).join("")}</div>
        <p class="small"><b>Skeleton:</b> <span class="jp">${esc(h.core)}</span></p><p class="small">${esc(h.note)}</p></div>`)
      .join("");
    const vocab = (n.vocab || []).map((v) => `<li><span class="jp">${esc(v.w)}</span> <span class="jp muted">${esc(v.r)}</span> ${esc(v.en)}</li>`).join("");
    const first = cpmOf(q.chars || 0, secs);
    const sp = sess.sprint;
    const again = q.type === "r14" || !q.chars
      ? ""
      : `<h3>Read it again, fast</h3>${
          sp
            ? `<p class="sprint-res">Second read: <b>${fmtSecs(sp.secs)}</b>, <b>${cpmOf(q.chars, sp.secs)} 字 a minute</b>.<span class="small muted"> First time, with the questions: ${first}. Aim for 300 or more on a text you now understand.</span></p>
               <button class="btn" data-act="sprint">Once more</button>`
            : `<p class="small">You know what it says now, so read it once more at speed, eyes moving forward only. Reading a text again is how reading speed is built. Or read it aloud (音読): where you stumble is where your parsing breaks.</p>
               <button class="btn wide" data-act="sprint">Read it again against the clock</button>`
        }`;
    return `<div class="study">
      ${head}
      ${n.shape ? `<h3>The shape</h3><div class="tell">${esc(n.shape)}</div>` : ""}
      ${sents ? `<h3>Sentence by sentence</h3><p class="small muted">Say what a sentence means, then tap it to check. <b class="sig">Boxed</b> words are the signals to hunt for. <button class="linkish" data-act="sent-all">Show all the English</button></p><div class="sents">${sents}</div>` : ""}
      ${hard ? `<h3>The hard sentence${n.hard.length > 1 ? "s" : ""}, cut up</h3><p class="small muted">Find the end of the sentence first (the verb), then the topic, then hang the rest on them.</p>${hard}` : ""}
      ${vocab ? `<h3>Words</h3><ul class="kwords rwords">${vocab}</ul>` : ""}
      ${again}
      ${q.en ? `<div class="en">${esc(q.en)}</div>` : ""}
      ${nextButton("Next")}
    </div>`;
  }
  function startSprint() {
    if (!sess || !isR(cur()) || sess.rstep !== "study") return;
    sess.studied += Date.now() - sess.st0;
    sess.rstep = "sprint";
    sess.s0 = Date.now();
    paintQuiz(true);
  }
  // The second read is done. It goes on the text's log entry, and its time counts toward the day.
  function endSprint() {
    if (!sess || sess.rstep !== "sprint") return;
    const q = cur();
    const secs = (Date.now() - sess.s0) / 1000;
    sess.rstep = "study";
    sess.st0 = Date.now();
    if (cpmOf(q.chars, secs) > 1500) toast("Too fast to be a read. Not counted.");
    else {
      sess.sprint = { secs };
      const e = sess.rlogId && state.rlog[sess.rlogId];
      if (e) state.rlog[sess.rlogId] = { ...e, re: Math.round(secs), ts: Date.now() };
      const d = state.rdays[today()];
      if (d) d.secs += Math.round(secs);
      saveState();
      syncSoon();
    }
    paintQuiz(false);
    const el = app.querySelector(".sprint-res");
    if (el) el.scrollIntoView({ block: "center" });
  }
  // Leaving the lesson: the time spent in it counts toward the day's hours (at most ten minutes a text).
  function closeStudy() {
    const secs = Math.min(600, Math.round((sess.studied + Date.now() - sess.st0) / 1000));
    const d = state.rdays[today()];
    if (d && secs > 0) {
      d.secs += secs;
      saveState();
      syncSoon();
    }
  }

  // A text and one of its questions at a time. The time for the first question includes reading the text.
  function qRead(q) {
    if (sess.rstep === "pre") return preHTML(q);
    if (sess.rstep === "study") return studyHTML(q);
    if (sess.rstep === "sprint")
      return `<p class="small muted">Second read. Eyes forward, no going back. Tap Done at the last word.</p>${textHTML(q, [])}
        <button class="btn primary wide" data-act="sprint-done">Done <kbd>Enter</kbd></button>`;
    const a = sess.answered;
    const k = sess.blank;
    const b = q.qs[k];
    const lastQ = k === q.qs.length - 1;
    const of = sess.items.filter(isR).length;
    const nth = sess.items.slice(0, sess.i + 1).filter(isR).length;
    const lesson = lastQ && coached() && NOTES[q.id];
    // The paper shows every question at once, so the ones still to come can be looked at.
    const rest = !a && coached() && q.qs.length > 1
      ? `<details class="also"><summary>All ${q.qs.length} questions on this text</summary><ol class="jp">${q.qs.map((x) => `<li>${esc(x.q)}</li>`).join("")}</ol></details>`
      : "";
    const nq = noteQ(q, k);
    return `${of > 1 ? `<p class="small muted">Text ${nth} of ${of}</p>` : ""}${textHTML(q, a || sess.hint ? b.cue : [])}
      <p class="rq jp"><span class="small muted">Question ${k + 1} of ${q.qs.length}</span><br>${esc(b.q)}</p>
      <div class="choices long-choices">${choiceButtons(b, a)}</div>
      ${rest}
      ${a ? feedback(b, a, sess.order, { en: lastQ && !lesson ? q.en : "", next: true, nextLabel: lesson ? "Now study the text" : lastQ ? "Next" : "Next question", target: S.TARGET[q.type], slow: PACE_NOTE, extra: readExtra(q, k, a), traps: nq && nq.trap }) : ""}`;
  }

  // A text is done once its last question is answered: log its speed for the Progress tab.
  // Only this sitting's answers count (a text can come up twice in a long session).
  function logRead(q) {
    const mine = sess.res.slice(-q.qs.length).filter((x) => x.qid === q.id);
    const secs = mine.reduce((a, x) => a + x.secs, 0);
    const id = `r${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
    state.rlog[id] = { d: today(), id: q.id, type: q.type, chars: q.chars || 0, secs: Math.round(secs), right: mine.filter((x) => x.ok).length, n: mine.length, mode: sess.mode, ts: Date.now() };
    sess.rlogId = id;
  }

  // ---------- listening (聴解 問題1 to 5) ----------
  // One <audio> element for the visit: once a tap has started it, phones let it play again without one.
  const player = new Audio();
  player.preload = "auto";
  function stopAudio() {
    player.onended = null;
    player.pause();
    document.querySelectorAll("[data-act=stop-audio]").forEach((el) => {
      el.dataset.act = "replay";
      el.textContent = "▶ Listen again with the script";
    });
  }
  // Plays an item once. Resolves when it starts; rejects when the browser will not play.
  function playItem(q, onEnd) {
    stopAudio();
    if (!AUD[q.id]) return Promise.reject(new Error("no recording"));
    player.src = `audio/${q.id}.m4a${AUD[q.id].h ? `?v=${AUD[q.id].h}` : ""}`;
    player.onended = () => {
      player.onended = null;
      if (onEnd) onEnd();
    };
    return player.play();
  }
  // Play the current item, once. When it ends, the answer clock starts.
  function playCurrent(repaint = true) {
    const q = cur();
    const at = sess;
    sess.ls = "playing";
    const ended = () => {
      if (sess !== at || cur() !== q || sess.ls !== "playing") return;
      sess.ls = "answer";
      sess.tEnd = Date.now();
      if (screenOf()[0] === "quiz") paintQuiz(false);
    };
    playItem(q, ended).catch(() => {
      if (sess !== at || cur() !== q) return;
      sess.ls = "ready";
      if (screenOf()[0] === "quiz") paintQuiz(false);
      toast(AUD[q.id] ? "The audio did not start. Tap Play." : "No voice on this device for that item.");
    });
    if (repaint) paintQuiz(false);
  }
  function replay(id) {
    const q = itemById(id);
    if (!q) return;
    const btn = document.querySelector(`[data-act=replay][data-id="${id}"]`);
    playItem(q, stopAudio)
      .then(() => {
        if (btn) {
          btn.dataset.act = "stop-audio";
          btn.textContent = "■ Stop";
        }
      })
      .catch(() => toast("The audio did not play."));
  }
  // Audio heard counts toward the day's time, once per item.
  function addHeard(q) {
    if (sess.heard) return;
    sess.heard = true;
    const d = state.ldays[today()];
    if (d && AUD[q.id]) d.secs += Math.round(AUD[q.id].secs);
  }
  // Listening mock: the time to answer ran out. It counts as wrong, and the next item plays.
  function timeUpListen() {
    const q = cur();
    const qid = isMulti(q) ? `${q.id}#${sess.blank + 1}` : q.id;
    record(q, qid, false, ansWindow(q), null, qid);
    addHeard(q);
    saveState();
    sess.res.push({ qid: q.id, blank: isMulti(q) ? sess.blank : null, ok: false, skipped: true, secs: ansWindow(q), orig: -1, order: sess.order.slice() });
    advance();
  }

  const SPK = { F: "女", M: "男", F2: "女2", M2: "男2" };
  function scriptHTML(q, cues = []) {
    const narr = (t) => `<div class="narr">${esc(t)}</div>`;
    const lines = q.lines.map((l) => `<div class="sp"><b>${SPK[l.sp] || esc(l.sp)}</b><span>${rich(l.t, { cues })}</span></div>`).join("");
    const canPlay = AUD[q.id];
    return `<details class="script" open><summary>Script</summary>${q.setup ? narr(q.setup) : ""}${lines}${q.q ? narr(q.q) : ""}</details>
      ${canPlay ? `<button class="btn" data-act="replay" data-id="${esc(q.id)}">▶ Listen again with the script</button>` : ""}`;
  }
  function choiceButtonsL(b, a, spoken) {
    return sess.order
      .map((orig, d) => {
        const cls = !a ? "" : orig === 0 ? "right" : orig === a.orig ? "wrong" : "dim";
        const text = spoken && !a ? "" : `<span>${esc(b.c[orig])}</span>`;
        return `<button class="choice ${cls}${text ? "" : " numonly"}" data-act="answer" data-i="${d}" aria-label="${d + 1}" ${a ? "disabled" : ""}><span class="num">${d + 1}</span>${text}</button>`;
      })
      .join("");
  }
  function qL(q) {
    const a = sess.answered;
    const two = q.type === "l5" && q.qs.length > 1;
    const k = two ? sess.blank : 0;
    const b = q.type === "l5" ? q.qs[k] : q;
    const spoken = spokenOf(q);
    const ls = sess.ls;
    const lastQ = !two || k === q.qs.length - 1;
    let top = "";
    if (!a && ls === "ready")
      top = `<p class="small lhow">${esc(LHOW[q.type])}</p>
        <button class="btn primary wide listen-go" data-act="play">▶ Play, once <kbd>Space</kbd></button>`;
    else if (!a && ls === "playing")
      top = `<div class="listen-now" role="status"><span class="wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>Listening. Eyes closed.</div>`;
    else if (!a) top = `<div class="listen-now done" role="status">${sess.mode === "lmock" ? "Answer now" : "Your answer"}</div>`;
    // Two-question 問題5: both sets of choices are printed, as on the paper; you answer them in turn after the talk.
    let choices;
    if (two && !a && ls !== "answer") {
      const base = printedL5(q);
      const list = (xs) => `<ol class="jp">${xs.map((c) => `<li>${esc(c)}</li>`).join("")}</ol>`;
      choices = base
        ? `<div class="preview"><span class="small muted">質問1 and 質問2 choose from</span>${list(base)}</div>`
        : q.qs.map((x, j) => `<div class="preview"><span class="small muted">質問${j + 1}</span>${list(orderL5(q, j).map((o) => x.c[o]))}</div>`).join("");
    }
    else
      choices = `${two ? `<p class="rq jp"><span class="small muted">質問${k + 1}</span>${a ? `<br>${esc(b.q)}` : ""}</p>` : ""}
        <div class="choices${spoken && !a ? " nums" : " long-choices"}">${choiceButtonsL(b, a, spoken)}</div>`;
    const fb = a ? feedback(b, a, sess.order, { en: lastQ ? q.en : "", next: true, nextLabel: lastQ ? "Next" : "質問2", target: S.TARGET[q.type], slow: PACE_NOTE, extra: scriptHTML(q, b.cue) }) : "";
    return `<div class="listen">${top}${choices}${fb}</div>`;
  }

  // "I know this": swap the teaching card for its question now, and drop the later copy.
  function knowIt() {
    if (!sess || cur().type !== "kn") return;
    const k = cur().k;
    const j = sess.items.findIndex((it, n) => n > sess.i && it.k === k && it.taught);
    const q = j > 0 ? sess.items.splice(j, 1)[0] : S.pickKanjiQuestion({ state, kanji: K, x: kanjiOf.get(k) });
    sess.items[sess.i] = { ...q, taught: false };
    startItem();
    paintQuiz(false);
  }

  // A missed kanji comes back once later in the session, through another word or shape.
  function requeueK(q) {
    if (sess.mode === "review" || sess.requeued.has(q.k)) return;
    sess.requeued.add(q.k);
    const ahead = new Set(sess.items.slice(sess.i).map((it) => it.id));
    const opts = S.buildKanjiDrill({ kanji: K, x: kanjiOf.get(q.k), max: 99 }).filter((it) => !ahead.has(it.id) && it.type !== "kw");
    const again = opts.find((it) => it.wi !== q.wi) || opts.find((it) => it.id !== q.id) || q;
    sess.items.splice(Math.min(sess.i + 4, sess.items.length), 0, { ...again, retry: true });
  }

  function record(q, point, ok, secs, chosenPoint, qid) {
    S.record(state, { qid: qid || q.id, point, ok, secs, type: q.type, chosenPoint, slow: sess.hint, today: today(), store: storeOf(q), firstBox: q.taught ? 1 : 3 });
    saveState();
    syncSoon();
    beep(ok);
  }

  function choose(d) {
    if (!sess || sess.answered) return;
    const q = cur();
    if (q.type === "p8") return;
    const orig = sess.order[d];
    if (orig === undefined) return;
    const b = isMulti(q) ? q.qs[sess.blank] : q;
    if (isR(q) && sess.rstep !== "q") return;
    // Two-question 問題5 is answered only after the talk.
    if (q.type === "l5" && q.qs.length > 1 && sess.ls !== "answer") return;
    const ok = orig === 0;
    // Listening: the time from the end of the audio (an answer before it ends counts as instant).
    const secs = isL(q) ? (sess.ls === "answer" ? (Date.now() - sess.tEnd) / 1000 : 0) : (Date.now() - sess.t0) / 1000;
    const qid = isMulti(q) ? `${q.id}#${sess.blank + 1}` : q.id;
    // Vocab, reading and listening items are their own unit of memory, logged question by question.
    const point = isV(q) || isR(q) || isL(q) ? qid : b.point;
    if (isL(q) && sess.ls === "playing") {
      stopAudio();
      sess.ls = "answer";
    }
    record(q, point, ok, secs, ok || !b.cp ? null : b.cp[orig], qid);
    if (sess.mode === "engine" && !q.retry) {
      const t = today();
      const dlog = packState.engineDays[t] || (packState.engineDays[t] = { n: 0, right: 0 });
      dlog.n++;
      if (ok) {
        dlog.right++;
        delete packState.engineMiss[q.id];
      } else {
        packState.engineMiss[q.id] = (packState.engineMiss[q.id] || 0) + 1;
      }
      savePack();
    }
    if (isL(q)) {
      addHeard(q);
      saveState();
    }
    // A wrong reading answer keeps which choice was picked, so the trap behind it can be counted.
    if (isR(q) && !ok && state.reading[qid]) {
      state.reading[qid].pick = orig;
      saveState();
    }
    sess.res.push({ qid: q.id, blank: isMulti(q) ? sess.blank : null, ok, secs, orig, order: sess.order.slice(), item: isK(q) ? q : null, retry: !!q.retry });
    if (isR(q) && sess.blank === q.qs.length - 1) {
      logRead(q);
      saveState();
    }
    if (!ok && q.type === "p7") requeue(b.point);
    if (!ok && isK(q)) requeueK(q);
    if (!ok && isV(q)) requeueV(q);
    if (sess.mock) return advance();
    sess.answered = { orig, ok, secs };
    if (!ok) holdNext();
    paintQuiz(false);
  }

  function pick(d) {
    if (!sess || sess.answered) return;
    const k = sess.order[d];
    if (k === undefined || sess.built.includes(k) || sess.built.length >= 4) return;
    sess.built.push(k);
    paintQuiz(false);
  }
  function unslot(pos) {
    if (!sess || sess.answered || sess.built[pos] === undefined) return;
    sess.built.splice(pos, 1);
    paintQuiz(false);
  }
  function check() {
    if (!sess || sess.answered || sess.built.length !== 4) return;
    // Scored like the paper: the ★ piece decides it. The full order is shown either way.
    const q = cur();
    const orderOk = sess.built.every((k, i) => k === i);
    const ok = sess.built[q.star] === q.star;
    const secs = (Date.now() - sess.t0) / 1000;
    record(q, q.point, ok, secs, null);
    sess.res.push({ qid: q.id, blank: null, ok, starOk: ok, orderOk, secs, built: sess.built.slice(), retry: !!q.retry });
    if (!ok) requeue(q.point);
    if (sess.mock) return advance();
    sess.answered = { ok, starOk: ok, orderOk, secs };
    if (!ok) holdNext();
    paintQuiz(false);
  }

  // A missed point comes back once later in the same session, with a different sentence when there is one.
  function requeue(point) {
    if (sess.mock || sess.mode === "review" || sess.requeued.has(point)) return;
    sess.requeued.add(point);
    const ahead = new Set(sess.items.slice(sess.i).map((q) => q.id));
    const cands = D.questions.filter((q) => q.type === "p7" && q.point === point && !ahead.has(q.id));
    const q = cands.length ? cands.sort((x, y) => seenQ(x.id) - seenQ(y.id))[0] : cur();
    sess.items.splice(Math.min(sess.i + 4, sess.items.length), 0, { ...q, retry: true });
  }

  function hint() {
    if (!sess || sess.mock || sess.answered || cur().type === "p8" || isK(cur()) || isV(cur()) || isL(cur())) return;
    if (isR(cur()) && sess.rstep !== "q") return;
    sess.hint = true;
    paintQuiz(false);
  }

  function advance() {
    if (held.timer) return;
    const q = cur();
    if (isR(q) && sess.rstep === "pre") return startReading();
    if (isR(q) && sess.rstep === "sprint") return endSprint();
    if (isMulti(q) && sess.blank < q.qs.length - 1) {
      sess.blank++;
      sess.t0 = Date.now();
      sess.answered = null;
      sess.hint = false;
      sess.order = twoL5(q) ? orderL5(q, sess.blank) : S.shuffle([0, 1, 2, 3]);
      if (isL(q)) sess.tEnd = Date.now(); // 質問2: its answer clock starts now
      return paintQuiz(false);
    }
    // A text read outside a timed section ends with its lesson.
    if (isR(q) && sess.rstep === "q" && coached() && NOTES[q.id]) {
      sess.rstep = "study";
      sess.st0 = Date.now();
      return paintQuiz(true);
    }
    if (isR(q) && sess.rstep === "study") closeStudy();
    stopAudio();
    sess.i++;
    if (sess.i >= sess.items.length) return finish();
    startItem();
    if (sess.mode === "lmock" && isL(cur())) playCurrent(false);
    paintQuiz(true);
  }

  function finish() {
    stopAudio();
    sess.ended = Date.now();
    last = sess;
    sess = null;
    nav("results");
    syncNow("finished");
  }

  // Time is up or the learner ended the mock: everything not answered counts as wrong.
  function finishMock() {
    if (!sess) return;
    for (let i = sess.i; i < sess.items.length; i++) {
      const q = sess.items[i];
      const order = spokenL(q) ? orderOf(q).slice() : [0, 1, 2, 3];
      if (isMulti(q)) {
        const from = i === sess.i ? sess.blank : 0;
        for (let k = from; k < q.qs.length; k++) sess.res.push({ qid: q.id, blank: k, ok: false, skipped: true, secs: 0, orig: -1, order: twoL5(q) ? orderL5(q, k) : order });
      } else if (q.type === "p8") {
        sess.res.push({ qid: q.id, blank: null, ok: false, starOk: false, skipped: true, secs: 0, built: [] });
      } else {
        sess.res.push({ qid: q.id, blank: null, ok: false, skipped: true, secs: 0, orig: -1, order });
      }
    }
    finish();
  }

  function quit() {
    if (!sess) return;
    clearHold();
    if (sess.mock) {
      if (confirm("End the mock now? Anything unanswered counts as wrong.")) finishMock();
      return;
    }
    if (sess.res.length) finish();
    else {
      stopAudio();
      sess = null;
      nav(fromTab);
    }
  }

  // ---------- results ----------
  function viewResults() {
    const r = last;
    const res = r.res;
    // The score is over the questions the session was planned with; retries of misses are reported apart.
    const firsts = res.filter((x) => !x.retry);
    const redo = res.filter((x) => x.retry);
    const redoNote = redo.length ? `Retries: ${redo.filter((x) => x.ok).length} of ${redo.length} right. ` : "";
    const itemOf = (x) => x.item || itemById(x.qid);
    const typeOf = (x) => itemOf(x).type;
    const used = (r.ended - r.started) / 1000;
    let top;
    if (r.mode === "read" || r.mode === "rmock") {
      // Reading: right answers per part, and the time on the texts against the paper's pace.
      const ok = res.filter((x) => x.ok).length;
      const texts = r.items.filter(isR);
      const pace = texts.reduce((a, p) => a + S.PACE[p.type], 0);
      const spent = r.mode === "rmock" ? used : res.reduce((a, x) => a + x.secs, 0);
      const parts = RTYPES.filter((t) => texts.some((p) => p.type === t))
        .map((t) => {
          const xs = res.filter((x) => typeOf(x) === t);
          return `問題${t.slice(1)} ${xs.filter((x) => x.ok).length}/${xs.length}`;
        })
        .join(" · ");
      const ratio = spent / pace;
      // The traps behind this set's wrong answers, most common first.
      const fell = {};
      for (const x of res) {
        const n = !x.ok && x.orig > 0 && noteQ(itemOf(x), x.blank);
        if (n && TRAPS[n.trap[x.orig]]) fell[n.trap[x.orig]] = (fell[n.trap[x.orig]] || 0) + 1;
      }
      const fellNote = Object.keys(fell).length
        ? `<p class="small fell"><b>Traps you fell for:</b> ${Object.entries(fell).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${esc(TRAPS[t][0])}${n > 1 ? ` ×${n}` : ""}`).join(", ")}. <button class="linkish" data-act="tip" data-id="traps">How to beat each one</button></p>`
        : "";
      const say = ratio > 1.15 ? `${ratio.toFixed(1)}× the paper's pace. Speed is what to build: keep every text timed.` : ratio < 0.8 && ok < res.length * 0.7 ? "Faster than the paper's pace, but with misses. Spend the spare time on the choices, not the text." : "Within the paper's pace.";
      top = `<div class="card"><span class="kicker">${esc(r.title)}</span>
        <div class="score">${ok}<small> / ${res.length} right</small></div>
        ${texts.length > 1 ? `<p>${parts}</p>` : ""}
        <p class="muted small">Time on the texts ${fmtSecs(spent)}; the paper gives about ${fmtSecs(pace)}. ${say}${res.some((x) => x.skipped) ? " Unanswered questions count as wrong." : ""}</p>${fellNote}</div>`;
    } else if (r.mode === "listen" || r.mode === "lmock") {
      const ok = res.filter((x) => x.ok).length;
      const parts = LTYPES.filter((t) => res.some((x) => typeOf(x) === t))
        .map((t) => {
          const xs = res.filter((x) => typeOf(x) === t);
          return `問題${t.slice(1)} ${xs.filter((x) => x.ok).length}/${xs.length}`;
        })
        .join(" · ");
      const late = res.filter((x) => x.ok && !x.skipped && x.secs > ansWindow(itemOf(x))).length;
      const missed = res.filter((x) => x.skipped).length;
      top = `<div class="card"><span class="kicker">${esc(r.title)}</span>
        <div class="score">${ok}<small> / ${res.length} right</small></div>
        <p>${parts}</p>
        <p class="muted small">${missed ? `${missed} not answered in time. ` : ""}${late ? `${late} right, but after the time the paper gives (12 s, 8 s for 問題4). ` : ""}Time ${fmtSecs(used)}.</p></div>`;
    } else if (r.mode === "vmock") {
      const of = (t) => res.filter((x) => typeOf(x) === t);
      const ok = res.filter((x) => x.ok).length;
      const allowed = r.items.reduce((a, q) => a + MOCK_SECS[q.type], 0);
      top = `<div class="card"><span class="kicker">Vocab section</span>
        <div class="score">${ok}<small> / ${res.length}</small></div>
        <p>${S.VTYPES.map((t) => `${TYPE_NAME[t].split(" · ")[0]} ${VNAME[t][0]} ${of(t).filter((x) => x.ok).length}/${of(t).length}`).join(" · ")}</p>
        <p class="muted small">Time used ${fmtSecs(used)} of ${fmtSecs(allowed)}. Vocab is the part of the paper to do fast, so the time you save goes to reading.</p></div>`;
    } else if (r.mode === "vocab" || (r.mode === "review" && res.some((x) => isV(itemOf(x)) || isL(itemOf(x))))) {
      const ok = firsts.filter((x) => x.ok).length;
      const med = firsts.length ? S.median(firsts.map((x) => x.secs)) : null;
      const slow = firsts.filter((x) => x.ok && x.secs > S.TARGET[typeOf(x)] * 1.2).length;
      top = `<div class="card"><span class="kicker">${esc(r.title)}</span>
        <div class="score">${ok}<small> / ${firsts.length} right</small></div>
        <p class="muted small">${redoNote}${med !== null ? `Typical time: ${fmtSecs(med)}. ` : ""}${slow ? `${slow} right but slow: those come back tomorrow. ` : ""}Time ${fmtSecs(used)}.</p></div>`;
    } else if (r.mode === "kanji") {
      const ok = firsts.filter((x) => x.ok).length;
      const med = firsts.length ? S.median(firsts.map((x) => x.secs)) : null;
      const slow = firsts.filter((x) => x.ok && x.secs > S.TARGET.kr * 1.2).length;
      const taught = r.items.filter((q) => q.type === "kn").length;
      top = `<div class="card"><span class="kicker">${esc(r.title)}</span>
        <div class="score">${ok}<small> / ${firsts.length} right</small></div>
        <p class="muted small">${redoNote}${taught ? `${taught} new kanji. ` : ""}${med !== null ? `Typical time: ${fmtSecs(med)} (aim for ${S.TARGET.kr} s). ` : ""}${slow ? `${slow} right but slow: those come back tomorrow. ` : ""}Time ${fmtSecs(used)}.</p></div>`;
    } else if (r.mock) {
      const of = (t) => res.filter((x) => typeOf(x) === t);
      const s7 = of("p7").filter((x) => x.ok).length;
      const s8 = of("p8").filter((x) => x.starOk).length;
      const s9 = of("p9").filter((x) => x.ok).length;
      const total = s7 + s8 + s9;
      const max = of("p7").length + of("p8").length + of("p9").length;
      const allowed = r.items.reduce((a, q) => a + MOCK_SECS[q.type], 0);
      top = `<div class="card"><span class="kicker">Mock section</span>
        <div class="score">${total}<small> / ${max}</small></div>
        <p>問題7 ${s7}/${of("p7").length} · 問題8 ${s8}/${of("p8").length} (★ piece, as the paper scores it) · 問題9 ${s9}/${of("p9").length}</p>
        <p class="muted small">Time used ${fmtSecs(used)} of ${fmtSecs(allowed)}. On the real paper this section has to fit inside the reading time too, so speed matters as much as accuracy.</p></div>`;
    } else {
      const ok = firsts.filter((x) => x.ok).length;
      const times = firsts.filter((x) => typeOf(x) === "p7").map((x) => x.secs);
      const med = times.length ? S.median(times) : null;
      const slow = firsts.filter((x) => x.ok && typeOf(x) === "p7" && x.secs > S.TARGET.p7 * 1.2).length;
      const split =
        r.mode === "engine"
          ? (() => {
              const p4 = firsts.filter((x) => itemOf(x).point === "P3-4");
              const p6 = firsts.filter((x) => itemOf(x).point === "P3-6");
              const parts = [p4.length ? `自他動詞 ${p4.filter((x) => x.ok).length}/${p4.length}` : "", p6.length ? `受身・使役 ${p6.filter((x) => x.ok).length}/${p6.length}` : ""].filter(Boolean);
              return parts.length ? `<p class="jp">${parts.join(" · ")}</p>` : "";
            })()
          : "";
      top = `<div class="card"><span class="kicker">${esc(r.title)}</span>
        <div class="score">${ok}<small> / ${firsts.length} right</small></div>
        ${split}
        <p class="muted small">${redoNote}${med !== null ? `Typical time per 問題7: ${fmtSecs(med)} (aim for 25 s). ` : ""}${slow ? `${slow} right but slow: those come back tomorrow. ` : ""}Time ${fmtSecs(used)}.</p></div>`;
    }
    const missed = [...new Set(res.filter((x) => !x.ok && !isMulti(itemOf(x))).map((x) => x.qid))];
    const rows = res
      .map((x) => {
        const it = itemOf(x);
        if (isV(it)) {
          const short = VNAME[it.type][0];
          return `<details><summary><span class="mark ${x.ok ? "good" : "bad"}">${x.ok ? "✓" : "✕"}</span><span class="form jp">${esc(it.w)} <span class="muted small">${short}</span></span><span class="t">${x.skipped ? "skipped" : fmtSecs(x.secs)}</span></summary>${vPrompt(it, true)}${feedbackV(it, x, x.order, false)}</details>`;
        }
        const mark = `<span class="mark ${x.ok ? "good" : "bad"}">${x.ok ? "✓" : "✕"}</span>`;
        if (isR(it)) {
          const b = it.qs[x.blank];
          const name = it.type === "r14" ? it.title : `${RNAME[it.type][0]} ${it.id.slice(4)}`;
          return `<details><summary>${mark}<span class="form jp">${esc(name)}${it.qs.length > 1 ? ` · Q${x.blank + 1}` : ""}</span><span class="t">${x.skipped ? "skipped" : fmtSecs(x.secs)}</span></summary>
            ${textHTML(it, b.cue)}<p class="rq jp">${esc(b.q)}</p>${feedback(b, x, x.order, { target: S.TARGET[it.type], slow: PACE_NOTE, extra: readExtra(it, x.blank, x), traps: (noteQ(it, x.blank) || {}).trap })}</details>`;
        }
        if (isL(it)) {
          const two = it.type === "l5" && it.qs.length > 1;
          const b = it.type === "l5" ? it.qs[x.blank] : it;
          return `<details><summary>${mark}<span class="form jp">${esc(LNAME[it.type][0])} ${esc(it.id.slice(3))}${two ? ` · 質問${x.blank + 1}` : ""}</span><span class="t">${x.skipped ? "no answer" : fmtSecs(x.secs)}</span></summary>
            ${it.type === "l5" ? `<p class="rq jp">${esc(b.q)}</p>` : ""}${feedback(b, x, x.order, { target: S.TARGET[it.type], slow: PACE_NOTE, extra: scriptHTML(it, b.cue) })}</details>`;
        }
        if (x.item) {
          const q = x.item;
          const w = kanjiOf.get(q.k).words[q.wi];
          const body = `<div class="choices ${kChoiceClass(q.type)}">${q.c.map((c, i) => `<div class="choice ${i === 0 ? "right" : i === x.orig ? "wrong" : "dim"}"><span>${esc(c)}</span></div>`).join("")}</div>${feedbackK(q, x, false)}`;
          return `<details><summary><span class="mark ${x.ok ? "good" : "bad"}">${x.ok ? "✓" : "✕"}</span><span class="form jp">${esc(w.w)} <span class="muted small">${esc(TYPE_NAME[q.type].split(" · ")[1].split(" ")[0])}</span></span><span class="t">${fmtSecs(x.secs)}</span></summary>${body}</details>`;
        }
        const q = qById.get(x.qid);
        const b = q.type === "p9" ? q.qs[x.blank] : q;
        const p = pointById.get(b.point);
        const ok = q.type === "p8" && r.mock ? x.starOk : x.ok;
        const label = (q.type === "p9" ? `${esc(q.title)} · blank ${x.blank + 1}` : q.type === "p8" ? `★ ${esc(p.form)}` : esc(p.form)) + (x.retry ? ` <span class="muted small">retry</span>` : "");
        let body;
        if (q.type === "p8") body = feedback8(q, x, false);
        else {
          const ctx = q.type === "p7" ? `<div class="sentence">${rich(q.s, { cues: q.cue, fill: { "": q.c[0] } })}</div>` : "";
          body = ctx + feedback(b, x, x.order, { en: q.type === "p7" ? q.en : "", set: q.set, target: S.TARGET[q.type] });
        }
        return `<details><summary><span class="mark ${ok ? "good" : "bad"}">${ok ? "✓" : "✕"}</span><span class="form jp">${label}</span><span class="t">${x.skipped ? "skipped" : fmtSecs(x.secs)}</span></summary>${body}</details>`;
      })
      .join("");
    // The main button carries on with today's plan: the next block not done yet.
    const plan = dayPlan();
    const next = plan.find((b) => b.n > 0);
    // After a daily block, say plainly whether it is finished for the day or how much is left.
    const blk = plan.find((b) => b.id === { today: "grammar", vocab: "vocab", kanji: "kanji" }[r.mode]);
    const leftNote = !blk
      ? ""
      : blk.left
        ? `<p class="small center">${blk.name} today: ${blk.left} more ${blk.unit}, ${blk.rounds > 1 ? `${blk.rounds} more rounds` : "one more round"}.</p>`
        : `<p class="small center">That is all the ${blk.name.toLowerCase()} for today.</p>`;
    const main = next
      ? `<button class="btn primary wide go" data-act="${next.act}">Next: ${esc(next.name)}${blk && next.id === blk.id ? `, ${next.left > next.n ? `${next.n} of the ${next.left}` : `the last ${next.n}`} ${next.unit}` : ""}</button>`
      : `<button class="btn primary wide go" data-act="nav" data-to="home">Back to Today</button>`;
    const more = `${missed.length ? `<button class="btn" data-act="again">Go again on the ${missed.length} I missed</button>` : ""}${r.mode === "engine" ? `<button class="btn" data-act="engine-drill" data-t="mixed">Another ${ENGINE_DAILY} mixed</button>` : ""}${r.mode === "read" ? `<button class="btn" data-act="read-today">Another reading set</button>` : ""}${next ? `<button class="btn" data-act="nav" data-to="home">Today</button>` : ""}`;
    return `${header()}${top}
      ${leftNote}
      ${main}
      ${more ? `<div class="row" style="margin:10px 0 14px">${more}</div>` : `<div style="height:14px"></div>`}
      <h3>Every question</h3><p class="muted small">${r.mode === "kanji" ? "Tap one to see the word in its sentence, the trap you fell into and the kanji." : r.mode === "read" || r.mode === "rmock" ? "Tap one to see where the answer sits in the text and why each choice fails." : r.mode === "listen" || r.mode === "lmock" ? "Tap one for the script, the words that decide it and why each choice fails." : "Tap one to see the tell and why each choice fails."}</p>
      <div class="res">${rows}</div>`;
  }

  // ---------- sets ----------
  function setQuestions(set) {
    return S.buildSetDrill({ set, questions: D.questions, max: 999 });
  }
  function viewSets() {
    const weakIn = (s) => s.members.some((id) => status(id) === "weak");
    const list = D.sets
      .filter((s) => setFilter.f === "all" || weakIn(s))
      .map((s) => {
        const n = setQuestions(s).length;
        return `<button class="item" data-act="nav" data-to="set/${esc(s.id)}">
          <span>${s.members.map((id) => glyph(status(id))).join("")}</span>
          <span><span class="form">${esc(s.title)}</span><span class="sub jp">${s.members.map((id) => esc(pointById.get(id).form)).join(" · ")}</span></span>
          <span class="meta">${n} q</span></button>`;
      })
      .join("");
    return `${header()}${back()}
      <h2>Confusable sets</h2>
      <p class="muted small">The exam plays these against each other. Read the one-line rule for each member, then drill the set until the difference is instant.</p>
      <div class="filters"><button class="${setFilter.f === "all" ? "on" : ""}" data-act="set-filter" data-f="all">All ${D.sets.length}</button><button class="${setFilter.f === "weak" ? "on" : ""}" data-act="set-filter" data-f="weak">Has a weak point</button></div>
      <div class="list">${list || `<p class="muted">Nothing here yet.</p>`}</div>`;
  }

  function viewSet(set) {
    const n = setQuestions(set).length;
    const rows = set.members
      .map((id) => {
        const p = pointById.get(id);
        return `<tr><td>${glyph(status(id))}</td><td>${chip(id)}<div class="small muted">${esc(p.en)}</div></td><td>${esc(set.rules[id])}</td></tr>`;
      })
      .join("");
    return `${header()}${back("sets", "All sets")}
      <div class="card"><span class="kicker">Confusable set</span><h2>${esc(set.title)}</h2>
        <table><thead><tr><th></th><th>Form</th><th>The rule</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="small muted" style="margin-top:10px">Tap a form for its full card: connection, register, restrictions, example.</p>
        <button class="btn primary wide" data-act="set-drill" data-id="${esc(set.id)}" ${n ? "" : "disabled"}>Drill this set (${Math.min(n, 15)} questions)</button>
      </div>`;
  }

  // ---------- browse ----------
  function pointRows() {
    const q = browse.q.trim().toLowerCase();
    let lastL = null;
    let out = "";
    for (const p of D.points) {
      const st = status(p.id);
      if (browse.f !== "all" && st !== browse.f) continue;
      if (q && !`${p.form} ${p.en} ${p.id} ${p.conn}`.toLowerCase().includes(q)) continue;
      if (p.l !== lastL) {
        out += `<div class="lesson-h">${esc(lessonLabel(p.l))} · ${esc(D.lessons[p.l])}</div>`;
        lastL = p.l;
      }
      const ps = state.points[p.id];
      out += `<button class="item" data-act="point" data-id="${esc(p.id)}">${glyph(st)}
        <span><span class="form jp">${esc(p.form)}</span><span class="sub">${esc(p.en)}</span></span>
        <span class="meta">${ps && ps.seen ? `${ps.right}/${ps.seen}` : esc(p.id)}</span></button>`;
    }
    return out || `<p class="muted">No points match.</p>`;
  }
  function viewBrowse() {
    const f = (k, label) => `<button class="${browse.f === k ? "on" : ""}" data-act="browse-filter" data-f="${k}">${label}</button>`;
    return `${header()}${back("library")}
      <h2>All points</h2>
      <input class="search" id="search" type="search" placeholder="Search: ばかりか, regardless, 16-2…" value="${esc(browse.q)}" autocomplete="off">
      <div class="filters">${f("all", "All")}${f("weak", "Weak")}${f("new", "New")}${f("learning", "Learning")}${f("solid", "Solid")}${f("auto", "Automatic")}</div>
      <div class="list" id="plist">${pointRows()}</div>`;
  }

  // ---------- rules ----------
  function restrictionSheet() {
    const formsWith = (pred) => D.points.filter(pred).map((p) => chip(p.id)).join(" ");
    const rows = [
      ...Object.entries(D.tagNames).map(([k, name]) => [name, formsWith((p) => p.tags.includes(k))]),
      ...Object.entries(D.regNames).map(([k, name]) => [`Register: ${name}`, formsWith((p) => p.reg.includes(k))]),
    ].filter(([, forms]) => forms);
    return `<p class="muted small">Built from every point's tags. Use it to eliminate: if the sentence ends in a request, every form in the "No request" row is out.</p>
      <table><thead><tr><th>Restriction</th><th>Forms</th></tr></thead><tbody>${rows.map(([n, f]) => `<tr><td>${esc(n)}</td><td>${f}</td></tr>`).join("")}</tbody></table>`;
  }
  function viewRules(tab) {
    const tabs = [...D.sheets.map((s) => [s.id, s.title]), ["restrictions", "Restrictions"]];
    const id = tabs.some(([k]) => k === tab) ? tab : tabs[0][0];
    let body;
    if (id === "restrictions") body = restrictionSheet();
    else {
      const s = D.sheets.find((x) => x.id === id);
      body = `<p class="muted small">${esc(s.intro)}</p><table><thead><tr>${s.cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
        <tbody>${s.rows.map((r) => `<tr>${r.map((c) => `<td class="jp">${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    }
    return `${header()}${back("library")}
      <h2>Cheat sheets</h2>
      <div class="tabs">${tabs.map(([k, t]) => `<button class="${k === id ? "on" : ""}" data-act="nav" data-to="rules/${k}">${esc(t)}</button>`).join("")}</div>
      <div class="card">${body}</div>`;
  }

  // ---------- custom ----------
  function lessonOptions(sel) {
    return lessonKeys.map((l) => `<option value="${esc(l)}" ${l === sel ? "selected" : ""}>${esc(lessonLabel(l))} · ${esc(D.lessons[l])}</option>`).join("");
  }
  function viewCustom() {
    const lastKey = settings.upto === "all" ? lessonKeys[lessonKeys.length - 1] : settings.upto;
    return `${header()}${back()}
      <h2>Custom drill</h2>
      <div class="card">
        <div class="field"><label for="c-from">From</label><select id="c-from">${lessonOptions(lessonKeys[0])}</select></div>
        <div class="field"><label for="c-to">To</label><select id="c-to">${lessonOptions(lastKey)}</select></div>
        <div class="field"><label>Question types</label><div class="checks">
          <label><input type="checkbox" id="c-p7" checked> 問題7</label>
          <label><input type="checkbox" id="c-p8" checked> 問題8</label>
          <label><input type="checkbox" id="c-p9"> 問題9</label></div></div>
        <div class="field"><label for="c-weak">Only points marked weak<small>Points whose last answer was wrong, or under 60% right.</small></label><input type="checkbox" id="c-weak"></div>
        <div class="field"><label for="c-n">How many</label><select id="c-n"><option>10</option><option selected>20</option><option>40</option></select></div>
        <button class="btn primary wide" data-act="custom-start" style="margin-top:12px">Start</button>
      </div>`;
  }
  function startCustom() {
    const from = lessonKeys.indexOf(document.getElementById("c-from").value);
    const to = lessonKeys.indexOf(document.getElementById("c-to").value);
    const lessons = new Set(lessonKeys.slice(Math.min(from, to), Math.max(from, to) + 1));
    const types = new Set(["p7", "p8", "p9"].filter((t) => document.getElementById(`c-${t}`).checked));
    const weak = document.getElementById("c-weak").checked;
    const max = Number(document.getElementById("c-n").value);
    const qs = weak ? D.questions.filter((q) => pointsOfQ(q).some((id) => status(id) === "weak")) : D.questions;
    begin("custom", "Custom", S.buildCustom({ questions: qs, points: D.points, lessons, types, max }));
  }

  // ---------- kanji ----------
  function kanjiTiles() {
    const q = kbrowse.q.trim().toLowerCase();
    let out = "";
    for (const tier of D.kanjiTiers) {
      const xs = K.filter((x) => x.tier === tier.id).filter((x) => {
        const st = kstatus(x.k);
        if (kbrowse.f === "wk" ? inGap(x) : kbrowse.f !== "all" && (st !== kbrowse.f || !inGap(x))) return false;
        return !q || `${x.k} ${x.mean} ${x.words.map((w) => `${w.w} ${w.r} ${w.en}`).join(" ")}`.toLowerCase().includes(q);
      });
      if (!xs.length) continue;
      out += `<div class="lesson-h">${esc(tier.name)} · ${xs.length}</div><div class="ktiles">${xs
        .map((x) => {
          const st = inGap(x) ? kstatus(x.k) : "wk";
          return `<button class="ktile jp ${st}" data-act="kanji" data-k="${esc(x.k)}" title="${esc(x.mean)}">${esc(x.k)}</button>`;
        })
        .join("")}</div>`;
    }
    return out || `<p class="muted">No kanji match.</p>`;
  }

  function viewKanji() {
    const c = kanjiCounts();
    const gap = K.filter(inGap);
    const counts = { new: 0, learning: 0, solid: 0, auto: 0, weak: 0 };
    for (const x of gap) counts[kstatus(x.k)]++;
    const bars = (D.kanjiTiers || [])
      .map((tier) => {
        const xs = gap.filter((x) => x.tier === tier.id);
        return xs.length ? statusBar(tier.name, xs.map((x) => kstatus(x.k))) : "";
      })
      .join("");
    const f = (key, label) => `<button class="${kbrowse.f === key ? "on" : ""}" data-act="kanji-filter" data-f="${key}">${label}</button>`;
    return `${header()}${back("library")}
      <h2>Kanji gap</h2>
      <p class="muted small">${K.length} kanji that real N2 papers use but WaniKani teaches after level 27, most useful first. Ranked by how many of 17 past N2 papers each one appears in. Kanji at or below your WaniKani level (${settings.wk}, change it in <button class="linkish" data-act="nav" data-to="settings">Settings</button>) are left out.</p>
      <p class="muted small">You drill them in the Kanji block on Today. Each new kanji gets a short teaching card, then a question a few items later. After that it comes back just before you would forget it, through a different word each time.</p>
      <div class="stats">
        <div><b>${c.met}/${gap.length}</b>kanji met</div>
        <div><b>${counts.auto + counts.solid}</b>solid or better</div>
        <div><b>${counts.weak}</b>weak</div>
        <div><b>${c.fresh}</b>still new</div>
      </div>
      <div class="card"><h3>Progress by tier</h3><div class="bars">${bars}</div>${legend()}</div>
      <input class="search" id="ksearch" type="search" placeholder="Search: 驚, surprise, おどろく…" value="${esc(kbrowse.q)}" autocomplete="off">
      <div class="filters">${f("all", "All")}${f("weak", "Weak")}${f("new", "New")}${f("learning", "Learning")}${f("solid", "Solid")}${f("auto", "Automatic")}${f("wk", "Covered by WaniKani")}</div>
      <div id="klist">${kanjiTiles()}</div>
      ${Object.keys(SOUND).length ? `<p class="muted small">Sound parts come from the <a href="https://github.com/mifunetoshiro/kanjium" target="_blank" rel="noopener">Kanjium</a> database by Uros O. (<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>).</p>` : ""}`;
  }

  function openKanji(k) {
    const x = kanjiOf.get(k);
    if (!x) return;
    closeModal();
    const ks = state.kanji[k];
    const rec = ks && ks.seen ? `${ks.right}/${ks.seen} right${ks.due ? ` · next ${esc(fmtDate(ks.due))}` : ""}` : "Not met yet";
    const tier = D.kanjiTiers.find((t) => t.id === x.tier);
    const el = document.createElement("div");
    el.className = "overlay";
    el.dataset.act = "close-modal";
    el.innerHTML = `<div class="card sheet" role="dialog" aria-label="${esc(x.k)}">
      <div class="row" style="justify-content:space-between"><span class="kicker">Kanji gap · #${x.rank}${tier ? ` · ${esc(tier.name)}` : ""}</span><button class="linkish" data-act="close-modal">Close</button></div>
      ${kanjiStrip(x, { words: false })}
      <p class="small muted">${rec}</p>
      ${x.words
        .map((w) => `<div class="kex"><div><span class="jp kw">${esc(w.w)}</span> <span class="jp muted">${esc(w.r)}</span> · ${esc(w.en)}</div>
          <div class="ex jp">${kSentence(w, false)}</div><div class="muted small">${esc(w.se)}</div>${wordKanji(w, x)}</div>`)
        .join("")}
      ${!sess ? `<button class="btn primary wide" data-act="kanji-drill" data-k="${esc(x.k)}">Drill this kanji</button>` : ""}
    </div>`;
    document.body.appendChild(el);
  }

  // ---------- vocab ----------
  function viewVocab() {
    const ofType = (t) => V.filter((q) => q.type === t);
    const bars = S.VTYPES.filter((t) => ofType(t).length)
      .map((t) => statusBar(VNAME[t][1], ofType(t).map(vstatus)))
      .join("");
    // Word lists: 語形成 shows the word made, 言い換え the plain paraphrase, 用法 the meaning.
    const gloss = (q) => (q.type === "v5" ? `= ${q.c[0]}` : q.m);
    const lists = S.VTYPES.filter((t) => ofType(t).length)
      .map((t) => `<details class="vgroup"><summary>${VNAME[t][1]} · ${ofType(t).length}</summary><div class="vlist">${ofType(t)
        .map((q) => `<div class="vrow">${glyph(vstatus(q))}<span><span class="jp"><b>${esc(q.w)}</b></span> <span class="jp muted">${esc(q.r)}</span></span><span class="${q.type === "v5" ? "jp" : ""}">${esc(gloss(q))}</span></div>`)
        .join("")}</div></details>`)
      .join("");
    return `${header()}${back("library")}
      <h2>${V.length || !R.length ? "Vocab and 情報検索" : "情報検索"}</h2>
      <p class="muted small">The vocabulary questions grammar drills miss: 問題3 語形成 (prefixes and suffixes), 問題4 文脈規定 (context), 問題5 言い換え類義 (closest meaning) and 問題6 用法 (usage), plus 問題14 情報検索, the notice you scan for conditions at the end of the reading section. All sentences and notices are original.</p>
      ${V.length || R.length ? `<p class="muted small">You drill vocab in the Vocab block on Today. Timed sections, one type at a time and 情報検索 notices are in Practice.</p>` : `<p class="muted">Nothing here yet. The questions are still being written.</p>`}
      ${V.length ? `<div class="card"><h3>Progress by type</h3><div class="bars">${bars}</div>${legend()}
        ${lists}</div>` : ""}
      ${R.length ? `<div class="card"><h3>How to do 情報検索</h3><ul class="small" style="margin:0;padding-left:18px">
        <li>Read the question first. Write down the person's conditions: when, who, how much, what they already have.</li>
        <li>Find the row or section that matches the first condition, then check the others against it.</li>
        <li>Read every ※ note. The answer usually turns on one.</li>
        <li>About 7 minutes for a notice and its two questions.</li></ul></div>` : ""}`;
  }

  // ---------- settings ----------
  const PAUSES = [[0, "None"], [1000, "1 second"], [1500, "1.5 seconds"], [3000, "3 seconds"]];
  function viewSettings() {
    const upto = [`<option value="all" ${settings.upto === "all" ? "selected" : ""}>Everything (the whole book)</option>`, lessonOptions(settings.upto)].join("");
    const exam = S.nextExam();
    return `${header()}${back()}
      <h2>Settings</h2>
      <div class="card">
        <div class="field"><label for="s-upto">I have studied up to<small>Only points up to here appear in Today, mocks and passages.</small></label><select id="s-upto" data-set="upto">${upto}</select></div>
        <div class="field"><label for="s-size">Questions per review</label><input id="s-size" type="number" min="5" max="60" value="${settings.size}" data-set="size"></div>
        <div class="field"><label for="s-new">New points per day<small>About 12 a day meets every point in roughly two weeks.</small></label><input id="s-new" type="number" min="0" max="40" value="${settings.newPerDay}" data-set="newPerDay"></div>
        <div class="field"><label for="s-cap">Most grammar reviews per day<small>Due points past this wait for tomorrow and come first then. 0 means no cap.</small></label><input id="s-cap" type="number" min="0" max="300" value="${settings.maxReviews}" data-set="maxReviews"></div>
        <div class="field"><label for="s-timer">Show the timer</label><input id="s-timer" type="checkbox" ${settings.timer ? "checked" : ""} data-set="timer"></div>
        <div class="field"><label for="s-eink">E-ink mode<small>Black on white, no animation, no ticking clock. For Boox and similar screens.</small></label><input id="s-eink" type="checkbox" ${settings.eink ? "checked" : ""} data-set="eink"></div>
        <div class="field"><label for="s-sound">Sound on answer</label><input id="s-sound" type="checkbox" ${settings.sound ? "checked" : ""} data-set="sound"></div>
        <div class="field"><label for="s-pause">Pause after a miss<small>Next waits this long after a wrong answer, so a quick Enter cannot skip the reason.</small></label><select id="s-pause" data-set="missPause" data-num>${PAUSES.map(([ms, label]) => `<option value="${ms}" ${Number(settings.missPause) === ms ? "selected" : ""}>${label}</option>`).join("")}</select></div>
        <div class="field"><label for="s-exam">Exam date<small>Empty or past means the next JLPT${exam ? ` (${esc(fmtDate(exam))})` : ""}.</small></label><input id="s-exam" type="date" value="${esc(settings.examDate && settings.examDate >= today() ? settings.examDate : "")}" data-set="examDate"></div>
      </div>
      ${K.length ? `<div class="card"><h3>Kanji gap</h3>
        <div class="field"><label for="s-wk">My WaniKani level<small>Kanji WaniKani teaches at or below this level are not introduced. The list starts at level 28, so 27 or lower means all of it.</small></label><input id="s-wk" type="number" min="0" max="60" value="${settings.wk}" data-set="wk"></div>
        <div class="field"><label for="s-knew">New kanji per day<small>10 a day meets the first 250 in under four weeks.</small></label><input id="s-knew" type="number" min="0" max="30" value="${settings.kNew}" data-set="kNew"></div>
        <div class="field"><label for="s-ksize">Kanji per review</label><input id="s-ksize" type="number" min="5" max="80" value="${settings.kSize}" data-set="kSize"></div>
        ${radCard()}
      </div>` : ""}
      ${V.length ? `<div class="card"><h3>Vocab</h3>
        <div class="field"><label for="s-vnew">New vocab items per day<small>10 a day meets every item in about ${Math.max(1, Math.ceil(V.length / 10))} days.</small></label><input id="s-vnew" type="number" min="0" max="30" value="${settings.vNew}" data-set="vNew"></div>
        <div class="field"><label for="s-vsize">Vocab items per review</label><input id="s-vsize" type="number" min="5" max="60" value="${settings.vSize}" data-set="vSize"></div>
      </div>` : ""}
      ${RALL.length || LALL.length ? `<div class="card"><h3>Reading and listening</h3>
        <div class="field"><label for="s-rl">Part of Today from<small>Before this day they show in Today as optional blocks.</small></label><input id="s-rl" type="date" value="${esc(settings.rlFrom)}" data-set="rlFrom"></div>
        ${LALL.length ? `<div class="field"><label for="s-ld">Listening items per day<small>${Object.keys(AUD).length} of ${LALL.length} items have their recording so far. Only those are played.</small></label><input id="s-ld" type="number" min="2" max="30" value="${settings.lDaily}" data-set="lDaily"></div>` : ""}
      </div>` : ""}
      ${syncCard()}
      <div class="card"><h3>Your progress</h3>
        <p class="muted small">Export a backup file to keep, or to move progress to a device without sync.</p>
        <div class="row">
          <button class="btn" data-act="export">Export progress</button>
          <button class="btn" data-act="import">Import progress</button>
          <input type="file" id="import-file" accept="application/json,.json" class="hidden">
        </div>
        <div class="row" style="margin-top:10px">
          <button class="btn" data-act="export-notes">Download my misses as notes (.md)</button>
          <button class="btn" data-act="reset">Reset progress</button>
        </div>
      </div>`;
  }

  function setSetting(key, el) {
    if (el.type === "checkbox") settings[key] = el.checked;
    else if (el.type === "number") {
      const n = Number(el.value);
      if (!Number.isFinite(n)) return;
      settings[key] = Math.max(Number(el.min), Math.min(Number(el.max), Math.round(n)));
    } else if ("num" in el.dataset) settings[key] = Number(el.value);
    else settings[key] = el.value;
    saveSettings();
    document.body.classList.toggle("eink", !!settings.eink);
  }

  function exportProgress() {
    const data = { app: "n2-grammar-drill", exported: new Date().toISOString(), state, settings };
    download(`n2-grammar-progress-${today()}.json`, JSON.stringify(data, null, 1), "application/json");
  }
  function importProgress(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || data.app !== "n2-grammar-drill" || !data.state || !data.state.points) throw new Error("not a progress file");
        if (!confirm("Replace the progress in this browser with the imported file?")) return;
        replaceState(data.state);
        if (data.settings) settings = migrate(Object.assign({}, DEFAULTS, data.settings));
        saveState();
        saveSettings();
        toast("Progress imported.");
        render();
        syncNow("import");
      } catch (e) {
        toast("That file is not a progress export from this drill.");
      }
    };
    reader.readAsText(file);
  }

  // Missed questions as markdown, grouped by point, for pasting into study notes.
  function exportNotes() {
    const groups = new Map();
    for (const [qid, rec] of Object.entries(state.qs)) {
      if (!rec.wrong) continue;
      const [id, blank] = qid.split("#");
      const q = qById.get(id);
      if (!q) continue;
      const b = q.type === "p9" ? q.qs[Number(blank) - 1] : q;
      if (!b) continue;
      let line;
      if (q.type === "p7") line = q.s.replace("（　　）", `（${q.c[0]}）`);
      else if (q.type === "p8") line = `${q.pre}${q.pieces.map((p, i) => (i === q.star ? `【${p}】` : p)).join("")}${q.post}`;
      else line = `${q.title}, blank ${blank}: ${b.c[0]}`;
      if (!groups.has(b.point)) groups.set(b.point, []);
      groups.get(b.point).push({ line, tell: b.tell, rec, en: q.en });
    }
    // Kanji misses: one line per word, grouped by kanji.
    const kmiss = new Map();
    for (const [qid, rec] of Object.entries(state.qs)) {
      const m = /^k[rwm]:(.):(\d+)$/u.exec(qid);
      if (!rec.wrong || !m || !kanjiOf.has(m[1])) continue;
      const w = kanjiOf.get(m[1]).words[Number(m[2])];
      if (!w) continue;
      if (!kmiss.has(m[1])) kmiss.set(m[1], new Map());
      kmiss.get(m[1]).set(w.w, `- ${w.w}（${w.r}）${w.en}: ${w.s}`);
    }
    // Vocab misses: the word, its meaning and the sentence with the answer in.
    const vmiss = V.filter((q) => state.qs[q.id] && state.qs[q.id].wrong);
    const vLine = (q) => (q.type === "v3" || q.type === "v4" ? q.s.replace("（　　）", q.c[0]) : q.type === "v5" ? `${q.s} (${q.t} = ${q.c[0]})` : q.c[0]);
    // Reading and listening misses: the question, the answer and the tell.
    const wrong = (qid) => state.qs[qid] && state.qs[qid].wrong;
    const rmiss = RALL.flatMap((p) => p.qs.map((b, k) => ({ p, b, k })).filter((x) => wrong(`${x.p.id}#${x.k + 1}`)));
    const lmiss = LALL.flatMap((it) =>
      it.type === "l5" ? it.qs.map((b, k) => ({ it, b, qid: `${it.id}#${k + 1}` })).filter((x) => wrong(x.qid)) : wrong(it.id) ? [{ it, b: it }] : []
    );
    if (!groups.size && !kmiss.size && !vmiss.length && !rmiss.length && !lmiss.length) return toast("No misses yet.");
    const order = D.points.map((p) => p.id).filter((id) => groups.has(id));
    let md = `# N2 grammar misses\n\nExported ${today()} from N2 文法ドリル.\n`;
    for (const id of order) {
      const p = pointById.get(id);
      md += `\n## ${p.form} (${p.en})\n\n${p.tell}\n\n`;
      for (const g of groups.get(id)) md += `- ${g.line}\n  - ${g.tell} (right ${g.rec.right} of ${g.rec.seen})\n`;
    }
    if (kmiss.size) {
      md += `\n# Kanji misses\n`;
      for (const x of K.filter((y) => kmiss.has(y.k))) md += `\n## ${x.k} (${x.mean})\n\n${[...kmiss.get(x.k).values()].join("\n")}\n`;
    }
    if (vmiss.length) {
      md += `\n# Vocab misses\n`;
      for (const t of S.VTYPES) {
        const xs = vmiss.filter((q) => q.type === t);
        if (xs.length) md += `\n## ${VNAME[t][1]}\n\n${xs.map((q) => `- ${q.w}（${q.r}）${q.m}: ${vLine(q)}\n  - ${q.tell}`).join("\n")}\n`;
      }
    }
    if (rmiss.length) {
      md += `\n# Reading misses\n\n`;
      md += rmiss.map(({ p, b, k }) => `- ${p.id} Q${k + 1} (${skillName(b.skill || "")}): ${b.q} → ${b.c[0]}\n  - ${b.tell}`).join("\n") + "\n";
    }
    if (lmiss.length) {
      md += `\n# Listening misses\n\n`;
      md += lmiss.map(({ it, b }) => `- ${it.id}: ${it.type === "l4" ? it.lines[0].t : b.q} → ${b.c[0]}\n  - ${b.tell}`).join("\n") + "\n";
    }
    download(`n2-grammar-misses-${today()}.md`, md, "text/markdown");
  }

  // ---------- sync ----------
  // Progress travels between devices through one secret gist on the learner's own GitHub account.
  // js/sync.js talks to GitHub and merges; this part decides when, applies the result and shows how it went.
  const TOKEN_URL = "https://github.com/settings/tokens/new?scopes=gist&description=N2%20drill%20sync";
  // Off github.io (the Vercel copy), sync goes through the site's own relay, so it still works on
  // networks that block GitHub. Served locally over http there is no relay: go to GitHub directly.
  const SYNC_PROXY = location.protocol === "https:" && !location.hostname.endsWith(".github.io") ? "api/gh" : undefined;
  const LOCAL_ONLY = ["eink"]; // about this screen, so each device keeps its own
  let syncing = false;
  let syncAgain = false; // asked for while a sync was running: run once more after it
  let syncErr = ""; // the last sync's problem, in plain words
  let syncRefused = false;
  let syncTimer = null;

  function ago(ms) {
    const m = Math.floor((Date.now() - ms) / 60000);
    if (m < 1) return "just now";
    if (m < 60) return `${m} min ago`;
    if (m < 60 * 24) return `${Math.floor(m / 60)} h ago`;
    return `on ${new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
  }
  const settingsLink = (label) => `<button class="linkish" data-act="nav" data-to="settings">${label}</button>`;
  function syncLine() {
    if (!G || !sync.token) return `Progress is saved on this device only.${G ? ` ${settingsLink("Turn on sync")}` : ""}`;
    if (syncing) return "Syncing…";
    if (syncErr) return `${esc(syncErr)} ${settingsLink("Settings")}`;
    return sync.last ? `Synced ${ago(sync.last)}` : "Sync is on.";
  }
  // One short muted line for Today and Progress.
  function syncNote() {
    return `<p class="muted small center sync-note">${syncLine()}</p>`;
  }
  function syncStatus() {
    if (syncing) return "Syncing…";
    if (syncErr) return esc(syncErr);
    return sync.last ? `Last synced ${ago(sync.last)}.` : "Not synced yet.";
  }
  // Redraw only the sync lines, so nothing typed or scrolled is lost.
  function refreshSyncUI() {
    document.querySelectorAll(".sync-note").forEach((el) => (el.innerHTML = syncLine()));
    document.querySelectorAll(".sync-status").forEach((el) => (el.innerHTML = syncStatus()));
  }

  function syncCard() {
    const steps = `<ol class="steps small">
        <li>Open <a href="${TOKEN_URL}" target="_blank" rel="noopener">this GitHub page</a> to make a classic token. Tick only the <b>gist</b> box and pick an expiry date.</li>
        <li>Press <b>Generate token</b> and copy the token. GitHub shows it only once.</li>
        <li>Paste it here and press Connect. Do the same on each device.</li>
      </ol>
      <p class="warnline small">Only tick the gist box. Pages on github.io share one web address, so a token here should have as little power as possible.</p>`;
    const form = `<div class="token-row">
        <input type="password" id="sync-token" placeholder="Paste your token" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="GitHub token">
        <button class="btn primary" data-act="sync-connect">Connect</button>
      </div>
      <p class="small muted" id="sync-msg" aria-live="polite"></p>`;
    let body;
    if (!G) body = `<p class="small muted">Sync did not load. Check your connection, then reload the page.</p>`;
    else if (!sync.token) body = steps + form;
    else
      body = `<p style="margin-bottom:2px">Connected as <b>${esc(sync.login)}</b>.</p>
        <p class="small muted sync-status" aria-live="polite">${syncStatus()}</p>
        ${syncRefused ? `<p class="small">Paste a new token to fix it.</p>${form}` : ""}
        <div class="row"><button class="btn" data-act="sync-now">Sync now</button><button class="btn" data-act="sync-off">Turn off on this device</button></div>
        <details class="small" style="margin-top:12px"><summary>Set up another device</summary>${steps}</details>`;
    return `<div class="card" id="sync-card"><h3>Sync between devices</h3>
      <p class="muted small">Keeps your progress the same on your phone and laptop. It is stored in a private (secret) gist on your own GitHub account.</p>
      ${body}</div>`;
  }

  async function connectSync() {
    const input = document.getElementById("sync-token");
    const msg = (t) => {
      const el = document.getElementById("sync-msg");
      if (el) el.textContent = t;
    };
    const token = input ? input.value.trim() : "";
    if (!G) return;
    if (!token) return msg("Paste the token first.");
    msg("Checking the token…");
    try {
      const login = await G.gistClient({ token, proxy: SYNC_PROXY }).checkToken();
      Object.assign(sync, { token, login, gist: "", last: 0, seenAt: "" });
      saveSync();
      syncErr = "";
      syncRefused = false;
      if (screenOf()[0] === "settings") render(true);
      syncNow("connect");
    } catch (e) {
      msg(e.status === 401 || e.status === 403 ? "GitHub refused that token. Check you copied all of it." : e.status === 0 ? "Could not reach GitHub. Check your connection and try again." : `Could not connect. ${e.message}.`);
    }
  }

  function syncOff() {
    if (!confirm("Turn off sync on this device? Progress here stays. The gist and your other devices are not changed.")) return;
    Object.assign(sync, { token: "", gist: "", login: "", last: 0, seenAt: "" });
    saveSync();
    Object.assign(shiori, { days: {}, at: 0 });
    save(KEYS.shiori, shiori);
    clearTimeout(syncTimer);
    syncErr = "";
    syncRefused = false;
    render(true);
  }

  // What goes into the gist. The sync record (with the token) never does.
  function syncPayload() {
    const s = Object.assign({}, settings);
    for (const k of LOCAL_ONLY) delete s[k];
    return { app: "n2-grammar-drill", v: 1, saved: Date.now(), reset: sync.reset || 0, state, settings: s };
  }
  function applyPayload(p) {
    if (p.state) {
      replaceState(p.state);
      saveState();
    }
    if (p.settings) {
      const keep = Object.fromEntries(LOCAL_ONLY.map((k) => [k, settings[k]]));
      settings = Object.assign({}, DEFAULTS, p.settings, keep);
      save(KEYS.settings, settings); // not saveSettings(): that would stamp these as changed here
      document.body.classList.toggle("eink", !!settings.eink);
    }
  }

  // New progress arrived: redraw a tab or Settings where it is. Never a quiz, an open card or a field being typed in.
  function refreshAfterSync() {
    if (calmScreen()) render(true);
  }
  // A tab or Settings with nothing open or being typed: safe to redraw or reload. Never a quiz or its results.
  function calmScreen() {
    const screen = screenOf()[0] || "home";
    if (sess || !["home", "practice", "progress", "library", "settings"].includes(screen)) return false;
    if (document.querySelector(".overlay")) return false;
    const el = document.activeElement;
    return !(el && el.matches && el.matches("input, select, textarea"));
  }

  // Read the gist, merge it with this device, apply the result here and write it back only if the
  // gist is behind. Quiet and safe to call often: without a token it does nothing.
  // The newest build's version from the site, or "" when it cannot be read (offline, or served
  // from a folder). Never cached: sw.js leaves version.json alone and the address is new each time.
  async function liveVersion() {
    if (location.protocol !== "https:" && location.hostname !== "localhost") return "";
    try {
      const res = await fetch(`version.json?_=${Date.now()}`, { cache: "no-store" });
      return res.ok ? String((await res.json()).v || "") : "";
    } catch (e) {
      return "";
    }
  }
  // True when this page is an older build than the site. Reloads it once if no quiz is running;
  // if the reload still brings the old build (a cache), it says how to fix that instead.
  async function outdated() {
    const live = await liveVersion();
    if (!live || live === APP_VERSION) return false;
    let tried = "";
    try {
      tried = sessionStorage.getItem("n2drill.reloadedFor") || "";
    } catch (e) {}
    if (calmScreen() && tried !== live) {
      try {
        sessionStorage.setItem("n2drill.reloadedFor", live);
      } catch (e) {}
      location.reload();
    }
    return true;
  }

  async function syncNow(why) {
    if (!G || !sync.token) return;
    if (syncing) {
      syncAgain = true;
      return;
    }
    syncing = true;
    if (await outdated()) {
      syncing = false;
      syncErr = "Not synced: a newer version is out. Go back to a tab and it loads, or close the drill and open it again.";
      refreshSyncUI();
      return;
    }
    clearTimeout(syncTimer);
    refreshSyncUI();
    const token = sync.token;
    const stale = () => sync.token !== token; // turned off or reconnected meanwhile
    const wasRefused = syncRefused;
    const gh = G.gistClient({ token, proxy: SYNC_PROXY });
    const seen = (at) => {
      if (at && at > (sync.seenAt || "")) sync.seenAt = at;
    };
    let changed = false;
    try {
      let id = sync.gist || (await gh.findGist());
      let remote = null;
      let base = ""; // the gist version `remote` came from
      if (id) {
        let got;
        try {
          got = await gh.read(id);
        } catch (e) {
          if (e.status !== 404) throw e;
          // The stored gist is gone: forget it and look once more.
          Object.assign(sync, { gist: "", seenAt: "" });
          saveSync();
          id = await gh.findGist();
          if (id) got = await gh.read(id);
        }
        if (got) ({ data: remote, version: base } = got);
        // Shiori's reading log rides along on the same read. Its problems never stop the sync.
        try {
          if (got && got.shiori !== undefined && takeShiori(got.shiori)) changed = true;
        } catch (e) {}
        // A gist that is there but holds no usable progress is never written over: that would replace
        // every other device's work with this one's. Stop and say so instead.
        if (id && !G.usable(remote)) throw Object.assign(new Error("GitHub sent back no progress, so nothing was written. Try Sync now in a minute"), { status: -1 });
        // Nor is a copy older than one this device has already seen (a cache answering for GitHub).
        if (got && got.updated && sync.gist === id && sync.seenAt && got.updated < sync.seenAt)
          throw Object.assign(new Error("GitHub sent back an old copy, so nothing was written. Try Sync now in a minute"), { status: -1 });
        if (got && got.updated) seen(got.updated);
      }
      if (stale()) return;
      if (!id) {
        // No gist yet: this device's progress starts it.
        const made = await gh.createGist(syncPayload()).catch((e) => {
          // A token without the gist box ticked gets this far, then GitHub will not make the gist.
          if (e.status === 404 || e.status === 422) e.message = "GitHub would not make the gist. Check the token has the gist box ticked";
          throw e;
        });
        if (stale()) return;
        sync.gist = made;
      } else {
        const key = (p) => (p ? `${G.stableStringify([p.state || null, p.settings || null])}|${p.reset || 0}` : "");
        // Merge and apply in one step, with no wait in between, so no answer given meanwhile is lost.
        // `extra` are older gist versions to fold in as well (see below).
        const mergeIn = (extra) => {
          const local = syncPayload();
          // The first sync after connecting always merges, so neither side's old reset can wipe the other's progress.
          if (!sync.last && remote) local.reset = remote.reset || 0;
          let merged = G.mergePayload(local, remote, S.mergeStates);
          for (const p of extra) if (G.usable(p)) merged = G.mergePayload(merged, p, S.mergeStates);
          if (merged.settings) merged = { ...merged, settings: migrate(merged.settings) };
          if (key(merged) !== key(local)) {
            applyPayload(merged);
            changed = true;
          }
          sync.gist = id;
          sync.reset = merged.reset || 0;
          saveSync();
          return merged;
        };
        let merged = mergeIn([]);
        if (key(merged) !== key(remote)) {
          let { versions, updated } = await gh.write(id, merged);
          seen(updated);
          // GitHub keeps every version of the gist. If anything landed between the version read above
          // and this write (another device syncing, or GitHub sending an old copy), its progress is not
          // in what was just written: read those versions, fold them in and write again.
          for (let round = 0; round < 3; round++) {
            const missed = G.missedVersions(versions, base);
            if (!missed.length) break;
            const extra = [];
            for (const v of missed) extra.push(await gh.readVersion(id, v));
            if (stale()) return;
            base = versions[0];
            remote = merged;
            const before = key(merged);
            merged = mergeIn(extra);
            if (key(merged) === before) break;
            ({ versions, updated } = await gh.write(id, merged));
            seen(updated);
          }
        }
        if (stale()) return;
      }
      sync.last = Date.now();
      syncErr = "";
      syncRefused = false;
      saveSync();
    } catch (e) {
      if (!stale()) {
        const status = e && e.status;
        if (status === 404) {
          sync.gist = "";
          saveSync();
        }
        syncRefused = status === 401 || status === 403;
        syncErr = syncRefused ? "GitHub refused the sync token." : status === 0 ? "Not synced. You seem to be offline." : `Not synced. ${(e && e.message) || "Something went wrong"}.`;
      }
    } finally {
      syncing = false;
      refreshSyncUI();
      if (changed || syncRefused !== wasRefused) refreshAfterSync();
      if (syncAgain) {
        syncAgain = false;
        syncNow("again");
      }
    }
  }

  // 30 seconds after the last answer, restarted by each answer.
  function syncSoon() {
    if (!G || !sync.token) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => syncNow("answers"), 30000);
  }

  // ---------- point card ----------
  function closeModal() {
    document.querySelectorAll(".overlay").forEach((el) => el.remove());
  }
  function openPoint(id) {
    const p = pointById.get(id);
    if (!p) return;
    closeModal();
    const ps = state.points[id];
    const st = status(id);
    const n = D.questions.filter((q) => q.type !== "p9" && q.point === id).length;
    const sets = (setsOf.get(id) || [])
      .map((s) => `<div style="margin-bottom:10px"><b>${esc(s.title)}</b>: ${esc(s.rules[id])}<div style="margin-top:4px">${s.members.filter((m) => m !== id).map(chip).join(" ")}</div></div>`)
      .join("");
    const record = ps && ps.seen
      ? ` · ${ps.right}/${ps.seen} right${ps.times.length ? ` · usually ${fmtSecs(S.median(ps.times))}` : ""}${ps.due ? ` · next ${esc(fmtDate(ps.due))}` : ""}`
      : "";
    const el = document.createElement("div");
    el.className = "overlay";
    el.dataset.act = "close-modal";
    el.innerHTML = `<div class="card sheet" role="dialog" aria-label="${esc(p.form)}">
      <div class="row" style="justify-content:space-between"><span class="kicker">${esc(lessonLabel(p.l))} · ${esc(p.id)}</span><button class="linkish" data-act="close-modal">Close</button></div>
      <p class="form">${esc(p.form)}</p>
      <p>${esc(p.en)}</p>
      <div class="tell">${esc(p.tell)}</div>
      <dl>
        <dt>Connects</dt><dd class="jp">${esc(p.conn)}</dd>
        ${p.reg.length ? `<dt>Register</dt><dd>${p.reg.map((r) => esc(D.regNames[r])).join(", ")}</dd>` : ""}
        ${p.tags.length ? `<dt>Watch for</dt><dd>${p.tags.map((t) => esc(D.tagNames[t])).join("<br>")}</dd>` : ""}
        <dt>Example</dt><dd><div class="ex">${esc(p.ex[0])}</div><div class="muted small">${esc(p.ex[1])}</div></dd>
        <dt>You</dt><dd>${glyph(st)} ${STATUS[st][1]}${record}</dd>
      </dl>
      ${sets ? `<h3>Look-alikes</h3>${sets}` : ""}
      ${n && !sess ? `<button class="btn primary wide" data-act="point-drill" data-id="${esc(id)}">Drill this point</button>` : ""}
      ${VID[id] && !sess ? `<button class="btn wide" data-act="nav" data-to="video/${esc(id)}" style="margin-top:8px">▶ Watch the lesson video · ${Math.round(VID[id].secs / 60)} min</button>` : ""}
    </div>`;
    document.body.appendChild(el);
  }

  // ---------- events ----------
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el) return;
    if (el.classList.contains("overlay") && e.target !== el) return;
    const a = el.dataset;
    switch (a.act) {
      case "nav":
        closeModal();
        return nav(a.to);
      case "today":
      case "more-new":
      case "weakest":
        return startToday(a.act);
      case "engine-drill":
        closeModal();
        return startEngine(a.t || "mixed");
      case "mock":
        return begin("mock", "Mock", S.buildMock({ state, questions: pool() }));
      case "passage":
        return startPassage(a.id);
      case "pair":
        return begin("pair", "Mix-up", S.buildPairDrill({ a: a.a, b: a.b, questions: D.questions }));
      case "set-drill":
        return begin("set", setById.get(a.id).title, S.buildSetDrill({ set: setById.get(a.id), questions: D.questions }));
      case "point-drill":
        closeModal();
        return begin("point", pointById.get(a.id).form, S.buildPointDrill({ pointId: a.id, questions: D.questions }));
      case "custom-start":
        return startCustom();
      case "answer":
        return choose(Number(a.i));
      case "piece":
        return pick(Number(a.i));
      case "slot":
        return unslot(Number(a.k));
      case "undo":
        return sess && sess.built && unslot(sess.built.length - 1);
      case "check":
        return check();
      case "next":
        return sess && sess.answered && advance();
      case "hint":
        return hint();
      case "quit":
        return quit();
      case "again": {
        const misses = last.res.filter((x) => !x.ok && !isMulti(x.item || itemById(x.qid)));
        const byId = new Map(misses.map((x) => [x.qid, x.item || itemById(x.qid)]));
        return begin("review", "Missed ones", S.shuffle([...byId.values()]));
      }
      case "vocab-today":
      case "vocab-more":
      case "vocab-weak":
      case "vocab-type":
      case "vocab-mock":
        return startVocab(a.act, a.t);
      case "notice":
        return startNotice();
      case "read-today":
      case "read-tour":
      case "read-mock":
      case "read-half":
      case "read-type":
      case "read-skill":
        closeModal();
        return startRead(a.act, a.t || a.id);
      case "listen-today":
      case "listen-mock":
      case "listen-half":
      case "listen-type":
        return startListen(a.act, a.t);
      case "play":
        return sess && isL(cur()) && sess.ls === "ready" && !sess.answered && playCurrent();
      case "replay":
        return replay(a.id);
      case "stop-audio":
        return stopAudio();
      case "tip":
        return openTip(a.id);
      case "read-go":
        return startReading();
      case "sprint":
        return startSprint();
      case "sprint-done":
        return endSprint();
      case "sent-all": {
        const all = [...app.querySelectorAll("details.sent")];
        const open = all.some((d) => !d.open);
        all.forEach((d) => (d.open = open));
        el.textContent = open ? "Hide the English" : "Show all the English";
        return;
      }
      case "video-restart":
        return restartVideo();
      case "hours-add":
        return addHours();
      case "hours-del":
        return delEntry("hours", a.id);
      case "mock-add":
        return addMock();
      case "mock-del":
        return delEntry("mocks", a.id);
      case "kanji-today":
      case "kanji-more":
      case "kanji-weak":
        return startKanji(a.act);
      case "kanji-drill":
        closeModal();
        return begin("kanji", a.k, S.buildKanjiDrill({ kanji: K, x: kanjiOf.get(a.k) }));
      case "kanji":
        return openKanji(a.k);
      case "know":
        return knowIt();
      case "kanji-filter":
        kbrowse.f = a.f;
        return render();
      case "point":
        return openPoint(a.id);
      case "close-modal":
        return closeModal();
      case "browse-filter":
        browse.f = a.f;
        return render();
      case "set-filter":
        setFilter.f = a.f;
        return render();
      case "export":
        return exportProgress();
      case "import":
        return document.getElementById("import-file").click();
      case "export-notes":
        return exportNotes();
      case "reset":
        if (confirm(sync.token
          ? "Delete all progress? This clears it here and on every device you sync with. Export first if you might want it back."
          : "Delete all progress on this device? Export first if you might want it back.")) {
          replaceState(S.emptyState());
          saveState();
          // Stamped only while sync is on, so synced devices take the empty copy instead of merging the old
          // progress back in. A reset with sync off stays on this device.
          if (sync.token) {
            sync.reset = Date.now();
            saveSync();
          }
          toast("Progress reset.");
          render();
          syncNow("reset");
        }
        return;
      case "sync-connect":
        return connectSync();
      case "sync-now":
        return syncNow("button");
      case "sync-off":
        return syncOff();
      case "wk-save":
        return saveWkToken();
      case "wk-clear":
        return clearWkToken();
      case "wk-reload":
        return loadRadicals(true);
      case "pack-day": {
        packState.days[a.id] = !packState.days[a.id];
        savePack();
        return render(true);
      }
      case "pack-done": {
        packState.done[a.id] = !packState.done[a.id];
        savePack();
        return render(true);
      }
      case "pack-check": {
        const q = PACK && PACK.modules.flatMap((m) => m.quiz).find((x) => x.id === a.qid);
        if (!q || packState.checks[q.id]) return;
        const picked = Number(a.i);
        packState.checks[q.id] = { picked, ok: picked === q.ans };
        savePack();
        return render(true);
      }
      case "pack-check-reset": {
        const mod = packModById.get(a.id);
        if (mod) {
          for (const q of mod.quiz) delete packState.checks[q.id];
          savePack();
          return render(true);
        }
        return;
      }
      case "pack-autopsy-cat": {
        packUI.cat = a.cat;
        return nav(a.cat === "all" ? "pack/autopsy" : `pack/autopsy/${a.cat}`);
      }
      case "pack-autopsy-mode": {
        packUI.selfTest = !packUI.selfTest;
        return render();
      }
      case "pack-autopsy-try": {
        const qn = Number(a.q);
        if (packState.tries[qn] !== undefined) return;
        packState.tries[qn] = Number(a.i);
        savePack();
        return render(true);
      }
      case "pack-autopsy-reset": {
        packState.tries = {};
        savePack();
        return render(true);
      }
    }
  });

  document.addEventListener("change", (e) => {
    const el = e.target;
    if (el.id === "import-file" && el.files && el.files[0]) return importProgress(el.files[0]);
    if (el.dataset && el.dataset.set) setSetting(el.dataset.set, el);
  });

  document.addEventListener("input", (e) => {
    if (e.target.id === "ksearch") {
      kbrowse.q = e.target.value;
      const list = document.getElementById("klist");
      if (list) list.innerHTML = kanjiTiles();
      return;
    }
    if (e.target.id !== "search") return;
    browse.q = e.target.value;
    const list = document.getElementById("plist");
    if (list) list.innerHTML = pointRows();
  });

  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Enter" && e.target.id === "sync-token") return connectSync();
    if (e.target.matches && e.target.matches("input, select, textarea")) return;
    if (document.querySelector(".overlay")) {
      if (e.key === "Escape") closeModal();
      return;
    }
    const screen = screenOf()[0];
    if (screen === "quiz" && sess) {
      const q = cur();
      if (/^[1-4]$/.test(e.key)) {
        e.preventDefault();
        return q.type === "p8" ? pick(Number(e.key) - 1) : choose(Number(e.key) - 1);
      }
      if ((e.key === " " || e.key === "p" || e.key === "P") && isL(q) && !sess.answered && sess.ls === "ready") {
        e.preventDefault();
        return playCurrent();
      }
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (e.repeat) return; // a held-down key does not race past the feedback it just opened
        if (isR(q) && (sess.rstep === "pre" || sess.rstep === "sprint")) return advance();
        if (sess.answered) return advance();
        if (q.type === "p8") return check();
        return;
      }
      if (e.key === "Backspace" && q.type === "p8") {
        e.preventDefault();
        return unslot(sess.built.length - 1);
      }
      if (e.key === "h" || e.key === "H") return hint();
      if (e.key === "k" || e.key === "K") return knowIt();
      if (e.key === "Escape") return quit();
    } else if (e.key === "Escape" && screen && screen !== "home") {
      nav(TAB_NAME[screen] ? "home" : fromTab);
    }
  });

  window.addEventListener("hashchange", () => render());
  render();

  // Sync quietly: once the first screen is up, when the page is hidden or shown again, and when back online.
  setTimeout(() => syncNow("load"), 0);
  setTimeout(() => loadRadicals(), 0);
  document.addEventListener("visibilitychange", () => syncNow(document.visibilityState));
  window.addEventListener("online", () => syncNow("online"));
  setInterval(refreshSyncUI, 30000); // keeps "Synced 2 min ago" true
  // Ask the browser not to clear stored progress when space runs low.
  try {
    Promise.resolve(navigator.storage?.persist?.()).catch(() => {});
  } catch (e) {
    // Not supported here; progress is still saved.
  }
  // Offline support (sw.js). Browsers allow it on https and localhost only, so file:// skips it.
  if ("serviceWorker" in navigator && window.isSecureContext && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})();
