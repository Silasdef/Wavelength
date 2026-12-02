(() => {
  'use strict';

  const STEPS = [0.1, 0.5, 1, 2, 8, 15];
  const MAX_TRIES = STEPS.length;
  // points selon l'essai où la chanson est trouvée (0,1 s → 15 s)
  const POINTS = [10000, 7500, 5000, 2500, 1000, 500];
  const nf = (n) => n.toLocaleString('fr-FR');
  const TIMELINE = 15;
  const FULL = 30;
  const EPOCH = Date.UTC(2026, 0, 1);
  const CATS = {
    fr: { label: 'Français', flag: '🇫🇷' },
    int: { label: 'Anglais', flag: '🇬🇧' },
    all: { label: 'Les deux', flag: '🌍' },
  };

  const $ = (id) => document.getElementById(id);
  const audio = $('audio');
  const els = {
    home: $('screen-home'), game: $('screen-game'), player: document.querySelector('.player'),
    guesses: $('guesses'), play: $('btn-play'), icoPlay: $('ico-play'), icoPause: $('ico-pause'),
    seek: $('timeline-wrap'), timeline: $('timeline'), thumb: $('timeline-thumb'),
    fill: $('timeline-fill'), unlocked: $('timeline-unlocked'), marks: $('timeline-marks'), tCur: $('t-cur'), tMax: $('t-max'),
    loading: $('loading'), input: $('guess-input'), sugg: $('suggestions'), skip: $('btn-skip'),
    submit: $('btn-submit'), guessArea: $('guess-area'), result: $('result'), subtitle: $('subtitle'),
  };

  // ---------- utils ----------
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' et ').replace(/[^a-z0-9]+/g, ' ').trim();
  const pad = (n) => String(n).padStart(2, '0');
  const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const dayIndex = () => { const d = new Date(); return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / 864e5); };
  const fmtSec = (t) => `${String(t).replace('.', ',')} s`;
  const fmt = (t) => `0:${pad(Math.floor(t))}`;

  function mulberry32(a) {
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function seededShuffle(arr, seed) {
    const a = arr.slice(), r = mulberry32(seed);
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), 1800);
  }

  const SONGS = window.SONGS.map((s) => ({ ...s, _n: norm(`${s.title} ${s.artist}`), _t: norm(s.title) }));
  const artistParts = (a) => norm(a).split(/ et | feat | x /).map((s) => s.trim()).filter(Boolean);

  // ---------- state ----------
  const st = {
    mode: load('refrain:mode', 'daily'),
    cat: load('refrain:cat', 'fr'),
    rounds: load('refrain:rounds', 10), // 5, 10 ou 0 = illimité
    session: null, // partie libre : { total, round, points, wins, results }
    song: null, guesses: [], finished: false, won: false,
    selected: null, playing: false, raf: 0,
  };

  const poolFor = (cat) => SONGS.filter((s) => cat === 'all' || s.cat === cat);
  const pool = () => poolFor(st.cat);
  const dailyKey = (cat = st.cat) => `refrain:daily:${todayStr()}:${cat}`;
  const statsKey = () => `refrain:stats:${st.mode}:${st.cat}`;

  function pickDaily() {
    const seed = { fr: 1789, int: 1969, all: 2026 }[st.cat];
    const list = seededShuffle(pool(), seed);
    return list[((dayIndex() % list.length) + list.length) % list.length];
  }
  function pickFree() {
    const recent = load('refrain:recent', []);
    let list = pool().filter((s) => !recent.includes(s.id));
    if (!list.length) list = pool();
    const s = list[Math.floor(Math.random() * list.length)];
    save('refrain:recent', [s.id, ...recent].slice(0, 300));
    return s;
  }

  // ---------- écrans ----------
  function showHome(push = true) {
    resetAudio();
    els.home.hidden = false; els.game.hidden = true;
    $('btn-home').hidden = true; $('btn-help').hidden = false;
    renderHome();
    if (push && location.hash) history.pushState(null, '', location.pathname);
  }
  function showGame(cat, push = true) {
    st.cat = cat; save('refrain:cat', cat);
    els.home.hidden = true; els.game.hidden = false;
    $('btn-home').hidden = false; $('btn-help').hidden = true;
    $('cat-chip').textContent = `${CATS[cat].flag} ${CATS[cat].label}`;
    if (push) history.pushState(null, '', `#${cat}`);
    st.session = null;
    newRound();
  }
  function renderHome() {
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === st.mode));
    document.querySelectorAll('[data-rounds]').forEach((b) => b.classList.toggle('active', +b.dataset.rounds === st.rounds));
    $('rounds-row').hidden = st.mode !== 'free';
    document.querySelectorAll('[data-count]').forEach((el) => {
      const c = el.dataset.count, n = poolFor(c).length;
      const d = load(dailyKey(c), null);
      let txt = `${n.toLocaleString('fr-FR')} chansons`;
      if (st.mode === 'daily' && d?.finished) txt += d.won ? ` · <b>Défi réussi ✓</b>` : ' · Défi terminé';
      el.innerHTML = txt;
    });
  }
  window.addEventListener('popstate', () => {
    const c = location.hash.slice(1);
    if (CATS[c]) showGame(c, false); else showHome(false);
  });

  // ---------- partie ----------
  function newRound() {
    resetAudio();
    st.selected = null; els.input.value = ''; hideSugg();
    if (st.mode === 'daily') {
      st.song = pickDaily();
      const saved = load(dailyKey(), null);
      st.guesses = saved?.guesses ?? []; st.finished = !!saved?.finished; st.won = !!saved?.won;
      els.subtitle.textContent = `Défi n°${dayIndex() + 1} · ${new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}`;
    } else {
      if (!st.session) st.session = { total: st.rounds, round: 0, points: 0, wins: 0, results: [] };
      st.session.round++;
      st.song = pickFree();
      st.guesses = []; st.finished = false; st.won = false;
    }
    st.summary = false;
    stakeShown = null;
    loadAudio(st.song);
    render();
  }

  function persistDaily() {
    if (st.mode === 'daily') save(dailyKey(), { guesses: st.guesses, finished: st.finished, won: st.won });
  }

  function addGuess(g) {
    if (st.finished) return;
    st.guesses.push(g);
    if (g.type === 'ok') finish(true);
    else if (st.guesses.length >= MAX_TRIES) finish(false);
    persistDaily();
    resetAudio();
    render();
    setTimeout(play, 200);
  }

  function finish(won) {
    st.finished = true; st.won = won;
    const s = load(statsKey(), { played: 0, wins: 0, streak: 0, max: 0, dist: [0, 0, 0, 0, 0, 0, 0], last: null });
    s.played++;
    if (won) {
      s.wins++;
      s.streak = (st.mode === 'daily' && s.last !== null && s.last !== dayIndex() - 1) ? 1 : s.streak + 1;
      s.max = Math.max(s.max, s.streak);
      s.dist[st.guesses.length - 1]++;
    } else { s.streak = 0; s.dist[6]++; }
    s.last = dayIndex();
    save(statsKey(), s);
    if (st.mode === 'free' && st.session) {
      const pts = won ? POINTS[st.guesses.length - 1] : 0;
      st.session.points += pts; st.session.wins += won ? 1 : 0;
      st.session.results.push({ song: st.song, won, tries: st.guesses.length, pts });
    }
  }

  const isLastRound = () => st.mode === 'free' && st.session?.total && st.session.round >= st.session.total;
  const roundEmoji = (r) => (r.won ? ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣'][r.tries - 1] : '❌');

  function renderSubtitle() {
    if (st.mode === 'daily') {
      els.subtitle.textContent = `Défi n°${dayIndex() + 1} · ${new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}`;
      $('rounds-dots').hidden = true;
      return;
    }
    const ss = st.session;
    els.subtitle.innerHTML = ss.total
      ? `Manche <b>${ss.round}</b> / ${ss.total} · <b>${nf(ss.points)}</b> pts`
      : `Manche <b>${ss.round}</b> · <b>${nf(ss.points)}</b> pts · ${ss.wins} trouvée${ss.wins > 1 ? 's' : ''}`;
    const dots = $('rounds-dots');
    dots.hidden = !ss.total;
    if (ss.total) {
      dots.innerHTML = Array.from({ length: ss.total }, (_, i) => {
        const r = ss.results[i];
        const cls = r ? (r.won ? 'won' : 'lost') : (i === ss.round - 1 ? 'cur' : '');
        return `<i class="${cls}"></i>`;
      }).join('');
    }
  }

  function showSummary() {
    resetAudio();
    st.summary = true;
    const ss = st.session, max = ss.total * POINTS[0];
    const ratio = ss.points / max;
    $('sum-title').textContent = ratio >= .75 ? 'Oreille absolue ! 🏆' : ratio >= .5 ? 'Très belle partie ! 🎉' : ratio >= .25 ? 'Pas mal du tout ! 👏' : 'Il faut réviser ses classiques 😅';
    $('sum-score').innerHTML = `<b>${nf(ss.points)}</b><span>/ ${nf(max)} pts</span>`;
    $('sum-sub').textContent = `${ss.wins} chanson${ss.wins > 1 ? 's' : ''} trouvée${ss.wins > 1 ? 's' : ''} sur ${ss.total}`;
    const best = load(`refrain:best2:${st.cat}:${ss.total}`, 0);
    if (ss.points > best) save(`refrain:best2:${st.cat}:${ss.total}`, ss.points);
    $('sum-best').textContent = ss.points > best ? '🎖️ Nouveau record !' : `Record : ${nf(best)} pts`;
    const list = $('sum-list'); list.innerHTML = '';
    ss.results.forEach((r, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<span class="n">${i + 1}</span><img alt="" /><span class="t"><b></b><small></small></span><span class="p"></span>`;
      li.querySelector('img').src = r.song.art;
      li.querySelector('b').textContent = r.song.title;
      li.querySelector('small').textContent = r.song.artist;
      li.querySelector('.p').textContent = r.won ? `+${nf(r.pts)}` : '✗';
      li.classList.add(r.won ? 'won' : 'lost');
      list.appendChild(li);
    });
    render();
  }

  function submitGuess() {
    const sel = st.selected; if (!sel || st.finished) return;
    if (st.guesses.some((g) => g.id === sel.id)) { toast('Déjà essayé !'); return; }
    let type = 'bad';
    if (sel.id === st.song.id) type = 'ok';
    else {
      const a = artistParts(sel.artist), b = artistParts(st.song.artist);
      if (a.some((x) => b.includes(x))) type = 'partial';
    }
    st.selected = null; els.input.value = ''; hideSugg();
    addGuess({ type, id: sel.id, text: `${sel.title} — ${sel.artist}` });
  }

  function skip() {
    if (st.finished) return;
    addGuess({ type: 'skip', text: st.guesses.length === MAX_TRIES - 1 ? 'Abandonné' : 'Passé' });
  }

  // ---------- audio (un seul bouton lecture / pause) ----------
  let audioReady = false;
  function loadAudio(song, retried = false) {
    audioReady = false; els.play.disabled = true; els.loading.hidden = false;
    els.loading.textContent = "Chargement de l'extrait…";
    audio.src = song.preview; audio.load();
    audio.oncanplaythrough = () => { if (st.song !== song) return; audioReady = true; els.play.disabled = false; els.loading.hidden = true; };
    audio.onerror = async () => {
      if (st.song !== song) return;
      if (!retried) {
        try {
          const r = await fetch(`https://itunes.apple.com/lookup?id=${song.id}&country=${song.cc || 'fr'}`).then((x) => x.json());
          const url = r.results?.[0]?.previewUrl;
          if (url) { song.preview = url; loadAudio(song, true); return; }
        } catch { /* ignore */ }
      }
      els.loading.textContent = 'Extrait indisponible 😕';
      if (st.mode === 'free') { els.loading.textContent += ' — chanson suivante…'; setTimeout(() => { st.session.round--; newRound(); }, 1200); }
    };
  }

  const clipLimit = () => (st.finished ? FULL : STEPS[Math.min(st.guesses.length, MAX_TRIES - 1)]);
  const scale = () => (st.finished ? FULL : TIMELINE);

  async function play() {
    if (!audioReady || st.playing) return;
    // reprend là où on s'était arrêté, sinon repart du début
    if (audio.currentTime >= clipLimit() - 0.02 || audio.ended) audio.currentTime = 0;
    try { await audio.play(); } catch { return; }
    st.playing = true; updatePlayUI();
    const tick = () => {
      const t = audio.currentTime;
      drawProgress(t);
      if (t >= clipLimit() || audio.ended) { pause(); audio.currentTime = 0; return; }
      st.raf = requestAnimationFrame(tick);
    };
    st.raf = requestAnimationFrame(tick);
  }
  function pause() {
    cancelAnimationFrame(st.raf);
    if (!audio.paused) audio.pause();
    st.playing = false; updatePlayUI();
  }
  function resetAudio() {
    pause();
    if (audio.readyState > 0) audio.currentTime = 0;
    drawProgress(0);
  }
  const toggle = () => (st.playing ? pause() : play());
  function drawProgress(t) {
    els.fill.style.width = `${Math.min(t / scale(), 1) * 100}%`;
    els.tCur.textContent = fmt(t);
    els.thumb.style.left = `${Math.min(t / scale(), 1) * 100}%`;
  }

  // ---------- barre de lecture déplaçable ----------
  let dragging = false;
  function seekFromPointer(e) {
    if (!audioReady) return;
    const r = els.timeline.getBoundingClientRect();
    const ratio = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1);
    // on ne peut pas dépasser la partie débloquée de l'extrait
    const t = Math.min(ratio * scale(), clipLimit() - 0.05);
    audio.currentTime = Math.max(t, 0);
    drawProgress(audio.currentTime);
  }
  els.seek.addEventListener('pointerdown', (e) => {
    if (!audioReady) return;
    dragging = true; els.seek.classList.add('dragging');
    els.seek.setPointerCapture(e.pointerId);
    seekFromPointer(e);
  });
  els.seek.addEventListener('pointermove', (e) => { if (dragging) seekFromPointer(e); });
  const endDrag = () => { dragging = false; els.seek.classList.remove('dragging'); };
  els.seek.addEventListener('pointerup', endDrag);
  els.seek.addEventListener('pointercancel', endDrag);
  els.seek.addEventListener('keydown', (e) => {
    if (!audioReady || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const step = st.finished ? 1 : 0.25;
    const t = audio.currentTime + (e.key === 'ArrowRight' ? step : -step);
    audio.currentTime = Math.min(Math.max(t, 0), clipLimit() - 0.05);
    drawProgress(audio.currentTime);
  });
  function updatePlayUI() {
    els.icoPlay.toggleAttribute('hidden', st.playing); els.icoPause.toggleAttribute('hidden', !st.playing);
    els.play.setAttribute('aria-label', st.playing ? 'Pause' : 'Lecture');
    els.player.classList.toggle('playing', st.playing);
  }

  // ---------- rendu ----------
  // ---------- points en jeu (animés) ----------
  let stakeShown = null, stakeRaf = 0;
  function renderStake() {
    const n = st.guesses.length;
    const target = st.finished ? (st.won ? POINTS[n - 1] : 0) : POINTS[Math.min(n, MAX_TRIES - 1)];
    const box = $('stake'), val = $('stake-val'), delta = $('stake-delta');
    $('stake-label').textContent = st.finished ? (st.won ? 'Gagné' : 'Perdu') : 'En jeu';
    box.classList.toggle('won', st.finished && st.won);
    box.classList.toggle('lost', st.finished && !st.won);
    cancelAnimationFrame(stakeRaf);
    const from = stakeShown;
    stakeShown = target;
    if (from === null || from <= target || st.summary) { val.textContent = nf(target); return; }
    // baisse : compte à rebours + bulle rouge
    delta.textContent = `−${nf(from - target)}`;
    delta.classList.remove('show'); void delta.offsetWidth; delta.classList.add('show');
    box.classList.remove('drop'); void box.offsetWidth; box.classList.add('drop');
    const t0 = performance.now(), dur = 700;
    const step = (now) => {
      const k = Math.min((now - t0) / dur, 1), e = 1 - Math.pow(1 - k, 3);
      val.textContent = nf(Math.round((from + (target - from) * e) / 10) * 10);
      if (k < 1) stakeRaf = requestAnimationFrame(step);
    };
    stakeRaf = requestAnimationFrame(step);
  }

  function render() {
    renderSubtitle();
    $('stake').hidden = !!st.summary;
    renderStake();
    const sum = !!st.summary;
    $('summary').hidden = !sum;
    els.guesses.hidden = sum; els.player.hidden = sum;
    if (sum) { els.guessArea.hidden = true; els.result.hidden = true; return; }
    els.guesses.innerHTML = '';
    for (let i = 0; i < MAX_TRIES; i++) {
      const g = st.guesses[i], li = document.createElement('li');
      if (g) {
        li.className = g.type;
        const tag = { ok: '✅', partial: '🟨', bad: '❌', skip: '⏭' }[g.type];
        li.innerHTML = `<span class="tag">${tag}</span><span class="txt"></span>`;
        li.querySelector('.txt').textContent = g.text;
      } else if (i === st.guesses.length && !st.finished) li.className = 'current';
      els.guesses.appendChild(li);
    }
    const sc = scale();
    els.unlocked.style.width = `${(clipLimit() / sc) * 100}%`;
    els.marks.innerHTML = st.finished ? '' : STEPS.slice(0, -1).map((s) => `<i style="left:${(s / sc) * 100}%"></i>`).join('');
    els.tMax.textContent = fmt(sc);

    els.guessArea.hidden = st.finished;
    if (!st.finished) {
      const n = st.guesses.length;
      els.skip.textContent = n >= MAX_TRIES - 1 ? 'Abandonner' : `Passer (→ ${fmtSec(STEPS[n + 1])})`;
      els.submit.disabled = !st.selected;
    }
    els.result.hidden = !st.finished;
    if (st.finished) {
      const s = st.song;
      $('result-title').textContent = st.won
        ? ['Incroyable ! 🤯', 'Bravo ! 🎉', 'Bien joué ! 👏', 'Pas mal ! 🙂', 'De justesse ! 😅', 'Ouf ! 😮‍💨'][st.guesses.length - 1]
        : 'Raté… 😢';
      $('r-art').src = s.art; $('r-name').textContent = s.title; $('r-artist').textContent = s.artist;
      $('r-year').textContent = s.year || ''; $('r-link').href = s.link;
      $('btn-next').textContent = st.mode === 'daily' ? 'Partie libre →' : isLastRound() ? 'Voir le résultat 🏆' : 'Manche suivante →';
      $('countdown').hidden = st.mode !== 'daily';
    }
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === st.mode));
  }

  setInterval(() => {
    if (st.mode !== 'daily' || !st.finished || els.game.hidden) return;
    const now = new Date(), mid = new Date(now); mid.setHours(24, 0, 0, 0);
    const d = Math.floor((mid - now) / 1000);
    $('countdown').textContent = `Prochain défi dans ${pad(Math.floor(d / 3600))}:${pad(Math.floor(d / 60) % 60)}:${pad(d % 60)}`;
    if (d <= 0) newRound();
  }, 1000);

  // ---------- autocomplétion ----------
  let suggIdx = -1, suggList = [];
  function updateSugg() {
    const q = norm(els.input.value);
    st.selected = null; els.submit.disabled = true;
    if (q.length < 2) { hideSugg(); return; }
    const words = q.split(' ');
    suggList = SONGS.filter((s) => words.every((w) => s._n.includes(w)))
      .sort((a, b) => (b._t.startsWith(q) - a._t.startsWith(q)) || a.title.localeCompare(b.title))
      .slice(0, 10);
    if (!suggList.length) { hideSugg(); return; }
    suggIdx = -1;
    els.sugg.innerHTML = '';
    suggList.forEach((s, i) => {
      const li = document.createElement('li');
      li.innerHTML = '<span></span> <small></small>';
      li.firstChild.textContent = s.title; li.lastChild.textContent = `— ${s.artist}`;
      li.addEventListener('mousedown', (e) => { e.preventDefault(); choose(i); });
      els.sugg.appendChild(li);
    });
    els.sugg.hidden = false;
  }
  function hideSugg() { els.sugg.hidden = true; suggList = []; suggIdx = -1; }
  function choose(i) {
    const s = suggList[i]; if (!s) return;
    st.selected = s; els.input.value = `${s.title} — ${s.artist}`;
    els.submit.disabled = false; hideSugg();
  }
  function highlight() { [...els.sugg.children].forEach((li, i) => li.classList.toggle('sel', i === suggIdx)); els.sugg.children[suggIdx]?.scrollIntoView({ block: 'nearest' }); }

  els.input.addEventListener('input', updateSugg);
  els.input.addEventListener('blur', () => setTimeout(hideSugg, 100));
  els.input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' && suggList.length) { e.preventDefault(); suggIdx = (suggIdx + 1) % suggList.length; highlight(); }
    else if (e.key === 'ArrowUp' && suggList.length) { e.preventDefault(); suggIdx = (suggIdx - 1 + suggList.length) % suggList.length; highlight(); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (suggList.length) choose(suggIdx >= 0 ? suggIdx : 0);
      else if (st.selected) submitGuess();
    } else if (e.key === 'Escape') hideSugg();
  });

  // ---------- événements ----------
  els.play.addEventListener('click', toggle);
  els.submit.addEventListener('click', submitGuess);
  els.skip.addEventListener('click', skip);
  $('btn-next').addEventListener('click', () => {
    if (st.mode === 'daily') { st.mode = 'free'; save('refrain:mode', st.mode); st.session = null; }
    if (isLastRound()) showSummary(); else newRound();
  });
  document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
    st.mode = b.dataset.mode; save('refrain:mode', st.mode); st.session = null;
    if (els.game.hidden) renderHome(); else newRound();
  }));
  document.querySelectorAll('[data-rounds]').forEach((b) => b.addEventListener('click', () => {
    st.rounds = +b.dataset.rounds; save('refrain:rounds', st.rounds); renderHome();
  }));
  $('btn-replay').addEventListener('click', () => { st.session = null; newRound(); });
  $('btn-sum-home').addEventListener('click', () => showHome());
  $('btn-sum-share').addEventListener('click', async () => {
    const ss = st.session;
    const text = `Refrain ${CATS[st.cat].flag} — ${ss.total} manches : ${nf(ss.points)}/${nf(ss.total * POINTS[0])} pts\n${ss.results.map(roundEmoji).join('')}\n${location.origin}${location.pathname}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast('Copié dans le presse-papier !'); }
    } catch { /* annulé */ }
  });
  document.querySelectorAll('.card[data-cat]').forEach((b) => b.addEventListener('click', () => showGame(b.dataset.cat)));
  $('btn-home').addEventListener('click', () => showHome());
  $('logo').addEventListener('click', (e) => { e.preventDefault(); showHome(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === ' ' && !els.game.hidden && document.activeElement !== els.input && !document.querySelector('dialog[open]')) {
      e.preventDefault(); toggle();
    }
  });

  $('btn-share').addEventListener('click', async () => {
    const squares = Array.from({ length: MAX_TRIES }, (_, i) => {
      const g = st.guesses[i]; if (!g) return '⬛';
      return { ok: '🟩', partial: '🟨', bad: '🟥', skip: '⬜' }[g.type];
    }).join('');
    const flag = CATS[st.cat].flag;
    const head = st.mode === 'daily' ? `Refrain ${flag} n°${dayIndex() + 1}` : `Refrain ${flag} (manche ${st.session.round})`;
    const score = st.won ? `${st.guesses.length}/${MAX_TRIES}` : `X/${MAX_TRIES}`;
    const text = `${head} — ${score}\n🔊${squares}\n${location.origin}${location.pathname}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast('Copié dans le presse-papier !'); }
    } catch { /* annulé */ }
  });

  $('btn-help').addEventListener('click', () => $('dlg-help').showModal());
  $('btn-stats').addEventListener('click', () => {
    const s = load(statsKey(), { played: 0, wins: 0, streak: 0, max: 0, dist: [0, 0, 0, 0, 0, 0, 0] });
    $('stats-scope').textContent = `${st.mode === 'daily' ? 'Défi du jour' : 'Partie libre'} · ${CATS[st.cat].label}`;
    $('stats-grid').innerHTML = [
      [s.played, 'Parties'], [s.played ? Math.round((s.wins / s.played) * 100) : 0, '% victoires'],
      [s.streak, 'Série'], [s.max, 'Meilleure série'],
    ].map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
    const max = Math.max(1, ...s.dist);
    const hl = !els.game.hidden && st.finished ? (st.won ? st.guesses.length - 1 : 6) : -1;
    $('dist').innerHTML = s.dist.map((n, i) => `<div class="dist-row"><span style="width:14px">${i < 6 ? i + 1 : 'X'}</span>
      <div class="bar ${i === hl ? 'hl' : ''}" style="width:${Math.max(8, (n / max) * 100)}%">${n}</div></div>`).join('');
    $('dlg-stats').showModal();
  });

  // ---------- démarrage ----------
  const startCat = location.hash.slice(1);
  if (CATS[startCat]) showGame(startCat, false); else showHome(false);
  if (!localStorage.getItem('refrain:seenHelp')) { $('dlg-help').showModal(); localStorage.setItem('refrain:seenHelp', '1'); }
})();
