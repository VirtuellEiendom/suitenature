import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import compression from 'compression';
import { lagForslag, MODELL } from './ai.js';
import { lesOnsker } from './onsker.js';

const tall = (navn, standard) => (Number(process.env[navn]) > 0 ? Number(process.env[navn]) : standard);
const MAKS_DOLLAR_PER_DAG = tall('MAKS_DOLLAR_PER_DAG', 5);
const MAKS_SOK_PER_TIME = tall('MAKS_SOK_PER_TIME', 5); // per besøkende
const MAKS_SAMTIDIG = 3;
const RESERVE = 0.5; // dollar som holdes av til hvert søk som pågår

const har = { nokkel: () => Boolean(process.env.ANTHROPIC_API_KEY) };
const dag = { dato: '', dollar: 0 };
const iDag = () => {
  const d = new Date().toISOString().slice(0, 10);
  if (dag.dato !== d) Object.assign(dag, { dato: d, dollar: 0 });
  return dag;
};
let samtidig = 0;
const besok = new Map();
const forMange = (ip) => {
  const na = Date.now();
  for (const [k, v] of besok) if (v.at(-1) < na - 36e5) besok.delete(k);
  const l = (besok.get(ip) || []).filter((t) => t > na - 36e5);
  if (l.length >= MAKS_SOK_PER_TIME) return true;
  besok.set(ip, [...l, na]);
  return false;
};

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use((req, res, neste) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  });
  neste();
});

app.get('/helse', (req, res) => res.json({ ok: true, ai: har.nokkel() }));

app.post('/api/forslag', express.json({ limit: '10kb' }), async (req, res) => {
  const nei = (status, feil) => res.status(status).type('application/x-ndjson').send(JSON.stringify({ feil }) + '\n');
  const q = lesOnsker(req.body);
  if (!q) return nei(400, 'ugyldig');
  if (!har.nokkel()) return nei(503, 'mangler');
  if (samtidig >= MAKS_SAMTIDIG) return nei(503, 'opptatt');
  if (iDag().dollar + (samtidig + 1) * RESERVE > MAKS_DOLLAR_PER_DAG) return nei(429, 'dagsgrense');
  if (forMange(req.ip)) return nei(429, 'for_mange');

  samtidig++;
  const start = Date.now();
  const stopp = new AbortController();
  let kr = 0;
  res.on('close', () => stopp.abort());
  res.status(200).set({ 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  const linje = (o) => res.writableEnded || res.destroyed || res.write(JSON.stringify(o) + '\n');
  linje({ venter: true });
  const puls = setInterval(() => linje({ venter: true }), 10000);
  try {
    linje(await lagForslag(q, { signal: stopp.signal, brukt: (d) => { kr += d; iDag().dollar += d; } }));
  } catch (e) {
    // Avbrutte og mislykkede søk kan også ha kostet noe, så reserven føres på dagen.
    if (!kr) { kr = RESERVE; iDag().dollar += RESERVE; }
    if (!stopp.signal.aborted) console.error('AI-søk feilet:', e.status || '', e.message);
    linje({ feil: e.status === 429 || e.status === 529 ? 'opptatt' : e.status === 401 ? 'mangler' : 'feil' });
  } finally {
    clearInterval(puls);
    samtidig--;
    console.log(`AI-søk: ${Math.round((Date.now() - start) / 1000)} s, ca. $${kr.toFixed(2)}, i dag ca. $${iDag().dollar.toFixed(2)}`);
    res.end();
  }
});

app.use(compression());
const mappe = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
app.use(express.static(mappe, { setHeaders: (res, fil) => res.set('Cache-Control', /\.(jpg|woff2)$/.test(fil) ? 'public, max-age=2592000' : 'no-cache') }));
app.use((req, res) => res.redirect(302, '/'));
app.use((feil, req, res, neste) => {
  if (res.headersSent) return neste(feil);
  res.status(feil.status || 500).type('application/x-ndjson').send('{"feil":"ugyldig"}\n');
});

export const tjener = app.listen(tall('PORT', 3000), '0.0.0.0', () => console.log(`Klar. Modell: ${MODELL}. AI-nøkkel: ${har.nokkel() ? 'ja' : 'mangler'}`));
