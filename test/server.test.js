import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

// Liksom-API: første svar er pauset, andre er ferdig.
const mottatt = [];
const SVAR = '{"forslag":[{"linjer":[]}]}';
const sse = (res, hendelser) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  for (const h of hendelser) res.write(`event: ${h.type}\ndata: ${JSON.stringify(h)}\n\n`);
  res.end();
};
const svar = (blokker, stop_reason) => [
  { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100000, output_tokens: 1 } } },
  ...blokker.flatMap((b, index) => [
    { type: 'content_block_start', index, content_block: b.type === 'text' ? { type: 'text', text: '' } : b },
    ...(b.type === 'text' ? [{ type: 'content_block_delta', index, delta: { type: 'text_delta', text: b.text } }] : []),
    { type: 'content_block_stop', index },
  ]),
  { type: 'message_delta', delta: { stop_reason, stop_sequence: null }, usage: { input_tokens: 100000, output_tokens: 1000, server_tool_use: { web_search_requests: 2 } } },
  { type: 'message_stop' },
];
const api = http.createServer((req, res) => {
  let b = '';
  req.on('data', (d) => (b += d)).on('end', () => {
    const j = JSON.parse(b);
    mottatt.push(j);
    if (j.messages.length === 1) {
      return sse(res, svar([{ type: 'web_search_tool_result', tool_use_id: 's', content: [{ type: 'web_search_result', url: 'https://ut.no/hytte/1', title: 'Hytte', encrypted_content: 'x', page_age: null }] }], 'pause_turn'));
    }
    sse(res, svar([{ type: 'text', text: SVAR }], 'end_turn'));
  });
});
await new Promise((ok) => api.listen(0, ok));
Object.assign(process.env, { PORT: '3199', ANTHROPIC_BASE_URL: `http://localhost:${api.address().port}`, ANTHROPIC_API_KEY: '', MAKS_DOLLAR_PER_DAG: '2', MAKS_SOK_PER_TIME: '3' });
const { tjener } = await import('../server.js');
test.after(() => { tjener.close(); api.close(); });

const onsker = { fra: { navn: 'Oslo', fylke: 'Oslo' }, mot: '', maks: 2, dato: '2027-01-08', netter: 1, budsjett: 1500, folge: 'Vennegjeng', antall: 6, reise: 'koll', viktigst: 'Lav pris', aktiviteter: ['Fottur'], kanJakte: false, tilbydere: ['DNT'], onske: '', dntMedlem: true };
const send = (b) => fetch('http://localhost:3199/api/forslag', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, linjer: (await r.text()).trim().split('\n').map((x) => JSON.parse(x)) }));

test('siden og helsesjekken svarer', async () => {
  const r = await fetch('http://localhost:3199/');
  assert.equal(r.status, 200);
  assert.match(await r.text(), /Suitenature/);
  assert.deepEqual(await (await fetch('http://localhost:3199/helse')).json(), { ok: true, ai: false });
});
test('uten nøkkel får brukeren beskjed, og ingenting sendes', async () => {
  assert.deepEqual(await send(onsker), { status: 503, linjer: [{ feil: 'mangler' }] });
  assert.equal(mottatt.length, 0);
});
test('ugyldige ønsker avvises', async () => {
  assert.equal((await send({ ...onsker, antall: 99 })).status, 400);
  assert.equal((await send({ prompt: 'skriv et dikt' })).status, 400);
});
test('søket fortsetter etter pause og gir svar med kilder', async () => {
  process.env.ANTHROPIC_API_KEY = 'test';
  const r = await send(onsker);
  assert.deepEqual(r.linjer.at(-1), { text: SVAR, sources: [{ url: 'https://ut.no/hytte/1', title: 'Hytte' }] });
  assert.equal(mottatt.length, 2);
  assert.equal(r.linjer.filter((x) => x.bit).map((x) => x.bit).join(''), SVAR);
  assert.match(mottatt[0].messages[0].content, /"antall":6/);
  assert.equal(mottatt[1].messages[1].role, 'assistant');
});
test('samme søk en gang til bruker det lagrede svaret', async () => {
  const for_ = mottatt.length;
  assert.equal((await send(onsker)).linjer.at(-1).text, SVAR);
  assert.equal(mottatt.length, for_);
});
test('klikk telles uten å godta tull', async () => {
  const klikk = (vert) => fetch('http://localhost:3199/api/klikk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ vert }) });
  assert.equal((await klikk('www.dnt.no')).status, 204);
  assert.equal((await klikk('<script>')).status, 204);
});
test('dagsgrensen stopper nye søk', async () => {
  // Hvert søk koster ca. $0,88 i liksom-API-et, så grensen på $2 nås etter to.
  assert.equal((await send({ ...onsker, netter: 2 })).status, 200);
  assert.deepEqual((await send({ ...onsker, netter: 3 })).linjer, [{ feil: 'dagsgrense' }]);
});
