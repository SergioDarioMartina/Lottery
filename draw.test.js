'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

function loadLotteryDraw(cryptoImpl = webcrypto) {
  const source = fs.readFileSync(path.join(__dirname, 'draw.js'), 'utf8');
  const factory = vm.runInThisContext(`(function(window) {\n${source}\nreturn LotteryDraw;\n})`);
  return factory({ crypto: cryptoImpl });
}

const LotteryDraw = loadLotteryDraw();
const validPngLogo = 'data:image/png;base64,iVBORw0KGgo=';

test('lines rimuove spazi e righe vuote con LF e CRLF', () => {
  assert.deepEqual(LotteryDraw.lines('  Primo  \r\n\r\nSecondo\n   \nTerzo  '), ['Primo', 'Secondo', 'Terzo']);
  assert.deepEqual(LotteryDraw.lines('   \n\t\r\n  '), []);
});

test('validLogo accetta solo stringa vuota o data URL PNG base64', () => {
  assert.equal(LotteryDraw.validLogo(''), true);
  assert.equal(LotteryDraw.validLogo(validPngLogo), true);
  assert.equal(LotteryDraw.validLogo('data:image/jpeg;base64,AAAA'), false);
  assert.equal(LotteryDraw.validLogo('data:image/svg+xml;base64,AAAA'), false);
  assert.equal(LotteryDraw.validLogo('https://example.com/logo.png'), false);
  assert.equal(LotteryDraw.validLogo(null), false);
});

test('parseExclusions gestisce numeri, intervalli, ordine inverso, duplicati e limiti', () => {
  const result = LotteryDraw.parseExclusions(
    [5, '5', '10-12', '15–13', '0', '-3', '99-105', 'testo', '100'],
    100
  );
  assert.deepEqual(result, [5, 10, 11, 12, 13, 14, 15, 99, 100]);
  assert.deepEqual(LotteryDraw.parseExclusions(['50-52'], 40), []);
});

test('parsePrizesText legge file .txt come righe semplici', () => {
  const text = '  Bicicletta \n\n Cesto natalizio \r\n Buono spesa ';
  assert.deepEqual(LotteryDraw.parsePrizesText(text, 'premi.txt'), [
    'Bicicletta',
    'Cesto natalizio',
    'Buono spesa'
  ]);
});

test('parsePrizesText legge file .csv con punto e virgola, intestazione e virgolette', () => {
  const csv = [
    'Premio;Biglietto;Descrizione',
    '1°;156;"Viaggio; ""Toscana"""',
    '2°;42;"Smart TV 55"'
  ].join('\r\n');
  assert.deepEqual(LotteryDraw.parsePrizesText(csv, 'RISULTATI.CSV'), [
    'Viaggio; "Toscana"',
    'Smart TV 55'
  ]);
});

test('parsePrizesText legge file .csv a 1 o 2 colonne delimitato da virgola', () => {
  assert.deepEqual(LotteryDraw.parsePrizesText('1°,Premio uno\n2°,Premio due', 'lista.csv'), [
    'Premio uno',
    'Premio due'
  ]);
  assert.deepEqual(LotteryDraw.parsePrizesText('Premio A\nPremio B', 'solo-nomi.csv'), [
    'Premio A',
    'Premio B'
  ]);
  assert.deepEqual(LotteryDraw.parsePrizesText('   \n  ', 'vuoto.csv'), []);
});

test('prepare crea una sessione valida e normalizza le esclusioni', () => {
  const session = LotteryDraw.prepare(10, 2, ['Primo', 'Secondo'], ['8-10', '9'], 'Evento', validPngLogo);
  assert.deepEqual(session, {
    version: 1,
    total: 10,
    prizes: ['Primo', 'Secondo'],
    excluded: [8, 9, 10],
    title: 'Evento',
    logo: validPngLogo,
    winners: []
  });
});

test('prepare rifiuta conteggi non validi o biglietti insufficienti', () => {
  assert.throws(() => LotteryDraw.prepare(0, 1, ['A'], [], 'T', ''), /1 a 15\.000/);
  assert.throws(() => LotteryDraw.prepare(15001, 1, ['A'], [], 'T', ''), /1 a 15\.000/);
  assert.throws(() => LotteryDraw.prepare(10, 2, ['Solo uno'], [], 'T', ''), /2 premi/);
  assert.throws(() => LotteryDraw.prepare(5, 3, ['A', 'B', 'C'], ['1-3'], 'T', ''), /rimangono 2 biglietti/);
});

test('readSession valida sessioni corrette e rifiuta dati corrotti o incoerenti', () => {
  const valid = {
    version: 1,
    total: 10,
    prizes: ['Primo', 'Secondo'],
    excluded: [1, 2],
    title: 'Lotteria',
    logo: '',
    winners: [10]
  };
  assert.equal(LotteryDraw.readSession('null'), null);
  assert.deepEqual(LotteryDraw.readSession(JSON.stringify(valid)), valid);

  const invalidCases = [
    { ...valid, version: 2 },
    { ...valid, winners: [] },
    { ...valid, winners: [10, 9, 8] },
    { ...valid, winners: [10, 10] },
    { ...valid, winners: [2] }, // anche in excluded
    { ...valid, winners: [11] }, // fuori range
    { ...valid, prizes: ['Primo', '   '] },
    { ...valid, title: 'x'.repeat(121) },
    { ...valid, logo: 'data:image/webp;base64,AAAA' },
    { ...valid, excluded: [1, 2, 3, 4, 5, 6, 7, 8, 9] } // pochi biglietti disponibili per 2 premi
  ];
  for (const bad of invalidCases) {
    assert.throws(() => LotteryDraw.readSession(JSON.stringify(bad)));
  }
});

test('readBackup valida l’involucro lottery-backup versione 1', () => {
  const session = {
    version: 1,
    total: 20,
    prizes: ['Oro', 'Argento'],
    excluded: [5],
    title: 'Prova backup',
    logo: '',
    winners: [12, 7]
  };
  const backup = JSON.stringify({ format: 'lottery-backup', version: 1, session });
  assert.deepEqual(LotteryDraw.readBackup(backup), session);

  assert.throws(() => LotteryDraw.readBackup(JSON.stringify({ format: 'altro', version: 1, session })));
  assert.throws(() => LotteryDraw.readBackup(JSON.stringify({ format: 'lottery-backup', version: 2, session })));
  assert.throws(() => LotteryDraw.readBackup(JSON.stringify({ format: 'lottery-backup', version: 1, session: null })));
});

test('remaining esclude biglietti esclusi e già estratti mantenendo l’ordine', () => {
  const state = { excluded: [2, 4], winners: [5], total: 6 };
  assert.deepEqual(LotteryDraw.remaining(state), [1, 3, 6]);
});

test('result associa i vincitori dall’ultimo premio al primo', () => {
  const state = {
    prizes: ['Viaggio', 'TV', 'Cesto'],
    winners: [30, 12, 7]
  };
  assert.deepEqual(LotteryDraw.result(state, 0), { rank: 3, prize: 'Cesto', ticket: 30 });
  assert.deepEqual(LotteryDraw.result(state, 1), { rank: 2, prize: 'TV', ticket: 12 });
  assert.deepEqual(LotteryDraw.result(state, 2), { rank: 1, prize: 'Viaggio', ticket: 7 });
});

test('randomIndex rispetta i limiti e gestisce il fallback senza crypto', () => {
  assert.equal(LotteryDraw.randomIndex(1), 0);
  for (let i = 0; i < 100; i++) {
    const value = LotteryDraw.randomIndex(7);
    assert.ok(Number.isInteger(value) && value >= 0 && value < 7);
  }
  const fallbackEngine = loadLotteryDraw({
    getRandomValues() {
      throw new Error('non disponibile');
    }
  });
  const fallbackValue = fallbackEngine.randomIndex(5);
  assert.ok(Number.isInteger(fallbackValue) && fallbackValue >= 0 && fallbackValue < 5);
});
