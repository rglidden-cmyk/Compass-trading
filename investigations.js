// Research workspace: investigations (directive v3 §13.6). Pure functions over plain objects, so the browser store,
// export and tests share them. An investigation holds a question, then items in order: sources (URLs), notes,
// calculations (links to research-log experiments, copied as a snapshot so the record survives log pruning), and a
// conclusion. Nothing here fetches or interprets anything; the user writes the notes and conclusion.

export const MAX_INVESTIGATIONS = 50;
export const MAX_ITEMS = 200;
const KINDS = ['source', 'note', 'calculation'];
const text = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);

export function newInvestigation(question, now = Date.now()) {
  const q = text(question, 300);
  if (!q) throw new Error('Write the question you are investigating.');
  return { id: `inv-${now.toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`, question: q, createdAt: now, updatedAt: now, status: 'open', items: [], conclusion: null };
}

/** Validate and normalise an item. Sources must be http(s) URLs; calculations must reference an experiment record. */
export function makeItem(kind, payload, now = Date.now()) {
  if (!KINDS.includes(kind)) throw new Error(`Unknown item type: ${kind}`);
  const base = { kind, at: now, id: `it-${now.toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}` };
  if (kind === 'note') {
    const t = text(payload?.text, 4000);
    if (!t) throw new Error('A note needs some text.');
    return { ...base, text: t };
  }
  if (kind === 'source') {
    let url;
    try { url = new URL(String(payload?.url || '').trim()); } catch { throw new Error('A source needs a full web address (https://…).'); }
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only http and https sources can be linked.');
    return { ...base, url: url.href.slice(0, 600), title: text(payload?.title, 200) || url.hostname, note: text(payload?.note, 1000) };
  }
  const e = payload?.experiment;
  if (!e || typeof e.id !== 'string') throw new Error('Pick an experiment from the research log.');
  return { ...base, experimentId: e.id, snapshot: { kind: e.kind, subject: text(e.subject, 80), at: e.at, config: e.config, data: e.data, results: e.results, version: e.version }, note: text(payload?.note, 1000) };
}

export function addItem(inv, item, now = Date.now()) {
  if (inv.status !== 'open') throw new Error('This investigation is concluded. Reopen it to add more.');
  if (inv.items.length >= MAX_ITEMS) throw new Error(`An investigation holds at most ${MAX_ITEMS} items.`);
  return { ...inv, items: [...inv.items, item], updatedAt: now };
}

export const removeItem = (inv, itemId, now = Date.now()) => ({ ...inv, items: inv.items.filter((i) => i.id !== itemId), updatedAt: now });

/** Record the conclusion. It must say how confident the author is and cite at least one item as evidence. */
export function conclude(inv, { text: t, confidence, evidence = [] }, now = Date.now()) {
  const body = text(t, 4000);
  if (!body) throw new Error('Write the conclusion.');
  if (!['low', 'medium', 'high'].includes(confidence)) throw new Error('Say how confident the conclusion is: low, medium or high.');
  const ids = new Set(inv.items.map((i) => i.id));
  const cited = evidence.filter((id) => ids.has(id));
  if (!cited.length) throw new Error('Cite at least one source, note or calculation as evidence.');
  return { ...inv, status: 'concluded', conclusion: { text: body, confidence, evidence: cited, at: now }, updatedAt: now };
}

export const reopen = (inv, now = Date.now()) => ({ ...inv, status: 'open', updatedAt: now });

export function upsert(list, inv, max = MAX_INVESTIGATIONS) {
  const rest = list.filter((x) => x.id !== inv.id);
  return [inv, ...rest].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, max);
}

const pct = (x) => (Number.isFinite(x) ? `${(x * 100).toFixed(1)}%` : '—');
const day = (t) => new Date(t).toISOString().slice(0, 10);

/** A self-contained Markdown report with every item's provenance. */
export function toMarkdown(inv) {
  const L = [`# ${inv.question}`, '', `Status: ${inv.status} · started ${day(inv.createdAt)} · updated ${day(inv.updatedAt)}`, ''];
  const label = new Map(inv.items.map((it, i) => [it.id, `[${i + 1}]`]));
  if (inv.conclusion) {
    L.push('## Conclusion', '', inv.conclusion.text, '', `Confidence: ${inv.conclusion.confidence}. Evidence: ${inv.conclusion.evidence.map((id) => label.get(id)).join(', ')}.`, '');
  }
  L.push('## Evidence log', '');
  inv.items.forEach((it, i) => {
    const n = `[${i + 1}]`;
    if (it.kind === 'note') L.push(`${n} **Note** (${day(it.at)}): ${it.text}`);
    else if (it.kind === 'source') L.push(`${n} **Source** (${day(it.at)}): [${it.title}](${it.url})${it.note ? ` - ${it.note}` : ''}`);
    else {
      const s = it.snapshot, r = s.results || {};
      L.push(`${n} **Calculation** (${day(it.at)}): ${s.kind} on ${s.subject}, experiment \`${it.experimentId}\` (Compass ${s.version ?? '?'}).`,
        `    Data: ${s.data?.provider ?? '?'} (${s.data?.kind ?? '?'}), ${s.data?.from ?? '?'} → ${s.data?.to ?? '?'}, ${s.data?.bars ?? '?'} rows.`,
        `    Result: ${r.evidence ?? '—'}; unseen excess ${pct(r.oosExcessAnnual)}/yr; Deflated Sharpe ${pct(r.dsr)}.${it.note ? ` Note: ${it.note}` : ''}`);
    }
  });
  if (!inv.items.length) L.push('_No items yet._');
  L.push('', '---', 'Exported from Compass. Calculations are historical analyses; simulated (DEMO) data is not evidence. Not investment advice.');
  return L.join('\n');
}
