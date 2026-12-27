// Kontrollerer ønskene fra skjemaet. Alt som ikke er forventet, blir avvist eller kuttet.
const REISE = ['koll', 'bensin', 'el'];
const FOLGE = ['Kjærestepar', 'Vennegjeng', 'Familie med små barn', 'Familie med større barn', 'Alene'];
const VIKTIG = ['Lite avtrykk', 'Lav pris', 'Ro og avstand til folk', 'Komfort'];
const AKT = ['Fottur', 'Fiske', 'Jakt', 'Ski', 'Padling', 'Bading', 'Badstue', 'Sykkel', 'Sopp og bær', 'Dyreliv', 'Stillhet'];
const TILBYDERE = ['DNT', 'Inatur', 'Airbnb', 'Statskog', 'Andre'];

const tekst = (v, maks) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, maks) : '');
const heltall = (v, min, maks) => (Number.isInteger(v) && v >= min && v <= maks ? v : null);
const fraListe = (v, liste) => (liste.includes(v) ? v : null);
const flere = (v, liste) => (Array.isArray(v) ? liste.filter((x) => v.includes(x)) : []);

export function lesOnsker(b) {
  if (!b || typeof b !== 'object') return null;
  const q = {
    fra: { navn: tekst(b.fra?.navn, 60), fylke: tekst(b.fra?.fylke, 40) },
    mot: tekst(b.mot, 60),
    maks: heltall(b.maks, 1, 5),
    dato: /^20\d\d-\d\d-\d\d$/.test(b.dato) && !Number.isNaN(Date.parse(b.dato)) ? b.dato : null,
    netter: heltall(b.netter, 1, 3),
    budsjett: heltall(b.budsjett, 200, 20000),
    folge: fraListe(b.folge, FOLGE),
    antall: heltall(b.antall, 1, 16),
    reise: fraListe(b.reise, REISE),
    viktigst: fraListe(b.viktigst, VIKTIG),
    aktiviteter: flere(b.aktiviteter, AKT),
    kanJakte: b.kanJakte === true,
    tilbydere: flere(b.tilbydere, TILBYDERE),
    onske: tekst(b.onske, 160),
    dntMedlem: b.dntMedlem === true,
  };
  const mangler = Object.values(q).some((v) => v === null) || !q.fra.navn || !q.aktiviteter.length || !q.tilbydere.length;
  return mangler ? null : q;
}
