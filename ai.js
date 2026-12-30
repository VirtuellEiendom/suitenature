import Anthropic from '@anthropic-ai/sdk';
import { prompt } from './prompt.js';

export const MODELL = process.env.AI_MODELL || 'claude-opus-5-6';
const SOK_PER_SPORRING = 12;

// Dollar per million tokens (inn, ut) og per nettsøk. Kilde: platform.claude.com/docs/en/about-claude/pricing
const PRIS = { 'claude-opus-5-6': [4, 20], 'claude-sonnet-5-6': [2, 10] };
const PRIS_NETTSOK = 0.01;

export function kostnad(u, modell = MODELL) {
  const [inn, ut] = PRIS[modell] || [10, 50];
  // Bufret inndata regnes med full pris eller mer, så anslaget heller blir for høyt enn for lavt.
  const inndata = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + 1.25 * (u.cache_creation_input_tokens || 0);
  return (inndata * inn + (u.output_tokens || 0) * ut) / 1e6 + (u.server_tool_use?.web_search_requests || 0) * PRIS_NETTSOK;
}

const kilderFra = (innhold) => {
  const ut = new Map();
  const let_ = (v) => {
    if (Array.isArray(v)) return v.forEach(let_);
    if (!v || typeof v !== 'object') return;
    if (/^web_search_result/.test(v.type) && /^https:\/\//.test(v.url || '')) ut.set(v.url, { url: v.url, title: v.title || '' });
    Object.values(v).forEach(let_);
  };
  let_(innhold);
  return [...ut.values()];
};

let klient;
export async function lagForslag(q, { signal, brukt, bit = () => {}, nyRunde = () => {} }) {
  klient ??= new Anthropic({ maxRetries: 1 });
  const messages = [{ role: 'user', content: prompt(q) }];
  const alt = [];
  let container;
  for (let runde = 0; runde < 4; runde++) {
    const strom = klient.beta.messages.stream(
      {
        model: MODELL,
        max_tokens: 32000,
        thinking: { type: 'adaptive' },
        output_config: { effort: 'medium' },
        tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: SOK_PER_SPORRING }],
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        messages,
        ...(container && { container }),
      },
      { signal },
    );
    nyRunde();
    strom.on('text', bit);
    const svar = await strom.finalMessage();
    brukt(kostnad(svar.usage));
    alt.push(...svar.content);
    container = svar.container?.id ?? container;
    if (svar.stop_reason === 'pause_turn') {
      messages.push({ role: 'assistant', content: svar.content });
      continue;
    }
    if (svar.stop_reason !== 'end_turn') throw new Error('Uventet slutt: ' + svar.stop_reason);
    return { text: svar.content.filter((b) => b.type === 'text').map((b) => b.text).join(''), sources: kilderFra(alt) };
  }
  throw new Error('AI ble ikke ferdig');
}
