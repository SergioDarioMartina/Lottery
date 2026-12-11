'use strict';

const LotteryDraw = (() => {
  const maxTickets = 15000;

  function lines(value) {
    return value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  }

  function validCount(value) {
    return Number.isInteger(value) && value >= 1 && value <= maxTickets;
  }

  function validLogo(logo) {
    return typeof logo === 'string' && (logo === '' ||
      /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(logo));
  }

  function parseExclusions(exclusions, total) {
    const excluded = new Set();
    const limit = validCount(total) ? total : maxTickets;
    for (const entry of exclusions) {
      if (typeof entry === 'number') {
        if (Number.isInteger(entry) && entry >= 1 && entry <= limit) excluded.add(entry);
        continue;
      }
      const text = String(entry).trim();
      if (/^\d+$/.test(text)) {
        const n = Number(text);
        if (n >= 1 && n <= limit) excluded.add(n);
        continue;
      }
      const range = /^(\d+)\s*[-–]\s*(\d+)$/.exec(text);
      if (range) {
        const a = Number(range[1]);
        const b = Number(range[2]);
        const from = Math.max(1, Math.min(a, b));
        const to = Math.min(limit, Math.max(a, b));
        for (let n = from; n <= to; n++) excluded.add(n);
      }
    }
    return [...excluded].sort((a, b) => a - b);
  }

  function parseCsvRow(line, delimiter) {
    const cells = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          current += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          current += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  }

  function parsePrizesText(text, filename = '') {
    const rawLines = lines(text);
    if (!filename.toLowerCase().endsWith('.csv')) return rawLines;
    const delimiter = rawLines.some(line => line.includes(';')) ? ';' : ',';
    const rows = rawLines.map(line => parseCsvRow(line, delimiter).filter(Boolean)).filter(row => row.length > 0);
    if (!rows.length) return [];
    const first = rows[0].map(cell => cell.toLowerCase());
    const hasHeader = first.length >= 2 && /^(premio|posizione|rank)$/.test(first[0]) &&
      first.some(cell => /^(descrizione|premio|prize|nome)$/.test(cell));
    const dataRows = hasHeader ? rows.slice(1) : rows;
    return dataRows.map(row => {
      if (row.length >= 3 && /^\d+[°.]?$/.test(row[0]) && /^\d+$/.test(row[1])) return row[2];
      if (row.length >= 2 && /^\d+[°.]?$/.test(row[0])) return row[1];
      return row[0];
    }).filter(Boolean);
  }

  function prepare(total, count, prizes, exclusions, title, logo) {
    if (!validCount(total) || !validCount(count)) {
      throw new Error('Inserisci numeri interi da 1 a 15.000 per biglietti e premi.');
    }
    if (prizes.length !== count) {
      throw new Error(`Hai indicato ${count} premi, ma la lista contiene ${prizes.length} righe compilate.`);
    }
    const excluded = parseExclusions(exclusions, total);
    const available = total - excluded.length;
    if (count > available) {
      throw new Error(`Dopo le esclusioni rimangono ${available} biglietti per ${count} premi. Cambia le esclusioni o riduci i premi.`);
    }
    return { version: 1, total, prizes, excluded, title, logo, winners: [] };
  }

  function readSession(raw) {
    const state = JSON.parse(raw);
    if (state === null) return null;
    if (state.version !== 1 || !validCount(state.total) ||
        !Array.isArray(state.prizes) || !validCount(state.prizes.length) ||
        state.prizes.some(prize => typeof prize !== 'string' || !prize.trim()) ||
        !Array.isArray(state.excluded) || !Array.isArray(state.winners) ||
        !state.winners.length || state.winners.length > state.prizes.length ||
        typeof state.title !== 'string' || state.title.length > 120 ||
        !validLogo(state.logo)) {
      throw new Error('Sessione non valida.');
    }
    if (state.excluded.length + state.winners.length > state.total) {
      throw new Error('La sessione contiene troppi numeri.');
    }
    const used = [...state.excluded, ...state.winners];
    if (new Set(used).size !== used.length ||
        used.some(n => !Number.isInteger(n) || n < 1 || n > state.total) ||
        state.prizes.length > state.total - state.excluded.length) {
      throw new Error('La sessione contiene numeri non validi.');
    }
    const { version, total, prizes, excluded, title, logo, winners } = state;
    return { version, total, prizes, excluded, title, logo, winners };
  }

  function readBackup(raw) {
    const backup = JSON.parse(raw);
    if (backup?.format !== 'lottery-backup' || backup.version !== 1) {
      throw new Error('Formato del backup non riconosciuto.');
    }
    const state = readSession(JSON.stringify(backup.session));
    if (!state) throw new Error('Il backup non contiene un’estrazione.');
    return state;
  }

  function remaining(state) {
    const used = new Set([...state.excluded, ...state.winners]);
    const pool = [];
    for (let ticket = 1; ticket <= state.total; ticket++) {
      if (!used.has(ticket)) pool.push(ticket);
    }
    return pool;
  }

  function randomIndex(size) {
    if (size === 1) return 0;
    const randomValue = new Uint32Array(1);
    const range = 2 ** 32;
    const limit = range - range % size;
    try {
      do {
        window.crypto.getRandomValues(randomValue);
      } while (randomValue[0] >= limit);
      return randomValue[0] % size;
    } catch {
      return Math.floor(Math.random() * size);
    }
  }

  function result(state, index) {
    const rank = state.prizes.length - index;
    return { rank, prize: state.prizes[rank - 1], ticket: state.winners[index] };
  }

  return { lines, validLogo, parseExclusions, parsePrizesText, prepare, readSession, readBackup, remaining, randomIndex, result };
})();
