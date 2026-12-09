'use strict';
/* Расписной покер: сервер столов. Без внешних зависимостей, нужен только Node.js 18 или новее.
   Запуск: node server.js   (порт берётся из переменной PORT, по умолчанию 3000)
   Игра идёт «по ходам» через обычные запросы (POST /api/act), а изменения приходят
   на экраны игроков потоком событий (Server-Sent Events). Состояние хранится в памяти. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const D = require('./engine.js');

const PORT = process.env.PORT || 3000;
const K = process.env.RP_FAST ? 0.02 : 1;          // ускорение для автотестов
const TURN_MS = 90000;                              // сколько ждём ход живого игрока, потом ходит бот (запас на открытый лист подсчёта)
const BOT_NAMES = ['Лена', 'Макс', 'Саша', 'Ника', 'Тимур', 'Оля'];
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PUBLIC_DIR = path.join(__dirname, 'public');
const tables = new Map();

/* ---------- Столы ---------- */

function newCode() {
  for (;;) {
    let c = '';
    for (let i = 0; i < 4; i++) c += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
    if (!tables.has(c)) return c;
  }
}
function cleanName(n) {
  n = String(n || '').replace(/[<>&"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return n || 'Игрок';
}
/* Дополнительные игры: подмножество gold/silver/misere без дублей, длина 1–3. */
const OPT = D.MATCH_OPTIONAL;
function parseOptional(raw) {
  if (raw === undefined) return OPT.slice();
  if (!Array.isArray(raw)) throw fail('Неверный состав дополнительных игр');
  if (raw.length < 1 || raw.length > 3) throw fail('Дополнительных игр должно быть от 1 до 3');
  for (const g of raw) {
    if (OPT.indexOf(g) < 0) throw fail('Неизвестная дополнительная игра: ' + g);
    if (raw.indexOf(g) !== raw.lastIndexOf(g)) throw fail('Дубли в списке дополнительных игр');
  }
  return raw.slice();
}

function newTable(name, isPublic, bots, optional) {
  const t = {
    code: newCode(), isPublic: !!isPublic, bots: bots !== false, optional, seats: [null, null, null, null], host: 0, started: false,
    chat: [], match: null, g: null, ready: new Set(), timer: null, autoTimer: null, sig: '', leadUntil: 0, clients: new Set(), lastActive: Date.now()
  };
  tables.set(t.code, t);
  return t;
}
function addHuman(t, name) {
  const i = t.seats.indexOf(null);
  if (i < 0) return -1;
  t.seats[i] = { name: cleanName(name), token: crypto.randomBytes(16).toString('hex'), human: true, connected: false, afk: false };
  return i;
}
function seatOf(t, token) {
  if (typeof token !== 'string') return -1;
  return t.seats.findIndex((s) => s && s.human && s.token === token);
}
function humanSeats(t) { return t.seats.map((s, i) => (s && s.human ? i : -1)).filter((i) => i >= 0); }
function isAuto(t, s) { const x = t.seats[s]; return !x.human || !x.connected || x.afk; }

function listPublic() {
  const out = [];
  tables.forEach((t) => {
    if (!t.isPublic || t.started) return;
    const free = t.seats.filter((s) => !s).length;
    if (!free) return;
    out.push({ code: t.code, host: t.seats[t.host] ? t.seats[t.host].name : '', players: 4 - free });
  });
  return out;
}

/* ---------- Что видит каждый игрок ---------- */

function stripRng(k, v) { return k === 'rng' ? undefined : v; }

function sanitize(t, seat) {
  if (!t.started) return null;
  const m = t.match, g = t.g;
  const gc = JSON.parse(JSON.stringify(g, stripRng));
  gc.hands = (gc.hands || []).map((h, i) => (i === seat ? h : h.map(() => ({ hidden: true }))));
  const mc = JSON.parse(JSON.stringify(m, (k, v) => (k === 'rng' || k === 'current' || k === 'recorded' ? undefined : v)));
  if (mc.elim && !mc.elim.done) { const own = mc.elim.votes[seat]; mc.elim.votes = own === undefined ? {} : { [seat]: own }; }
  if (mc.vote && !mc.vote.done) { const own = mc.vote.votes[seat]; mc.vote.votes = own === undefined ? {} : { [seat]: own }; }
  mc.current = null; mc.recorded = null;
  return { match: mc, g: gc, curIsG: m.current === g, recIsCur: !!m.current && m.recorded === m.current };
}

function viewFor(t, seat) {
  return {
    code: t.code, you: seat, isPublic: t.isPublic, bots: !!t.bots, host: t.host, phase: t.started ? 'play' : 'lobby',
    seats: t.seats.map((s) => (s ? { name: s.name, bot: !s.human, connected: s.human ? s.connected : true } : { name: null, bot: false, connected: false })),
    ready: Array.from(t.ready), state: sanitize(t, seat), chat: t.chat.slice(-300)
  };
}

function send(res, event, data) { res.write('event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n'); }

function soundToAll(t, type) {
  t.clients.forEach((c) => { try { send(c.res, 'joker', { type }); } catch (e) { /* соединение закрыто */ } });
}

function broadcast(t) {
  t.lastActive = Date.now();
  t.clients.forEach((c) => { try { send(c.res, 'state', viewFor(t, c.seat)); } catch (e) { /* соединение закрыто */ } });
}

/* ---------- Ход партии (то, что в одиночной игре делает страница) ---------- */

function startMatch(t) {
  if (!t.bots && humanSeats(t).length < 4) throw fail('Боты выключены: нужны 4 игрока.');
  t.seats.forEach((s, i) => { if (!s) t.seats[i] = { name: BOT_NAMES[i % BOT_NAMES.length], human: false, connected: true, afk: false }; });
  // бот с именем, совпадающим с чьим-то именем, получает номер
  const seen = {};
  t.seats.forEach((s) => { const n = s.name; seen[n] = (seen[n] || 0) + 1; if (seen[n] > 1) s.name = n + ' ' + seen[n]; });
  const humans = humanSeats(t);
  t.match = D.createMatch({ humans, optional: t.optional });
  t.g = D.createGame({ rules: { mode: 'nine' } });
  D.drawForDealer(t.g);
  t.match.firstDealer = t.g.dealer;
  t.started = true;
  t.ready = new Set();
  t.sig = '';
}

function botMove(t, seat) {
  const g = t.g;
  try {
    if (g.phase === 'bidding') D.placeBid(g, seat, D.botBid(g, seat));
    else if (g.phase === 'play') { const mv = D.botPlay(g, seat); D.playCard(g, seat, mv.card.id, mv.opts); if (mv.card.joker) soundToAll(t, 'joker'); }
  } catch (e) { /* состояние не меняем */ }
}

function waiting(t, seats) { return seats.filter((s) => t.seats[s] && t.seats[s].human && t.seats[s].connected && !t.seats[s].afk); }

function readyPlan(t, fallback, fn) {
  const need = waiting(t, humanSeats(t));
  const all = need.every((s) => t.ready.has(s));
  return { delay: (all ? 500 : fallback) * K, fn: () => { t.ready = new Set(); fn(); } };
}

function afterMatchStep(t) {
  if (t.match.stage === 'game') { t.g = t.match.current; t.leadUntil = Date.now() + 1400 * K; }
}

/* Автостарт дополнительных игр: после 4-й обязательной и каждой дополнительной (кроме последней)
   переход к следующей игре через 5 секунд, без ожидания ready. Таймер отменяется при dropTable;
   повторный begin/restart не плодит таймеров (clearAutoTimer перед постановкой). */
function clearAutoTimer(t) {
  if (t.autoTimer) { clearTimeout(t.autoTimer); t.autoTimer = null; }
}
function scheduleAutoNext(t) {
  clearAutoTimer(t);
  t.autoTimer = setTimeout(() => {
    t.autoTimer = null;
    if (!tables.has(t.code)) return; /* стол закрыт */
    const m = t.match;
    if (!m || m.stage !== 'game') return;
    try { D.matchNext(m); afterMatchStep(t); t.sig = ''; tick(t); } catch (e) { console.error('автостарт', t.code, e.message); }
  }, 5000 * K);
}
function isAutoNextGame(t) {
  /* следующая — дополнительная игра: сыграно >= 3 обязательных и впереди picks */
  const m = t.match;
  if (!m || m.stage !== 'game') return false;
  const g = m.current;
  return !!g && g.phase === 'gameEnd' && m.games.length >= 3 && m.games.length < 4 + m.picks.length;
}

/* Что делать дальше и через сколько: по состоянию стола. */
function plan(t) {
  const m = t.match;
  if (!m) return null;
  if (m.stage === 'draw') {
    const g = t.g;
    return { delay: (g.drawLog.length * 600 + 3500) * K, fn: () => { m.firstDealer = g.dealer; D.matchStartGame(m, 'nine'); afterMatchStep(t); } };
  }
  if (m.stage === 'game') {
    const g = m.current;
    t.g = g;
    if (g.phase === 'bidding' || g.phase === 'play') {
      const seat = g.turn;
      if (isAuto(t, seat)) {
        const wait = Math.max((g.phase === 'bidding' ? 800 : 950) * K, t.leadUntil - Date.now() + 500 * K);
        return { delay: wait, fn: () => botMove(t, seat) };
      }
      return { delay: TURN_MS * K, fn: () => { t.seats[seat].afk = true; botMove(t, seat); } };
    }
    if (g.phase === 'trickEnd') {
      return { delay: 1800 * K, fn: () => { D.collectTrick(g); if (g.phase === 'gameEnd') D.matchFinishGame(m); } };
    }
    if (g.phase === 'roundEnd') return readyPlan(t, 9000, () => { D.startRound(g); t.leadUntil = Date.now() + 1400 * K; });
    if (g.phase === 'gameEnd') {
      D.matchFinishGame(m);
      /* Дополнительные игры стартуют автоматически через 5 секунд (кроме последней — там vote).
         Обязательные переходы 1→2→3→4 — прежние, по ready. */
      if (isAutoNextGame(t)) { scheduleAutoNext(t); return null; }
      return readyPlan(t, 10000, () => { D.matchNext(m); afterMatchStep(t); });
    }
    return null;
  }
  if (m.stage === 'vote') {
    const v = m.vote;
    if (!v.done) {
      const missing = v.voters.filter((s) => v.votes[s] === undefined);
      const allAuto = missing.every((s) => isAuto(t, s));
      return { delay: (allAuto ? 1500 : 30000) * K, fn: () => missing.forEach((s) => D.matchCast(m, s, D.matchBotVote(m, s))) };
    }
    return readyPlan(t, 12000, () => { D.matchAfterVote(m); afterMatchStep(t); });
  }
  return null;
}

function signature(t) {
  const m = t.match;
  if (!m) return 'lobby';
  const g = t.g;
  const conn = t.seats.map((s) => (s && s.human ? (s.connected ? 1 : 0) + (s.afk ? 'a' : '') : 'b')).join('');
  return [m.stage, g && g.phase, g && g.turn, g && g.round, g && g.trick.length, m.games.length, m.vote && m.vote.done, Array.from(t.ready).join(''), conn].join('|');
}

/* Вызывается после любого изменения: рассылает состояние и ставит таймер следующего шага. */
function tick(t) {
  broadcast(t);
  const sig = signature(t);
  if (sig === t.sig && t.timer) return;
  t.sig = sig;
  clearTimeout(t.timer);
  t.timer = null;
  const p = plan(t);
  if (!p) return;
  t.timer = setTimeout(() => {
    t.timer = null;
    try { p.fn(); } catch (e) { console.error('шаг стола', t.code, e.message); }
    t.sig = '';
    tick(t);
  }, Math.max(0, p.delay));
}

function dropTable(t) {
  clearTimeout(t.timer);
  clearAutoTimer(t);
  t.clients.forEach((c) => { try { send(c.res, 'gone', {}); c.res.end(); } catch (e) { /* закрыто */ } });
  tables.delete(t.code);
}

/* ---------- Действия игроков ---------- */

function fail(msg, code) { const e = new Error(msg); e.status = code || 400; return e; }

function act(t, seat, b) {
  const m = t.match, me = t.seats[seat];
  switch (b.type) {
    case 'begin':
      if (t.started) throw fail('Игра уже идёт');
      if (seat !== t.host) throw fail('Начать может только хозяин стола', 403);
      startMatch(t);
      break;
    case 'restart':
      if (!t.started || m.stage !== 'done') throw fail('Партия ещё не окончена');
      if (seat !== t.host) throw fail('Новую партию начинает хозяин стола', 403);
      startMatch(t);
      break;
    case 'bid':
      if (!t.started || m.stage !== 'game') throw fail('Сейчас не время заказов');
      D.placeBid(t.g, seat, Number(b.bid)); me.afk = false;
      break;
    case 'play': {
      if (!t.started || m.stage !== 'game') throw fail('Сейчас не время ходить');
      const o = b.opts && typeof b.opts === 'object' ? { mode: b.opts.mode === 'dump' ? 'dump' : 'take', demand: typeof b.opts.demand === 'string' ? b.opts.demand : undefined } : undefined;
      D.playCard(t.g, seat, String(b.card), o); me.afk = false;
      if (String(b.card) === 'JK') soundToAll(t, 'joker');
      break;
    }
    case 'chat': {
      const text = String(b.text || '').replace(/[<>&"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200);
      if (!text) throw fail('Пустое сообщение');
      t.chat.push({ seat, name: me.name, text, ts: Date.now() });
      if (t.chat.length > 300) t.chat = t.chat.slice(-300);
      break;
    }
    case 'vote':
      if (!t.started) throw fail('Игра не начата');
      D.matchCast(m, seat, !!b.yes); me.afk = false;
      break;
    case 'ready': {
      if (!t.started) break;
      const g = t.g;
      const ok = (m.stage === 'game' && (g.phase === 'roundEnd' || g.phase === 'gameEnd')) || (m.stage === 'vote' && m.vote.done);
      if (ok) { t.ready.add(seat); me.afk = false; }
      break;
    }
    case 'leave':
      leave(t, seat);
      return;
    default:
      throw fail('Неизвестное действие');
  }
  tick(t);
}

function leave(t, seat) {
  const me = t.seats[seat];
  t.clients.forEach((c) => { if (c.seat === seat) { try { c.res.end(); } catch (e) { /* закрыто */ } t.clients.delete(c); } });
  if (!t.started) {
    t.seats[seat] = null;
    const hs = humanSeats(t);
    if (!hs.length) { dropTable(t); return; }
    if (t.host === seat) t.host = hs[0];
  } else {
    me.human = false; me.connected = true; me.token = null;
    const hs = humanSeats(t);
    if (!hs.length) { dropTable(t); return; }
    if (t.host === seat) t.host = hs[0];
  }
  tick(t);
}

/* ---------- HTTP ---------- */

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.png': 'image/png' };

function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let s = '';
    req.on('data', (c) => { s += c; if (s.length > 10000) { reject(fail('Слишком большой запрос', 413)); req.destroy(); } });
    req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}); } catch (e) { reject(fail('Неверный запрос')); } });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p === '/api/ping') return json(res, 200, { ok: true });
    if (p === '/api/tables' && req.method === 'GET') return json(res, 200, { tables: listPublic() });

    if (p === '/api/create' && req.method === 'POST') {
      if (tables.size > 300) throw fail('Сервер занят, попробуйте позже', 503);
      const b = await readBody(req);
      const optional = parseOptional(b.optional);
      const t = newTable(b.name, b.public, b.bots !== false, optional);
      const seat = addHuman(t, b.name);
      t.host = seat;
      return json(res, 200, { code: t.code, token: t.seats[seat].token, seat });
    }
    if (p === '/api/join' && req.method === 'POST') {
      const b = await readBody(req);
      const t = tables.get(String(b.code || '').toUpperCase().trim());
      if (!t) throw fail('Стол с таким кодом не найден', 404);
      if (t.started) throw fail('За этим столом игра уже началась');
      const seat = addHuman(t, b.name);
      if (seat < 0) throw fail('За столом нет свободных мест');
      tick(t);
      return json(res, 200, { code: t.code, token: t.seats[seat].token, seat });
    }
    if (p === '/api/act' && req.method === 'POST') {
      const b = await readBody(req);
      const t = tables.get(String(b.code || '').toUpperCase());
      if (!t) throw fail('Стол не найден', 404);
      const seat = seatOf(t, b.token);
      if (seat < 0) throw fail('Вы не за этим столом', 403);
      try { act(t, seat, b); } catch (e) { if (!e.status) e.status = 400; throw e; }
      return json(res, 200, { ok: true });
    }
    if (p === '/api/events' && req.method === 'GET') {
      const t = tables.get(String(url.searchParams.get('code') || '').toUpperCase());
      const seat = t ? seatOf(t, url.searchParams.get('token')) : -1;
      if (!t || seat < 0) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 2000\n\n');
      const c = { seat, res };
      t.clients.add(c);
      t.seats[seat].connected = true;
      const ka = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) { /* закрыто */ } }, 20000);
      req.on('close', () => {
        clearInterval(ka);
        t.clients.delete(c);
        const s = t.seats[seat];
        if (s && s.human && ![...t.clients].some((x) => x.seat === seat)) { s.connected = false; if (tables.has(t.code)) tick(t); }
      });
      tick(t);
      return;
    }

    // Статические файлы
    const name = p === '/' ? '/index.html' : p;
    const file = name === '/engine.js' ? path.join(__dirname, 'engine.js') : path.normalize(path.join(PUBLIC_DIR, name));
    if ((name !== '/engine.js' && !file.startsWith(PUBLIC_DIR)) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Не найдено'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    json(res, e.status || 500, { error: e.status ? e.message : 'Ошибка сервера' });
    if (!e.status) console.error(e);
  }
});

// Уборка: столы, за которыми давно никого нет.
setInterval(() => {
  const now = Date.now();
  tables.forEach((t) => {
    const online = humanSeats(t).some((s) => t.seats[s].connected);
    if (!online && now - t.lastActive > 15 * 60 * 1000) dropTable(t);
  });
}, 60000).unref();

if (require.main === module) server.listen(PORT, () => console.log('Расписной покер: сервер запущен, порт ' + PORT));
module.exports = { server, tables };
