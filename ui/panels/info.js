// HELP and ASK: small panels that must open instantly, so they load with the app (LEARN loads on first use).
import { CODES } from '../../core.js';
import { ask } from '../data.js';
import { run } from '../nav.js';
import { PANELS } from './registry.js';
import { S, live, save } from '../state.js';
import { $, esc } from '../util.js';

Object.assign(PANELS, {
  async HELP(body) {
    body.innerHTML = `<p>Type <span class="mono">TICKER CODE</span> (for example <span class="mono">AAPL GP</span>), plain English (<span class="mono">tesla news</span>), a trade (<span class="mono">buy 5 msft</span>) or a question ending in <span class="mono">?</span>.</p>
      <table><tr><th>Code</th><th style="text-align:left">What it opens</th><th style="text-align:left">Also try typing</th></tr>
      ${Object.entries(CODES).map(([c, d]) => `<tr class="click" data-run="${c}"><td class="mono" style="color:var(--accent)">${c}</td><td style="text-align:left">${esc(d.name)}</td><td style="text-align:left" class="muted">${esc(d.aliases.slice(0, 2).join(', '))}</td></tr>`).join('')}</table>
      <p class="muted" style="font-size:12px">Keys: <kbd>/</kbd> command line · <kbd>?</kbd> lesson for the focused panel · <kbd>Alt</kbd>+<kbd>1/2/3</kbd> switch modes · hover dotted words for Explain.</p>`;
    body.onclick = (e) => { const t = e.target.closest('[data-run]'); if (t) run(t.dataset.run); };
  },

  async ASK(body, sym, opt = {}) {
    const remaining = Math.max(0, (live.status.askDailyLimit || 10) - (S.ask.date === new Date().toISOString().slice(0, 10) ? S.ask.n : 0));
    body.innerHTML = `<form class="row" data-ask><input name="q" placeholder="Ask about ${esc(sym)} or any market idea…" style="flex:1" value="${esc(opt.text || '')}" /><button class="primary">Ask</button></form>
      <p class="muted" style="font-size:12px">${live.status.ask ? `${remaining} questions left today.` : 'ASK is not switched on for this site yet.'} ASK teaches and cites data; it never tells you what to buy.</p>
      <div data-out class="stack"></div>`;
    const out = $('[data-out]', body);
    const go = async (q) => {
      if (!q) return;
      out.innerHTML = '<p class="muted">Thinking…</p>';
      const d = await ask(q, sym);
      if (d.error) { out.innerHTML = `<p class="warn">${esc(d.error)}</p>`; return; }
      if (/why|move/i.test(q)) { S.missions.why = true; save(); }
      const src = d.grounded?.news?.length ? `<p class="muted" style="font-size:12px">Sources used: latest ${esc(sym)} quote${d.grounded.demo ? ' (DEMO)' : ''} and ${d.grounded.news.length} recent headlines. Open <span class="mono">${esc(sym)} N</span> to read them.</p>` : '';
      out.innerHTML = `<div class="answer">${esc(d.answer)}</div>${src}`;
    };
    $('[data-ask]', body).onsubmit = (e) => { e.preventDefault(); go(e.target.q.value.trim()); };
    if (opt.text && opt.auto) go(opt.text);
  },
});
