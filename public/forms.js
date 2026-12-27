// Profile and form pages: move focus to the message at the top after an action,
// so the screen reader reads what happened. Also the box for drawing a signature.
(() => {
  const target = document.getElementById('flash') || (location.hash === '#result' && document.getElementById('result-h'));
  if (target) target.focus();
})();

(() => {
  const pad = document.getElementById('pad');
  if (!pad) return;
  const say = (text) => { document.getElementById('pad-status').textContent = text; };
  const g = pad.getContext('2d');
  let last = null;
  let drawn = 0;
  function clear() {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, pad.width, pad.height);
    g.lineWidth = 7;
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = g.fillStyle = '#000';
    drawn = 0;
  }
  function at(e) {
    const r = pad.getBoundingClientRect();
    return [(e.clientX - r.left) * (pad.width / r.width), (e.clientY - r.top) * (pad.height / r.height)];
  }
  function line(e) {
    for (const p of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const to = at(p);
      g.beginPath();
      g.moveTo(...last);
      g.lineTo(...to);
      g.stroke();
      drawn += Math.hypot(to[0] - last[0], to[1] - last[1]);
      last = to;
    }
  }
  pad.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault();
    try { pad.setPointerCapture(e.pointerId); } catch { /* not a real pointer */ }
    say('');
    last = at(e);
    line(e);
  });
  pad.addEventListener('pointermove', (e) => { if (last) line(e); });
  for (const type of ['pointerup', 'pointercancel']) pad.addEventListener(type, () => { last = null; });
  document.getElementById('pad-clear').addEventListener('click', () => { clear(); say('The box is empty.'); });
  document.getElementById('pad-save').addEventListener('click', () => {
    if (drawn < 150) { say('The box is empty or nearly empty. Sign in it first.'); return; }
    say('Saving.');
    pad.toBlob(async (blob) => {
      const form = new FormData();
      form.append('file', blob, 'drawn.png');
      try {
        // The server answers by sending the browser to the next page. Opening that page ourselves shows the message.
        const res = await fetch('/profile/signature', { method: 'POST', body: form, redirect: 'manual' });
        if (res.type !== 'opaqueredirect') throw new Error();
        location.assign('/profile/signature');
      } catch { say('The signature could not be saved. Check that Quick Tool Box is still running, then try again.'); }
    }, 'image/png');
  });
  clear();
  document.getElementById('draw').hidden = false;
})();

// Buttons that fill in today's date, in the format each box asks for.
(async () => {
  const buttons = document.querySelectorAll('[data-today]');
  if (!buttons.length) return;
  const { writeDate, sameDatePart, todayIso } = await import('/static/form-dates.js');
  for (const b of buttons) {
    const parts = JSON.parse(b.dataset.today);
    const say = document.createElement('p');
    say.setAttribute('role', 'status');
    b.parentElement.append(say);
    b.addEventListener('click', () => {
      const put = [];
      for (const { id, format } of parts) {
        const box = document.getElementById(`q-${id}`);
        if (!box) continue;
        if (box.tagName === 'SELECT') {
          const names = sameDatePart(format).map((f) => writeDate(todayIso(), f).toLowerCase());
          const hit = [...box.options].find((o) => names.includes(o.textContent.trim().toLowerCase()));
          if (!hit) continue;
          box.value = hit.value;
          put.push(hit.textContent.trim());
        } else {
          box.value = writeDate(todayIso(), format);
          if (box.value) put.push(box.value);
        }
      }
      say.textContent = put.length === parts.length ? `Filled in: ${put.join(', ')}.` : 'Today could not be filled in here. Type the date instead.';
    });
    b.parentElement.hidden = false;
  }
})();
