// Content checks that go beyond the validator: every point and set is usable, answers are spread.
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import { CONTENT, loadCatalog, questionFiles, vocabFiles, passageFiles, textFiles, listenFiles, readJSON, validateItems, validateKanji, validateKanjiInfo, validateVocab, validatePassages, validateTexts, validateListening, validateNotes, noteFiles, splitSentences, NOTE_TRAPS } from "../tools/lib.mjs";

const catalog = loadCatalog();
const files = questionFiles();
const all = files.flatMap((f) => readJSON(f).map((q) => ({ ...q, file: path.basename(f) })));
const web = all.filter((q) => !q.file.startsWith("anki_"));

test("catalog: ids unique, sets reference real points, every member has a rule", () => {
  const ids = catalog.points.points.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const s of catalog.sets.sets) {
    assert.ok(s.members.length >= 2, `${s.id} needs 2+ members`);
    for (const m of s.members) {
      assert.ok(catalog.pointIds.has(m), `${s.id}: unknown member ${m}`);
      assert.ok(s.rules[m], `${s.id}: no rule for ${m}`);
    }
  }
  for (const p of catalog.points.points) {
    assert.ok(catalog.points.lessons[p.l], `${p.id}: unknown lesson ${p.l}`);
    for (const t of p.tags) assert.ok(catalog.points.tagNames[t], `${p.id}: unknown tag ${t}`);
    for (const r of p.reg) assert.ok(catalog.points.regNames[r], `${p.id}: unknown register ${r}`);
  }
});

test("every question file validates", () => {
  const seen = new Set();
  const errors = files.flatMap((f) => validateItems(readJSON(f), f, catalog, seen).errors);
  assert.deepEqual(errors, []);
});

test("every grammar point is tested by at least one web question", { skip: web.length === 0 && "no questions yet" }, () => {
  const tested = new Set(web.flatMap((q) => (q.type === "p9" ? q.qs.map((b) => b.point) : [q.point])));
  const missing = catalog.points.points.map((p) => p.id).filter((id) => !tested.has(id));
  assert.deepEqual(missing, []);
});

test("every confusable set can be drilled, and most have questions that contrast members", { skip: web.length === 0 && "no questions yet" }, () => {
  const contrasting = (s) => {
    const m = new Set(s.members);
    return web.filter((q) => q.type !== "p9" && (q.set === s.id || (q.type === "p7" && m.has(q.point) && q.cp.slice(1).some((id) => m.has(id))))).length;
  };
  const thin = catalog.sets.sets.filter((s) => web.filter((q) => q.type !== "p9" && s.members.includes(q.point)).length < 4).map((s) => s.id);
  assert.deepEqual(thin, [], "sets with fewer than 4 questions on their members");
  const none = catalog.sets.sets.filter((s) => contrasting(s) === 0).map((s) => s.id);
  assert.ok(none.length <= 3, `sets with no contrasting question: ${none}`);
});

test("問題7 has easy, medium and phrase-level questions", { skip: web.length === 0 && "no questions yet" }, () => {
  const p7 = web.filter((q) => q.type === "p7");
  for (const lv of [1, 2, 3]) assert.ok(p7.filter((q) => q.lv === lv).length >= 12, `need 12+ level ${lv} questions for a mock`);
});

test("問題8 star slots are spread out", { skip: !web.some((q) => q.type === "p8") && "no 問題8 yet" }, () => {
  const p8 = web.filter((q) => q.type === "p8");
  const counts = [0, 1, 2, 3].map((k) => p8.filter((q) => q.star === k).length);
  assert.ok(Math.max(...counts) <= p8.length * 0.6, `star positions too uneven: ${counts}`);
});

const kanjiFile = path.join(CONTENT, "kanji.json");
test("kanji.json validates and every tier is used", { skip: !fs.existsSync(kanjiFile) && "no kanji.json" }, () => {
  const data = readJSON(kanjiFile);
  assert.deepEqual(validateKanji(data), []);
  for (const t of data.tiers) assert.ok(data.kanji.some((x) => x.tier === t.id), `tier ${t.id} is empty`);
  const ranks = data.kanji.map((x) => x.rank);
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), "kanji are stored in rank order");
});

test("every kanji in a gap word has an entry, so compounds show all their kanji", { skip: !fs.existsSync(kanjiFile) && "no kanji.json" }, () => {
  const info = readJSON(path.join(CONTENT, "kanji_info.json"));
  assert.deepEqual(validateKanjiInfo(readJSON(kanjiFile), info), []);
  assert.deepEqual(validateKanjiInfo({ kanji: [{ k: "汚", words: [{ w: "汚染" }] }] }, {}), ["kanji 汚 word 汚染: no kanji_info entry for 染 (run tools/build_kanji_info.py)"]);
});

const vocab = vocabFiles().flatMap((f) => readJSON(f));
test("vocab files validate, and each type has enough for a mock section", { skip: !vocab.length && "no vocab yet" }, () => {
  const seen = new Set();
  const errors = vocabFiles().flatMap((f) => validateVocab(readJSON(f), f, seen));
  assert.deepEqual(errors, []);
  for (const t of ["v3", "v4", "v5", "v6"]) assert.ok(vocab.filter((q) => q.type === t).length >= 5, `need 5+ ${t} items for a mock`);
  const words = vocab.map((q) => `${q.type}:${q.w}`);
  assert.equal(new Set(words).size, words.length, "the same word is tested twice in one type");
});

test("情報検索 notices validate", { skip: !passageFiles().length && "no notices yet" }, () => {
  const seen = new Set();
  const errors = passageFiles().flatMap((f) => validatePassages(readJSON(f), f, seen));
  assert.deepEqual(errors, []);
});

const soundFile = path.join(CONTENT, "..", "js", "sound.js");
test("sound parts match the kanji gap", { skip: !fs.existsSync(soundFile) && "no js/sound.js" }, () => {
  const window = {};
  new Function("window", fs.readFileSync(soundFile, "utf8"))(window);
  const gap = new Map(readJSON(kanjiFile).kanji.map((x) => [x.k, x]));
  const entries = Object.entries(window.N2_SOUND);
  assert.ok(entries.length >= 100, "most phono-semantic gap kanji have a sound part");
  for (const [k, [part, reads, family]] of entries) {
    assert.ok(gap.has(k), `${k} is not in the kanji gap`);
    assert.ok(part && reads.length && family.length, `${k}: part, readings and family`);
    for (const r of reads) assert.ok(gap.get(k).on.includes(r), `${k}: ${r} is not one of its on'yomi`);
    const kin = family.map((f) => f[0]);
    assert.equal(new Set(kin).size, kin.length, `${k}: a kanji twice in its family`);
    for (const [ch, r, level] of family) {
      assert.notEqual(ch, k, `${k} is in its own family`);
      assert.ok(reads.includes(r), `${k}: ${ch} is listed with ${r}, which ${k} does not share`);
      assert.ok(Number.isInteger(level) && level >= 0 && level <= 60, `${k}: ${ch} has WaniKani level ${level}`);
      if (gap.has(ch)) assert.equal(level, gap.get(ch).wk, `${ch}: WaniKani level differs from kanji.json`);
    }
  }
});

test("reading texts validate, and the reading mock has enough of each part", { skip: !textFiles().length && "no reading texts yet" }, () => {
  const seen = new Set();
  const texts = textFiles().flatMap((f) => readJSON(f));
  const errors = textFiles().flatMap((f) => validateTexts(readJSON(f), f, seen));
  assert.deepEqual(errors, []);
  const need = { r10: 5, r11: 3, r12: 1, r13: 1 };
  for (const [t, n] of Object.entries(need)) assert.ok(texts.filter((p) => p.type === t).length >= n, `need ${n}+ ${t} texts for a full reading mock`);
  const tipsFile = path.join(CONTENT, "read_tips.json");
  if (fs.existsSync(tipsFile)) {
    const tips = readJSON(tipsFile);
    const ids = new Set([...(tips.techniques || []), ...(tips.types || []), ...(tips.listening || [])].map((t) => t.id));
    if (tips.intro) ids.add("intro");
    const alias = { compare: "r12", gist: "intro" };
    for (const p of texts) {
      for (const q of p.qs) {
        if (!q.skill) continue;
        assert.ok(ids.has(q.skill) || ids.has(alias[q.skill]), `${p.id}: reading skill "${q.skill}" has no explainer in read_tips.json`);
      }
    }
  }
});

test("sentences split on 。 but not inside quotes or brackets", () => {
  assert.deepEqual(splitSentences("雨が降った。「早く行きなさい。」と母は言った。なぜだろうか？"), ["雨が降った。", "「早く行きなさい。」と母は言った。", "なぜだろうか？"]);
  assert.deepEqual(splitSentences("営業部　山口様"), ["営業部　山口様"]);
});

test("reading notes validate, every text has one, and the app names every trap", { skip: !noteFiles().length && "no reading notes yet" }, () => {
  const texts = [...textFiles(), ...passageFiles()].flatMap((f) => readJSON(f));
  const notes = {};
  const errors = noteFiles().flatMap((f) => {
    const n = readJSON(f);
    Object.assign(notes, n);
    return validateNotes(n, f, texts);
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(texts.map((p) => p.id).filter((id) => !notes[id]), [], "reading texts with no lesson");
  const app = fs.readFileSync(path.join(CONTENT, "..", "js", "app.js"), "utf8");
  for (const t of NOTE_TRAPS) assert.match(app, new RegExp(`\\b${t}: \\["`), `js/app.js has no name for the trap "${t}"`);
});

test("listening items validate, and the listening mock has enough of each part", { skip: !listenFiles().length && "no listening items yet" }, () => {
  const seen = new Set();
  const items = listenFiles().flatMap((f) => readJSON(f));
  const errors = listenFiles().flatMap((f) => validateListening(readJSON(f), f, seen));
  assert.deepEqual(errors, []);
  const need = { l1: 5, l2: 6, l3: 5, l4: 12 };
  for (const [t, n] of Object.entries(need)) assert.ok(items.filter((x) => x.type === t).length >= n, `need ${n}+ ${t} items for a full listening mock`);
  const l5 = items.filter((x) => x.type === "l5");
  assert.ok(l5.some((x) => x.qs.length === 1) && l5.some((x) => x.qs.length === 2), "問題5 needs both kinds");
});

test("audio manifest only lists real items, and its spoken order matches the app's", { skip: !fs.existsSync(path.join(CONTENT, "audio.json")) && "no audio yet" }, async () => {
  const { createRequire } = await import("node:module");
  const S = createRequire(import.meta.url)("../js/srs.js");
  const man = readJSON(path.join(CONTENT, "audio.json"));
  const ids = new Set(listenFiles().flatMap((f) => readJSON(f)).map((x) => x.id));
  for (const [id, a] of Object.entries(man)) {
    assert.ok(ids.has(id), `audio.json lists ${id}, which no file has`);
    const n = id.startsWith("l4") ? 3 : 4;
    if (a.order) assert.deepEqual(a.order, S.spokenOrder(id, n), `${id}: recorded order differs from the app's`);
  }
});

test("lesson videos belong to 第2部 or 第3部 points, and each has its file and poster", { skip: !fs.existsSync(path.join(CONTENT, "videos.json")) && "no videos yet" }, () => {
  const man = readJSON(path.join(CONTENT, "videos.json"));
  const root = path.join(CONTENT, "..");
  for (const [id, v] of Object.entries(man)) {
    assert.ok(catalog.pointIds.has(id), `videos.json lists ${id}, which is not a point`);
    assert.match(id, /^P[23]-\d+$/, `${id}: videos are for 第2部 and 第3部 points`);
    assert.ok(v.secs > 0 && v.mb > 0 && /^[0-9a-f]{8}$/.test(v.h), `${id}: needs secs, mb and an 8-character hash`);
    for (const ext of ["mp4", "jpg"]) assert.ok(fs.existsSync(path.join(root, "video", `${id}.${ext}`)), `${id}.${ext} is missing from video/`);
    assert.ok(v.mb < 20, `${id} is ${v.mb} MB: too big to stream on a phone`);
  }
});

test("revision pack validates: modules, checks, links and autopsy items", () => {
  const packFile = path.join(CONTENT, "revision_pack.json");
  assert.ok(fs.existsSync(packFile), "content/revision_pack.json exists");
  const pack = readJSON(packFile);
  assert.ok(Array.isArray(pack.modules) && pack.modules.length >= 6, "has teaching modules");
  const modIds = new Set(pack.modules.map((m) => m.id));
  assert.equal(modIds.size, pack.modules.length, "module ids are unique");
  const checkIds = new Set();
  for (const m of pack.modules) {
    assert.ok(m.title && m.jp && m.why, `${m.id}: needs title, jp and why`);
    assert.ok(Array.isArray(m.sections) && m.sections.length >= 2, `${m.id}: needs sections`);
    assert.ok(Array.isArray(m.quiz) && m.quiz.length >= 4, `${m.id}: needs 4+ check questions`);
    for (const q of m.quiz) {
      assert.ok(!checkIds.has(q.id), `duplicate check id ${q.id}`);
      checkIds.add(q.id);
      assert.equal(q.c.length, 4, `${q.id}: needs 4 choices`);
      assert.equal(q.why.length, 4, `${q.id}: needs 4 why notes`);
      assert.ok(q.ans >= 0 && q.ans < 4, `${q.id}: valid answer index`);
      assert.ok(q.s && q.tell, `${q.id}: needs sentence and tell`);
    }
    for (const ln of m.links || []) {
      if (ln.act === "point-drill") assert.ok(catalog.pointIds.has(ln.id), `${m.id}: unknown point-drill ${ln.id}`);
    }
  }
  const items = (pack.autopsy && pack.autopsy.items) || [];
  assert.ok(items.length >= 25, "autopsy has wrong answers");
  const qs = new Set();
  for (const it of items) {
    assert.ok(!qs.has(it.q), `duplicate autopsy Q${it.q}`);
    qs.add(it.q);
    assert.ok(["vocab", "grammar", "reading"].includes(it.cat), `Q${it.q}: valid category`);
    assert.ok(modIds.has(it.moduleId), `Q${it.q}: unknown moduleId ${it.moduleId}`);
    assert.equal(it.c.length, 4, `Q${it.q}: needs 4 choices`);
    assert.ok(it.picked >= 0 && it.picked < 4 && it.ans >= 0 && it.ans < 4, `Q${it.q}: valid picked/ans`);
    assert.notEqual(it.picked, it.ans, `Q${it.q}: picked must differ from ans`);
    assert.ok(it.prompt && it.whyWrong && it.whyRight && it.approach, `Q${it.q}: full explanation`);
  }
});
