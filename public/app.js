(function () {
'use strict';
var D = window.Devyatka;
var NAMES = ['Вы', 'Лена', 'Макс', 'Саша'];
var ME = 0, BOTS = [false, true, true, true], online = null;
function rel(s) { return (s - ME + 4) % 4; }
var POS = ['b', 'l', 't', 'r'];
var g = null, timer = null, drawK = null, jokerPick = false, mode = 'nine', match = null;
var sheetOpen = false, flights = [], dealing = false, roundKey = null, scrollKey = null;
var REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
var MODE_NAME = { nine: 'Девятка', dark: 'Тёмная', percent: 'Проценты', notrump: 'Бескозырка', gold: 'Золото', silver: 'Серебро', misere: 'Мизер', control: 'Контрольная' };
var NOBID = { gold: 1, silver: 1, misere: 1 };
var GOAL = { gold: 'Цель: взять как можно больше конов. Каждый кон +100, ни одного — −500', silver: 'Цель: взять как можно больше конов. Каждый кон +100, ни одного — −500', misere: 'Цель: не брать конов. Без конов +500, остальные −300' };

/* ---------- Правила игр ---------- */
var RULES = {
  nine: {
    title: 'Девятка',
    html: '<h3>Колода и игроки</h3>' +
      '<ul><li>Четыре игрока, колода из 36 карт, вместо пиковой шестёрки — Джокер.</li></ul>' +
      '<h3>Раздача и козырь</h3>' +
      '<ul><li>Первого сдающего определяет раздача на туза: карты открываются по одной, кому первому попался туз, тот сдаёт.</li>' +
      '<li>Дальше сдающий меняется по часовой стрелке каждый круг, вместе с ним меняются первый ходящий и порядок заказов.</li>' +
      '<li>Каждому по 9 карт. Козырь задаёт последняя карта раздачи, она открывается. Если это Джокер, колоду раздают заново.</li></ul>' +
      '<h3>Ход игры</h3>' +
      '<ul><li>Игра идёт по часовой стрелке. После раздачи первым ходит игрок рядом со сдающим, дальше всегда первым ходит тот, кто взял прошлый кон.</li>' +
      '<li>Нужно ответить в масть. Нет масти: обязательно бить козырем, и кон берёт старший козырь. Нет и козыря: сбросить любую карту.</li></ul>' +
      '<h3>Заказ и очки</h3>' +
      '<ul><li>Заказ: сколько конов возьмёшь. Первым заказывает тот, кто ходит первым, сдающий заказывает последним.</li>' +
      '<li>Сдержал заказ (взял ровно столько): <strong>+100</strong> за каждый заказанный кон.</li>' +
      '<li>Недобор: <strong>−100</strong> за каждый заказанный кон.</li>' +
      '<li>Перебор: всего <strong>+30</strong>, сколько бы ни перебрал.</li>' +
      '<li>Заказ 0 — это пас. Сдержал пас (не взял ни одного кона): <strong>+50</strong>. Взял кон или больше: очки остаются прежними.</li>' +
      '<li><strong>Обязон:</strong> сдающий (он заказывает последним) не может сделать заказ, при котором сумма всех заказов равна 9. Если у остальных троих в сумме 9, ему нельзя пасовать, он обязан заказать хотя бы один кон.</li></ul>' +
      '<h3>Джокер</h3>' +
      '<ul><li>Джокер игрок использует по своему усмотрению, в любой момент.</li>' +
      '<li>Он может <strong>бить</strong> (взять кон), <strong>подсунуть</strong> (кон не берёт) или, ходя им первым, поставить <strong>требование</strong>: остальные обязаны сыграть свою старшую карту названной масти. Нет такой масти: надо бить козырем, иначе любая карта.</li></ul>' +
      '<h3>Круги</h3>' +
      '<ul><li>Кон: по одной карте от каждого. 9 конов составляют круг, кругов 4.</li></ul>'
  },
  dark: {
    title: 'Тёмная',
    html: '<h3>Что отличается от «Девятки»</h3>' +
      '<ul><li>Торгов нет. В начале каждого круга у каждого игрока автоматически заказ <strong>3</strong>. Свои карты вы видите.</li>' +
      '<li>Взяли ровно 3 кона: <strong>+300</strong>. Меньше 3: <strong>−300</strong>. Больше 3 (перебор): фиксированно <strong>+30</strong>.</li>' +
      '<li>Пас и обязон не используются.</li></ul>' +
      '<h3>Общее</h3>' +
      '<ul><li>Раздача, козырь, ход, Джокер, 4 круга и смена сдающего те же, что в «Девятке».</li>' +
      '<li>Первым ходит игрок слева от сдающего.</li></ul>'
  },
  percent: {
    title: 'Проценты',
    html: '<h3>Что отличается от «Девятки»</h3>' +
      '<ul><li>Каждому по <strong>4 карты</strong>. Из оставшейся колоды сверху берётся одна карта и открыто кладётся на неё: она задаёт козырную масть. Эта карта никому не достаётся.</li>' +
      '<li>В круге 4 кона, заказ от 0 до 4. Сумма заказов у сдающего не может быть равна 4 (обязон).</li>' +
      '<li>Очки как в «Девятке», но <strong>×3</strong>: выполнил заказ <strong>+300</strong> за каждый заказанный кон, недобор <strong>−300</strong> за каждый заказанный кон.</li>' +
      '<li>Перебор: фиксированно <strong>+90</strong>. Сдержанный пас: фиксированно <strong>+150</strong>. Нарушенный пас: фиксированно <strong>+30</strong>.</li></ul>' +
      '<h3>Общее</h3>' +
      '<ul><li>Ход, Джокер, 4 круга и смена сдающего те же, что в «Девятке». Первым ходит игрок слева от сдающего.</li>' +
      '<li>Если сверху колоды оказался Джокер, круг бескозырный: козыря нет, перераздачи нет.</li></ul>'
  },
  notrump: {
    title: 'Бескозырка',
    html: '<h3>Что отличается от «Девятки»</h3>' +
      '<ul><li>Козырной масти нет все 4 круга. При раздаче последняя карта не открывается и никому не показывается, она просто достаётся сдающему.</li>' +
      '<li>Самая сильная карта в игре — Джокер. Дальше по старшинству: старшая карта бьёт младшую в масти кона.</li>' +
      '<li>Нужно отвечать в масть. Нет масти: сбрасывается любая карта, она кон не берёт. Кон берёт старшая карта масти, с которой пошли.</li></ul>' +
      '<h3>Общее</h3>' +
      '<ul><li>Заказы, обязон и очки те же, что в «Девятке»: 9 карт, заказ 0–9, +100 за каждый заказанный кон, −100 за недобор, перебор +30, сдержанный пас +50.</li>' +
      '<li>Ход, Джокер (бить, подсунуть, требование), 4 круга и смена сдающего те же. Первым ходит игрок слева от сдающего.</li></ul>'
  },
  gold: {
    title: 'Золото',
    html: '<h3>Что отличается от «Девятки»</h3>' +
      '<ul><li>Заказов нет. Задача: взять как можно больше конов.</li>' +
      '<li>Каждый кон <strong>+100</strong>. Если за круг не взят ни одного кона: <strong>−500</strong> (фиксированно).</li>' +
      '<li>Козырь есть и определяется как в «Девятке». Если последней картой оказался Джокер, колоду раздают заново.</li>' +
      '<li>В чек-листе для каждого игрока записано число взятых конов. Очки показываются в конце 4 кругов.</li></ul>' +
      '<h3>Общее</h3>' +
      '<ul><li>Ход, Джокер (бить, подсунуть, требование), 4 круга и смена сдающего те же.</li></ul>'
  },
  silver: {
    title: 'Серебро',
    html: '<h3>Что отличается от «Бескозырки»</h3>' +
      '<ul><li>Заказов нет. Козыря нет все 4 круга, старший — Джокер, дальше старшая карта масти.</li>' +
      '<li>Задача и подсчёт те же, что в «Золоте»: каждый кон <strong>+100</strong>, круг без конов <strong>−500</strong>. Очки показываются в конце 4 кругов.</li></ul>'
  },
  misere: {
    title: 'Мизер',
    html: '<h3>Что отличается от «Девятки»</h3>' +
      '<ul><li>Заказов нет. Задача: не взять ни одного кона или взять как можно меньше. Козырь есть, как в «Девятке» (Джокер последней картой — перераздача).</li>' +
      '<li>Кто доиграл круг без единого кона: <strong>+500</strong>. Все остальные: <strong>−300</strong> (фиксированно).</li>' +
      '<li>В чек-листе, как в «Золоте» и «Серебре», записаны коны. Очки показываются в конце 4 кругов.</li></ul>' +
      '<h3>Нюансы</h3>' +
      '<ul><li>Если в круге никто не остался без конов, каждый кон стоит <strong>−100</strong> (число взятых конов × −100). Если чистых игроков двое и больше, каждый получает +500.</li>' +
      '<li>Если есть хотя бы один чистый игрок, у остальных всегда −300, сколько бы конов они ни взяли.</li>' +
      '<li>Джокер в «Мизере» можно подсунуть, чтобы не брать кон.</li></ul>'
  },
  control: {
    title: 'Контрольная игра',
    html: '<p>Это «Проценты» ровно на <strong>один круг</strong>: по 4 карты, открытая верхняя карта колоды задаёт козырь (Джокер сверху — бескозырный круг), заказ 0–4, очки ×3, перебор +90, пас +150, нарушенный пас +30.</p>' +
      '<p>Играется только если за неё проголосовало большинство.</p>'
  }
};

function openRulesList() {
  $('rulesModal').hidden = false;
}
function closeRulesList() {
  $('rulesModal').hidden = true;
}
function openRulesContent(game) {
  var r = RULES[game];
  if (!r) return;
  $('rulesTitle').textContent = r.title;
  $('rulesText').innerHTML = r.html;
  $('rulesContent').hidden = false;
}
function closeRulesContent() {
  $('rulesContent').hidden = true;
}

/* ---------- Настройки внешнего вида и звука ---------- */
var SETTINGS = { felt: 'green', deck: 'classic', music: false, jokerSound: true, cardSound: true, dealSound: true };
var FELTS = ['green', 'blue', 'cherry', 'violet', 'graphite'];
var DECKS = ['classic', 'vintage', 'aurora', 'royal'];
function loadSettings() {
  try {
    var s = JSON.parse(lsGet('rp-settings') || '{}');
    SETTINGS.felt = FELTS.indexOf(s.felt) >= 0 ? s.felt : 'green';
    SETTINGS.deck = DECKS.indexOf(s.deck) >= 0 ? s.deck : 'classic';
    SETTINGS.jokerSound = s.jokerSound !== false;
    SETTINGS.cardSound = s.cardSound !== false;
    SETTINGS.dealSound = s.dealSound !== false;
    SETTINGS.music = s.music === true;
  } catch (e) { }
}
function saveSettings() { lsSet('rp-settings', JSON.stringify({ felt: SETTINGS.felt, deck: SETTINGS.deck, jokerSound: SETTINGS.jokerSound, cardSound: SETTINGS.cardSound, dealSound: SETTINGS.dealSound, music: SETTINGS.music })); }
function applyTheme() {
  document.documentElement.setAttribute('data-felt', SETTINGS.felt);
  document.documentElement.setAttribute('data-deck', SETTINGS.deck);
}
/* ---------- Звук (Web Audio, без внешних файлов) ---------- */
var audioCtx = null, musicOn = false, musicNodes = null, musicStack = 0;
function ensureAudio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  } catch (e) { return null; }
}
/* Белый шум для «бумажных» звуков: шлепок карты и шелест колоды. Буфер создаётся один раз. */
var noiseBuf = null;
function createNoiseBuffer(ctx) {
  try {
    var len = Math.floor(ctx.sampleRate * 0.25); /* 250 мс хватает для всех эффектов */
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  } catch (e) { return null; }
}
function getNoise(ctx) {
  if (!noiseBuf) noiseBuf = createNoiseBuffer(ctx);
  return noiseBuf;
}
function playJokerSound() {
  if (!SETTINGS.jokerSound) return;
  var ctx = ensureAudio(); if (!ctx) return;
  try {
    var t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + i * 0.055);
      g.gain.linearRampToValueAtTime(0.22, t + i * 0.055 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.38);
      o.connect(g); g.connect(ctx.destination);
      o.start(t + i * 0.055); o.stop(t + i * 0.055 + 0.42);
    });
  } catch (e) { }
}
/* Шлепок карты о стол: шум с мягким фильтром + низкий тональный «корпус». */
function playCardSound() {
  if (!SETTINGS.cardSound) return;
  var ctx = ensureAudio(); if (!ctx) return;
  try {
    var nb = getNoise(ctx); if (!nb) return;
    var t = ctx.currentTime;
    var src = ctx.createBufferSource();
    src.buffer = nb;
    var f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 2000; f.Q.value = 0.7;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start(t); src.stop(t + 0.09);
    /* тональное «тело» шлепка */
    var o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine'; o.frequency.value = 180;
    og.gain.setValueAtTime(0.09, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    o.connect(og); og.connect(ctx.destination);
    o.start(t); o.stop(t + 0.05);
  } catch (e) { }
}
/* Шелест раздачи: серия коротких шумовых импульсов — быстрое перелистывание колоды. */
function playDealSound() {
  if (!SETTINGS.dealSound) return;
  var ctx = ensureAudio(); if (!ctx) return;
  try {
    var nb = getNoise(ctx); if (!nb) return;
    var t0 = ctx.currentTime;
    for (var i = 0; i < 9; i++) {
      var t = t0 + i * 0.035;
      var src = ctx.createBufferSource();
      src.buffer = nb;
      var f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 3000 + (i % 5) * 500;
      f.Q.value = 1.2;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.08, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 0.025);
      src.connect(f); f.connect(g); g.connect(ctx.destination);
      src.start(t); src.stop(t + 0.03);
    }
  } catch (e) { }
}
/* Фоновая музыка: тихое спокойное арпеджио (Am – F – C – G) с мягким басом.
   Первая нота звучит сразу и заметно, дальше мелодия тихо раскачивается на фоне. */
var MUSIC_VOLUME = 0.5;
function startMusic() {
  var ctx = ensureAudio(); if (!ctx || musicOn) return;
  musicOn = true;
  try {
    var master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(MUSIC_VOLUME, ctx.currentTime + 0.8);
    var filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 2200; filter.Q.value = 0.5;
    filter.connect(master); master.connect(ctx.destination);
    var CHORDS = [
      { bass: 110.00, notes: [220.00, 261.63, 329.63, 440.00] }, // Am
      { bass: 87.31,  notes: [174.61, 220.00, 261.63, 349.23] }, // F
      { bass: 130.81, notes: [261.63, 329.63, 392.00, 523.25] }, // C
      { bass: 98.00,  notes: [196.00, 246.94, 293.66, 392.00] }  // G
    ];
    var STEP = 0.5, PER_CHORD = 8, step = 0;
    function tone(f, t, dur, vol, type) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(filter);
      o.start(t); o.stop(t + dur + 0.05);
    }
    function tick(first) {
      var t = ctx.currentTime + 0.03;
      var ch = CHORDS[Math.floor(step / PER_CHORD) % CHORDS.length];
      var i = step % PER_CHORD;
      var pattern = [0, 1, 2, 3, 2, 1, 2, 3];
      var vol = first ? 0.42 : 0.2;
      tone(ch.notes[pattern[i]], t, 1.7, vol, 'triangle');
      if (i === 0) tone(ch.bass, t, STEP * PER_CHORD, 0.3, 'sine');
      step++;
    }
    tick(true);
    var stepClock = setInterval(function () { tick(false); }, STEP * 1000);
    musicNodes = { master: master, filter: filter, stepClock: stepClock };
  } catch (e) { musicOn = false; }
}
function stopMusic() {
  if (!musicOn) return;
  try {
    var m = musicNodes;
    if (m.stepClock) clearInterval(m.stepClock);
    var t = (audioCtx || {}).currentTime || 0;
    m.master.gain.cancelScheduledValues(t);
    m.master.gain.setValueAtTime(m.master.gain.value || MUSIC_VOLUME, t);
    m.master.gain.linearRampToValueAtTime(0, t + 0.7);
    setTimeout(function () { try { m.master.disconnect(); m.filter.disconnect(); } catch (e) { } }, 800);
  } catch (e) { }
  musicNodes = null; musicOn = false;
}
/* ---------- Чат ---------- */
var chatOpen = false, curChat = [], unread = 0, lastChatTs = 0;
var EMOJIS = ['😀','😁','😂','🤣','😊','😎','🙂','😉','😍','🥳','🤔','😅','😢','😤','👍','👎','👏','🙌','🔥','💯','♠️','♥️','♦️','♣️','🃏','🎉','⚡','😴'];
function escChat(s) { return esc(s); }
function chatHTML() {
  var out = '';
  curChat.forEach(function (m) {
    out += '<div class="chat-msg' + (m.seat === ME ? ' mine' : '') + '">' +
      ((m.seat !== ME) ? '<span class="cm-nm">' + escChat(m.name) + '</span>' : '') +
      '<span class="cm-bub">' + escChat(m.text) + '</span></div>';
  });
  if (!curChat.length) out = '<div class="chat-msg"><span class="cm-bub">Сообщений пока нет. Напишите первым!</span></div>';
  var el = $('chatMsgs');
  el.innerHTML = out;
  el.scrollTop = el.scrollHeight;
}
function setBadge(n) {
  var b = $('chatBadge');
  if (!b) return;
  if (n > 0) { b.hidden = false; b.textContent = n > 99 ? '99+' : String(n); }
  else { b.hidden = true; b.textContent = ''; }
}
function openChat() {
  chatOpen = true;
  unread = 0;
  setBadge(0);
  var btn = $('chatBtn'); if (btn) btn.setAttribute('aria-expanded', 'true');
  var wrap = $('chatWrap');
  wrap.hidden = false;
  var fl = wrap.querySelector('.chat-float');
  if (fl) fl.classList.remove('closing');
  chatHTML();
  var i = $('chatInput'); if (i) i.focus();
}
function closeChat() {
  if (!chatOpen) { $('chatWrap').hidden = true; return; }
  chatOpen = false;
  var btn = $('chatBtn'); if (btn) btn.setAttribute('aria-expanded', 'false');
  var wrap = $('chatWrap');
  var fl = wrap.querySelector('.chat-float');
  if (REDUCED || !fl) { wrap.hidden = true; return; }
  fl.classList.add('closing');
  setTimeout(function () { wrap.hidden = true; fl.classList.remove('closing'); }, 220);
}
function sendChat() {
  var i = $('chatInput'), v = (i.value || '').trim();
  if (!v) return;
  i.value = '';
  if (!online) { toast('Чат доступен за столом с игроками.'); return; }
  act('chat', { text: v });
}
function buildEmojiRow() {
  $('emojiRow').innerHTML = EMOJIS.map(function (e) {
    return '<button type="button" data-emoji="' + e + '" aria-label="' + e + '">' + e + '</button>';
  }).join('');
}
function noteChat(newMsgs) {
  var prevTs = lastChatTs;
  curChat = newMsgs;
  if (chatOpen) { chatHTML(); lastChatTs = newMsgs.length ? newMsgs[newMsgs.length - 1].ts : prevTs; return; }
  var b = $('chatBtn');
  if (!b || !online) return;
  var freshOthers = newMsgs.filter(function (m) { return m.seat !== ME && m.ts > prevTs; });
  if (freshOthers.length) {
    unread = (unread || 0) + freshOthers.length;
    setBadge(unread);
  }
  lastChatTs = newMsgs.length ? newMsgs[newMsgs.length - 1].ts : prevTs;
}
/* ---------- Главное меню и модальные окна ---------- */
function openModal(id) { $(id).hidden = false; }
function closeModal(id) { $(id).hidden = true; }
function showMainMenu(inviteCode) {
  stopSolo();
  document.body.classList.add('menu');
  $('mainMenu').hidden = false;
  $('stage').textContent = 'Главное меню';
  var invit = $('menuInvite');
  if (inviteCode) {
    invit.hidden = false;
    $('menuInviteText').textContent = 'Вас пригласили за стол ' + inviteCode + '. Подтвердите имя и нажмите «Принять и войти».';
  } else {
    invit.hidden = true;
  }
  setTopButtons();
  if (netOK) {
    loadTables();
    clearInterval(menuPoll);
    menuPoll = setInterval(function () { if (document.body.classList.contains('menu') && !online && $('tlist')) loadTables(); else clearInterval(menuPoll); }, 4000);
  } else {
    var el = $('tlist'); if (el) el.innerHTML = '<p class="note">Список открытых столов доступен на сервере.</p>';
  }
}
function hideMainMenu() {
  document.body.classList.remove('menu');
  $('mainMenu').hidden = true;
}
function markOn(containerId, child) {
  var p = $(containerId).querySelectorAll('button');
  for (var i = 0; i < p.length; i++) p[i].classList.toggle('on', p[i] === child);
}
function syncSwitch(el, on) {
  el.classList.toggle('on', !!on);
  el.setAttribute('aria-checked', on ? 'true' : 'false');
}
function saveName() {
  var inp = $('setName'), st = $('nameStatus');
  var v = (inp.value || '').replace(/[<>&"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  inp.value = v;
  if (!v) { st.textContent = 'Введите имя.'; st.className = 'og-hint err'; inp.focus(); return false; }
  lsSet('rp-name', v);
  st.textContent = 'Имя сохранено: ' + v + ' ✓';
  st.className = 'og-hint ok';
  return true;
}
function refreshSettingsUI() {
  var p = $('feltPalette').querySelectorAll('button');
  for (var i = 0; i < p.length; i++) p[i].classList.toggle('on', p[i].dataset.felt === SETTINGS.felt);
  var d = $('deckPick').querySelectorAll('button');
  for (var j = 0; j < d.length; j++) d[j].classList.toggle('on', d[j].dataset.deck === SETTINGS.deck);
  syncSwitch($('musicSwitch'), SETTINGS.music);
  syncSwitch($('jokerSwitch'), SETTINGS.jokerSound);
  var cs = $('cardSoundSwitch'); if (cs) syncSwitch(cs, SETTINGS.cardSound);
  var ds = $('dealSoundSwitch'); if (ds) syncSwitch(ds, SETTINGS.dealSound);
}
var pendingCreate = { pub: 1, bots: 1, optCount: 3, optGames: ['gold', 'silver', 'misere'] };
/* Блок «Дополнительные игры»: рендер ✓/✗ по pendingCreate. Общая для окна создания
   стола и окна соло-игры. container — узел, внутри которого .opt-game и .opt-count. */
function renderOptionalBlock(container, hint) {
  var games = container.querySelectorAll('.opt-game');
  for (var i = 0; i < games.length; i++) {
    var b = games[i], key = b.dataset.optgame;
    var chosen = pendingCreate.optGames.indexOf(key) >= 0;
    b.classList.toggle('on', chosen);
    /* Количество 3: все три выбраны и заблокированы. Количество 2: невыбранная — locked. */
    var locked = pendingCreate.optCount === 3 || (pendingCreate.optCount === 2 && !chosen);
    b.classList.toggle('locked', locked);
  }
  var seg = container.querySelectorAll('.opt-count button');
  for (var j = 0; j < seg.length; j++) seg[j].classList.toggle('on', parseInt(seg[j].dataset.optcount, 10) === pendingCreate.optCount);
  if (hint) {
    if (pendingCreate.optCount === 3) hint.textContent = 'После 4 обязательных игр сыграются все три дополнительные — в порядке: Золото, Серебро, Мизер.';
    else hint.textContent = 'Выбрано: ' + pendingCreate.optGames.length + ' из ' + pendingCreate.optCount + '. После 4 обязательных игр сыграются выбранные — в порядке: Золото, Серебро, Мизер.';
  }
}
/* Клик по строке игры / ячейке количества (событие внутри #createModal или окна соло). */
function optionalBlockClick(t, container, hint) {
  if (t.dataset.optcount !== undefined) {
    var n = parseInt(t.dataset.optcount, 10);
    if (n === pendingCreate.optCount) return true;
    pendingCreate.optCount = n;
    if (n === 3) pendingCreate.optGames = ['gold', 'silver', 'misere'];
    else {
      /* 3→1/2: выбор очищается; 2→1: оставляем первую */
      pendingCreate.optGames = n === 1 ? [pendingCreate.optGames[0] || 'gold'] : pendingCreate.optGames.slice(0, 2);
    }
    renderOptionalBlock(container, hint);
    return true;
  }
  if (t.dataset.optgame !== undefined) {
    var key = t.dataset.optgame;
    if (pendingCreate.optCount === 3) return true; /* все выбраны, заблокировано */
    var idx = pendingCreate.optGames.indexOf(key);
    if (pendingCreate.optCount === 1) {
      /* одиночный выбор: клик по другой строке переносит выбор */
      if (idx < 0) pendingCreate.optGames = [key];
    } else if (idx >= 0) {
      if (pendingCreate.optGames.length > 1) pendingCreate.optGames.splice(idx, 1); /* снять, но не опустошать */
    } else {
      if (pendingCreate.optGames.length >= pendingCreate.optCount) {
        if (pendingCreate.optCount === 2) toast('Выберите ровно 2 игры');
        return true;
      }
      pendingCreate.optGames.push(key);
    }
    renderOptionalBlock(container, hint);
    return true;
  }
  return false;
}
function openCreate() {
  pendingCreate = { pub: 1, bots: 1, optCount: 3, optGames: ['gold', 'silver', 'misere'] };
  markOnSel('tableTypeSeg', 'pub', '1');
  markOnSel('botsSeg', 'bots', '1');
  $('pubHint').textContent = 'Открытый стол виден всем в списке. Закрытый — вход только по коду или ссылке.';
  $('botsHint').textContent = 'Включены: пустые места займут боты. Выключены: нужны ровно 4 живых игрока.';
  $('createErr').textContent = '';
  var cn = $('createName');
  if (cn) cn.value = lsGet('rp-name') || '';
  renderOptionalBlock($('optCountSeg').parentNode, $('optHint'));
  openModal('createModal');
}
function markOnSel(containerId, prop, val) {
  var p = $(containerId).querySelectorAll('button');
  for (var i = 0; i < p.length; i++) p[i].classList.toggle('on', p[i].dataset[prop] === val);
}
function openSettingsModal() {
  if (!netOK && !('fetch' in window)) { }
  $('setName').value = lsGet('rp-name') || '';
  var st = $('nameStatus');
  st.textContent = lsGet('rp-name') ? 'Сейчас: ' + lsGet('rp-name') : 'Имя нужно для игры с людьми.';
  st.className = 'og-hint';
  refreshSettingsUI();
  openModal('settingsModal');
}
function openInvite(code, link) {
  $('inviteCode').textContent = code;
  var a = $('inviteLink');
  a.textContent = link; a.href = link;
  openModal('inviteModal');
}
function copyText(txt, okMsg) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(function () { toast(okMsg); }, function () { toast(txt); });
  } else toast(txt);
}
var pendingJoinCode = null;
function menuClick(what) {
  if (what === 'create') { openCreate(); return; }
  if (what === 'settings') { openSettingsModal(); return; }
  if (what === 'solo') { showSoloModal(); return; }
  if (what === 'rules') { openRulesList(); return; }
  if (what === 'join') { pendingJoinCode = null; $('joinCode').value = pendingJoinCode || ''; $('joinErr').textContent = ''; openModal('joinModal'); return; }
  if (what === 'accept-invite') { acceptInvite(); return; }
  if (what === 'decline-invite') { declineInvite(); return; }
}
function doCreateTable() {
  var cn = $('createName');
  if (cn && cn.value.trim()) lsSet('rp-name', cn.value.trim());
  var name = myName();
  if (!name) { $('createErr').textContent = 'Введите имя — по нему вас увидят другие игроки.'; if (cn) cn.focus(); return; }
  $('createErr').textContent = '';
  api('api/create', { name: name, public: pendingCreate.pub === 1, bots: pendingCreate.bots === 1, optional: pendingCreate.optGames }).then(function (p) {
    closeModal('createModal');
    hideMainMenu();
    connect(p.code, p.token);
    openInvite(p.code, location.origin + location.pathname + '?t=' + p.code);
  }).catch(function (e) { $('createErr').textContent = e.message; });
}
function doJoinCode() {
  var code = ($('joinCode').value || '').trim().toUpperCase();
  if (!code) { $('joinErr').textContent = 'Введите код стола.'; return; }
  joinByCode(code, 'joinErr');
}
function joinByCode(code, errField) {
  var name = myName();
  if (!name) {
    var e1 = errField ? $(errField) : null;
    if (e1) e1.textContent = 'Сначала укажите имя в настройках игры.';
    else toast('Сначала укажите имя в настройках игры.');
    openSettingsModal();
    return;
  }
  var e2 = errField ? $(errField) : null;
  if (e2) e2.textContent = '';
  api('api/join', { name: name, code: code }).then(function (p) {
    closeModal('joinModal');
    hideMainMenu();
    connect(p.code, p.token);
  }).catch(function (err) {
    if (e2) e2.textContent = err.message; else toast(err.message);
  });
}
function acceptInvite() {
  var code = pendingJoinCode;
  if (!code) return;
  if (!myName()) { openSettingsModal(); toast('Укажите своё имя в настройках.'); return; }
  hideMainMenu();
  api('api/join', { name: myName(), code: code }).then(enterTable).catch(function (e) { pendingJoinCode = code; showMainMenu(code); toast(e.message); });
}
function declineInvite() { pendingJoinCode = null; showMainMenu(); }

function syncModes() {
}
function $(id) { return document.getElementById(id); }
function fmt(p) { return (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p); }
function bidLabel(b) { return b === null ? '—' : b === 0 ? 'пас' : String(b); }
function plural(n, f) { var a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? f[2] : b > 1 && b < 5 ? f[1] : b === 1 ? f[0] : f[2]; }
function kind(bid, taken) {
  if (bid === 0) return taken === 0 ? 'good' : 'meh';
  return taken === bid ? 'good' : taken < bid ? 'bad' : 'over';
}
function ptClass(h, s) {
  if (h.bids[s] === null) return h.points[s] > 0 ? 'good' : h.points[s] < 0 ? 'bad' : 'meh';
  return kind(h.bids[s], h.taken[s]);
}
/* ---------- Плавные перемещения карт ---------- */
function fromRect(r) { return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width }; }
function flyFrom(el, from, o) {
  if (REDUCED || !el || !el.animate) return;
  var to = el.getBoundingClientRect();
  if (!to.width) return;
  var dx = from.cx - (to.left + to.width / 2), dy = from.cy - (to.top + to.height / 2);
  var sc = from.w / to.width;
  el.animate([
    { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sc + ')', opacity: o.fade ? 0 : 1 },
    { transform: 'none', opacity: 1 }
  ], { duration: o.ms || 420, delay: o.delay || 0, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
}
function runFlights() {
  var list = flights; flights = [];
  list.forEach(function (f) { flyFrom(document.querySelector(f.sel), f.from, f); });
}
function snapHand() {
  var m = {};
  document.querySelectorAll('.hand [data-id]').forEach(function (el) { m[el.dataset.id] = el.getBoundingClientRect(); });
  return m;
}
function shiftHand(snap) {
  if (REDUCED) return;
  document.querySelectorAll('.hand [data-id]').forEach(function (el) {
    var o = snap[el.dataset.id];
    if (!o || !el.animate) return;
    var n = el.getBoundingClientRect();
    var dx = o.left - n.left, dy = o.top - n.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    el.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
  });
}
/* Очки за круг всплывают над каждым игроком: без окна и без нажатий. */
function showRoundPoints() {
  if (!g || !g.history || !g.history.length) return;
  var h = g.history[g.history.length - 1];
  if (!h || !h.points) return;
  var nb = g.rules.noBids;
  var host = {};
  host[ME] = document.querySelector('.me');
  [1, 2, 3].forEach(function (p) { host[(ME + p) % 4] = document.querySelector('.seat[data-seat="' + ((ME + p) % 4) + '"]'); });
  for (var s = 0; s < 4; s++) {
    var el = host[s];
    if (!el) continue;
    var pts = h.points[s];
    var cls;
    if (nb) cls = pts > 0 ? 'good' : pts < 0 ? 'bad' : 'meh';
    else cls = kind(h.bids[s], h.taken[s]) === 'good' ? 'good' : kind(h.bids[s], h.taken[s]) === 'bad' ? 'bad' : 'over';
    var pop = document.createElement('div');
    pop.className = 'points-pop ' + cls;
    pop.textContent = String(Math.abs(pts));
    el.appendChild(pop);
    if (REDUCED || !pop.animate) {
      (function (p) { setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 2600); })(pop);
      continue;
    }
    var a = pop.animate([
      { opacity: 0, transform: 'translateX(-50%) scale(.5)' },
      { opacity: 1, transform: 'translateX(-50%) scale(1.2)', offset: .35 },
      { opacity: 1, transform: 'translateX(-50%) scale(1)', offset: .55 },
      { opacity: 1, transform: 'translateX(-50%) scale(1)', offset: .85 },
      { opacity: 0, transform: 'translateX(-50%) translateY(-30px) scale(1)' }
    ], { duration: 2600, delay: 200, easing: 'ease-out', fill: 'forwards' });
    a.onfinish = function () { if (pop.parentNode) pop.parentNode.removeChild(pop); };
  }
}
/* Подсказка «Раздает: имя» и подсветка сдающего на время раздачи. */
function showDealerHint() {
  var el = g.dealer === ME ? document.querySelector('.me') : document.querySelector('.seat[data-seat="' + g.dealer + '"]');
  if (!el) return;
  el.classList.add('dealing');
  var lab = document.createElement('div');
  lab.className = 'deal-label';
  lab.textContent = 'Раздаёт: ' + (g.dealer === ME ? 'вы' : NAMES[g.dealer]);
  el.appendChild(lab);
  setTimeout(function () {
    el.classList.remove('dealing');
    if (lab.parentNode) lab.parentNode.removeChild(lab);
  }, 2200);
}
/* Анимация раздачи: карты летят от сдающего к каждому игроку.
   DOM только что перерисован, поэтому даём кадр на отрисовку и повторяем попытку,
   если карты ещё не появились (до 3 раз с интервалом 100мс). */
var dealRetries = 0;
function dealAnim() {
  showDealerHint();
  playDealSound();
  if (REDUCED) return;
  var src = g.dealer === ME ? document.querySelector('.hand') : document.querySelector('.seat[data-seat="' + g.dealer + '"] .backs');
  var mid = document.querySelector('.trick');
  var handCards = document.querySelectorAll('.hand .card');
  if (!src || !mid || !handCards.length) {
    /* карты ещё не отрисовались — повторяем попытку */
    if (dealRetries < 3) {
      dealRetries++;
      setTimeout(dealAnim, 100);
      return;
    }
    dealRetries = 0;
    return;
  }
  dealRetries = 0;
  var sr = src.getBoundingClientRect(), mr = mid.getBoundingClientRect();
  if (!sr.width || !mr.width) return; /* элементы без размеров: анимировать не от чего */
  var from = { cx: sr.left + sr.width / 2, cy: sr.top + sr.height / 2, w: 30 };
  document.querySelectorAll('.hand .card').forEach(function (el, i) { flyFrom(el, from, { ms: 700, delay: i * 120, fade: true }); });
  document.querySelectorAll('.seat .backs').forEach(function (el, i) { flyFrom(el, from, { ms: 700, delay: 80 + i * 150, fade: true }); });
  flyFrom(document.querySelector('.trumpbox .card'), { cx: mr.left + mr.width / 2, cy: mr.top + mr.height / 2, w: 30 }, { ms: 720, delay: 480, fade: true });
}
function collectAnim(winner) {
  if (REDUCED) return 0;
  var target = winner === ME ? document.querySelector('.hand') : document.querySelector('.seat[data-seat="' + winner + '"] .backs');
  if (!target) return 0;
  var t = target.getBoundingClientRect();
  var tx = t.left + t.width / 2, ty = t.top + t.height / 2;
  document.querySelectorAll('.trick .card, .trick .jm').forEach(function (el, i) {
    if (!el.animate) return;
    var r = el.getBoundingClientRect();
    el.animate([
      { transform: 'none', opacity: 1 },
      { transform: 'translate(' + (tx - (r.left + r.width / 2)) + 'px,' + (ty - (r.top + r.height / 2)) + 'px) scale(.45)', opacity: 0 }
    ], { duration: 440, delay: i * 35, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' });
  });
  return 620;
}
function flyHuman(id) {
  var el = document.querySelector('.hand [data-id="' + id + '"]');
  if (el) flights.push({ sel: '.trick [data-fid="' + id + '"]', from: fromRect(el.getBoundingClientRect()), ms: 420 });
}
/* ---------- Стол ---------- */
function face(c, o) {
  o = o || {};
  var tag = o.button ? 'button' : 'div';
  var cls = 'card' + (c.joker ? ' joker' : (c.suit === 'H' || c.suit === 'D') ? ' red' : '') + (o.cls ? ' ' + o.cls : '');
  var attrs = ' class="' + cls + '" aria-label="' + D.cardName(c) + '"' +
    (o.button ? ' type="button" data-id="' + c.id + '"' : ' role="img"') + (o.fid ? ' data-fid="' + c.id + '"' : '');
  var inner;
  if (c.joker) {
    inner = '<span class="jstar">★</span><span class="jtxt">ДЖОКЕР</span>';
  } else {
    var r = D.RANK_LABEL[c.rank], s = D.SUIT_SYMBOL[c.suit];
    inner = '<span class="corner tl">' + r + '<i>' + s + '</i></span><span class="pip">' + s + '</span>' +
      '<span class="corner br">' + r + '<i>' + s + '</i></span>';
  }
  return '<' + tag + attrs + '>' + inner + '</' + tag + '>';
}
function seatHTML(p) {
  var i = (ME + p) % 4;
  var cls = 'seat s-' + (p === 1 ? 'left' : p === 2 ? 'top' : 'right') + (g.turn === i && (g.phase === 'bidding' || g.phase === 'play') ? ' turn' : '');
  var bid = bidLabel(g.bids[i]);
  return '<div class="' + cls + '" data-seat="' + i + '">' +
    '<div class="who"><span>' + NAMES[i] + '</span>' + (BOTS[i] ? '<span class="tag">бот</span>' : '') + '' + (g.dealer === i ? '<span class="dealer">сдаёт</span>' : '') + '</div>' +
    '<div class="meta stack">' + (g.rules.noBids ? '' : '<span>заказ <b>' + bid + '</b></span>') + '<span>взято <b>' + g.taken[i] + '</b></span></div>' +
    '<div class="backs"><div class="back"></div><span class="count">' + g.hands[i].length + '</span></div>' +
    '</div>';
}
function trumpBoxHTML() {
  if (g.rules.noTrump) return '<div class="trumpbox"><div class="tx"><b>Без козыря</b><small>старший — Джокер</small></div></div>';
  var t = g.trumpCard;
  if (!t) return '';
  var pct = g.rules.mode === 'percent';
  var top, small;
  if (g.trump) {
    top = '<b>Козырь</b><span class="sym' + (g.trump === 'H' || g.trump === 'D' ? ' red' : '') + '" title="' + D.SUIT_NAME[g.trump] + '">' + D.SUIT_SYMBOL[g.trump] + '</span>';
  } else {
    top = '<b>Без козыря</b>';
  }
  if (pct) small = t.joker ? 'сверху колоды Джокер' : 'верхняя карта колоды';
  else small = g.dealer === ME ? 'ваша карта' : 'карта: ' + NAMES[g.dealer];
  if (g.redeals) small = 'колоду раздали заново';
  return '<div class="trumpbox">' + face(t) + '<div class="tx">' + top + '<small>' + small + '</small></div></div>';
}
function trickHTML() {
  var out = '';
  for (var s = 0; s < 4; s++) {
    var played = g.trick.filter(function (t) { return t.seat === s; })[0];
    if (played) {
      var extra = (g.phase === 'trickEnd' && g.trickWinner === s ? ' won' : '');
      var jm = played.card.joker ? '<span class="jm">' + (played.jokerMode === 'dump' ? 'подсунут' : 'берёт') + '</span>' : '';
      out += '<div class="slot has pos-' + POS[rel(s)] + '">' + face(played.card, { cls: 'c' + extra, fid: true }) + jm + '</div>';
    } else {
      out += '<div class="slot pos-' + POS[rel(s)] + '"></div>';
    }
  }
  return '<div class="trick" style="--cw: var(--cwc)">' + out + '</div>';
}
function demandHTML() {
  var inner = (g.demand && g.trick.length) ? 'Джокер требует старшую карту масти <b>' + D.SUIT_SYMBOL[g.demand] + '</b>' : '';
  return '<div class="demand">' + inner + '</div>';
}
function hintFor(legal) {
  if (!g.trick.length) return 'Ходите любой картой.';
  var first = g.trick[0];
  if (first.card.joker && first.jokerMode === 'dump' && !g.trick.some(function (t) { return !t.card.joker; })) {
    return 'Джокер подсунут: ваша карта задаст масть кона.';
  }
  if (first.card.joker && first.jokerMode !== 'dump') {
    if (!g.demand) return 'Джокер без требования: можно любую карту.';
    var ds = D.SUIT_SYMBOL[g.demand];
    if (legal.length === 1 && legal[0].suit === g.demand) return 'Джокер требует вашу старшую карту масти ' + ds + '.';
    if (g.demand !== g.trump && legal.every(function (c) { return c.suit === g.trump; })) return 'Нет масти ' + ds + ': бейте козырем ' + D.SUIT_SYMBOL[g.trump] + '.';
    return 'Нет масти ' + ds + ': сыграйте любую карту.';
  }
  var led = g.trick.find(function (t) { return !t.card.joker; }).card;
  var s = D.SUIT_SYMBOL[led.suit];
  if (legal.some(function (c) { return !c.joker && c.suit === led.suit; })) return 'Нужна масть ' + s + '.';
  if (g.trump && legal.every(function (c) { return c.joker || c.suit === g.trump; }) && legal.some(function (c) { return !c.joker; })) return 'Нет масти ' + s + ': бейте козырем ' + D.SUIT_SYMBOL[g.trump] + '.';
  return 'Нет масти и козыря: сбросьте любую карту.';
}
function statusHTML() {
  var p = g.phase;
  if (p === 'bidding') return g.turn === ME ? 'Ваш заказ: сколько конов возьмёте?' : NAMES[g.turn] + ' делает заказ…';
  if (p === 'play') {
    if (g.turn === ME) return 'Ваш ход<small>' + hintFor(D.legalCards(g, ME)) + '</small>';
    return NAMES[g.turn] + ' ходит…';
  }
  if (p === 'trickEnd') return g.trickWinner === ME ? 'Вы берёте кон' : NAMES[g.trickWinner] + ' берёт кон';
  if (p === 'roundEnd') return 'Круг ' + g.round + ' окончен';
  if (p === 'gameEnd') return match ? 'Игра окончена' : 'Партия окончена';
  return '';
}
function handHTML() {
  var legal = (g.phase === 'play' && g.turn === ME) ? D.legalCards(g, ME).map(function (c) { return c.id; }) : null;
  return g.hands[ME].map(function (c) {
    var cls = legal ? (legal.indexOf(c.id) >= 0 ? 'playable' : 'locked') : '';
    return face(c, { button: true, cls: cls });
  }).join('');
}
function panelHTML() {
  if (jokerPick && g.phase === 'play' && g.turn === ME) {
    if (jokerPick === 'demand') {
      var ds = D.SUITS.map(function (st) {
        return '<button type="button" data-jk="' + st + '" aria-label="Потребовать старшую карту масти ' + D.SUIT_NAME[st] + '"' +
          (st === 'H' || st === 'D' ? ' class="red"' : '') + '>' + D.SUIT_SYMBOL[st] + (st === g.trump ? '<small>козырь</small>' : '') + '</button>';
      }).join('');
      return '<div class="panel center"><h2>Требование Джокера</h2><p class="note">Джокер берёт кон. Остальные обязаны сыграть свою старшую карту масти:</p>' +
        '<div class="jk four">' + ds + '</div>' +
        '<button class="btn quiet" type="button" data-jk="back">Назад</button></div>';
    }
    var lead = g.trick.length === 0;
    return '<div class="panel center"><h2>Как сыграть Джокер?</h2>' +
      '<div class="jk ' + (lead ? 'three' : 'two') + '">' +
      '<button type="button" data-jk="take">Бить<small>берёт кон</small></button>' +
      (lead ? '<button type="button" data-jk="demand">Требование<small>старшая карта масти</small></button>' : '') +
      '<button type="button" data-jk="dump">Подсунуть<small>кон не берёт</small></button></div>' +
      '<button class="btn quiet" type="button" data-jk="cancel">Отмена</button></div>';
  }
  if (g.phase === 'bidding' && g.turn === ME) {
    var f = D.forbiddenBid(g, ME);
    var b = '';
    for (var n = 0; n <= g.rules.handSize; n++) {
      b += '<button type="button" data-bid="' + n + '"' + (n === f ? ' disabled' : '') +
        ' aria-label="' + (n === 0 ? 'Пас' : 'Заказ ' + n) + '">' + (n === 0 ? 'Пас' : n) + '</button>';
    }
    var note = '';
    if (f === 0) note = '<p class="note">Обязон: у остальных в сумме ' + g.rules.handSize + ', пасовать нельзя.</p>';
    else if (f !== null) note = '<p class="note">Вы заказываете последним: нельзя заказать ' + f + ' (сумма заказов не может быть ' + g.rules.handSize + ').</p>';
    return '<div class="panel center"><h2>Ваш заказ</h2><div class="bids">' + b + '</div>' + note + '</div>';
  }
  /* Конец круга больше не показывает панель: очки всплывают над игроками,
     а следующий круг начинается автоматически (см. step()). */
  if (g.phase === 'gameEnd') {
    var h = g.history[g.history.length - 1];
    var nb = g.rules.noBids;
    var head = '<h2>' + (match ? 'Игра ' + match.games.length + ' окончена: ' + MODE_NAME[mode] : 'Партия окончена') + '</h2>';
    var rows = h.points.map(function (pt, s) {
      return '<li><span>' + NAMES[s] + '</span><span class="pt ' + (pt > 0 ? 'good' : pt < 0 ? 'bad' : 'meh') + '">' + fmt(g.totals[s]) + '</span></li>';
    }).join('');
    var tail;
    if (!match) tail = '<button class="btn primary" type="button" data-act="new">Сыграть ещё</button>';
    else if (match.games.length < 4 || match.games.length >= 4 + match.picks.length) {
      /* следующая — обязательная или голосование за Контрольную: прежняя кнопка с ready */
      tail = '<button class="btn primary" type="button" data-act="mnext">' + (online ? readyLabel('Дальше') : 'Дальше') + '</button>';
    } else {
      /* следующая — дополнительная: стартует автоматически (сервер 5с / соло 4с) */
      var nextName = MODE_NAME[match.picks[match.games.length - 4]];
      tail = '<p class="note auto-next">Следующая игра: «' + nextName + '». Старт автоматически…</p>';
    }
    return '<div class="panel">' + head + '<ul class="res">' + rows + '</ul>' + tail + '</div>';
  }
  return '';
}
/* Затемнение под центральной панелью действия: есть панель — есть скрим. */
/* Автосворачивание листа: когда всплывает центральная панель (заказ/Джокер),
   лист закрывается, чтобы не перекрывать кнопки; после панели возвращается. */
var sheetWasOpenBeforePanel = false;
function syncPanelScrim() {
  var panel = document.querySelector('.panel.center');
  var scrim = $('panelScrim');
  if (panel && !scrim) {
    scrim = document.createElement('div');
    scrim.id = 'panelScrim';
    scrim.className = 'panel-scrim';
    document.body.appendChild(scrim);
    /* панель только что появилась: если лист был открыт — свернуть и запомнить */
    if (sheetOpen) {
      sheetWasOpenBeforePanel = true;
      toggleSheet();
    }
  } else if (!panel && scrim && scrim.parentNode) {
    scrim.parentNode.removeChild(scrim);
  }
}
/* Плавно убираем центральную панель (заказ/Джокер) и затемняющий слой, затем выполняем действие. */
function closePanel(after) {
  var panel = document.querySelector('.panel.center');
  var scrim = $('panelScrim');
  var wasOpen = sheetWasOpenBeforePanel;
  sheetWasOpenBeforePanel = false;
  var done = false;
  function finish() {
    if (done) return;
    done = true;
    if (scrim && scrim.parentNode) scrim.parentNode.removeChild(scrim);
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    /* лист был открыт до панели — вернуть его после закрытия панели */
    if (wasOpen && !sheetOpen) toggleSheet();
    if (after) after();
  }
  if (REDUCED || !panel) { finish(); return; }
  panel.classList.add('closing');
  if (scrim) scrim.classList.add('closing');
  setTimeout(finish, 230);
}
/* ---------- Лист подсчёта: одна таблица на все игры ---------- */function colsOrder() {
  if (!g) return [0, 1, 2, 3];
  if (drawK !== null && drawK < g.drawLog.length) return [0, 1, 2, 3];
  var fd = match && match.firstDealer !== null ? match.firstDealer : g.firstDealer;
  return fd === null || fd === undefined ? [0, 1, 2, 3] : D.columnOrder(fd, 4);
}
function sheetEntries() {
  if (!match) {
    var live = g.phase === 'gameEnd' ? null : g;
    return [{ mode: mode, done: g.phase === 'gameEnd', hist: g.history, totals: g.totals, rounds: g.rules.rounds, live: live }];
  }
  var modes = match.plan.concat(match.picks);
  if (match.games.length > 6 || (match.stage === 'game' && match.mode === 'control')) modes.push('control');
  return modes.map(function (md, i) {
    if (i < match.games.length) {
      var gm = match.games[i];
      return { mode: gm.mode, done: true, hist: gm.history, totals: gm.totals, rounds: gm.history.length, live: null };
    }
    if (i === match.games.length && match.stage === 'game' && match.current && match.recorded !== match.current) {
      var cg = match.current;
      return { mode: md, done: false, hist: cg.history, totals: cg.totals, rounds: cg.rules.rounds, live: cg };
    }
    return { mode: md, wait: true, rounds: md === 'control' ? 1 : 4 };
  });
}
function cellHTML(en, nb, h, cur, s) {
  if (h) {
    if (nb) return '<td><div class="bt">' + h.taken[s] + '</div>' + (en.done ? '<div class="pt ' + ptClass(h, s) + '">' + fmt(h.points[s]) + '</div>' : '') + '</td>';
    return '<td><div class="bt">' + bidLabel(h.bids[s]) + '/' + h.taken[s] + '</div><div class="pt ' + kind(h.bids[s], h.taken[s]) + '">' + fmt(h.points[s]) + '</div></td>';
  }
  if (cur) {
    if (nb) return '<td><div class="bt">' + en.live.taken[s] + '</div><div class="pt meh">…</div></td>';
    return '<td><div class="bt">' + bidLabel(en.live.bids[s]) + '/' + en.live.taken[s] + '</div><div class="pt meh">…</div></td>';
  }
  return '<td></td>';
}
function blockHTML(en, cols, single) {
  var nb = !!NOBID[en.mode], ctrl = en.mode === 'control';
  var label = MODE_NAME[en.mode];
  var span = en.rounds + (ctrl ? 0 : 1);
  var out = '';
  for (var r = 1; r <= en.rounds; r++) {
    var h = en.hist && en.hist[r - 1];
    var cur = !h && en.live && en.live.round === r;
    var cls = (r === 1 ? 'gstart' : '') + (cur ? ' now' : '') + (en.wait ? ' pending' : '');
    out += '<tr class="' + cls + '">' + (r === 1 ? '<th class="gm" scope="rowgroup" rowspan="' + span + '">' + label + '</th>' : '') +
      '<th class="rd" scope="row">' + r + '</th>' +
      cols.map(function (s) { return cellHTML(en, nb, h, cur, s); }).join('') + '</tr>';
  }
  if (!ctrl) {
    var places = {};
    if (single && en.done) D.standings({ totals: en.totals }).forEach(function (x) { places[x.seat] = x.place; });
    var inProgress = en.live && en.live.history.length < en.live.round;
    out += '<tr class="tot"><th class="rd" scope="row">Σ</th>' + cols.map(function (s) {
      if (en.wait) return '<td></td>';
      if (nb && !en.done) {
        var t = (en.hist || []).reduce(function (a, hh) { return a + hh.taken[s]; }, 0) + (inProgress ? en.live.taken[s] : 0);
        return '<td><span class="bt">' + t + '</span> <span class="unit">кон.</span></td>';
      }
      var v = en.totals[s];
      return '<td><div class="bt ' + (v > 0 ? 'good' : v < 0 ? 'bad' : '') + '">' + fmt(v) + '</div>' + (places[s] ? '<div class="place">' + places[s] + ' место</div>' : '') + '</td>';
    }).join('') + '</tr>';
  }
  return out;
}
function sheetHTML() {
  var cols = colsOrder();
  var single = !match;
  var head = '<tr><th scope="col" colspan="2">Игра</th>' + cols.map(function (s) {
    return '<th scope="col"' + (s === ME ? ' class="me-col"' : '') + '>' + NAMES[s] + '</th>';
  }).join('') + '</tr>';
  var body = sheetEntries().map(function (en) { return blockHTML(en, cols, single); }).join('');
  var grand = '';
  if (match) {
    var places = {};
    if (match.stage === 'done') D.standings({ totals: match.totals }).forEach(function (x) { places[x.seat] = x.place; });
    grand = '<tr class="grand"><th scope="row" colspan="2">Итого</th>' + cols.map(function (s) {
      var v = match.totals[s];
      return '<td><div class="bt ' + (v > 0 ? 'good' : v < 0 ? 'bad' : '') + '">' + fmt(v) + '</div>' + (places[s] ? '<div class="place">' + places[s] + ' место</div>' : '') + '</td>';
    }).join('') + '</tr>';
  }
  return '<table class="nb"><colgroup><col class="c-game"><col class="c-round">' + cols.map(function () { return '<col>'; }).join('') +
    '</colgroup><thead>' + head + '</thead><tbody>' + body + grand + '</tbody></table>';
}

/* ===== Подсчёт строк для адаптивного масштаба ===== */
function countSheetRows() {
  if (!match) {
    return 1 + (g ? g.rules.rounds : 4) + 1;
  }
  var entries = sheetEntries();
  var n = 1;
  for (var i = 0; i < entries.length; i++) {
    var en = entries[i];
    n += en.rounds;
    if (en.mode !== 'control') n += 1;
  }
  n += 1;
  return n;
}

/* Лист сам прокручивается к текущей строке, но не мешает, пока игрок листает его сам. */
function sideHTML() {
  setTopButtons();
  if (!sheetOpen || !match) return;
  document.documentElement.style.setProperty('--rows', countSheetRows());
  $('sheet').innerHTML = sheetHTML();
  var nbEl = $('nb');
  var row = nbEl.querySelector('tr.now') || (match && match.stage !== 'game' ? nbEl.querySelector('tr.grand') : null);
  if (!row) return;
  var key = (match ? match.games.length + ':' + match.stage : 's') + ':' + (g ? g.round : 0) + ':' + row.rowIndex;
  if (key === scrollKey) return;
  scrollKey = key;
  var top = row.getBoundingClientRect().top - nbEl.getBoundingClientRect().top + nbEl.scrollTop - nbEl.clientHeight / 3;
  if (nbEl.scrollTo) nbEl.scrollTo({ top: Math.max(0, top), behavior: REDUCED ? 'auto' : 'smooth' });
  else nbEl.scrollTop = Math.max(0, top);
}
/* ---------- Экраны между играми ---------- */
function standHTML(totals, leaders) {
  return '<ul class="stand">' + D.standings({ totals: totals }).map(function (r) {
    return '<li' + (leaders && leaders.indexOf(r.seat) >= 0 ? ' class="lead"' : '') + '><span>' + (match.stage === 'done' ? r.place + ' место: ' : '') + NAMES[r.seat] + '</span><span>' + fmt(r.total) + '</span></li>';
  }).join('') + '</ul>';
}
function voteHTML() {
  var v = match.vote;
  var intro = '<p>Контрольная игра: «Проценты» на один круг. Голосуют все, кроме лидера по очкам. Решает большинство.</p>';
  var lead = v.leaders.map(function (s) { return NAMES[s]; }).join(', ');
  var body;
  if (!v.done && v.voters.indexOf(ME) < 0) {
    body = '<p>Вы лидируете по очкам и не голосуете. Ждём остальных игроков…</p>';
  } else if (!v.done && v.votes[ME] !== undefined) {
    body = '<p class="verdict">Ваш голос принят. Ждём остальных игроков…</p>';
  } else if (!v.done) {
    body = '<p>Вы голосуете. Нужна ли контрольная игра?</p><div class="rowbtn"><button class="btn primary" type="button" data-vote="yes">Играть</button><button class="btn" type="button" data-vote="no">Не играть</button></div>';
  } else {
    var chips = v.voters.map(function (s) {
      return '<span class="vchip ' + (v.votes[s] ? 'yes' : 'no') + '">' + NAMES[s] + ': ' + (v.votes[s] ? 'за' : 'против') + '</span>';
    }).join('');
    var note = v.voters.indexOf(ME) < 0 ? '<p>Вы лидируете по очкам и не голосуете.</p>' : '';
    var tie = !v.play && v.yes === v.no && v.voters.length ? ' (голоса разошлись поровну)' : '';
    body = note + '<div class="votes">' + (chips || '<span class="vchip">голосовать некому</span>') + '</div>' +
      '<div class="verdict">' + (v.play ? 'Контрольная игра будет' : 'Контрольной игры не будет' + tie) + '</div>' +
      '<button class="btn primary" type="button" data-act="vnext">' + (online ? readyLabel(v.play ? 'Играть контрольную' : 'К итогам') : (v.play ? 'Играть контрольную' : 'К итогам')) + '</button>';
  }
  return '<div class="stagebox"><h2>Голосование: контрольная игра</h2>' + intro + standHTML(match.totals, v.leaders) + '<p>' + 'Лидер по очкам: ' + lead + '.</p>' + body + '</div>';
}
function doneHTML() {
  return '<div class="stagebox"><h2>Партия окончена</h2>' + standHTML(match.totals, D.matchLeaders(match.totals)) +
    '<p>Сыграно игр: ' + match.games.length + '. Очки по играм в листе подсчёта.</p><div class="rowbtn">' + (online ? (curView && curView.host === ME ? '<button class="btn primary" type="button" data-act="restart">Новая партия за этим столом</button>' : '<span class="note">Новую партию начнёт хозяин стола.</span>') + '<button class="btn" type="button" data-act="menu">Выйти из-за стола</button>' : '<button class="btn primary" type="button" data-act="newmatch">Новая полная партия</button>') + '</div></div>';
}
function renderMatchStage() {
  var st = match.stage;
  $('stage').textContent = st === 'vote' ? 'Голосование' : 'Итоги партии';
  $('table').innerHTML = st === 'vote' ? voteHTML() : doneHTML();
  sideHTML();
}
function who(seat, a, b) { return seat === ME ? a : b; }
function renderDraw() {
  $('stage').textContent = 'Раздача на туза';
  var shown = g.drawLog.slice(0, drawK);
  var done = drawK >= g.drawLog.length;
  var rows = [0, 1, 2, 3].map(function (p) { return (ME + p) % 4; }).map(function (s) {
    var cards = shown.map(function (x, i) { return { x: x, i: i }; }).filter(function (o) { return o.x.seat === s; }).map(function (o) {
      var ace = !o.x.card.joker && o.x.card.rank === 14;
      return face(o.x.card, { cls: (ace ? 'won' : '') + (o.i === shown.length - 1 ? ' new' : '') });
    }).join('');
    return '<div class="drawrow' + (done && g.dealer === s ? ' dealer-row' : '') + '"><div class="who"><span>' + NAMES[s] +
      '</span></div><div class="drawn">' + cards + '</div></div>';
  }).join('');
  var first = (g.dealer + 1) % 4;
  var msg = done
    ? 'Первый туз достался ' + who(g.dealer, 'вам', NAMES[g.dealer]) + ': ' + who(g.dealer, 'вы сдаёте', NAMES[g.dealer] + ' сдаёт') +
    '. Первым ходит ' + who(first, 'вы', NAMES[first]) + '.'
    : 'Карты открываются по одной, пока кому-нибудь не попадётся туз…';
  $('table').innerHTML = '<div class="drawbox"><h2>Кто сдаёт?</h2><div class="drawrows">' + rows + '</div>' +
    '<div class="drawmsg" aria-live="polite">' + msg + '</div>' +
    (done ? (online ? '<p class="note">Сейчас начнём…</p>' : '<button class="btn primary" type="button" data-act="start">Начать игру</button>') : '') + '</div>';
  sideHTML();
}
function stepDraw() {
  clearTimeout(timer);
  renderDraw();
  if (drawK < g.drawLog.length) timer = setTimeout(function () { drawK++; stepDraw(); }, 600);
}
/* ---------- Онлайн: меню, стол ожидания, связь с сервером ---------- */
var netOK = false, es = null, drawing = false, collectTimer = null, menuPoll = null, curView = null;
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } }
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function api(path, body) {
  return fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined)
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Ошибка связи'); return j; }); });
}
var toastT = null;
function toast(msg) {
  var el = $('toast'); el.textContent = msg; el.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, 3500);
}
function setTopButtons() {
  var mb = $('menuBtn'), nb = $('newBtn'), cb = $('chatBtn'), sb = $('sheetBtn');
  /* Лист подсчёта и чат — круглые кнопки в правом нижнем углу, видны только за столом. */
  var inMenu = document.body.classList.contains('menu');
  if (sb) sb.hidden = !match || inMenu;
  if (cb) cb.hidden = !online || inMenu;
  if (mb) { mb.hidden = !(netOK || inMenu) || inMenu; mb.textContent = online ? 'Выйти из-за стола' : 'Меню'; }
  nb.hidden = !!online || !match;
}
function stopSolo() {
  clearTimeout(timer); clearTimeout(collectTimer);
  jokerPick = false; flights = []; match = null; roundKey = null; drawK = null; drawing = false;
  if (sheetOpen) toggleSheet();
  if (chatOpen) closeChat();
}
function myName() {
  var cn = $('createName');
  var el = (cn && cn.value && cn.value.trim()) ? cn : ($('setName') || $('pname'));
  var v = el && el.value ? el.value.trim() : '';
  if (v) lsSet('rp-name', v);
  return v || lsGet('rp-name') || '';
}
function showMenu(err, preCode) {
  stopSolo();
  ME = 0; BOTS = [false, true, true, true]; NAMES = ['Вы', 'Лена', 'Макс', 'Саша'];
  drawing = false;
  pendingJoinCode = preCode || null;
  showMainMenu(preCode);
  if (err) toast(err);
}
function loadTables() {
  api('api/tables').then(function (j) {
    var el = $('tlist'); if (!el) return;
    el.innerHTML = j.tables.length ? j.tables.map(function (t) {
      return '<div class="trow"><span>Стол ' + esc(t.code) + ' · ' + esc(t.host) + ' · ' + t.players + ' из 4</span><button class="btn small" type="button" data-act="joinid" data-code="' + esc(t.code) + '">Сесть</button></div>';
    }).join('') : '<p class="note">Открытых столов пока нет. Создайте свой.</p>';
  }).catch(function () { });
}
function connect(code, token) {
  if (es) es.close();
  clearInterval(menuPoll);
  online = { code: code, token: token, ready: [] };
  lsSet('rp-session', JSON.stringify({ code: code, token: token }));
  es = new EventSource('api/events?code=' + encodeURIComponent(code) + '&token=' + encodeURIComponent(token));
  es.addEventListener('state', function (e) { applyView(JSON.parse(e.data)); });
  es.addEventListener('joker', function () { playJokerSound(); });
  es.addEventListener('gone', function () { leaveLocal('Стол закрыт.'); });
  es.onerror = function () {
    if (es && es.readyState === 2) leaveLocal('Не удалось подключиться к столу. Возможно, его уже нет.');
  };
  setTopButtons();
}
function leaveLocal(msg) {
  if (es) { es.close(); es = null; }
  online = null; curView = null; lsSet('rp-session', null);
  showMenu(msg);
}
function enterTable(p) { connect(p.code, p.token); }
function renderLobby(v) {
  stopSolo();
  hideMainMenu();
  var link = location.origin + location.pathname + '?t=' + v.code;
  var seats = v.seats.map(function (s, i) {
    var label = s.name === null ? (v.bots === false ? '<span class="free">свободно</span>' : '<span class="free">свободно: будет бот</span>') : esc(s.name) + (i === v.you ? ' (вы)' : '') + (i === v.host ? ' · хозяин' : '') + (s.connected ? '' : ' · нет связи');
    return '<li class="' + (s.name === null ? 'empty' : '') + '"><span>' + (i + 1) + '</span><b>' + label + '</b></li>';
  }).join('');
  var n = v.seats.filter(function (s) { return s.name !== null; }).length;
  $('stage').textContent = 'Стол ' + v.code;
  $('table').innerHTML = '<div class="stagebox lobby"><h2>Стол ' + esc(v.code) + '</h2>' +
    '<p>' + (v.isPublic ? 'Открытый стол: он виден в списке всем.' : 'Закрытый стол: войти можно только по коду.') + '</p>' +
    '<div class="codebox"><span>Код стола</span><b>' + esc(v.code) + '</b></div>' +
    '<div class="rowbtn"><button class="btn" type="button" data-act="copylink" data-link="' + esc(link) + '">Скопировать ссылку</button></div>' +
    '<ul class="seatlist">' + seats + '</ul>' +
    (v.you === v.host
      ? '<p class="note">Игроков: ' + n + ' из 4.' + (v.bots === false ? ' Боты выключены: нужны ровно 4 игрока.' : ' Пустые места займут боты.') + ' Начинайте, когда все в сборе.</p><div class="rowbtn"><button class="btn primary" type="button" data-act="begin">Начать игру</button></div>'
      : '<p class="note">Ждём, пока хозяин стола начнёт игру.</p>') + '</div>';
  setTopButtons();
}
function readyLabel(txt) { return online && online.ready.indexOf(ME) >= 0 ? 'Ждём остальных…' : txt; }
function applyView(v) {
  curView = v; online.ready = v.ready || [];
  if (v.phase === 'lobby') { noteChat(v.chat || []); renderLobby(v); return; }
  var st = v.state;
  if (v.chat) noteChat(v.chat);
  var oldTrick = g && g.trick ? g.trick : [], oldKey = roundKey, oldPhase = g ? g.phase : null;
  ME = v.you;
  BOTS = v.seats.map(function (s) { return s.bot; });
  NAMES = v.seats.map(function (s, i) { return i === ME ? 'Вы' : s.name; });
  match = st.match; g = st.g;
  match.current = st.curIsG ? g : null;
  match.recorded = st.recIsCur ? match.current : null;
  mode = match.mode || 'nine';
  setTopButtons();
  if (match.stage === 'draw') {
    if (!drawing) { drawing = true; drawK = 0; stepDraw(); } else renderDraw();
    return;
  }
  if (drawing) { drawing = false; drawK = null; clearTimeout(timer); }
  if (match.stage !== 'game') { clearTimeout(collectTimer); renderMatchStage(); return; }
  var key = match.games.length + ':' + mode + ':' + g.round;
  var isNew = key !== oldKey && (g.phase === 'bidding' || g.phase === 'play');
  if (isNew) { roundKey = key; dealing = true; }
  else if (oldPhase !== 'trickEnd' && g.trick.length > oldTrick.length) {
    g.trick.slice(oldTrick.length).forEach(function (t) {
      if (t.seat === ME) return;
      if (!t.card.joker) playCardSound();
      var b = document.querySelector('.seat[data-seat="' + t.seat + '"] .backs');
      if (b) flights.push({ sel: '.trick [data-fid="' + t.card.id + '"]', from: fromRect(b.getBoundingClientRect()), ms: 460 });
    });
  }
  if (!(jokerPick && g.phase === 'play' && g.turn === ME)) jokerPick = false;
  render();
  if (oldPhase !== 'roundEnd' && g.phase === 'roundEnd') showRoundPoints();
  if (g.phase === 'trickEnd') {
    clearTimeout(collectTimer);
    collectTimer = setTimeout(function () { if (g && g.phase === 'trickEnd') collectAnim(g.trickWinner); }, 1100);
  }
}
function act(type, data) {
  if (!online) return Promise.resolve();
  return api('api/act', Object.assign({ code: online.code, token: online.token, type: type }, data || {})).catch(function (e) { toast(e.message); });
}
function onlineClick(t) {
  var d = t.dataset;
  if (d.act === 'menu') { if (online) { api('api/act', { code: online.code, token: online.token, type: 'leave' }).catch(function () { }); } leaveLocal(''); return true; }
  if (!online) return false;
  if (d.act === 'begin') { act('begin'); return true; }
  if (d.act === 'restart') { act('restart'); return true; }
  if (d.act === 'copylink') {
    var l = d.link;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(l).then(function () { toast('Ссылка скопирована'); }, function () { toast(l); });
    else toast(l);
    return true;
  }
  if (d.act === 'next' || d.act === 'mnext' || d.act === 'vnext') { act('ready'); return true; }
  if (d.vote) { act('vote', { yes: d.vote === 'yes' }); return true; }
  if (d.bid !== undefined) { if (g.phase === 'bidding' && g.turn === ME) { closeSheetIfOpen(); act('bid', { bid: parseInt(d.bid, 10) }); } return true; }
  if (d.jk !== undefined) {
    var v = d.jk;
    if (!(jokerPick && g.phase === 'play' && g.turn === ME)) return true;
    var lead = g.trick.length === 0;
    if (v === 'cancel') { jokerPick = false; render(); return true; }
    if (v === 'back') { jokerPick = 'choose'; render(); return true; }
    if (v === 'demand') { if (lead) { jokerPick = 'demand'; render(); } return true; }
    var opts;
    if (v === 'take' || v === 'dump') opts = { mode: v };
    else if (lead && D.SUITS.indexOf(v) >= 0) opts = { mode: 'take', demand: v };
    else return true;
    flyHuman('JK'); jokerPick = false;
    closePanel();
    act('play', { card: 'JK', opts: opts });
    return true;
  }
  if (d.id) {
    if (g.phase === 'play' && g.turn === ME) {
      if (d.id === 'JK') { closeSheetIfOpen(); if (D.legalCards(g, ME).some(function (c) { return c.joker; })) { jokerPick = 'choose'; render(); } return true; }
      closeSheetIfOpen();
      flyHuman(d.id);
      playCardSound();
      act('play', { card: d.id });
    }
    return true;
  }
  return false;
}
function netInit() {
  var q = '';
  try { q = (new URLSearchParams(location.search).get('t') || '').toUpperCase().slice(0, 4); } catch (e) { }
  var ctl = typeof AbortController === 'function' ? new AbortController() : null;
  var to = setTimeout(function () { if (ctl) ctl.abort(); }, 2500);
  fetch('api/ping', ctl ? { signal: ctl.signal } : undefined).then(function (r) { return r.json(); }).then(function (j) {
    clearTimeout(to);
    netOK = !!(j && j.ok);
  }).catch(function () { clearTimeout(to); netOK = false; }).then(function () {
    setTopButtons();
    var saved = null;
    try { saved = JSON.parse(lsGet('rp-session') || 'null'); } catch (e) { saved = null; }
    if (netOK && saved && saved.code && saved.token && !q) { connect(saved.code, saved.token); return; }
    showMenu('', q);
  });
}
/* ---------- Ход партии ---------- */
function render() {
  if (drawK !== null) { renderDraw(); return; }
  /* Краткая информация об игре — бейдж в правом верхнем углу стола. */
  $('stage').textContent = (match ? 'Игра ' + (match.games.length + (match.recorded === match.current ? 0 : 1)) : 'Игра');
  var gameInfo = '<b>' + MODE_NAME[mode] + '</b> · ' + g.round + '/' + g.rules.rounds;
  var before = snapHand();
  var nBefore = Object.keys(before).length;
  var myBid = bidLabel(g.bids[ME]);
  var meTurn = g.turn === ME && (g.phase === 'bidding' || g.phase === 'play');
  $('table').innerHTML =
    '<div class="game-info-badge">' + gameInfo + '</div>' +
    trumpBoxHTML() + seatHTML(2) + seatHTML(1) +
    '<div class="center"><div class="goal">' + (GOAL[mode] || '') + '</div>' + demandHTML() + trickHTML() + '<div class="status" aria-live="polite">' + statusHTML() + '</div></div>' +
    seatHTML(3) +
    '<div class="me' + (meTurn ? ' turn' : '') + '" data-seat="' + ME + '">' +
    '<div class="who"><span>Вы</span>' + (g.dealer === ME ? '<span class="dealer">сдаёте</span>' : '') +
    '<span class="meta">' + (g.rules.noBids ? '' : 'заказ <b>' + myBid + '</b> · ') + 'взято <b>' + g.taken[ME] + '</b></span></div>' +
    panelHTML() +
    '<div class="hand">' + handHTML() + '</div>' +
    '</div>';
  sideHTML();
  syncPanelScrim();
  runFlights();
  if (dealing) {
    /* DOM перерисован: даём браузеру кадр на отрисовку, затем запускаем анимацию.
       Сброс dealing после старта, чтобы не потерять раздачу при мгновенном ререндере. */
    dealing = false;
    setTimeout(dealAnim, 80);
  }
  else if (document.querySelectorAll('.hand [data-id]').length !== nBefore) shiftHand(before);
}
function step() {
  clearTimeout(timer);
  jokerPick = false;
  if (match && g.phase === 'gameEnd') D.matchFinishGame(match);
  var key = (match ? match.games.length + ':' : '') + mode + ':' + g.round;
  var isNewRound = key !== roundKey && (g.phase === 'bidding' || g.phase === 'play');
  if (isNewRound) { roundKey = key; dealing = true; }
  var lead = isNewRound && !REDUCED ? 1100 : 0;
  render();
  var p = g.phase;
  if (p === 'bidding' && g.turn !== 0) {
    timer = setTimeout(function () { D.placeBid(g, g.turn, D.botBid(g, g.turn)); step(); }, 750 + lead);
  } else if (p === 'play' && g.turn !== 0) {
    timer = setTimeout(function () {
      var seat = g.turn, m = D.botPlay(g, seat);
      var b = document.querySelector('.seat[data-seat="' + seat + '"] .backs');
      if (b) flights.push({ sel: '.trick [data-fid="' + m.card.id + '"]', from: fromRect(b.getBoundingClientRect()), ms: 460 });
      if (!m.card.joker) playCardSound();
      D.playCard(g, seat, m.card.id, m.opts);
      step();
    }, 850 + lead);
  } else if (p === 'trickEnd') {
    timer = setTimeout(function () {
      var wait = collectAnim(g.trickWinner);
      timer = setTimeout(function () { D.collectTrick(g); step(); }, wait);
    }, 1150);
  } else if (p === 'roundEnd') {
    /* Очки всплывают над игроками, следующий круг начинается сам через 3 секунды. */
    showRoundPoints();
    timer = setTimeout(function () {
      if (!g || g.phase !== 'roundEnd') return;
      D.startRound(g);
      step();
    }, REDUCED ? 1200 : 3000);
  } else if (p === 'gameEnd' && match && match.games.length >= 4 && match.games.length < 4 + match.picks.length) {
    /* Соло-автостарт: впереди дополнительная игра — пауза 4 сек, затем переход (существующий timer;
       stopSolo() уже очищает его при выходе в меню). */
    showRoundPoints();
    timer = setTimeout(function () {
      if (!match || !g || g.phase !== 'gameEnd') return;
      D.matchNext(match);
      afterMatchStep();
    }, REDUCED ? 1200 : 4000);
  }
}
/* Открыт ли лист подсчёта: пока он открыт, скрим закрывает стол, поэтому первый клик
   по карте/заказу сначала закрывает лист — игрок не теряет возможность сходить. */
function closeSheetIfOpen() {
  if (!sheetOpen) return false;
  toggleSheet();
  return true;
}
function toggleSheet() {
  sheetOpen = !sheetOpen;
  $('sheetPanel').hidden = !sheetOpen; $('scrim').hidden = !sheetOpen;
  $('sheetBtn').setAttribute('aria-expanded', sheetOpen ? 'true' : 'false');
  scrollKey = null;
  if (sheetOpen) {
    sideHTML();
    /* Ход ещё у игрока: предупредим, что стол перекрыт листом и сервер ограничен по времени. */
    if (g && g.phase === 'play' && g.turn === ME) toast('Ваш ход: клик по карте закроет лист и сыграет её.');
  }
}
function joinFlow(t) {
  if (t.dataset.act === 'create') { doCreateTable(); return; }
  if (t.dataset.act === 'joinid') { joinByCode(t.dataset.code, null); return; }
  if (t.dataset.act === 'joincode') { doJoinCode(); return; }
}
/* Соло-партия: состав дополнительных игр выбирается в окне перед стартом. */
var soloModalBuilt = false;
function showSoloModal() {
  var m = $('soloModal');
  if (!m) return;
  pendingCreate = { pub: 1, bots: 1, optCount: 3, optGames: ['gold', 'silver', 'misere'] };
  var hint = m.querySelector('.og-hint');
  renderOptionalBlock(m, hint);
  openModal('soloModal');
}
function newMatch(optional) {
  clearTimeout(timer);
  online = null; drawing = false; setTopButtons();
  jokerPick = false; roundKey = null; scrollKey = null; flights = [];
  if (sheetOpen) toggleSheet();
  hideMainMenu();
  match = D.createMatch(optional ? { optional: optional } : {});
  mode = 'nine';
  g = D.createGame({ rules: { mode: 'nine' } });
  syncModes();
  D.drawForDealer(g);
  match.firstDealer = g.dealer;
  drawK = 0;
  stepDraw();
}
function afterMatchStep() {
  if (match.stage === 'game') { g = match.current; mode = match.mode; drawK = null; step(); }
  else { clearTimeout(timer); renderMatchStage(); }
}
function newGame() {
  clearTimeout(timer);
  jokerPick = false; roundKey = null; scrollKey = null; flights = [];
  match = null;
  g = D.createGame({ rules: mode === 'control' ? { mode: 'percent', rounds: 1 } : { mode: mode } });
  syncModes();
  D.drawForDealer(g);
  drawK = 0;
  stepDraw();
}
document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-act],[data-bid],[data-id],[data-jk],[data-mode],[data-vote],[data-game],[data-menu],[data-close],[data-felt],[data-deck],[data-emoji],[data-pub],[data-bots],[data-code],[data-optcount],[data-optgame]');
  /* Тема хранится атрибутами data-felt/data-deck на <html>. Без этой проверки поиск
     вверх по дереву доходил до <html> и любой клик считался выбором цвета стола. */
  if (t && (t === document.documentElement || t === document.body)) t = null;
  /* Кнопки, распознаваемые по id */
  var byId = e.target.closest('#musicSwitch,#jokerSwitch,#cardSoundSwitch,#dealSoundSwitch,#createGo,#joinGo,#copyLink,#copyCode,#gotoLobby,#chatSend,#menuBtn,#newBtn,#rulesBtn,#chatBtn,#saveName,#soloGo');
  if (byId && byId.id === 'saveName') { saveName(); return; }
  if (t || byId) { ensureAudio(); if (SETTINGS.music && !musicOn) startMusic(); }
  if (byId && byId.id === 'cardSoundSwitch') { SETTINGS.cardSound = !SETTINGS.cardSound; saveSettings(); syncSwitch(byId, SETTINGS.cardSound); if (SETTINGS.cardSound) { playCardSound(); toast('🃏 Звук хода включён'); } else { toast('🃏 Звук хода выключен'); } return; }
  if (byId && byId.id === 'dealSoundSwitch') { SETTINGS.dealSound = !SETTINGS.dealSound; saveSettings(); syncSwitch(byId, SETTINGS.dealSound); if (SETTINGS.dealSound) { playDealSound(); toast('🎴 Звук раздачи включён'); } else { toast('🎴 Звук раздачи выключен'); } return; }
  /* --- новые экраны и настройки --- */
  if (t && t.dataset.menu) { menuClick(t.dataset.menu); return; }
  if (t && t.dataset.close) { closeModal(t.dataset.close); return; }
  if (t && t.dataset.felt) { SETTINGS.felt = t.dataset.felt; saveSettings(); applyTheme(); refreshSettingsUI(); return; }
  if (t && t.dataset.deck) { SETTINGS.deck = t.dataset.deck; saveSettings(); applyTheme(); refreshSettingsUI(); return; }
  if (t && t.dataset.emoji) { var inp = $('chatInput'); inp.value += t.dataset.emoji; inp.focus(); return; }
  if (byId && byId.id === 'musicSwitch') {
    SETTINGS.music = !SETTINGS.music;
    if (SETTINGS.music) { startMusic(); toast('🎵 Музыка включена'); }
    else { stopMusic(); toast('🎵 Музыка выключена'); }
    saveSettings(); syncSwitch(byId, SETTINGS.music); return;
  }
  if (byId && byId.id === 'jokerSwitch') { SETTINGS.jokerSound = !SETTINGS.jokerSound; saveSettings(); syncSwitch(byId, SETTINGS.jokerSound); if (SETTINGS.jokerSound) { playJokerSound(); toast('🃏 Звук Джокера включён'); } else { toast('🃏 Звук Джокера выключен'); } return; }
  if (byId && byId.id === 'createGo') { doCreateTable(); return; }
  if (byId && byId.id === 'soloGo') { closeModal('soloModal'); newMatch(pendingCreate.optGames.slice()); return; }
  /* Выбор дополнительных в окне соло-игры (та же логика, что и в окне создания). */
  if (t && (t.dataset.optcount !== undefined || t.dataset.optgame !== undefined) && t.closest('#soloModal')) {
    if (optionalBlockClick(t, $('soloModal'), $('soloModal').querySelector('.og-hint'))) return;
  }
  if (byId && byId.id === 'joinGo') { doJoinCode(); return; }
  if (byId && byId.id === 'copyLink') { copyText($('inviteLink').href, 'Ссылка скопирована'); return; }
  if (byId && byId.id === 'copyCode') { copyText($('inviteCode').textContent, 'Код скопирован'); return; }
  if (byId && byId.id === 'gotoLobby') { closeModal('inviteModal'); if (online) renderLobby(curView); return; }
  if (byId && byId.id === 'chatSend') { sendChat(); return; }
  /* Переключатели типа стола и ботов — только внутри окна создания стола,
     иначе любой элемент с таким атрибутом перехватывает клик. */
  if (t && t.dataset.pub !== undefined && t.closest('#createModal')) { pendingCreate.pub = parseInt(t.dataset.pub, 10); markOnSel('tableTypeSeg', 'pub', t.dataset.pub); $('pubHint').textContent = pendingCreate.pub === 1 ? 'Открытый стол виден всем в списке. Закрытый — вход только по коду или ссылке.' : 'Закрытый стол: войти можно только по коду или ссылке.'; return; }
  if (t && t.dataset.bots !== undefined && t.closest('#createModal')) { pendingCreate.bots = parseInt(t.dataset.bots, 10); markOnSel('botsSeg', 'bots', t.dataset.bots); $('botsHint').textContent = pendingCreate.bots === 1 ? 'Включены: пустые места займут боты. Выключены: нужны ровно 4 живых игрока.' : 'Выключены: нужны ровно 4 живых игрока, боты не участвуют.'; return; }
  /* Дополнительные игры — только внутри окна создания стола (иначе перехват кликов). */
  if (t && (t.dataset.optcount !== undefined || t.dataset.optgame !== undefined) && t.closest('#createModal')) {
    if (optionalBlockClick(t, $('createModal'), $('optHint'))) return;
  }
  if (!t) return;
  var onMenu = document.body.classList.contains('menu');
  try {
    if (t.dataset.act === 'rules') { openRulesList(); return; }
    if (t.dataset.act === 'close-rules') { closeRulesList(); return; }
    if (t.dataset.act === 'close-rules-content') { closeRulesContent(); return; }
    if (t.dataset.act === 'back-to-rules') { closeRulesContent(); return; }
    if (t.dataset.game) { openRulesContent(t.dataset.game); return; }
    if (t.dataset.act === 'solo') { showSoloModal(); return; }
    if (t.dataset.act === 'chat') { if (chatOpen) closeChat(); else openChat(); return; }
    if (t.dataset.act === 'create' || t.dataset.act === 'joincode' || t.dataset.act === 'joinid') { joinFlow(t); return; }
    if (onlineClick(t)) return;
    if (t.dataset.mode) { mode = t.dataset.mode; newGame(); return; }
    if (t.dataset.act === 'sheet') { toggleSheet(); return; }
    if (t.dataset.act === 'newmatch') { newMatch(); return; }
    if (t.dataset.act === 'new') { if (match) newMatch(); else newGame(); return; }
    if (t.dataset.act === 'start') {
      if (drawK !== null && drawK >= g.drawLog.length) {
        drawK = null;
        if (match) { match.firstDealer = g.dealer; D.matchStartGame(match, 'nine'); afterMatchStep(); }
        else { D.startRound(g); step(); }
      }
      return;
    }
    if (t.dataset.act === 'mnext') { if (match && g.phase === 'gameEnd') { D.matchNext(match); afterMatchStep(); } return; }
    if (t.dataset.vote) {
      if (match && match.stage === 'vote' && !match.vote.done) { D.matchCast(match, 0, t.dataset.vote === 'yes'); renderMatchStage(); }
      return;
    }
    if (t.dataset.act === 'vnext') {
      if (match && match.stage === 'vote' && match.vote.done) { D.matchAfterVote(match); afterMatchStep(); }
      return;
    }
    if (t.dataset.act === 'next') { if (g.phase === 'roundEnd') { closePanel(function () { D.startRound(g); step(); }); } return; }
    if (t.dataset.bid !== undefined) {
      if (g.phase === 'bidding' && g.turn === 0) {
        closeSheetIfOpen();
        closePanel(function () { D.placeBid(g, 0, parseInt(t.dataset.bid, 10)); step(); });
      }
      return;
    }
    if (t.dataset.jk !== undefined) {
      var v = t.dataset.jk;
      if (!(jokerPick && g.phase === 'play' && g.turn === 0)) return;
      var lead = g.trick.length === 0;
      if (v === 'cancel') { jokerPick = false; render(); return; }
      if (v === 'back') { jokerPick = 'choose'; render(); return; }
      if (v === 'demand') { if (lead) { jokerPick = 'demand'; render(); } return; }
      var opts;
      if (v === 'take' || v === 'dump') opts = { mode: v };
      else if (lead && D.SUITS.indexOf(v) >= 0) opts = { mode: 'take', demand: v };
      else return;
      flyHuman('JK');
      D.playCard(g, 0, 'JK', opts); step();
      return;
    }
    if (t.dataset.id) {
      if (g.phase === 'play' && g.turn === 0) {
        if (t.dataset.id === 'JK') {
          closeSheetIfOpen();
          if (D.legalCards(g, 0).some(function (c) { return c.joker; })) { jokerPick = 'choose'; render(); }
          return;
        }
        closeSheetIfOpen();
        flyHuman(t.dataset.id);
        playCardSound();
        D.playCard(g, 0, t.dataset.id); step();
      }
    }
  } catch (err) { }
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Enter' && e.target && e.target.id === 'chatInput') { sendChat(); return; }
  if (e.key === 'Enter' && e.target && e.target.id === 'joinCode') { doJoinCode(); return; }
  if (e.key === 'Enter' && e.target && e.target.id === 'setName') { e.preventDefault(); saveName(); return; }
  if (e.key === 'Escape') {
    var modals = ['rulesContent', 'rulesModal', 'createModal', 'settingsModal', 'joinModal', 'inviteModal', 'soloModal'];
    for (var i = 0; i < modals.length; i++) {
      var el = $(modals[i]);
      if (el && !el.hidden) { closeModal(el.id); return; }
    }
    if (chatOpen) { closeChat(); return; }
    if (sheetOpen) toggleSheet();
  }
});
/* ---------- Загрузочный экран: имитация загрузки 4.5с, затем плавное скрытие ---------- */
var splashDone = false; /* защита от повторного удаления */
function showSplash() {
  var sp = $('splash'), fill = $('splashFill'), pct = $('splashPct');
  if (!sp) return;
  document.body.classList.add('splash-lock');
  var DURATION = 4500;
  if (REDUCED) {
    /* статичная полоса: без анимации заполнения, скрытие через те же 4.5с без fade */
    fill.style.width = '100%';
    pct.textContent = '100%';
    setTimeout(function () { finishSplash(); }, DURATION);
    return;
  }
  var t0 = null;
  function frame(ts) {
    if (splashDone) return;
    if (t0 === null) t0 = ts;
    var k = Math.min(1, (ts - t0) / DURATION);
    var p = Math.round(k * 100);
    fill.style.width = p + '%';
    pct.textContent = p + '%';
    if (k < 1) requestAnimationFrame(frame);
    else {
      sp.classList.add('fade-out');
      setTimeout(finishSplash, 500);
    }
  }
  requestAnimationFrame(frame);
}
function finishSplash() {
  if (splashDone) return;
  splashDone = true;
  var sp = $('splash');
  if (sp && sp.parentNode) sp.parentNode.removeChild(sp);
  document.body.classList.remove('splash-lock');
}
loadSettings();
applyTheme();
buildEmojiRow();
showSplash();
netInit();
})();