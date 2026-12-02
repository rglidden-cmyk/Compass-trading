// In-app feedback form and analytics opt-out (footer "Feedback" link).
import { openModal, closeModal } from './nav.js';
import { sendFeedback, analyticsBlocked, setAnalytics } from './telemetry.js';
import { toast } from './shell.js';
import { S } from './state.js';
import { $ } from './util.js';

export function openFeedback() {
  openModal('Feedback · tell the founder what works and what doesn\'t', (b) => {
    const blocked = analyticsBlocked();
    const code = S.mode === 'terminal' ? S.slots?.[S.focus] : '';
    b.innerHTML = `<form class="fb" data-fb>
      <p class="muted" style="margin-top:0">This goes straight to the person building Compass. Bugs, confusing screens, missing features and "this saved me time" are all useful.</p>
      <fieldset class="fb-rate"><legend>How useful was Compass today?</legend>
        ${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="rating" value="${n}"> ${n}</label>`).join('')}
        <span class="muted" style="font-size:12px">1 = not useful, 5 = very useful</span>
      </fieldset>
      <label>Type <select name="kind">
        <option value="idea">Idea or missing feature</option><option value="bug">Something broke</option>
        <option value="confusing">Something was confusing</option><option value="praise">Something worked well</option><option value="other">Other</option>
      </select></label>
      <label>What happened, or what would you change?<textarea name="text" rows="5" maxlength="2000" placeholder="e.g. I wanted to backtest a basket of my own ETFs and couldn't find how."></textarea></label>
      <label>How can we reach you? <span class="muted">(optional, only if you're happy to talk for 15 minutes)</span><input name="contact" maxlength="200" autocomplete="email" placeholder="email or handle"></label>
      <div class="row" style="margin-top:10px;gap:8px"><button class="primary" type="submit">Send feedback</button><span class="muted" data-fbmsg style="font-size:12px"></span></div>
      <hr style="border:0;border-top:1px solid var(--line);margin:16px 0 10px">
      <p class="muted" style="font-size:12px;margin:0">Compass counts anonymous usage (which tools are used, never tickers, amounts or anything that identifies you) to learn what helps.
      ${blocked === 'browser' ? 'Your browser asks sites not to track, so nothing is being counted.'
        : `<label style="display:inline"><input type="checkbox" data-optout ${blocked ? 'checked' : ''}> Don't count my usage</label>`}</p>
    </form>`;
    const form = $('[data-fb]', b);
    const opt = $('[data-optout]', b);
    if (opt) opt.onchange = () => { setAnalytics(!opt.checked); toast(opt.checked ? 'Usage counting is off for this browser.' : 'Usage counting is on. Thank you.'); };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const rating = fd.get('rating') ? Number(fd.get('rating')) : undefined;
      const text = String(fd.get('text') || '').trim();
      const msg = $('[data-fbmsg]', b);
      if (!rating && !text) { msg.textContent = 'Pick a rating or write a note first.'; return; }
      msg.textContent = 'Sending…';
      try {
        const ok = await sendFeedback({ rating, kind: fd.get('kind'), text, code: code || undefined, contact: String(fd.get('contact') || '').trim() || undefined });
        if (!ok) throw new Error('not stored');
        closeModal();
        toast('Thanks. Your feedback was sent.');
      } catch {
        msg.textContent = 'Could not send right now. Please try again in a minute.';
      }
    };
  });
}
