/* Расписной покер — движок правил мини-игры «Девятка».
   Чистая логика без интерфейса: работает и в браузере, и в Node (для автотестов). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Devyatka = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SUITS = ['S', 'H', 'D', 'C'];
  var SUIT_SYMBOL = { S: '♠', H: '♥', D: '♦', C: '♣' };
  var SUIT_NAME = { S: 'пик', H: 'червей', D: 'бубен', C: 'треф' };
  var RANKS = [6, 7, 8, 9, 10, 11, 12, 13, 14];
  var RANK_LABEL = { 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'В', 12: 'Д', 13: 'К', 14: 'Т' };
  var RANK_NAME = { 6: 'шестёрка', 7: 'семёрка', 8: 'восьмёрка', 9: 'девятка', 10: 'десятка', 11: 'валет', 12: 'дама', 13: 'король', 14: 'туз' };

  /* Всё, что может поменяться в правилах, собрано здесь.
     hit и miss умножаются на заказ (заказ 2, взято 2 → +200; заказ 2, взято 1 → −200).
     over — фиксированные очки за перебор, сколько бы кон ни перебрали.
     pass — очки за сдержанный пас (заказ 0, взято 0). Нарушенный пас очков не даёт и не отнимает. */
  var DEFAULT_RULES = {
    players: 4,
    rounds: 4,
    handSize: 9,
    mode: 'nine', // 'nine' = «Девятка», 'dark' = «Тёмная», 'percent' = «Проценты», 'notrump' = «Бескозырка», 'gold' = «Золото», 'silver' = «Серебро», 'misere' = «Мизер»
    points: { hit: 100, miss: -100, over: 10, pass: 5, darkBid: 3, darkHit: 300, darkMiss: -300, darkOver: 30,
      goldTrick: 100, goldZero: -500, miserClean: 500, miserOther: -300, miserTrick: -100 }
  };
  /* «Проценты»: по 4 карты, заказ 0–4, очки «Девятки» ×3, перебор +30, сдержанный пас +50. */
  var PERCENT_RULES = { handSize: 4, points: { hit: 300, miss: -300, over: 30, pass: 50, passBreak: 30 } };

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildDeck() {
    var deck = [];
    SUITS.forEach(function (s) {
      RANKS.forEach(function (r) {
        if (s === 'S' && r === 6) return; // пиковую шестёрку заменяет Джокер
        deck.push({ id: r + s, suit: s, rank: r, joker: false });
      });
    });
    deck.push({ id: 'JK', suit: null, rank: 15, joker: true });
    return deck;
  }

  function shuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function sortHand(hand) {
    var order = { S: 0, H: 1, D: 2, C: 3 };
    return hand.slice().sort(function (a, b) {
      if (a.joker) return -1;
      if (b.joker) return 1;
      if (a.suit !== b.suit) return order[a.suit] - order[b.suit];
      return b.rank - a.rank;
    });
  }

  function cardName(c) {
    if (c.joker) return 'Джокер';
    return RANK_NAME[c.rank] + ' ' + SUIT_NAME[c.suit];
  }

  function createGame(opts) {
    opts = opts || {};
    var gameMode = (opts.rules && opts.rules.mode) || DEFAULT_RULES.mode;
    var modeDefaults = gameMode === 'percent' ? PERCENT_RULES : {};
    var rules = {
      players: (opts.rules && opts.rules.players) || DEFAULT_RULES.players,
      rounds: (opts.rules && opts.rules.rounds) || DEFAULT_RULES.rounds,
      handSize: (opts.rules && opts.rules.handSize) || modeDefaults.handSize || DEFAULT_RULES.handSize,
      mode: gameMode,
      noBids: ['gold', 'silver', 'misere'].indexOf(gameMode) >= 0, // игры без заказов
      noTrump: gameMode === 'notrump' || gameMode === 'silver',     // игры без козыря
      points: Object.assign({}, DEFAULT_RULES.points, modeDefaults.points || {}, (opts.rules && opts.rules.points) || {})
    };
    var n = rules.players;
    var preset = opts.dealer === undefined ? null : opts.dealer;
    return {
      rules: rules,
      rng: opts.rng || Math.random,
      round: 0,
      dealer: preset,            // кто сдаёт в текущем круге (null, пока не сыграна раздача на туза)
      firstDealer: preset,       // кто сдавал первым: от него зависит порядок колонок чек-листа
      columns: preset === null ? [] : columnOrder(preset, n),
      drawLog: [],
      redeals: 0,
      demand: null,      // требование Джокера в текущем коне: масть или null
      hands: [],
      trumpCard: null,
      trump: null,
      bids: [],
      taken: [],
      trick: [],
      trickWinner: null,
      lastTrick: null,
      leader: 0,
      turn: 0,
      phase: 'idle', // idle | bidding | play | trickEnd | roundEnd | gameEnd
      history: [],
      totals: new Array(n).fill(0)
    };
  }

  /* Порядок колонок чек-листа и порядок хода: первым идёт игрок, следующий за сдающим
     по часовой стрелке (его колонка первая), сдающий первого круга — в последней колонке. */
  function columnOrder(dealer, n) {
    var cols = [];
    for (var i = 1; i <= n; i++) cols.push((dealer + i) % n);
    return cols;
  }

  /* Раздача на туза: карты открываются по одной, начиная со случайного игрока.
     Кому первому попался туз, тот сдаёт. */
  function drawForDealer(g) {
    var n = g.rules.players;
    var deck = shuffle(buildDeck(), g.rng);
    var start = Math.floor(g.rng() * n);
    var log = [], dealer = null;
    for (var i = 0; i < deck.length; i++) {
      var seat = (start + i) % n;
      log.push({ seat: seat, card: deck[i] });
      if (!deck[i].joker && deck[i].rank === 14) { dealer = seat; break; }
    }
    g.drawLog = log;
    g.dealer = dealer;
    g.firstDealer = dealer;
    g.columns = columnOrder(dealer, n);
    return g;
  }

  function startRound(g) {
    var n = g.rules.players;
    if (g.phase !== 'idle' && g.phase !== 'roundEnd') throw new Error('Круг ещё не закончен');
    if (g.dealer === null) throw new Error('Сначала нужна раздача на туза');
    if (g.round > 0) g.dealer = (g.dealer + 1) % n;
    g.round++;
    // Козырь — последняя карта раздачи («Проценты»: верхняя карта остатка колоды). Если это Джокер, колоду раздают заново.
    var deck, pct = g.rules.mode === 'percent', nt = g.rules.noTrump;
    var trumpIdx = pct ? n * g.rules.handSize : 35;
    g.redeals = 0;
    for (;;) {
      deck = shuffle(buildDeck(), g.rng);
      if (pct || nt || !deck[trumpIdx].joker) break; // «Бескозырка»: козыря нет, перераздач нет; // «Проценты»: Джокер сверху — круг без козыря, перераздачи нет
      g.redeals++;
    }
    g.hands = [];
    for (var s = 0; s < n; s++) g.hands.push([]);
    // Раздача по одной карте, начиная с игрока слева от сдающего.
    // Последняя карта колоды достаётся сдающему и открывается: она задаёт козырь.
    var dealCount = pct ? n * g.rules.handSize : deck.length;
    for (var i = 0; i < dealCount; i++) g.hands[(g.dealer + 1 + i) % n].push(deck[i]);
    g.hands = g.hands.map(sortHand);
    // «Бескозырка»: козыря нет все 4 круга, последняя карта достаётся сдающему и никому не показывается.
    g.trumpCard = nt ? null : deck[trumpIdx];
    g.trump = nt ? null : g.trumpCard.suit;
    g.bids = new Array(n).fill(null);
    g.taken = new Array(n).fill(0);
    g.trick = [];
    g.demand = null;
    g.trickWinner = null;
    g.lastTrick = null;
    g.leader = (g.dealer + 1) % n;
    g.turn = g.leader;
    if (g.rules.noBids) {
      // «Золото», «Серебро», «Мизер»: заказов нет, сразу идёт игра.
      g.phase = 'play';
    } else if (g.rules.mode === 'dark') {
      // «Тёмная»: торгов нет, у каждого заказ 3, первым ходит игрок слева от сдающего.
      g.bids = new Array(n).fill(g.rules.points.darkBid);
      g.phase = 'play';
    } else {
      g.phase = 'bidding';
    }
    return g;
  }

  /* Последний заказывающий (сдающий) не вправе сделать заказ, при котором сумма всех заказов
     равна 9. Если у остальных в сумме 9, ему нельзя пасовать: это «обязон». */
  function forbiddenBid(g, seat) {
    var others = g.bids.filter(function (b, i) { return i !== seat; });
    if (others.some(function (b) { return b === null; })) return null;
    var sum = others.reduce(function (a, b) { return a + b; }, 0);
    var f = g.rules.handSize - sum;
    return f >= 0 ? f : null;
  }

  function legalBids(g, seat) {
    var f = forbiddenBid(g, seat);
    var all = [];
    for (var b = 0; b <= g.rules.handSize; b++) if (b !== f) all.push(b);
    return all;
  }

  function placeBid(g, seat, bid) {
    if (g.phase !== 'bidding') throw new Error('Сейчас не время заказов');
    if (seat !== g.turn) throw new Error('Сейчас не очередь этого игрока');
    if (!Number.isInteger(bid) || bid < 0 || bid > g.rules.handSize) throw new Error('Заказ вне диапазона');
    if (legalBids(g, seat).indexOf(bid) < 0) throw new Error('Такой заказ запрещён: сумма заказов не может быть ' + g.rules.handSize);
    g.bids[seat] = bid;
    if (g.bids.every(function (b) { return b !== null; })) {
      g.phase = 'play';
      g.turn = g.leader;
    } else {
      g.turn = (g.turn + 1) % g.rules.players;
    }
  }

  /* Какие карты игрок вправе сыграть прямо сейчас.
     Масть обязательна; нет масти — обязательно козырь; нет и козыря — любая карта.
     Джокер можно сыграть в любой момент. Если ход начат Джокером, масть не задана. */
  function legalCards(g, seat) {
    if (g.phase !== 'play' || seat !== g.turn) return [];
    var hand = g.hands[seat];
    if (g.trick.length === 0) return hand.slice();
    var first = g.trick[0];
    if (first.card.joker && first.jokerMode !== 'dump') {
      // Джокер без требования: масть не задана. С требованием: каждый обязан сыграть
      // самую старшую свою карту названной масти; нет такой масти — действуют обычные правила.
      if (!g.demand) return hand.slice();
      var ofSuit = hand.filter(function (c) { return !c.joker && c.suit === g.demand; });
      if (ofSuit.length) {
        return [ofSuit.reduce(function (a, c) { return c.rank > a.rank ? c : a; })];
      }
      if (g.trump && g.demand !== g.trump) {
        var tr = hand.filter(function (c) { return !c.joker && c.suit === g.trump; });
        if (tr.length) return tr;
      }
      return hand.slice();
    }
    // Масть кона задаёт первая обычная карта. Если Джокер ходил подсунутым, следующий игрок
    // ходит свободно, и его карта задаёт масть для остальных.
    var ledEntry = g.trick.find(function (t) { return !t.card.joker; });
    if (!ledEntry) return hand.slice();
    var led = ledEntry.card;
    var jokers = hand.filter(function (c) { return c.joker; });
    var follow = hand.filter(function (c) { return !c.joker && c.suit === led.suit; });
    if (follow.length) return follow.concat(jokers);
    if (g.trump) {
      var trumps = hand.filter(function (c) { return !c.joker && c.suit === g.trump; });
      if (trumps.length) return trumps.concat(jokers);
    }
    return hand.slice();
  }

  /* Кто сейчас берёт кон среди сыгранных карт (работает и для неполного кона). */
  function trickWinner(trick, trump) {
    // Джокер «берёт» кон сильнее всех карт; «подсунутый» Джокер в споре не участвует.
    var j = trick.find(function (t) { return t.card.joker && t.jokerMode !== 'dump'; });
    if (j) return j.seat;
    var firstNormal = trick.find(function (t) { return !t.card.joker; });
    if (!firstNormal) return trick[0].seat;
    var led = firstNormal.card.suit;
    var best = null;
    trick.forEach(function (t) {
      var c = t.card;
      if (c.joker) return;
      var isTrump = !!trump && c.suit === trump;
      if (!isTrump && c.suit !== led) return; // сброс чужой масти не берёт кон
      if (!best) { best = t; return; }
      var bestTrump = !!trump && best.card.suit === trump;
      if (isTrump && !bestTrump) best = t;
      else if (isTrump === bestTrump && c.suit === best.card.suit && c.rank > best.card.rank) best = t;
    });
    return best.seat;
  }

  /* opts нужны только Джокеру: { mode: 'take' | 'dump', demand: масть | null }.
     take — Джокер берёт кон, dump — подсунут и кон не берёт.
     Джокер можно сыграть по своему усмотрению и первым ходом тоже: взять кон (при этом можно
     потребовать у остальных старшую карту масти) или подсунуть, чтобы кон не брать. */
  function playCard(g, seat, cardId, opts) {
    var legal = legalCards(g, seat);
    var card = legal.find(function (c) { return c.id === cardId; });
    if (!card) throw new Error('Эту карту сейчас играть нельзя: ' + cardId);
    var entry = { seat: seat, card: card };
    if (card.joker) {
      opts = opts || {};
      var mode = opts.mode || 'take';
      if (mode !== 'take' && mode !== 'dump') throw new Error('Неизвестный способ игры Джокером');
      if (opts.demand && mode !== 'take') throw new Error('Требование ставят только Джокером, который берёт кон');
      if (g.trick.length === 0) {
        if (opts.demand && SUITS.indexOf(opts.demand) < 0) throw new Error('Неизвестная масть требования');
        g.demand = opts.demand || null;
      } else if (opts.demand) {
        throw new Error('Требовать можно только ходом Джокера');
      }
      entry.jokerMode = mode;
    }
    g.hands[seat] = g.hands[seat].filter(function (c) { return c.id !== cardId; });
    g.trick.push(entry);
    if (g.trick.length === g.rules.players) {
      g.trickWinner = trickWinner(g.trick, g.trump);
      g.phase = 'trickEnd';
    } else {
      g.turn = (g.turn + 1) % g.rules.players;
    }
    return card;
  }

  /* Заказ больше нуля. Сдержал: +100 за каждый заказанный кон. Недобор: −100 за каждый
     заказанный кон. Перебор: только +10, сколько бы ни перебрал.
     Пас (заказ 0). Сдержал: +5. Взял хотя бы кон: очки не меняются. */
  function scoreRound(bid, taken, points, mode) {
    if (mode === 'dark') {
      // Ровно 3 — +300, меньше — −300, больше — перебор, фиксированно +30.
      return taken === points.darkBid ? points.darkHit : taken < points.darkBid ? points.darkMiss : points.darkOver;
    }
    if (bid === 0) return taken === 0 ? points.pass : (points.passBreak || 0); // «Проценты»: нарушенный пас = +30, как перебор
    if (taken === bid) return points.hit * bid;
    if (taken < bid) return points.miss * bid;
    return points.over;
  }

  /* Игры без заказов. Очки за круг считаются по числу взятых конов; в интерфейсе их показывают
     только в конце 4 кругов.
     «Золото» и «Серебро»: +100 за каждый кон, ни одного кона — −500.
     «Мизер»: у кого нет ни одного кона — +500, все остальные — по −300 (фиксированно);
     если чистых игроков нет, каждый кон стоит −100. */
  function scoreNoBid(mode, taken, points) {
    if (mode === 'misere') {
      var anyClean = taken.some(function (t) { return t === 0; });
      return taken.map(function (t) {
        if (anyClean) return t === 0 ? points.miserClean : points.miserOther;
        return t * points.miserTrick;
      });
    }
    return taken.map(function (t) { return t === 0 ? points.goldZero : t * points.goldTrick; });
  }

  function finishRound(g) {
    var n = g.rules.players;
    var pts = [];
    var noB = g.rules.noBids ? scoreNoBid(g.rules.mode, g.taken, g.rules.points) : null;
    for (var s = 0; s < n; s++) {
      pts.push(noB ? noB[s] : scoreRound(g.bids[s], g.taken[s], g.rules.points, g.rules.mode));
      g.totals[s] += pts[s];
    }
    g.history.push({
      round: g.round,
      dealer: g.dealer,
      trump: g.trump,
      bids: g.bids.slice(),
      taken: g.taken.slice(),
      points: pts
    });
    g.phase = g.round >= g.rules.rounds ? 'gameEnd' : 'roundEnd';
  }

  function collectTrick(g) {
    if (g.phase !== 'trickEnd') throw new Error('Кон ещё не завершён');
    var w = g.trickWinner;
    g.taken[w]++;
    g.lastTrick = { cards: g.trick.slice(), winner: w };
    g.trick = [];
    g.demand = null;
    g.trickWinner = null;
    if (g.hands.every(function (h) { return h.length === 0; })) {
      finishRound(g);
    } else {
      g.leader = w;
      g.turn = w;
      g.phase = 'play';
    }
  }

  function standings(g) {
    var list = g.totals.map(function (t, seat) { return { seat: seat, total: t }; });
    list.sort(function (a, b) { return b.total - a.total || a.seat - b.seat; });
    var place = 0, prev = null;
    list.forEach(function (row, i) {
      if (row.total !== prev) { place = i + 1; prev = row.total; }
      row.place = place;
    });
    return list;
  }

  /* ---------- Простой ИИ ---------- */

  function strength(c, g) {
    if (c.joker) return 100;
    if (g.trump && c.suit === g.trump) return 30 + c.rank;
    return c.rank;
  }

  function botBid(g, seat) {
    var est = 0;
    g.hands[seat].forEach(function (c) {
      if (c.joker) { est += 1; return; }
      if (g.trump && c.suit === g.trump) {
        est += { 14: 0.95, 13: 0.8, 12: 0.6, 11: 0.45, 10: 0.35, 9: 0.25 }[c.rank] || 0.15;
      } else {
        est += { 14: 0.75, 13: 0.4, 12: 0.15 }[c.rank] || 0;
      }
    });
    est += (g.rng() - 0.5) * 0.6;
    var want = Math.max(0, Math.min(g.rules.handSize, Math.round(est)));
    var legal = legalBids(g, seat);
    if (legal.indexOf(want) >= 0) return want;
    legal.sort(function (a, b) { return Math.abs(a - est) - Math.abs(b - est) || a - b; });
    return legal[0];
  }

  /* Какую масть потребовать Джокером: ту, где у бота самая высокая карта. */
  function botDemand(g, seat) {
    var best = null, bestScore = -1;
    SUITS.forEach(function (s) {
      var ranks = g.hands[seat].filter(function (c) { return !c.joker && c.suit === s; }).map(function (c) { return c.rank; });
      var score = ranks.length ? Math.max.apply(null, ranks) : 0;
      if (s === g.trump) score += 0.5;
      if (score > bestScore) { best = s; bestScore = score; }
    });
    return best;
  }

  /* Возвращает { card, opts }: opts заполнены только если сыгран Джокер. */
  function botPlay(g, seat) {
    var legal = legalCards(g, seat);
    if (!legal.length) throw new Error('У бота нет допустимых карт');
    // «Золото», «Серебро»: нужны все коны. «Мизер»: коны брать не нужно. Иначе — по заказу.
    var wantWin = g.rules.mode === 'misere' ? false : g.rules.noBids ? true : (g.bids[seat] - g.taken[seat]) > 0;
    var jk = legal.find(function (c) { return c.joker; });
    var byStrength = legal.filter(function (c) { return !c.joker; })
      .sort(function (a, b) { return strength(a, g) - strength(b, g); });
    if (g.trick.length === 0) {
      if (wantWin) {
        // Нужен кон и есть Джокер: иногда ходим им с требованием старшей карты выбранной масти.
        if (jk && g.rng() < 0.4) return { card: jk, opts: { mode: 'take', demand: botDemand(g, seat) } };
        if (byStrength.length) return { card: byStrength[byStrength.length - 1] };
        return { card: jk, opts: { mode: 'take', demand: botDemand(g, seat) } };
      }
      if (jk && g.rng() < 0.1) return { card: jk, opts: { mode: 'dump' } };
      if (byStrength.length) return { card: byStrength[0] };
      return { card: jk, opts: { mode: 'dump' } };
    }
    var winning = byStrength.filter(function (c) {
      return trickWinner(g.trick.concat([{ seat: seat, card: c }]), g.trump) === seat;
    });
    var losing = byStrength.filter(function (c) { return winning.indexOf(c) === -1; });
    if (wantWin) {
      if (winning.length) return { card: winning[0] };
      if (jk) return { card: jk, opts: { mode: 'take' } };
      return { card: byStrength[0] };
    }
    if (losing.length) return { card: losing[losing.length - 1] };
    if (jk) return { card: jk, opts: { mode: 'dump' } };
    return { card: byStrength[0] };
  }


  /* ---------- Полная партия «Расписного покера» ----------
     4 обязательные игры (всегда одни и те же, в одном порядке) → 2 игры на выбор →
     голосование за контрольную игру → (контрольная «Проценты» на 1 круг).
     Итог — сумма очков по всем сыгранным играм. */
  var MATCH_PLAN = ['nine', 'dark', 'percent', 'notrump'];
  var MATCH_OPTIONAL = ['gold', 'silver', 'misere'];
  function isHuman(m, v) { return v !== 'comp' && (m.humans || [0]).indexOf(v) >= 0; }

  function gameRules(mode) { return mode === 'control' ? { mode: 'percent', rounds: 1 } : { mode: mode }; }

  function createMatch(opts) {
    opts = opts || {};
    return {
      rng: opts.rng || Math.random,
      firstDealer: opts.dealer === undefined ? null : opts.dealer,
      humans: opts.humans || [0],  // места, за которыми сидят живые люди; остальные — боты
      stage: 'draw',            // draw | game | elim | vote | done
      plan: MATCH_PLAN.slice(),
      picks: [],                // две игры на выбор, которые остались после голосования (в порядке списка)
      games: [],                // сыгранные игры: { mode, totals, history }
      totals: [0, 0, 0, 0],
      current: null, mode: null, recorded: null, vote: null, elim: null
    };
  }

  /* Раздача на туза один раз на всю партию. Каждая новая игра начинается с того же сдающего:
     за 4 круга сдающий проходит все 4 места и возвращается к первому. */
  function matchStartGame(m, mode) {
    var g = createGame({ rules: gameRules(mode), rng: m.rng, dealer: m.firstDealer });
    startRound(g);
    m.current = g; m.mode = mode; m.stage = 'game';
    return g;
  }

  function matchFinishGame(m) {
    var g = m.current;
    if (!g || g.phase !== 'gameEnd' || m.recorded === g) return m;
    m.games.push({ mode: m.mode, totals: g.totals.slice(), history: g.history.slice() });
    for (var s = 0; s < m.totals.length; s++) m.totals[s] += g.totals[s];
    m.recorded = g;
    return m;
  }

  /* Из «Золота», «Серебра» и «Мизера» играются только две. Какую убрать, решает общее голосование:
     4 игрока и компьютер, у каждого один голос «убрать». Убирается игра с наибольшим числом
     голосов; если лидеров несколько, случайно выбирает один из них компьютер (rng).
     Оставшиеся две играются в порядке списка: «Золото», «Серебро», «Мизер».
     Боты и компьютер голосуют случайно, голос игрока ставится через matchElimCast. */
  var ELIM_VOTERS = [0, 1, 2, 3, 'comp'];

  function pickRandom(list, rng) { return list[Math.floor(rng() * list.length)]; }

  function matchPrepareElim(m) {
    m.elim = { votes: {}, counts: {}, removed: null, tie: false, tied: [], done: false };
    ELIM_VOTERS.forEach(function (v) {
      if (!isHuman(m, v)) m.elim.votes[v] = pickRandom(MATCH_OPTIONAL, m.rng);
    });
    m.stage = 'elim';
    return m;
  }

  function matchElimResolve(m) {
    var e = m.elim;
    if (ELIM_VOTERS.some(function (v) { return e.votes[v] === undefined; })) return;
    MATCH_OPTIONAL.forEach(function (k) { e.counts[k] = 0; });
    ELIM_VOTERS.forEach(function (v) { e.counts[e.votes[v]]++; });
    var top = Math.max.apply(null, MATCH_OPTIONAL.map(function (k) { return e.counts[k]; }));
    e.tied = MATCH_OPTIONAL.filter(function (k) { return e.counts[k] === top; });
    e.tie = e.tied.length > 1;
    e.removed = e.tie ? pickRandom(e.tied, m.rng) : e.tied[0];
    m.picks = MATCH_OPTIONAL.filter(function (k) { return k !== e.removed; });
    e.done = true;
  }

  function matchElimCast(m, seat, game) {
    var e = m.elim;
    if (m.stage !== 'elim' || !e || e.done) throw new Error('Голосование уже закончено');
    if (ELIM_VOTERS.indexOf(seat) < 0) throw new Error('Этот участник не голосует');
    if (MATCH_OPTIONAL.indexOf(game) < 0) throw new Error('Такой игры нет в списке');
    e.votes[seat] = game;
    matchElimResolve(m);
    return m;
  }

  function matchElimNext(m) {
    if (m.stage !== 'elim' || !m.elim || !m.elim.done) throw new Error('Голосование не закончено');
    matchStartGame(m, m.picks[0]);
    return m;
  }

  function matchNext(m) {
    matchFinishGame(m);
    var played = m.games.length;
    if (played < 4) { matchStartGame(m, m.plan[played]); return m; }
    if (played === 4) {
      if (m.picks.length < 2) { matchPrepareElim(m); return m; }
      matchStartGame(m, m.picks[0]); return m;
    }
    if (played === 5) { matchStartGame(m, m.picks[1]); return m; }
    if (played === 6) { matchPrepareVote(m); return m; }
    m.stage = 'done';
    return m;
  }

  function matchLeaders(totals) {
    var mx = Math.max.apply(null, totals), out = [];
    totals.forEach(function (t, s) { if (t === mx) out.push(s); });
    return out;
  }

  /* Бот голосует «за» чаще, чем сильнее отстаёт от лидера. */
  function matchBotVote(m, seat) {
    var gap = Math.max.apply(null, m.totals) - m.totals[seat];
    var p = Math.max(0.3, Math.min(0.95, 0.3 + gap / 1000));
    return m.rng() < p;
  }

  /* Голосуют все, кроме игрока (игроков) на первом месте. Боты голосуют сразу, их голоса
     открываются вместе с итогом. Большинство «за» — контрольная игра будет; при равенстве — нет. */
  function matchPrepareVote(m) {
    var leaders = matchLeaders(m.totals), voters = [];
    for (var s = 0; s < m.totals.length; s++) if (leaders.indexOf(s) < 0) voters.push(s);
    m.vote = { leaders: leaders, voters: voters, votes: {}, done: false, play: false, yes: 0, no: 0 };
    m.stage = 'vote';
    voters.forEach(function (s) { if (!isHuman(m, s)) m.vote.votes[s] = matchBotVote(m, s); });
    matchTryResolve(m);
    return m;
  }

  function matchTryResolve(m) {
    var v = m.vote;
    if (v.done) return;
    if (!v.voters.every(function (s) { return v.votes[s] !== undefined; })) return;
    v.yes = v.voters.filter(function (s) { return v.votes[s]; }).length;
    v.no = v.voters.length - v.yes;
    v.play = v.yes > v.no;
    v.done = true;
  }

  function matchCast(m, seat, yes) {
    var v = m.vote;
    if (m.stage !== 'vote' || !v || v.done) throw new Error('Голосование уже закончено');
    if (v.voters.indexOf(seat) < 0) throw new Error('Этот игрок не голосует');
    v.votes[seat] = !!yes;
    matchTryResolve(m);
    return m;
  }

  function matchAfterVote(m) {
    if (m.stage !== 'vote' || !m.vote || !m.vote.done) throw new Error('Голосование не закончено');
    if (m.vote.play) matchStartGame(m, 'control'); else m.stage = 'done';
    return m;
  }

  return {
    SUITS: SUITS, SUIT_SYMBOL: SUIT_SYMBOL, SUIT_NAME: SUIT_NAME, RANK_LABEL: RANK_LABEL,
    DEFAULT_RULES: DEFAULT_RULES, PERCENT_RULES: PERCENT_RULES,
    mulberry32: mulberry32, buildDeck: buildDeck, cardName: cardName,
    createGame: createGame, drawForDealer: drawForDealer, columnOrder: columnOrder,
    startRound: startRound, placeBid: placeBid, legalBids: legalBids, forbiddenBid: forbiddenBid,
    legalCards: legalCards, trickWinner: trickWinner, playCard: playCard,
    collectTrick: collectTrick, scoreRound: scoreRound, standings: standings,
    botBid: botBid, botPlay: botPlay, scoreNoBid: scoreNoBid,
    MATCH_PLAN: MATCH_PLAN, MATCH_OPTIONAL: MATCH_OPTIONAL, createMatch: createMatch, matchStartGame: matchStartGame,
    matchFinishGame: matchFinishGame, matchNext: matchNext, matchElimCast: matchElimCast, matchElimNext: matchElimNext, matchLeaders: matchLeaders,
    matchCast: matchCast, matchAfterVote: matchAfterVote, matchBotVote: matchBotVote, pickRandom: pickRandom
  };
});
