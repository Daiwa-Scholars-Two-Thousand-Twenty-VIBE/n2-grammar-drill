// Sync progress between devices through one secret GitHub gist. No DOM here: the app holds the
// token and decides when to sync, so this runs in node tests too.
//
// A sync is: read the gist, merge it with local progress (mergePayload), write the result back.
// Merging keeps, per item, the copy that has seen more, so the order devices sync in loses nothing.
// A "reset progress" stamps the payload with `reset` (ms); a newer reset beats any older copy whole.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Sync = api;
})(typeof self !== "undefined" ? self : this, function () {
  const FILE = "n2-drill-progress.json";
  // Written by Shiori (the Android reader) into the same gist: reading minutes per device and day.
  // Read only, never written here, and never merged into progress. See shioriMinutes.
  const SHIORI_FILE = "shiori-reading-log.json";
  const APP = "n2-grammar-drill";
  const API = "https://api.github.com";

  // An Error the app can show as it is. Messages never include the token.
  function fail(status, message) {
    const e = new Error(message);
    e.status = status;
    return e;
  }
  function httpError(status) {
    if (status === 401 || status === 403) return fail(status, "GitHub refused the token");
    if (status === 404) return fail(status, "Gist not found");
    return fail(status, `GitHub error ${status}`);
  }

  // `proxy` is the address of a relay on the page's own site (api/gh.mjs on Vercel) that passes
  // each call on to GitHub, for networks that block GitHub. Without it the calls go straight there.
  function gistClient({ token, fetch = globalThis.fetch, proxy } = {}) {
    const route = (url) => (proxy ? `${proxy}?url=${encodeURIComponent(url)}` : url);
    // Fetch, check the status and read the body as text: `{ status, text }`. `no-store` so a read
    // never comes from the browser cache (GitHub lets browsers keep API replies for 60 s).
    async function send(url, init) {
      let res, text;
      try {
        res = await fetch(route(url), { cache: "no-store", ...init });
        if (res.ok) text = await res.text();
      } catch (e) {
        throw fail(0, "Offline or GitHub unreachable");
      }
      if (!res.ok) throw httpError(res.status);
      return { status: res.status, text };
    }
    // Damaged JSON is an error, never quietly read as "no progress".
    function parse({ status, text }, message = `GitHub error ${status}`) {
      try {
        return text ? JSON.parse(text) : null;
      } catch (e) {
        throw fail(status, message);
      }
    }
    // One call to the GitHub API, with the token. Returns the parsed reply.
    async function api(method, path, body) {
      const headers = { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28" };
      const init = { method, headers };
      if (body !== undefined) {
        headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(body);
      }
      return parse(await send(API + path, init));
    }
    const asText = (content) => (typeof content === "string" ? content : JSON.stringify(content));
    const DAMAGED = "The synced progress file is damaged";
    async function fileOf(gist) {
      const f = gist && gist.files && gist.files[FILE];
      if (!f) return null;
      const file = f.truncated && f.raw_url ? await send(f.raw_url, { method: "GET" }) : { status: 200, text: f.content };
      return parse(file, DAMAGED);
    }
    const versionsOf = (gist) => (gist && Array.isArray(gist.history) ? gist.history.map((h) => h && h.version).filter(Boolean) : []);

    return {
      // The GitHub login the token belongs to.
      async checkToken() {
        return (await api("GET", "/user")).login;
      },
      // The id of the user's gist that holds FILE, or null. Looks at up to 10 pages of 100.
      async findGist() {
        for (let page = 1; page <= 10; page++) {
          const list = await api("GET", `/gists?per_page=100&page=${page}`);
          const gists = Array.isArray(list) ? list : [];
          const hit = gists.find((g) => g && g.files && g.files[FILE]);
          if (hit) return hit.id;
          if (gists.length < 100) break;
        }
        return null;
      },
      // A new secret gist holding FILE. Returns its id.
      async createGist(content) {
        const body = { public: false, description: "N2 drill progress (synced by the N2 drill app)", files: { [FILE]: { content: asText(content) } } };
        return (await api("POST", "/gists", body)).id;
      },
      // `{ data, version, updated }`: the parsed contents of FILE (null if the gist has no such file),
      // the gist version they came from and when GitHub last changed the gist (ISO time, GitHub's clock).
      // The API cuts files over about 1 MB short and marks them `truncated`; the raw URL (no token
      // needed) has the whole file. `?_=` makes every read a new address, so no cache can answer it.
      // When the gist also holds Shiori's reading log, `shiori` is its parsed contents, or null if it
      // could not be read. A bad log never fails the read: it must not stop progress from syncing.
      async read(id) {
        const gist = await api("GET", `/gists/${encodeURIComponent(id)}?_=${Date.now()}`);
        const got = { data: await fileOf(gist), version: versionsOf(gist)[0] || "", updated: (gist && gist.updated_at) || "" };
        const log = gist && gist.files && gist.files[SHIORI_FILE];
        if (log) {
          try {
            const file = log.truncated && log.raw_url ? await send(log.raw_url, { method: "GET" }) : { status: 200, text: log.content };
            got.shiori = parse(file);
          } catch (e) {
            got.shiori = null;
          }
        }
        return got;
      },
      // The contents of FILE as it was at one earlier version of the gist, or null.
      async readVersion(id, version) {
        return fileOf(await api("GET", `/gists/${encodeURIComponent(id)}/${encodeURIComponent(version)}`));
      },
      // Replace FILE with `content`. Returns `{ versions, updated }`: the gist's versions after the
      // write, newest (this write) first, from the reply or else from the gist's commit list; and when
      // GitHub changed the gist.
      async write(id, content) {
        const path = `/gists/${encodeURIComponent(id)}`;
        const gist = await api("PATCH", path, { files: { [FILE]: { content: asText(content) } } });
        const updated = (gist && gist.updated_at) || "";
        let versions = versionsOf(gist);
        if (!versions.length) {
          const commits = await api("GET", `${path}/commits?per_page=30&_=${Date.now()}`);
          versions = Array.isArray(commits) ? commits.map((c) => c && c.version).filter(Boolean) : [];
        }
        return { versions, updated };
      },
    };
  }

  // JSON with object keys sorted at every level, so two payloads compare equal whatever the key order.
  function stableStringify(value) {
    return JSON.stringify(value, (k, v) =>
      v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((key) => [key, v[key]])) : v
    );
  }

  // Local payload combined with the gist's. A missing or foreign remote leaves local as it is.
  // The side with the newer `reset` wins whole (an old copy must not undo a reset); with equal
  // resets the progress is merged item by item. Settings go to whichever side changed them last.
  function mergePayload(local, remote, mergeStates) {
    const l = local || {};
    const reset = (p) => (p && p.reset) || 0;
    if (!remote || remote.app !== APP || !remote.state) return { ...l, reset: reset(l) };
    const ts = (s) => (s && s._ts) || 0;
    const settings = ts(remote.settings) > ts(l.settings) ? remote.settings : l.settings;
    let state;
    if (reset(remote) > reset(l)) state = JSON.parse(JSON.stringify(remote.state));
    else if (reset(l) > reset(remote)) state = l.state;
    else state = mergeStates(l.state, remote.state);
    return { app: APP, v: 1, saved: Date.now(), reset: Math.max(reset(l), reset(remote)), state, settings };
  }

  // A write should land straight on the version it merged with. `versions` is the gist's history
  // after the write (newest first); any version between the write and `base` came in meanwhile, from
  // another device or because GitHub served an old copy, and its progress is not in what was written.
  // Returns those versions, oldest first, so the caller can fold them in and write again. With no
  // `base` there is nothing to compare; with `base` gone from the list, every listed version counts.
  function missedVersions(versions, base) {
    if (!base || !Array.isArray(versions) || versions.length < 2) return [];
    const at = versions.indexOf(base);
    return versions.slice(1, at === -1 ? versions.length : at).reverse();
  }

  // One-off settings migrations. Runs without bumping `_ts`, so a device updating late never
  // overwrites newer settings edited on another device, and a fresh device never clobbers the gist.
  // Returns a new object (never mutating the input) so callers can detect changes against `remote`.
  function migrateSettings(settings) {
    if (!settings || typeof settings !== "object") return settings;
    const s = Object.assign({}, settings);
    if (!s.cap40) {
      if (Number(s.maxReviews) === 50) s.maxReviews = 40;
      s.cap40 = true;
    }
    if (!s.try5) {
      if (Number(s.newPerDay) > 5) s.newPerDay = 5;
      s.try5 = true;
    }
    return s;
  }

  // Minutes read in Shiori per day, `{ "YYYY-MM-DD": minutes }`, from its reading log, or null when
  // the log is not one. The log holds, per device and day, `min` and (usually) `s`: seconds per Hoshi
  // reading session. Hoshi can sync its statistics between devices, so two devices may list the same
  // session: each session id counts once (its longest copy). Days without `s` add their `min`.
  function shioriMinutes(log) {
    if (!log || typeof log !== "object" || log.app !== "shiori" || log.kind !== "reading-log") return null;
    const devices = log.devices && typeof log.devices === "object" ? Object.values(log.devices) : [];
    const num = (x) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : 0);
    const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d);
    const sessions = new Map(); // id -> [day, seconds]
    const out = {};
    for (const dev of devices) {
      const days = dev && dev.days && typeof dev.days === "object" ? dev.days : {};
      for (const [day, e] of Object.entries(days)) {
        if (!isDay(day) || !e || typeof e !== "object") continue;
        const s = e.s && typeof e.s === "object" ? Object.entries(e.s) : [];
        if (!s.length) {
          if (num(e.min)) out[day] = (out[day] || 0) + num(e.min);
          continue;
        }
        for (const [sid, secs] of s) {
          const prev = sessions.get(sid);
          const v = num(secs);
          if (!prev || v > prev[1] || (v === prev[1] && day < prev[0])) sessions.set(sid, [day, v]);
        }
      }
    }
    for (const [day, secs] of sessions.values()) if (secs) out[day] = (out[day] || 0) + secs / 60;
    return out;
  }

  // A remote the app can merge with: this app's payload with progress in it.
  const usable = (remote) => !!(remote && remote.app === APP && remote.state && typeof remote.state === "object");

  return { FILE, SHIORI_FILE, gistClient, stableStringify, mergePayload, missedVersions, migrateSettings, usable, shioriMinutes };
});
