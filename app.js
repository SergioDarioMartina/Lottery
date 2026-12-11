'use strict';

const $ = id => document.getElementById(id);
const engine = LotteryDraw;
const sessionKey = 'lottery.draw.v1';
const brandKey = 'lottery.brand.v1';
const soundKey = 'lottery.sound';
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const sounds = {
  draw: new Audio('audio/click.wav'),
  reveal: new Audio('audio/notification.wav'),
  podium: new Audio('audio/rulloTamburi2.mp3'),
  finale: new Audio('audio/fireworks.mp3')
};
sounds.reveal.volume = 0.45;
sounds.podium.volume = 0.55;
sounds.finale.volume = 0.5;

let savedRaw = null;
let savedSession = null;
let session = null;
let pool = [];
let podium = new Map();
let logo = '';
let logoRequest = 0;
let busy = false;
let paused = false;
let sound = true;
let importing = false;

function withDrawLock(action) {
  return navigator.locks ? navigator.locks.request(sessionKey, action) : action();
}

function message(id, value = '') {
  $(id).textContent = value;
  $(id).hidden = !value;
}

function applyBrand(title, image) {
  $('brand-name').textContent = title;
  $('guide-brand-name').textContent = title;
  for (const id of ['brand-logo', 'guide-logo']) {
    $(id).hidden = !image;
    if (image) $(id).src = image;
    else $(id).removeAttribute('src');
  }
}

function updateBrand() {
  const title = $('title').value.trim() || 'Lottery';
  applyBrand(title, logo);
  $('remove-logo').hidden = !logo;
  try { sessionStorage.setItem(brandKey, JSON.stringify({ title, logo })); } catch {}
}

function restoreBrand() {
  try {
    const brand = JSON.parse(sessionStorage.getItem(brandKey));
    if (!brand || typeof brand.title !== 'string' || brand.title.length > 120 || !engine.validLogo(brand.logo)) return;
    $('title').value = brand.title;
    logo = brand.logo;
    updateBrand();
  } catch {}
}

function refreshRecovery() {
  try {
    savedRaw = localStorage.getItem(sessionKey);
    savedSession = engine.readSession(savedRaw);
  } catch {
    savedSession = null;
    message('setup-error', 'Impossibile leggere l’ultima estrazione dal browser.');
  }
  $('recovery').hidden = !savedSession;
  if (savedSession) {
    const { title, winners, prizes } = savedSession;
    $('recovery-summary').textContent = `${title} · ${winners.length} di ${prizes.length} premi estratti`;
  }
}

function play(name) {
  if (!sound) return;
  const audio = sounds[name];
  audio.currentTime = 0;
  audio.play().catch(() => {});
}

function stopSounds() {
  Object.values(sounds).forEach(audio => audio.pause());
}

function setSound(enabled) {
  sound = enabled;
  $('sound').setAttribute('aria-pressed', String(sound));
  $('sound').textContent = sound ? 'Audio attivo' : 'Audio spento';
  if (!sound) stopSounds();
}

function displayResult(result) {
  $('display-rank').textContent = `${result.rank}° premio`;
  $('display-prize').textContent = result.prize;
  $('digits').textContent = result.ticket ?? '—';
}

function buildPodium() {
  podium = new Map();
  $('podium').replaceChildren();
  session.prizes.slice(0, 3).forEach((prize, index) => {
    const card = document.createElement('div');
    const rank = document.createElement('span');
    const name = document.createElement('span');
    const number = document.createElement('strong');
    card.className = 'podium-card';
    rank.className = 'podium-rank';
    name.className = 'podium-name';
    rank.textContent = `${index + 1}° premio`;
    name.textContent = prize;
    number.textContent = '—';
    card.append(rank, number, name);
    $('podium').append(card);
    podium.set(index + 1, { card, number });
  });
}

function addResult({ rank, prize, ticket }) {
  const item = document.createElement('li');
  const order = document.createElement('span');
  const name = document.createElement('span');
  const number = document.createElement('strong');
  order.className = 'result-rank';
  order.textContent = `${rank}°`;
  name.textContent = prize;
  number.textContent = ticket;
  item.append(order, name, number);
  $('results').prepend(item);
  if (podium.has(rank)) {
    const slot = podium.get(rank);
    slot.number.textContent = ticket;
    slot.card.classList.add('awarded');
  }
}

function renderControls() {
  const complete = session.winners.length === session.prizes.length;
  $('counter').textContent = `${session.winners.length} / ${session.prizes.length}`;
  $('progress').max = session.prizes.length;
  $('progress').value = session.winners.length;
  $('empty').hidden = session.winners.length > 0;
  $('draw').hidden = complete;
  $('draw').disabled = paused || complete;
  $('pause').hidden = complete;
  $('pause').textContent = paused ? 'Riprendi' : 'Metti in pausa';
  $('backup-live').hidden = session.winners.length === 0;
  $('new').disabled = false;
  $('stage').dataset.canDraw = String(!paused && !complete);
  $('report-actions').hidden = !complete;
  $('ticket-search').hidden = !complete;
  $('status').textContent = complete ? 'Estrazione conclusa' : paused ? 'In pausa' : 'Estrazione attiva';
  $('status').dataset.state = complete ? 'complete' : paused ? 'paused' : 'active';
  const next = session.prizes.length - session.winners.length;
  $('stage-note').textContent = complete ? 'Tutti i premi sono stati assegnati.' :
    paused ? 'Premi Riprendi o F2 per continuare.' : `In palio · ${next}° premio`;
}

function openStage(state, restored) {
  session = state;
  pool = engine.remaining(state);
  paused = restored;
  $('setup').hidden = true;
  $('live').hidden = false;
  $('new').hidden = false;
  $('stage').dataset.phase = restored ? 'revealed' : 'ready';
  $('results').replaceChildren();
  $('announcement').textContent = '';
  $('ticket-search').reset();
  $('ticket-search-range').textContent = `Numeri da 1 a ${state.total.toLocaleString('it-IT')}.`;
  showTicketSearchResult();
  message('draw-error');
  applyBrand(state.title, state.logo);
  buildPodium();
  state.winners.forEach((_, index) => addResult(engine.result(state, index)));
  displayResult(engine.result(state, Math.max(0, state.winners.length - 1)));
  renderControls();
  $('live-title').focus();
}

function resumeStage(state) {
  $('tickets').value = state.total;
  $('prize-count').value = state.prizes.length;
  $('prizes').value = state.prizes.join('\n');
  $('excluded').value = state.excluded.join('\n');
  $('title').value = state.title;
  logoRequest++;
  logo = state.logo;
  $('logo').value = '';
  $('start').disabled = false;
  updateBrand();
  openStage(state, true);
}

function setProjectorMode(enabled) {
  document.body.classList.toggle('projector-mode', enabled);
  $('projector').setAttribute('aria-pressed', String(enabled));
  $('projector').textContent = enabled ? 'Esci da proiettore' : 'Modalità proiettore';
}

async function enterProjectorMode() {
  setProjectorMode(true);
  try {
    if (document.fullscreenEnabled) await document.documentElement.requestFullscreen();
  } catch {
    // Il palco ingrandito resta disponibile anche senza lo schermo intero.
  }
}

async function leaveProjectorMode() {
  setProjectorMode(false);
  if (document.fullscreenElement === document.documentElement) {
    try { await document.exitFullscreen(); } catch {}
  }
}

function downloadFile(contents, type, filename) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadBackup(state) {
  if (!state?.winners.length) return;
  const contents = JSON.stringify({ format: 'lottery-backup', version: 1, session: state });
  const filename = `lottery-backup-${new Date().toISOString().slice(0, 10)}-${state.winners.length}-premi.json`;
  downloadFile(contents, 'application/json', filename);
}

async function importBackup(file) {
  if (importing || session || !file) return;
  importing = true;
  $('backup-open').disabled = true;
  message('setup-error');
  try {
    let restored;
    try {
      restored = engine.readBackup(await file.text());
    } catch {
      throw new Error('Non riesco ad aprire il file. Scegli un backup JSON valido creato da Lottery.');
    }

    const previous = localStorage.getItem(sessionKey);
    const raw = JSON.stringify(restored);
    if (previous !== null && previous !== raw &&
        !confirm(`Caricare «${restored.title}» con ${restored.winners.length} premi estratti? Il backup sostituirà l’estrazione salvata in questo browser.`)) return;

    await withDrawLock(() => {
      if (localStorage.getItem(sessionKey) !== previous) {
        throw new Error('L’estrazione salvata è cambiata in un’altra scheda. Riprova a caricare il backup.');
      }
      try {
        localStorage.setItem(sessionKey, raw);
      } catch {
        throw new Error('Il browser non ha potuto salvare il backup. Verifica che ci sia spazio disponibile.');
      }
      savedRaw = raw;
    });
    resumeStage(restored);
  } catch (error) {
    message('setup-error', error.message || 'Impossibile caricare il backup.');
  } finally {
    importing = false;
    $('backup-open').disabled = false;
  }
}

function animateTicket(result) {
  if (motion.matches || typeof $('digits').animate !== 'function') return Promise.resolve();
  const duration = result.rank <= 3 ? 6600 : 1600;
  const strip = $('digits');
  strip.replaceChildren();
  // Il nastro mostra segni grafici durante il movimento. L’unico numero generato è il vincitore.
  for (const symbol of ['✦', '•••', '✳', '•••', '✦', result.ticket]) {
    const cell = document.createElement('span');
    cell.textContent = symbol;
    strip.append(cell);
  }
  $('stage').dataset.phase = 'rolling';
  const animation = strip.animate(
    [{ transform: 'translateY(0)' }, { transform: 'translateY(-83.333333%)' }],
    { duration, easing: 'cubic-bezier(.14,.72,.16,1)' }
  );
  return animation.finished.catch(() => {});
}

function confetti(finale) {
  if (motion.matches) return;
  const pieces = document.createDocumentFragment();
  const count = finale ? 46 : 22;
  for (let i = 0; i < count; i++) {
    const piece = document.createElement('i');
    piece.style.setProperty('--x', `${(i * 37) % 100}%`);
    piece.style.setProperty('--delay', `${(i * 47) % 400}ms`);
    piece.style.setProperty('--drift', `${(i * 23) % 170 - 85}px`);
    piece.style.setProperty('--turn', `${(i * 73) % 670 + 90}deg`);
    pieces.append(piece);
  }
  $('confetti').replaceChildren(pieces);
  setTimeout(() => $('confetti').replaceChildren(), 2400);
}

function persistDraw() {
  let latest;
  try {
    latest = localStorage.getItem(sessionKey);
  } catch {
    throw new Error('L’archivio locale del browser non è disponibile. Abilitalo per poter salvare i biglietti.');
  }
  if (latest !== savedRaw) {
    throw new Error('L’estrazione salvata è cambiata in un’altra scheda. Torna alla preparazione e recupera la sessione più recente.');
  }
  const index = engine.randomIndex(pool.length);
  const winner = pool[index];
  session.winners.push(winner);
  try {
    const raw = JSON.stringify(session);
    localStorage.setItem(sessionKey, raw);
    savedRaw = raw;
  } catch {
    session.winners.pop();
    throw new Error('Il browser non ha salvato il biglietto. Controlla che l’archivio locale sia disponibile e riprova.');
  }
  pool[index] = pool[pool.length - 1];
  pool.pop();
  return engine.result(session, session.winners.length - 1);
}

async function draw() {
  if (!session || busy || paused || !pool.length || session.winners.length === session.prizes.length) return;
  busy = true;
  const restoreFocus = document.activeElement === $('draw');
  $('draw').disabled = true;
  $('new').disabled = true;
  $('pause').disabled = true;
  $('backup-live').disabled = true;
  $('stage').dataset.canDraw = 'false';
  message('draw-error');
  play('draw');
  try {
    const result = await withDrawLock(persistDraw);
    displayResult({ ...result, ticket: undefined });
    $('status').textContent = 'Estrazione in corso';
    $('stage-note').textContent = 'Attendi il biglietto vincente…';
    if (result.rank <= 3 && !motion.matches) play('podium');
    try {
      await animateTicket(result);
    } finally {
      sounds.podium.pause();
      $('stage').dataset.phase = 'revealed';
      displayResult(result);
      addResult(result);
      $('announcement').textContent = `${result.rank}° premio, ${result.prize}. Biglietto ${result.ticket}.`;
      if (result.rank <= 3) confetti(result.rank === 1);
      play(result.rank === 1 ? 'finale' : 'reveal');
    }
  } catch (error) {
    message('draw-error', error.message || 'Impossibile completare l’estrazione.');
  } finally {
    busy = false;
    $('pause').disabled = false;
    $('backup-live').disabled = false;
    renderControls();
    if (restoreFocus && document.activeElement === document.body) {
      const finalControl = document.body.classList.contains('projector-mode') ? 'projector' : 'ticket-search-title';
      ($('draw').hidden ? $(finalControl) : $('draw')).focus({ preventScroll: true });
    }
  }
}

function togglePause() {
  if (!session || busy || session.winners.length === session.prizes.length) return;
  paused = !paused;
  renderControls();
}

function showTicketSearchResult(text = '', kind = '') {
  const result = $('ticket-search-result');
  result.dataset.kind = kind;
  result.textContent = text;
  if (kind === 'error') $('ticket-number').setAttribute('aria-invalid', 'true');
  else $('ticket-number').removeAttribute('aria-invalid');
}

function searchTicket(event) {
  event.preventDefault();
  if (!session || busy || session.winners.length !== session.prizes.length) return;

  const value = $('ticket-number').value.trim();
  const ticket = Number(value);
  if (!/^\d+$/.test(value) || !Number.isInteger(ticket) || ticket < 1 || ticket > session.total) {
    showTicketSearchResult(`Inserisci un numero intero da 1 a ${session.total.toLocaleString('it-IT')}.`, 'error');
    return;
  }

  const index = session.winners.indexOf(ticket);
  if (index >= 0) {
    const { rank, prize } = engine.result(session, index);
    showTicketSearchResult(`Il biglietto ${ticket} ha vinto il ${rank}° premio: ${prize}.`, 'winner');
  } else if (session.excluded.includes(ticket)) {
    showTicketSearchResult(`Il biglietto ${ticket} era escluso dall’estrazione.`);
  } else {
    showTicketSearchResult(`Il biglietto ${ticket} non ha vinto.`);
  }
}

function resultsByPrize(state) {
  return state.winners.map((_, index) => engine.result(state, index)).reverse();
}

function csvText(value) {
  // Protegge i testi che Excel potrebbe interpretare come formule o convertire in numeri.
  const literal = /^\s*[=+\-@＝＋－＠]/u.test(value) || /^\d+$/.test(value) ? "'" + value : value;
  return '"' + literal.replaceAll('"', '""') + '"';
}

function downloadResultsCsv() {
  if (!session || busy || session.winners.length !== session.prizes.length) return;
  const lines = ['Premio;Biglietto;Descrizione'];
  for (const { rank, ticket, prize } of resultsByPrize(session)) {
    lines.push([rank, ticket, csvText(prize)].join(';'));
  }
  // Il BOM UTF-8 permette a Excel di riconoscere gli accenti aprendo il file.
  const contents = '\uFEFF' + lines.join('\r\n') + '\r\n';
  const filename = `lottery-risultati-${new Date().toISOString().slice(0, 10)}.csv`;
  downloadFile(contents, 'text/csv;charset=utf-8', filename);
}

function openReport(numeric) {
  const rows = resultsByPrize(session);
  if (numeric) rows.sort((a, b) => a.ticket - b.ticket);
  const heading = numeric ? 'Biglietti in ordine numerico' : 'Lista dei premi';
  $('report-title').textContent = heading;
  const table = $('report-table');
  const body = table.tBodies[0];
  const fragment = document.createDocumentFragment();
  for (const { rank, ticket, prize } of rows) {
    const row = document.createElement('tr');
    for (const value of [`${rank}°`, ticket, prize]) {
      row.insertCell().textContent = value;
    }
    fragment.append(row);
  }
  body.replaceChildren(fragment);
  const printTitle = document.createElement('h1');
  printTitle.textContent = `${session.title} · ${heading}`;
  const printTable = table.cloneNode(true);
  printTable.removeAttribute('id');
  $('print-sheet').replaceChildren(printTitle, printTable);
  $('report').showModal();
}

async function readLogo(file) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('Scegli un’immagine PNG, JPEG o WebP fino a 5 MB.');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 60 / image.naturalWidth, 60 / image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } catch {
    throw new Error('Il file selezionato non contiene un’immagine valida.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

$('form').addEventListener('submit', event => {
  event.preventDefault();
  if (importing || $('start').disabled) return;
  message('setup-error');
  try {
    const prizes = engine.lines($('prizes').value);
    $('prizes').value = prizes.join('\n');
    const state = engine.prepare(
      $('tickets').valueAsNumber, $('prize-count').valueAsNumber,
      prizes, engine.lines($('excluded').value), $('title').value.trim() || 'Lottery', logo
    );
    refreshRecovery();
    if (savedSession && !confirm('Il primo biglietto della nuova estrazione sostituirà la sessione salvata. Vuoi aprire il palco?')) return;
    openStage(state, false);
  } catch (error) {
    message('setup-error', error.message);
  }
});

$('prizes').addEventListener('blur', () => {
  $('prizes').value = engine.lines($('prizes').value).join('\n');
});
$('title').addEventListener('input', updateBrand);
$('logo').addEventListener('change', async () => {
  const file = $('logo').files[0];
  if (!file) return;
  const request = ++logoRequest;
  $('start').disabled = true;
  message('setup-error');
  try {
    const image = await readLogo(file);
    if (request !== logoRequest) return;
    logo = image;
    updateBrand();
  } catch (error) {
    if (request === logoRequest) message('setup-error', error.message);
  } finally {
    if (request === logoRequest) {
      $('logo').value = '';
      $('start').disabled = false;
    }
  }
});
$('remove-logo').addEventListener('click', () => {
  logoRequest++;
  logo = '';
  $('logo').value = '';
  $('start').disabled = false;
  updateBrand();
});

$('restore').addEventListener('click', () => {
  if (importing) return;
  refreshRecovery();
  if (savedSession) resumeStage(savedSession);
});
$('backup-open').addEventListener('click', () => $('backup-file').click());
$('backup-file').addEventListener('change', () => {
  const file = $('backup-file').files[0];
  $('backup-file').value = '';
  importBackup(file);
});
$('backup-saved').addEventListener('click', () => {
  refreshRecovery();
  downloadBackup(savedSession);
});
$('backup-live').addEventListener('click', () => downloadBackup(session));
$('projector').addEventListener('click', () => {
  if (document.body.classList.contains('projector-mode')) leaveProjectorMode();
  else enterProjectorMode();
});
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) setProjectorMode(false);
});
$('new').addEventListener('click', () => {
  if (busy) return;
  if (session.winners.length > 0 && session.winners.length < session.prizes.length &&
      !confirm('Vuoi lasciare il palco e tornare alla preparazione?')) return;
  stopSounds();
  session = null;
  $('setup').hidden = false;
  $('live').hidden = true;
  $('new').hidden = true;
  applyBrand($('title').value.trim() || 'Lottery', logo);
  refreshRecovery();
  $('tickets').focus();
});
$('draw').addEventListener('click', draw);
$('stage').addEventListener('click', event => {
  if (event.target.closest('.ticket')) draw();
});
$('pause').addEventListener('click', togglePause);
window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && document.body.classList.contains('projector-mode') &&
      !document.querySelector('dialog[open]')) {
    leaveProjectorMode();
  }
  if (event.key === 'F2' && !event.repeat && session && !document.querySelector('dialog[open]')) {
    event.preventDefault();
    togglePause();
  }
});
$('guide').addEventListener('click', () => $('guide-dialog').showModal());
$('ticket-search').addEventListener('submit', searchTicket);
$('ticket-number').addEventListener('input', () => showTicketSearchResult());
$('by-prize').addEventListener('click', () => openReport(false));
$('by-ticket').addEventListener('click', () => openReport(true));
$('export-csv').addEventListener('click', downloadResultsCsv);
$('print').addEventListener('click', () => window.print());
$('sound').addEventListener('click', () => {
  setSound(!sound);
  try { localStorage.setItem(soundKey, String(sound)); } catch {}
});
window.addEventListener('storage', event => {
  if (!session && (event.key === sessionKey || event.key === null)) refreshRecovery();
});
window.addEventListener('beforeunload', event => {
  if (session && (busy || (session.winners.length > 0 && session.winners.length < session.prizes.length))) {
    event.preventDefault();
    event.returnValue = '';
  }
});

try { setSound(localStorage.getItem(soundKey) !== 'false'); } catch { setSound(true); }
restoreBrand();
refreshRecovery();
