# suitenature.no

Naturhelger for kjærestepar og vennegjenger. Siden gir forslag, og kunden bestiller selv hos tilbyderne.

- `public/` er nettsiden med foto, kart og veinett.
- `server.js` leverer siden og tar imot AI-søk på `/api/forslag`.
- `prompt.js` er oppdraget AI får. `ai.js` snakker med Claude. `onsker.js` kontrollerer skjemaet.

## Kjøre på egen maskin

```
npm install
npm start
```

Åpne http://localhost:3000. AI-søket krever `ANTHROPIC_API_KEY`. Uten den virker resten av siden.

## Render

`render.yaml` setter opp alt. Velg New, Blueprint i Render, og pek på dette repoet. Render spør om `ANTHROPIC_API_KEY`. Nøkkelen skal aldri ligge i repoet.

| Variabel | Betydning | Standard |
|---|---|---|
| `AI_MODELL` | Modellen som lager forslagene | `claude-opus-5-6` |
| `MAKS_DOLLAR_PER_DAG` | Anslått tak for AI-kostnad per døgn (UTC) | 5 |
| `MAKS_SOK_PER_TIME` | Søk per besøkende per time | 5 |

Tellerne ligger i minnet og nullstilles når tjenesten starter på nytt. Sett derfor også en månedsgrense i Claude Console.

## Kreditering

Kart og veinett: © OpenStreetMap-bidragsytere via Overture Maps, ODbL. Høydedata: Terrain Tiles på AWS, blant annet fra Kartverket. Foto fra Wikimedia Commons, kreditert nederst på siden. Skrifter: Figtree og Familjen Grotesk, SIL Open Font License.
