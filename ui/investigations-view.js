// INV: research workspace. Investigations live in this browser (localStorage); export to Markdown to keep or share.
import { newInvestigation, makeItem, addItem, removeItem, conclude, reopen, upsert, toMarkdown } from '../investigations.js';
import { experiments } from './expstore.js';
import { PANELS } from './panels/registry.js';
import { track } from './telemetry.js';
import { $, esc } from './util.js';

const KEY = 'compass-investigations-v1';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const store = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage full or blocked */ } };
const day = (t) => new Date(t).toISOString().slice(0, 10);

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function itemHtml(it, i, open) {
  const rm = open ? ` <button class="link" data-rm="${esc(it.id)}" aria-label="Remove item ${i + 1}">remove</button>` : '';
  if (it.kind === 'note') return `<li data-item><span class="badge">note</span> ${esc(it.text)}<span class="muted" style="font-size:11px"> · ${day(it.at)}</span>${rm}</li>`;
  if (it.kind === 'source') return `<li data-item><span class="badge">source</span> <a href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">${esc(it.title)}</a>${it.note ? ` · ${esc(it.note)}` : ''}<span class="muted" style="font-size:11px"> · ${day(it.at)}</span>${rm}</li>`;
  const s = it.snapshot, r = s.results || {};
  return `<li data-item><span class="badge live">calculation</span> ${esc(s.kind)} on <span class="mono">${esc(s.subject)}</span>: <b>${esc(r.evidence ?? '—')}</b>${Number.isFinite(r.oosExcessAnnual) ? `, unseen excess ${(r.oosExcessAnnual * 100).toFixed(1)}%/yr` : ''}${Number.isFinite(r.dsr) ? `, DSR ${(r.dsr * 100).toFixed(0)}%` : ''} <span class="muted" style="font-size:11px">· ${esc(s.data?.provider ?? '')} ${esc(s.data?.from ?? '')}→${esc(s.data?.to ?? '')}${s.data?.kind === 'simulated' ? ' · SIMULATED' : ''}</span>${it.note ? ` · ${esc(it.note)}` : ''}${rm}</li>`;
}

function renderOne(box, body, inv) {
  const open = inv.status === 'open';
  const exps = experiments();
  box.innerHTML = `<div class="row" style="margin-bottom:8px"><button data-back>← All investigations</button><button data-export>Export Markdown</button>${open ? '' : '<button data-reopen>Reopen</button>'}<span class="muted" data-imsg style="font-size:12px"></span></div>
    <h3 style="margin:4px 0" data-question>${esc(inv.question)}</h3>
    <p class="muted" style="font-size:12px;margin:0 0 8px">${open ? 'Open' : 'Concluded'} · started ${day(inv.createdAt)} · ${inv.items.length} item(s)</p>
    ${inv.conclusion ? `<section class="evidence"><b>Conclusion</b> <span class="badge" style="display:inline-block;width:auto">${esc(inv.conclusion.confidence)} confidence</span><p style="margin:6px 0">${esc(inv.conclusion.text)}</p><p class="muted" style="font-size:12px;margin:0">Evidence: ${inv.conclusion.evidence.map((id) => `[${inv.items.findIndex((x) => x.id === id) + 1}]`).join(', ')}</p></section>` : ''}
    <ol class="inv-items">${inv.items.map((it, i) => itemHtml(it, i, open)).join('') || '<li class="muted">Nothing yet. Add a source, a note or a calculation from the research log.</li>'}</ol>
    ${open ? `<details open><summary>Add</summary>
      <form data-addnote class="row" style="gap:6px;margin:6px 0"><input name="text" placeholder="Note: what you observed or why" style="flex:1" maxlength="4000"><button type="submit">Add note</button></form>
      <form data-addsrc class="row" style="gap:6px;margin:6px 0"><input name="url" type="url" placeholder="https://… (filing, paper, data page)" style="flex:1"><input name="title" placeholder="Title (optional)" style="width:180px"><button type="submit">Add source</button></form>
      <form data-addcalc class="row" style="gap:6px;margin:6px 0"><select name="exp" style="flex:1">${exps.length ? exps.map((e, i) => `<option value="${i}">${esc(day(e.at))} · ${esc(e.kind)} · ${esc(e.subject)} · ${esc(e.results?.evidence ?? '')}</option>`).join('') : '<option value="">No experiments in the research log yet</option>'}</select><button type="submit" ${exps.length ? '' : 'disabled'}>Add calculation</button></form>
    </details>
    <details><summary>Conclude</summary>
      <form data-conclude style="margin:6px 0"><textarea name="text" rows="3" style="width:100%;box-sizing:border-box" placeholder="What did you conclude, and what would change your mind?"></textarea>
        <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px"><label>Confidence <select name="confidence"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
        <span class="muted" style="font-size:12px">Evidence:</span>${inv.items.map((it, i) => `<label style="font-size:12px"><input type="checkbox" name="ev" value="${esc(it.id)}"> [${i + 1}]</label>`).join('')}
        <button class="primary" type="submit">Record conclusion</button></div></form></details>` : ''}`;
  const msg = $('[data-imsg]', box);
  const save = (next) => { store(upsert(load(), next)); renderOne(box, body, next); };
  const guard = (fn) => (e) => { e?.preventDefault?.(); try { fn(e); } catch (err) { msg.textContent = err.message; } };
  $('[data-back]', box).onclick = () => PANELS.INV(body);
  $('[data-export]', box).onclick = () => { download(`investigation-${day(inv.createdAt)}.md`, toMarkdown(inv)); };
  if (!open) { $('[data-reopen]', box).onclick = () => save(reopen(inv)); return; }
  box.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => save(removeItem(inv, b.dataset.rm)); });
  $('[data-addnote]', box).onsubmit = guard((e) => save(addItem(inv, makeItem('note', { text: new FormData(e.target).get('text') }))));
  $('[data-addsrc]', box).onsubmit = guard((e) => { const f = new FormData(e.target); save(addItem(inv, makeItem('source', { url: f.get('url'), title: f.get('title') }))); });
  $('[data-addcalc]', box).onsubmit = guard((e) => save(addItem(inv, makeItem('calculation', { experiment: exps[Number(new FormData(e.target).get('exp'))] }))));
  $('[data-conclude]', box).onsubmit = guard((e) => {
    const f = new FormData(e.target);
    save(conclude(inv, { text: f.get('text'), confidence: f.get('confidence'), evidence: f.getAll('ev') }));
    track('investigation_concluded');
  });
}

PANELS.INV = async function INV(body, sym, opt = {}) {
  const list = load();
  if (opt.open) { const inv = list.find((x) => x.id === opt.open); if (inv) return renderOne(body, body, inv); }
  body.innerHTML = `<p style="margin-top:0">An investigation keeps a question together with its sources, notes, calculations from the research log, and your conclusion, so the reasoning can be checked and exported later. Kept in this browser.</p>
    <form data-newinv class="row" style="gap:8px;margin-bottom:10px"><input name="q" placeholder="Question, e.g. Does my momentum rule survive realistic costs?" style="flex:1" maxlength="300"><button class="primary" type="submit">Start investigation</button></form>
    <p class="warn" data-nmsg style="font-size:12px;margin:0"></p>
    <ul class="inv-list">${list.map((inv) => `<li><button class="link" data-open="${esc(inv.id)}">${esc(inv.question)}</button> <span class="muted" style="font-size:12px">· ${inv.status} · ${inv.items.length} item(s) · ${day(inv.updatedAt)}</span></li>`).join('') || '<li class="muted">No investigations yet.</li>'}</ul>`;
  body.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => PANELS.INV(body, sym, { open: b.dataset.open }); });
  $('[data-newinv]', body).onsubmit = (e) => {
    e.preventDefault();
    try {
      const inv = newInvestigation(new FormData(e.target).get('q'));
      store(upsert(load(), inv));
      track('investigation_started');
      renderOne(body, body, inv);
    } catch (err) { $('[data-nmsg]', body).textContent = err.message; }
  };
};
