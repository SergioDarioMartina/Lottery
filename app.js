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
  $('backup-live').hidden = Boolean(session.isTest) || session.winners.length === 0;
  $('new').disabled = false;
  $('stage').dataset.canDraw = String(!paused && !complete);
  $('report-actions').hidden = !complete;
  $('ticket-search').hidden = !complete;
  $('summary-view').hidden = !complete;
  if (!complete && document.body.classList.contains('summary-mode')) setSummaryMode(false);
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
  setProjectorMode(false);
  setSummaryMode(false);
  $('test-banner').hidden = !state.isTest;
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
  updateLiveCounts();
  openStage(state, true);
}

function updateLiveCounts() {
  const total = $('tickets').valueAsNumber;
  const count = $('prize-count').valueAsNumber;
  const prizes = engine.lines($('prizes').value);
  const prizeHint = $('prizes-count-hint');
  if (Number.isInteger(count) && count >= 1 && count <= 15000) {
    const diff = prizes.length - count;
    prizeHint.textContent = diff === 0 ? `${prizes.length} / ${count} premi inseriti` :
      diff > 0 ? `${prizes.length} / ${count} premi inseriti (${diff} in più)` :
      `${prizes.length} / ${count} premi inseriti`;
    prizeHint.dataset.state = diff === 0 ? 'ok' : 'warn';
  } else {
    prizeHint.textContent = `${prizes.length} righe inserite`;
    prizeHint.dataset.state = '';
  }

  const excludedHint = $('excluded-count-hint');
  if (Number.isInteger(total) && total >= 1 && total <= 15000) {
    const excluded = engine.parseExclusions(engine.lines($('excluded').value), total);
    const available = total - excluded.length;
    const enough = !Number.isInteger(count) || count < 1 || available >= count;
    excludedHint.textContent = `${excluded.length.toLocaleString('it-IT')} esclusi · ${available.toLocaleString('it-IT')} disponibili`;
    excludedHint.dataset.state = enough ? '' : 'warn';
  } else {
    excludedHint.textContent = 'Inserisci un totale biglietti da 1 a 15.000';
    excludedHint.dataset.state = 'warn';
  }
}

async function importPrizes(file) {
  if (!file) return;
  message('setup-error');
  try {
    const prizes = engine.parsePrizesText(await file.text(), file.name);
    if (!prizes.length) {
      throw new Error('Il file selezionato non contiene premi validi.');
    }
    $('prizes').value = prizes.join('\n');
    if (prizes.length <= 15000) $('prize-count').value = prizes.length;
    updateLiveCounts();
  } catch (error) {
    message('setup-error', error.message || 'Impossibile leggere il file dei premi.');
  }
}

function renderSummaryBoard() {
  if (!session) return;
  const rows = resultsByPrize(session);
  const podiumFragment = document.createDocumentFragment();
  for (const { rank, ticket, prize } of rows.slice(0, 3)) {
    const card = document.createElement('div');
    const rankEl = document.createElement('span');
    const ticketEl = document.createElement('strong');
    const prizeEl = document.createElement('span');
    card.className = 'summary-podium-card';
    card.dataset.rank = String(rank);
    rankEl.className = 'summary-rank';
    prizeEl.className = 'summary-prize';
    rankEl.textContent = `${rank}° premio`;
    ticketEl.textContent = ticket;
    prizeEl.textContent = prize;
    card.append(rankEl, ticketEl, prizeEl);
    podiumFragment.append(card);
  }
  $('summary-podium').replaceChildren(podiumFragment);

  const rest = rows.slice(3);
  const listFragment = document.createDocumentFragment();
  for (const { rank, ticket, prize } of rest) {
    const item = document.createElement('li');
    const rankEl = document.createElement('span');
    const prizeEl = document.createElement('span');
    const ticketEl = document.createElement('strong');
    rankEl.className = 'summary-rank';
    prizeEl.className = 'summary-prize';
    rankEl.textContent = `${rank}°`;
    prizeEl.textContent = prize;
    ticketEl.textContent = ticket;
    item.append(rankEl, prizeEl, ticketEl);
    listFragment.append(item);
  }
  $('summary-list').replaceChildren(listFragment);
  $('summary-list').hidden = rest.length === 0;
}

function setSummaryMode(enabled) {
  document.body.classList.toggle('summary-mode', enabled);
  $('summary-board').hidden = !enabled;
  $('summary-view').setAttribute('aria-pressed', String(enabled));
  $('summary-view').textContent = enabled ? 'Esci da riepilogo' : 'Schermata riepilogativa';
  if (enabled) {
    setProjectorMode(false);
    renderSummaryBoard();
  }
}

async function enterSummaryMode() {
  setSummaryMode(true);
  try {
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    }
  } catch {
    // La schermata riepilogativa resta disponibile anche senza schermo intero.
  }
}

async function leaveSummaryMode() {
  setSummaryMode(false);
  if (document.fullscreenElement === document.documentElement) {
    try { await document.exitFullscreen(); } catch {}
  }
}

function setProjectorMode(enabled) {
  document.body.classList.toggle('projector-mode', enabled);
  $('projector').setAttribute('aria-pressed', String(enabled));
  $('projector').textContent = enabled ? 'Esci da proiettore' : 'Modalità proiettore';
  if (enabled && document.body.classList.contains('summary-mode')) setSummaryMode(false);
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
  if (session.isTest) {
    const index = engine.randomIndex(pool.length);
    const winner = pool[index];
    session.winners.push(winner);
    pool[index] = pool[pool.length - 1];
    pool.pop();
    return engine.result(session, session.winners.length - 1);
  }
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

function matrixStart(ticket) {
  return Math.floor((ticket - 1) / 100) * 100 + 1;
}

function matrixRange(ticket) {
  const start = matrixStart(ticket);
  return `${start} - ${start + 99}`;
}

function downloadMatrixCsv() {
  if (!session || busy || session.winners.length !== session.prizes.length) return;
  const rows = resultsByPrize(session).sort((a, b) => a.ticket - b.ticket);
  const lines = ['Matrice;Biglietto;Premio;Descrizione'];
  for (const { rank, ticket, prize } of rows) {
    lines.push([csvText(matrixRange(ticket)), ticket, rank, csvText(prize)].join(';'));
  }
  const contents = '\uFEFF' + lines.join('\r\n') + '\r\n';
  const filename = `lottery-matrici-${new Date().toISOString().slice(0, 10)}.csv`;
  downloadFile(contents, 'text/csv;charset=utf-8', filename);
}

function buildMatrixGrid(rows, showDesc) {
  const groups = new Map();
  for (const row of rows) {
    const start = matrixStart(row.ticket);
    if (!groups.has(start)) groups.set(start, []);
    groups.get(start).push(row);
  }

  const grid = document.createElement('div');
  grid.className = showDesc ? 'matrix-grid has-desc' : 'matrix-grid';
  for (const [start, items] of groups) {
    const card = document.createElement('section');
    card.className = 'matrix-card';

    const title = document.createElement('h3');
    title.className = 'matrix-title';
    title.textContent = `${start} - ${start + 99}`;

    const table = document.createElement('table');
    table.className = 'matrix-table';
    const headRow = table.createTHead().insertRow();
    for (const label of ['N° biglietto', 'N° premio']) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = label;
      headRow.append(th);
    }

    const body = table.createTBody();
    for (const { ticket, rank, prize } of items) {
      const tr = body.insertRow();
      tr.title = prize;
      if (showDesc) tr.className = 'matrix-entry-row';
      const ticketCell = tr.insertCell();
      ticketCell.textContent = ticket;
      const rankCell = tr.insertCell();
      rankCell.textContent = `${rank}°`;
      if (showDesc) {
        const descRow = body.insertRow();
        descRow.className = 'matrix-desc-row';
        const descCell = descRow.insertCell();
        descCell.colSpan = 2;
        descCell.textContent = prize;
      }
    }

    card.append(title, table);
    grid.append(card);
  }
  return grid;
}

function renderNumericReport() {
  if (!session) return;
  const heading = 'Biglietti per matrice (100)';
  const showDesc = $('matrix-show-desc').checked;
  const rows = resultsByPrize(session).sort((a, b) => a.ticket - b.ticket);
  const grid = buildMatrixGrid(rows, showDesc);
  const matrix = $('report-matrix');
  matrix.classList.toggle('has-desc', showDesc);
  matrix.replaceChildren(...grid.childNodes);
  const printTitle = document.createElement('h1');
  printTitle.textContent = `${session.title} · ${heading}`;
  const printGrid = matrix.cloneNode(true);
  printGrid.removeAttribute('id');
  $('print-sheet').replaceChildren(printTitle, printGrid);
}

function openReport(numeric) {
  const heading = numeric ? 'Biglietti per matrice (100)' : 'Lista dei premi';
  $('report-title').textContent = heading;
  $('report').classList.toggle('report-numeric', numeric);
  $('export-matrix-csv').hidden = !numeric;
  $('matrix-desc-wrap').hidden = !numeric;

  const table = $('report-table');
  const matrix = $('report-matrix');

  if (numeric) {
    table.hidden = true;
    matrix.hidden = false;
    renderNumericReport();
  } else {
    const rows = resultsByPrize(session);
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
    table.hidden = false;
    matrix.hidden = true;
    const printTitle = document.createElement('h1');
    printTitle.textContent = `${session.title} · ${heading}`;
    const printTable = table.cloneNode(true);
    printTable.removeAttribute('id');
    $('print-sheet').replaceChildren(printTitle, printTable);
  }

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

$('start-test').addEventListener('click', () => {
  if (importing || $('start').disabled) return;
  message('setup-error');
  try {
    const rawTotal = $('tickets').valueAsNumber;
    const total = Number.isInteger(rawTotal) && rawTotal >= 1 && rawTotal <= 15000 ? rawTotal : 50;
    const rawCount = $('prize-count').valueAsNumber;
    const enteredPrizes = engine.lines($('prizes').value);
    let prizes = enteredPrizes;
    let count = Number.isInteger(rawCount) && rawCount >= 1 && rawCount <= 15000 ? rawCount : 5;
    if (!prizes.length) {
      count = Math.min(count, total);
      prizes = Array.from({ length: count }, (_, i) => `Premio di prova ${i + 1}`);
    } else {
      count = prizes.length;
    }
    const state = engine.prepare(
      total, count, prizes, engine.lines($('excluded').value),
      $('title').value.trim() || 'Lottery', logo
    );
    state.isTest = true;
    openStage(state, false);
  } catch (error) {
    message('setup-error', error.message);
  }
});

$('prizes').addEventListener('blur', () => {
  $('prizes').value = engine.lines($('prizes').value).join('\n');
  updateLiveCounts();
});
for (const id of ['tickets', 'prize-count', 'prizes', 'excluded']) {
  $(id).addEventListener('input', updateLiveCounts);
}
$('prizes-import').addEventListener('click', () => $('prizes-file').click());
$('prizes-file').addEventListener('change', () => {
  const file = $('prizes-file').files[0];
  $('prizes-file').value = '';
  importPrizes(file);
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
$('summary-view').addEventListener('click', () => {
  if (document.body.classList.contains('summary-mode')) leaveSummaryMode();
  else enterSummaryMode();
});
$('projector').addEventListener('click', () => {
  if (document.body.classList.contains('projector-mode')) leaveProjectorMode();
  else enterProjectorMode();
});
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) {
    setProjectorMode(false);
    setSummaryMode(false);
  }
});
$('new').addEventListener('click', () => {
  if (busy) return;
  if (!session.isTest && session.winners.length > 0 && session.winners.length < session.prizes.length &&
      !confirm('Vuoi lasciare il palco e tornare alla preparazione?')) return;
  stopSounds();
  session = null;
  setProjectorMode(false);
  setSummaryMode(false);
  $('test-banner').hidden = true;
  $('setup').hidden = false;
  $('live').hidden = true;
  $('new').hidden = true;
  applyBrand($('title').value.trim() || 'Lottery', logo);
  refreshRecovery();
  updateLiveCounts();
  $('tickets').focus();
});
$('draw').addEventListener('click', draw);
$('stage').addEventListener('click', event => {
  if (event.target.closest('.ticket')) draw();
});
$('pause').addEventListener('click', togglePause);
window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !document.querySelector('dialog[open]')) {
    if (document.body.classList.contains('summary-mode')) leaveSummaryMode();
    else if (document.body.classList.contains('projector-mode')) leaveProjectorMode();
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
$('export-matrix-csv').addEventListener('click', downloadMatrixCsv);
$('matrix-show-desc').addEventListener('change', () => {
  if ($('report').classList.contains('report-numeric')) renderNumericReport();
});
$('print').addEventListener('click', () => window.print());
$('sound').addEventListener('click', () => {
  setSound(!sound);
  try { localStorage.setItem(soundKey, String(sound)); } catch {}
});
window.addEventListener('storage', event => {
  if (!session && (event.key === sessionKey || event.key === null)) refreshRecovery();
});
window.addEventListener('beforeunload', event => {
  if (session && !session.isTest && (busy || (session.winners.length > 0 && session.winners.length < session.prizes.length))) {
    event.preventDefault();
    event.returnValue = '';
  }
});

try { setSound(localStorage.getItem(soundKey) !== 'false'); } catch { setSound(true); }
restoreBrand();
refreshRecovery();
updateLiveCounts();
