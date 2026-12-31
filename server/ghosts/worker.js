// Daily results and friends' ghosts for the pet games: one small worker, one small database (D1), both named pet-ghosts.
// What is kept: a nickname, which crews it is in, and for each course the best run (score, a few numbers and where the pet was). Nothing else about anybody.
// A crew is eight letters in a link. Whoever has the link can join, and only a crew sees its own runs. A player is a random key that stays on the phone; the id others see is made from it one way.
// Requests: GET /board (who did what on a course, with a few ghosts), GET /all (everyone's best on every course), GET /ghost (one ghost), POST /run (a name, a crew, a run: any of them; answers like /board), POST /forget.
const PARTS = ['first', 'splitter', 'higbee', 'scar', 'chimney', 'fist', 'zigzags', 'ledge', 'visor', 't-slab', 't-coin', 't-cloud', 't-bamboo', 't-slot', 't-dragon', 't-glass', 't-sill', 't-spire'], PETS = ['bowser', 'reggie', 'freya', 'monty', 'toka', 'moomoo', 'toby', 'totcho'], DAY = 86400000, CREW = 40, CREWS = 6, LONG = 14000;
const num = (v, a, b) => Number.isFinite(v) && v >= a && v <= b, dated = (c) => /^d:20\d\d-[01]\d-[0-3]\d$/.test(c);
const bytes = (g) => { try { return Uint8Array.from(atob(g), (c) => c.charCodeAt(0)); } catch { return null; } };
// plain nonsense stays out: numbers that no run could have, and ghosts that do not fit their own numbers
const GAMES = {
  // Mackerel Run: s points, d metres, f fish, t seconds. The ghost is three bytes ten times a second; the first is how far it got, in centimetres.
  mr1: { best: 'best', course: (c) => dated(c) || c === 'best', check(s, d, g) {
    if (!num(s, 1, 5e7) || !num(d.d, 5, 2e5) || !num(d.f, 0, d.d * 3 + 60) || !num(d.t, d.d / 21, d.d / 2 + 30) || s > d.d * 24 + d.f * 110 + d.d * 25 + 3000) return false;
    const b = bytes(g); if (!b || b.length % 3 || b.length < 3) return false; let m = 5; for (let i = 0; i < b.length; i += 3) m += b[i] / 100; const n = b.length / 3; return n >= 3000 || (Math.abs(n - d.t * 10) < 4 && Math.abs(m - d.d) < 4);
  }, keep: (d) => ({ d: Math.round(d.d), f: Math.round(d.f), t: Math.round(d.t * 10) / 10 }) },
  // Windchime Tails: s hundredths of a second, less is better. The ghost is eight bytes ten times a second; the first six are the place, in fiftieths of a metre.
  wt1: { low: true, course: (c) => dated(c) || ['hub', 'wash', 'dog', 'tea', 'hollow', 'hush'].includes(c), check(s, d, g) {
    if (!num(s, 1200, 60000)) return false; const b = bytes(g); if (!b || b.length < 8 || b.length % 8 || (b.length / 8 < 1300 && Math.abs(b.length / 8 - s / 10) > 4)) return false; const v = new DataView(b.buffer);
    for (let i = 8; i < b.length; i += 8) { const m = Math.hypot(...[0, 2, 4].map((k) => (v.getInt16(i + k, true) - v.getInt16(i + k - 8, true)) / 50)); if (m > 5 && !(b[i + 7] & 128)) return false; } return true;
  }, keep: () => ({}) },
  // Breakfast, Lunch and Dinner: s hundredths of a second for one part of a climb, less is better. The ghost says which hold each hand and foot went to and when, then where the hips were five times a second.
  cl1: { low: true, all: PARTS, course: (c) => PARTS.includes(c), check(s, d, g) {
    if (!num(s, 800, 360000)) return false; const b = bytes(g); if (!b || b.length < 40 || b[0] !== 1 || !num(b[1], 120, 220)) return false; const n = b[4] | (b[5] << 8), m = b[6] | (b[7] << 8); if (b.length !== 8 + n * 4 + m || n < 20) return false;
    let t = 0, i = 8; for (; i < 8 + n * 4; i += 4) t += b[i]; let h = 0; while (i < b.length) { i += b[i] === 128 ? 5 : 2; h++; } if (i !== b.length || t / 50 > s / 100 + 1) return false; return b.length > 10000 || Math.abs(h / 5 - s / 100) < 1.5;
  }, keep: (d) => ({ b: d.b === 1 || d.b === 2 || d.b === 3 ? d.b : 0 }) },
};
const LA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }), today = (t = Date.now()) => LA.format(t);
const name = (n) => String(n ?? '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14).trim();
const crewsOf = (v) => [...new Set((Array.isArray(v) ? v : String(v || '').split(',')).filter((c) => typeof c === 'string' && /^[A-HJ-NP-Z2-9]{8}$/.test(c)))].slice(0, CREWS);
const idOf = async (key) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('pets:' + key)))].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('');
const site = (o) => /^https:\/\/([a-z0-9-]+\.)?climbing\.life$/.test(o) || /^https:\/\/(mackerel-run|windchime-tails)\.vercel\.app$/.test(o);
const seen = new Map(), often = (ip) => { const m = Math.floor(Date.now() / 60000); if (seen.m !== m) { seen.clear(); seen.m = m; } const n = (seen.get(ip) || 0) + 1; seen.set(ip, n); return n > 90; }; // counted for a minute in memory, never written down
// which ghosts to bring along: the next one to beat, then the leader, then one more above and one below
export function pick(rows, me, n) { const i = rows.findIndex((r) => r.p === me), o = rows.filter((r) => r.p !== me), at = i < 0 ? o.length : i; return [...new Set([o[at - 1], o[0], o[at - 2], o[at], o[at + 1]].filter(Boolean))].slice(0, n); }
async function board(env, q) {
  const G = GAMES[q.game], now = Date.now(), out = { now, day: today(now), rows: [], crew: [] }, C = crewsOf(q.crews); if (!C.length) return out; const at = C.map((_, i) => '?' + (i + 3)).join(',');
  const { results } = await env.DB.prepare(`SELECT DISTINCT p.pid p, p.nick n, r.score s, r.data d, b.score bs, b.data bd FROM members m JOIN players p ON p.pid=m.pid LEFT JOIN runs r ON r.game=?1 AND r.course=?2 AND r.pid=m.pid LEFT JOIN runs b ON b.game=?1 AND b.course='${G.best || '-'}' AND b.pid=m.pid WHERE m.crew IN (${at}) LIMIT 200`).bind(q.game, q.course, ...C).all();
  for (const r of results) { const e = { p: r.p, n: r.n }; if (r.bs != null) e.b = { s: Math.abs(r.bs), ...JSON.parse(r.bd) }; out.crew.push(e); if (r.s != null) out.rows.push({ p: r.p, n: r.n, s: Math.abs(r.s), k: r.s, ...JSON.parse(r.d) }); } out.rows.sort((a, b) => b.k - a.k || (a.p < b.p ? -1 : 1)); for (const r of out.rows) delete r.k;
  const want = pick(out.rows, q.me, Math.min(3, Math.max(0, +q.want || 0))); if (want.length) { const g = await env.DB.prepare(`SELECT pid, ghost FROM runs WHERE game=?1 AND course=?2 AND pid IN (${want.map((_, i) => '?' + (i + 3)).join(',')})`).bind(q.game, q.course, ...want.map((r) => r.p)).all(); for (const x of g.results) want.find((r) => r.p === x.pid).g = x.ghost; } return out;
}
// everyone's best on every course that stays, without ghosts: one look at the whole table
async function all(env, q) {
  const G = GAMES[q.game], now = Date.now(), out = { now, day: today(now), rows: [], crew: [] }, C = crewsOf(q.crews); if (!C.length || !G.all) return out; const { results } = await env.DB.prepare(`SELECT DISTINCT p.pid p, p.nick n, r.course c, r.score s FROM members m JOIN players p ON p.pid=m.pid LEFT JOIN runs r ON r.game=?1 AND r.pid=m.pid AND r.course IN (${G.all.map((c) => `'${c}'`).join(',')}) WHERE m.crew IN (${C.map((_, i) => '?' + (i + 2)).join(',')}) LIMIT 1000`).bind(q.game, ...C).all();
  const had = new Set(); for (const r of results) { if (!had.has(r.p)) { had.add(r.p); out.crew.push({ p: r.p, n: r.n }); } if (r.s != null) out.rows.push({ p: r.p, c: r.c, s: Math.abs(r.s) }); } return out;
}
const PUT = 'INSERT INTO runs (game,course,pid,score,data,ghost) VALUES (?1,?2,?3,?4,?5,?6) ON CONFLICT (game,course,pid) DO UPDATE SET score=excluded.score, data=excluded.data, ghost=excluded.ghost WHERE excluded.score>runs.score';
async function run(env, b) {
  const G = GAMES[b.game], pid = await idOf(b.key), nick = name(b.nick), C = crewsOf(b.crews), D = env.DB, S = []; if (nick.length < 1) return [400, 'name']; const day = Math.floor(Date.now() / DAY);
  if (b.score != null) { // a run counts for the day it was started on, so yesterday's course stays open until the next change
    const c = b.course, d = b.data || {}; if (dated(c) ? ![today(), today(Date.now() - DAY)].includes(c.slice(2)) : c === G.best) return [400, 'day']; if (typeof b.ghost !== 'string' || b.ghost.length > LONG || !Number.isInteger(b.score) || typeof d !== 'object' || !G.check(b.score, d, b.ghost)) return [422, 'run']; const o = G.keep(d), k = G.low ? -b.score : b.score; if (PETS.includes(d.v)) o.v = d.v; S.push(D.prepare(PUT).bind(b.game, c, pid, k, JSON.stringify(o), b.ghost)); if (G.best) S.push(D.prepare(PUT).bind(b.game, G.best, pid, k, JSON.stringify({ ...o, day: c.slice(2) }), b.ghost));
  }
  S.unshift(D.prepare('INSERT INTO players (pid,nick,seen) VALUES (?1,?2,?3) ON CONFLICT (pid) DO UPDATE SET nick=excluded.nick, seen=excluded.seen WHERE nick<>excluded.nick OR seen<excluded.seen-6').bind(pid, nick, day)); for (const c of C) S.push(D.prepare(`INSERT OR IGNORE INTO members (crew,pid) SELECT ?1,?2 WHERE (SELECT COUNT(*) FROM members WHERE crew=?1)<${CREW}`).bind(c, pid)); await D.batch(S); return [200, { ...(await board(env, { ...b, me: pid })), me: pid }];
}
async function forget(env, b) { const pid = await idOf(b.key), c = crewsOf(b.crew), D = env.DB; if (c.length) await D.prepare('DELETE FROM members WHERE crew=?1 AND pid=?2').bind(c[0], pid).run(); else await D.batch([D.prepare('DELETE FROM members WHERE pid=?1').bind(pid), D.prepare('DELETE FROM runs WHERE pid=?1').bind(pid), D.prepare('DELETE FROM players WHERE pid=?1').bind(pid)]); return [200, { ok: true }]; }
export default {
  async fetch(req, env) {
    const u = new URL(req.url), o = req.headers.get('Origin') || ''; if (u.pathname === '/') return new Response('Daily runs and ghosts for the pet games'); const H = { 'Access-Control-Allow-Origin': site(o) ? o : 'null', Vary: 'Origin', 'Cache-Control': 'no-store' }, say = (s, v) => Response.json(typeof v === 'string' ? { error: v } : v, { status: s, headers: H });
    if (!site(o)) return say(403, 'not from there'); if (often(req.headers.get('CF-Connecting-IP') || '')) return say(429, 'slow down');
    try {
      if (req.method === 'GET') { const q = Object.fromEntries(u.searchParams); if (!Object.hasOwn(GAMES, q.game)) return say(400, 'game'); if (u.pathname === '/all') return say(200, await all(env, q)); if (!GAMES[q.game].course(q.course || '')) return say(400, 'course'); if (u.pathname === '/board') return say(200, await board(env, q)); if (u.pathname === '/ghost' && /^[0-9a-f]{16}$/.test(q.p)) { const r = await env.DB.prepare('SELECT ghost g, score s, data d FROM runs WHERE game=?1 AND course=?2 AND pid=?3').bind(q.game, q.course, q.p).first(); return r ? say(200, { p: q.p, s: Math.abs(r.s), g: r.g, ...JSON.parse(r.d) }) : say(404, 'gone'); } return say(404, 'what'); }
      if (req.method !== 'POST') return say(405, 'method'); const t = await req.text(); if (t.length > LONG + 2000) return say(413, 'too big'); let b; try { b = JSON.parse(t); } catch { return say(400, 'json'); } if (!b || typeof b !== 'object' || !/^[\w-]{22}$/.test(b.key)) return say(400, 'key');
      if (u.pathname === '/forget') return say(...(await forget(env, b))); if (u.pathname !== '/run') return say(404, 'what'); if (!Object.hasOwn(GAMES, b.game) || !GAMES[b.game].course(String(b.course || ''))) return say(400, 'course'); return say(...(await run(env, b)));
    } catch (e) { console.error(e); return say(503, 'later'); }
  },
  // once a day: days that are over are cleared after a week, and players nobody has seen for 200 days
  async scheduled(_, env) { const old = 'd:' + today(Date.now() - 8 * DAY), gone = Math.floor(Date.now() / DAY) - 200, D = env.DB, P = '(SELECT pid FROM players WHERE seen<?1)'; await D.batch([...Object.keys(GAMES).map((g) => D.prepare("DELETE FROM runs WHERE game=?1 AND course>='d:' AND course<?2").bind(g, old)), D.prepare(`DELETE FROM runs WHERE pid IN ${P}`).bind(gone), D.prepare(`DELETE FROM members WHERE pid IN ${P}`).bind(gone), D.prepare('DELETE FROM players WHERE seen<?1').bind(gone)]); },
};
