const grid = document.getElementById('grid');
const tpl = document.getElementById('card-tpl');

let games = [];
let filter = 'all';
/** id du jeu à ouvrir dès qu'il est prêt */
let pending = null;
let pollTimer = null;
const cards = new Map();

// `?ludo=<port>` permet au jeu d'afficher un bouton de retour vers cette page.
const hubPort = location.port || (location.protocol === 'https:' ? '443' : '80');
const gameUrl = (g) =>
  `${g.type === 'static' ? g.path : `${location.protocol}//${location.hostname}:${g.port}/`}?ludo=${hubPort}`;
const isSolo = (g) => /solo/i.test(g.players);

async function load() {
  try {
    const res = await fetch('/api/games', { cache: 'no-store' });
    games = (await res.json()).games;
  } catch {
    /* serveur momentanément injoignable : on garde l'état précédent */
  }
  render();
  return games;
}

function render() {
  for (const g of games) {
    let card = cards.get(g.id);
    if (!card) {
      card = buildCard(g);
      cards.set(g.id, card);
      grid.append(card.root);
    }
    updateCard(card, g);
    card.root.hidden = !(filter === 'all' || (filter === 'solo' ? isSolo(g) : !isSolo(g)));
  }
}

function buildCard(g) {
  const root = tpl.content.firstElementChild.cloneNode(true);
  const $ = (sel) => root.querySelector(sel);
  root.style.setProperty('--c1', g.colors[0]);
  root.style.setProperty('--c2', g.colors[1]);
  root.style.animationDelay = `${cards.size * 80}ms`;
  $('.icon').textContent = g.icon;
  $('.name').textContent = g.name;
  $('.tagline').textContent = g.tagline;
  $('.desc').textContent = g.description;
  for (const chip of [g.players, ...g.modes]) {
    const li = document.createElement('li');
    li.textContent = chip;
    $('.chips').append(li);
  }
  const card = { root, status: $('.status'), play: $('.play'), label: $('.play .label'), error: $('.error') };
  card.play.addEventListener('click', () => play(g.id));
  return card;
}

function updateCard(card, g) {
  const waiting = pending === g.id;
  const busy = waiting && g.status === 'preparing';
  card.status.textContent = g.status === 'preparing' ? 'En préparation' : '';
  card.status.className = `status ${g.status === 'preparing' ? 'busy' : ''}`;

  card.play.disabled = busy;
  card.play.classList.toggle('loading', busy);
  card.label.textContent = busy ? 'Lancement…' : 'Jouer';
  card.play.setAttribute('aria-label', `${card.label.textContent} — ${g.name}`);
  card.error.hidden = !(waiting && g.status === 'error');
}

function play(id) {
  const g = games.find((x) => x.id === id);
  if (g.status === 'running') {
    location.href = gameUrl(g);
    return;
  }
  // Jeu en cours de préparation : on attend qu'il soit prêt, puis on l'ouvre.
  pending = id;
  render();
  poll();
}

function poll() {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(async () => {
    await load();
    const g = games.find((x) => x.id === pending);
    if (g?.status === 'running') { pending = null; location.href = gameUrl(g); return; }
    if (pending || games.some((x) => x.status === 'preparing')) poll();
  }, 1000);
}

document.querySelectorAll('.filters button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filters button').forEach((b) => b.classList.toggle('active', b === btn));
    filter = btn.dataset.filter;
    render();
  });
});

// Au chargement et au retour sur la page (bouton « précédent »), l'état est rafraîchi.
window.addEventListener('pageshow', async () => {
  pending = null;
  const list = await load();
  if (list.some((g) => g.status === 'preparing')) poll();
});
