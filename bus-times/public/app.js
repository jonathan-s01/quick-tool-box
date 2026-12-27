// Bus times page. Plain JavaScript, no frameworks.
(() => {
  const TZ = 'America/Edmonton';
  const main = document.getElementById('main');
  const live = document.getElementById('announce');
  const timeFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
  const dayFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' });
  const dateKeyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  const longFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  let timers = [];
  let viewNo = 0; // goes up with every page, so an answer that comes late cannot change the page after it

  // --- Crossing Guide link (delete this block and the link in index.html to remove it) ---
  {
    const link = document.getElementById('crossings-link');
    if (link) {
      link.href = '/crossings/';
      link.hidden = false;
    }
  }
  // --- end Crossing Guide link ---

  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
    return el;
  }

  async function api(path, body) {
    const opts = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {};
    const res = await fetch(path, opts);
    const data = await res.json().catch(() => ({ error: 'The server sent a bad answer.' }));
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    return data;
  }

  function announce(text) { live.textContent = ''; setTimeout(() => { live.textContent = text; }, 60); }
  function clearTimers() { timers.forEach(clearInterval); timers = []; }

  function view(title, ...kids) {
    clearTimers();
    viewNo += 1;
    const h1 = h('h1', { tabindex: '-1' }, title);
    main.replaceChildren(h1, ...kids);
    document.title = `${title} - Bus times`;
    const hash = location.hash || '#/';
    for (const a of document.querySelectorAll('nav a')) {
      const on = a.getAttribute('href') === '#/' ? (hash === '#/' || hash === '#') : hash.startsWith(a.getAttribute('href'));
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
    h1.focus();
    return h1;
  }

  const fmtTime = (ms, ref) => {
    const t = timeFmt.format(ms);
    return dateKeyFmt.format(ms) === dateKeyFmt.format(ref) ? t : `${dayFmt.format(ms)} ${t}`;
  };
  const stopLine = (s) => [`Stop ${s.code}`, s.routes?.length ? `Routes ${s.routes.join(', ')}` : '', s.distance != null ? `${s.distance} m away` : ''].filter(Boolean).join(' · ');

  function stopList(stops) {
    if (!stops.length) return h('p', null, 'No stops found.');
    return h('ul', { class: 'list' }, stops.map((s) => h('li', null,
      h('a', { href: `#/stop/${encodeURIComponent(s.code)}` }, h('div', { class: 'title' }, s.label), h('div', { class: 'muted' }, stopLine(s))))));
  }

  function showRouteSegments(segments, results, focusCurrent = false) {
    let currentLink = null;
    results.replaceChildren(...segments.flatMap((segment) => {
      const title = segment.headsign ? `${segment.route} toward ${segment.headsign}` : `Route ${segment.route}`;
      const occurrence = segment.occurrences > 1 ? ` (visit ${segment.occurrence} of ${segment.occurrences})` : '';
      const stops = [...segment.before, segment.stop, ...segment.after];
      const currentAt = segment.before.length;
      return [
        h('h3', null, `${title}${occurrence}`),
        h('ol', { class: 'list route-stops' }, stops.map((s, i) => {
          const current = i === currentAt;
          const link = h('a', { href: `#/stop/${encodeURIComponent(s.code)}`, 'aria-current': current ? 'location' : null },
            h('div', { class: 'title' }, s.label),
            h('div', { class: 'muted' }, current ? `${stopLine(s)} · This stop` : stopLine(s)));
          if (current && !currentLink) currentLink = link;
          return h('li', { class: current ? 'current-stop' : null }, link);
        })),
      ];
    }));
    if (focusCurrent && currentLink) {
      currentLink.focus({ preventScroll: true });
      currentLink.scrollIntoView({ block: 'center' });
    }
  }

  function errorBox(err) { return h('p', { class: 'error', role: 'alert' }, err.message || String(err)); }

  // ------------------------------------------------------------ saved stops
  async function savedView() {
    const h1 = view('Saved stops');
    const mine = viewNo;
    const none = () => h('p', null, 'No saved stops yet. Use Find stop or Route to find one, then save it.');
    let list;
    try { list = await api('/api/saved'); } catch (err) { if (mine === viewNo) main.append(errorBox(err)); return; }
    if (mine !== viewNo) return;
    if (!list.length) { main.append(none()); return; }
    let editing = false;
    const ul = h('ul', { class: 'list' });
    const editBtn = h('button', { type: 'button', 'aria-pressed': 'false' }, 'Edit list');
    const draw = () => {
      ul.replaceChildren(...list.map((s, i) => {
        const name = s.nick ? `${s.nick}: ${s.label}` : s.label;
        const li = h('li', null, h('a', { href: `#/stop/${encodeURIComponent(s.code)}` }, h('div', { class: 'title' }, name), h('div', { class: 'muted' }, stopLine(s))));
        if (editing) {
          const act = (body, msg) => async () => {
            try {
              list = await api('/api/saved', body);
              if (mine !== viewNo) return;
              draw();
              focusAfter(body, i);
              announce(msg);
            } catch (err) { announce(err.message); }
          };
          li.append(h('div', { class: 'edit' },
            h('button', { type: 'button', disabled: i === 0, 'aria-label': `Move up: ${name}`, onclick: act({ action: 'move', code: s.code, by: -1 }, `Moved up: ${name}`) }, 'Up'),
            h('button', { type: 'button', disabled: i === list.length - 1, 'aria-label': `Move down: ${name}`, onclick: act({ action: 'move', code: s.code, by: 1 }, `Moved down: ${name}`) }, 'Down'),
            h('button', { type: 'button', 'aria-label': `Remove: ${name}`, onclick: act({ action: 'remove', code: s.code }, `Removed ${name}`) }, 'Remove')));
        }
        return li;
      }));
    };
    // Redrawing removes the button that was pressed, so move to the same button again, or the nearest one that works.
    const focusAfter = (body, i) => {
      if (!list.length) { ul.replaceWith(none()); editBtn.remove(); h1.focus(); return; }
      const at = body.action === 'remove' ? Math.min(i, list.length - 1) : list.findIndex((s) => s.code === body.code);
      const buttons = [...ul.children[Math.max(0, at)].querySelectorAll('button')];
      const want = buttons[body.action === 'remove' ? 2 : body.by < 0 ? 0 : 1];
      (want.disabled ? buttons.find((b) => !b.disabled) : want).focus();
    };
    editBtn.addEventListener('click', () => {
      editing = !editing;
      editBtn.setAttribute('aria-pressed', String(editing));
      editBtn.textContent = editing ? 'Done editing' : 'Edit list';
      draw();
    });
    draw();
    main.append(ul, h('p', null, editBtn));
  }

  // ------------------------------------------------------------ one stop
  async function stopView(code, at) {
    const h1 = view(`Stop ${code}`);
    const mine = viewNo;
    const meta = h('p', { class: 'muted' });
    const routeArea = h('div');
    const crossArea = h('p'); // Crossing Guide link for this stop (marked block; delete with the others to remove)
    const updated = h('span', null, '');
    const refreshBtn = h('button', { type: 'button', class: 'primary' }, 'Refresh times');
    const autoBox = h('input', { type: 'checkbox', id: 'auto' });
    autoBox.checked = localStorage.getItem('auto') !== '0';
    const listHead = h('h2', { tabindex: '-1' }, at ? 'Buses' : 'Next buses');
    const list = h('ol', { class: 'list' });
    const note = h('p', { class: 'muted' });
    const msg = h('div');

    // Date and time to look ahead to.
    const nowParts = new Date();
    const dateIn = h('input', { type: 'date', id: 'when-date' });
    const timeIn = h('input', { type: 'time', id: 'when-time' });
    if (at) { const [d, t] = at.split('T'); dateIn.value = d; timeIn.value = t; }
    else {
      dateIn.value = dateKeyFmt.format(nowParts);
      timeIn.value = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(nowParts);
    }
    const lookForm = h('form', null,
      h('label', { for: 'when-date' }, 'Date'), dateIn,
      h('label', { for: 'when-time' }, 'Time'), timeIn,
      h('div', { class: 'row' },
        h('button', { type: 'submit', class: 'primary' }, 'Show buses'),
        at ? h('button', { type: 'button', onclick: () => { location.hash = `#/stop/${encodeURIComponent(code)}`; } }, 'Back to now') : null));
    lookForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!dateIn.value || !timeIn.value) { announce('Pick a date and a time.'); return; }
      location.hash = `#/stop/${encodeURIComponent(code)}?at=${dateIn.value}T${timeIn.value}`;
    });
    const look = h('details', at ? { open: true } : null, h('summary', null, at ? 'Change date and time' : 'Look ahead to a date and time'), lookForm);

    const saveArea = h('div');
    let lastLoad = 0, busy = false, tellWhenDone = false;

    const tick = () => {
      if (!lastLoad) return;
      const s = Math.round((Date.now() - lastLoad) / 1000);
      updated.textContent = s < 10 ? 'Updated just now' : s < 60 ? `Updated ${s} seconds ago` : `Updated ${Math.floor(s / 60)} min ago`;
    };

    function drawSave(stop) {
      const nick = h('input', { type: 'text', id: 'nick', value: stop.nick || '', autocomplete: 'off' });
      const doSave = async (action, text) => {
        try { await api('/api/saved', { action, code, nick: nick.value }); stop.saved = action !== 'remove'; stop.nick = action === 'remove' ? '' : nick.value.trim(); if (mine !== viewNo) return; drawSave(stop); setTitle(stop); saveArea.querySelector('button').focus(); announce(text); }
        catch (err) { announce(err.message); }
      };
      const form = h('form', null,
        h('label', { for: 'nick' }, stop.saved ? 'Nickname' : 'Nickname (optional)'), nick,
        h('div', { class: 'row' },
          h('button', { type: 'submit', class: stop.saved ? null : 'primary' }, stop.saved ? 'Rename' : 'Save stop'),
          stop.saved ? h('button', { type: 'button', onclick: () => doSave('remove', 'Removed from saved stops') }, 'Remove from saved') : null));
      form.addEventListener('submit', (e) => { e.preventDefault(); doSave(stop.saved ? 'rename' : 'add', stop.saved ? 'Renamed' : 'Saved'); });
      saveArea.replaceChildren(h('h2', null, stop.saved ? 'Saved stop' : 'Save this stop'), form);
    }

    function setTitle(stop) {
      const title = stop.nick ? `${stop.nick}: ${stop.label}` : stop.label;
      h1.textContent = title;
      document.title = `${title} - Bus times`;
    }

    function drawRouteSelector(stop) {
      if (!stop.routes.length) {
        routeArea.replaceChildren(h('h2', null, 'Stops on a route'), h('p', { class: 'muted' }, 'No routes are listed for this stop.'));
        return;
      }
      const select = h('select', { id: 'route-at-stop' }, stop.routes.map((route) => h('option', { value: route }, route)));
      const results = h('div');
      const form = h('form', null,
        h('label', { for: 'route-at-stop' }, 'Route'),
        h('div', { class: 'row' }, select, h('button', { type: 'submit', class: 'primary' }, 'Show stops')));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        results.replaceChildren(h('p', null, 'Loading route stops…'));
        try {
          const segments = await api(`/api/route-stops?route=${encodeURIComponent(select.value)}&stop=${encodeURIComponent(code)}`);
          if (!segments.length) {
            results.replaceChildren(h('p', { class: 'muted' }, `Route ${select.value} does not include this stop in the current schedule.`));
            return;
          }
          showRouteSegments(segments, results);
          announce(`Showing stops on route ${select.value}`);
        } catch (err) { results.replaceChildren(errorBox(err)); }
      });
      routeArea.replaceChildren(h('h2', null, 'Stops on a route'), form, results);
    }

    // Buses already in the list are updated in place, so a screen reader is not moved when the times refresh.
    const rows = new Map(); // key -> { li, link, sched, est }
    function drawBuses(d, showMissing) {
      const focusedAt = [...list.children].findIndex((li) => li.contains(document.activeElement));
      const focused = focusedAt >= 0 ? document.activeElement : null;
      if (!d.arrivals.length) { rows.clear(); list.replaceChildren(h('li', null, 'No buses found.')); }
      const now = new Set(d.arrivals.map((a) => a.key));
      for (const [key, row] of rows) if (!now.has(key)) { row.li.remove(); rows.delete(key); }
      if (d.arrivals.length && !rows.size) list.replaceChildren();
      const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
      d.arrivals.forEach((a, i) => {
        let row = rows.get(a.key);
        if (!row) {
          const sched = h('span'), est = h('span');
          const link = h('a', { href: `#/route/${encodeURIComponent(a.route)}?stop=${encodeURIComponent(code)}&headsign=${encodeURIComponent(a.headsign)}` },
            h('div', { class: 'title' }, `${a.route} ${a.headsign}`), h('div', { class: 'times' }, sched, est));
          row = { li: h('li', { class: 'bus' }, link), link, sched, est };
          rows.set(a.key, row);
        }
        setText(row.sched, `Scheduled ${fmtTime(a.scheduled, d.at)}`);
        const [cls, text] = a.status === 'cancelled' ? ['bad', 'Cancelled']
          : a.status === 'skipped' ? ['bad', 'Stop skipped']
            : a.estimated != null ? ['est', `Estimated ${fmtTime(a.estimated, d.at)}`]
              : showMissing ? ['muted', 'No estimate'] : ['', ''];
        row.est.className = cls;
        row.est.hidden = !text;
        setText(row.est, text);
        if (list.children[i] !== row.li) list.insertBefore(row.li, list.children[i] || null);
      });
      // The bus you were on has left, or moved up or down: stay on it, or go to the one now in its place.
      if (focused && document.activeElement !== focused) {
        const next = focused.isConnected ? focused : list.children[Math.min(focusedAt, list.children.length - 1)]?.querySelector('a');
        (next || listHead).focus();
      }
    }

    async function load(manual) {
      if (manual) tellWhenDone = true;
      if (busy) return; // the answer on its way will do
      busy = true;
      try {
        const d = await api(`/api/stop/${encodeURIComponent(code)}${at ? `?at=${encodeURIComponent(at)}` : ''}`);
        if (mine !== viewNo) return;
        if (!lastLoad) { setTitle(d.stop); meta.textContent = stopLine(d.stop); drawSave(d.stop); drawRouteSelector(d.stop);
          // --- Crossing Guide link for this stop ---
          if (Number.isFinite(d.stop.lat) && Number.isFinite(d.stop.lon) && document.getElementById('crossings-link') && !document.getElementById('crossings-link').hidden) {
            crossArea.replaceChildren(h('a', { href: `/crossings/?lat=${d.stop.lat}&lon=${d.stop.lon}&radius=200&name=${encodeURIComponent('stop ' + code)}` }, `Crossings near stop ${code}`));
          }
          // --- end Crossing Guide link for this stop ---
        }
        if (d.lookAhead) listHead.textContent = `Buses from ${longFmt.format(d.at)}`;
        const showMissing = !d.lookAhead || Math.abs(d.at - d.now) < 3 * 3600e3;
        drawBuses(d, showMissing);
        const notes = [];
        if (d.stop.label.endsWith('*')) notes.push('* The direction is a best guess.');
        if (d.liveOld) notes.push('New live times could not be loaded, so the estimates may be a few minutes old.');
        else if (d.liveError) notes.push(`Live estimates are not available right now (${d.liveError}).`);
        note.textContent = notes.join(' ');
        msg.replaceChildren();
        lastLoad = Date.now();
        tick();
        if (tellWhenDone) announce('Times updated');
      } catch (err) {
        // The error is read out when it appears, so do not add it again every 30 seconds.
        if (msg.textContent !== err.message) msg.replaceChildren(errorBox(err));
        else if (tellWhenDone) announce(err.message);
      } finally {
        busy = false;
        tellWhenDone = false;
      }
    }

    refreshBtn.addEventListener('click', () => load(true));
    autoBox.addEventListener('change', () => localStorage.setItem('auto', autoBox.checked ? '1' : '0'));

    const status = h('div', { class: 'status' }, refreshBtn, updated);
    main.append(meta, status,
      at ? null : h('label', { class: 'check' }, autoBox, 'Refresh every 30 seconds'),
      look, crossArea, routeArea, msg, listHead, list, note, saveArea);

    timers.push(setInterval(tick, 5000));
    if (!at) timers.push(setInterval(() => {
      if (autoBox.checked && document.visibilityState === 'visible' && Date.now() - lastLoad >= 29000) load(false);
    }, 5000));
    await load(false);
  }

  // ------------------------------------------------------------ find a stop
  function findView() {
    view('Find a stop');
    const mine = viewNo;
    let latest = 0; // only the last search may show its results
    const results = h('div');
    const show = (title, content) => {
      const h2 = h('h2', { tabindex: '-1' }, title);
      results.replaceChildren(h2, content);
      h2.focus();
    };
    const run = async (title, fn) => {
      const no = ++latest;
      const current = () => mine === viewNo && no === latest;
      results.replaceChildren(h('p', null, 'Searching…'));
      try {
        const content = await fn(current);
        if (current()) show(title, content);
      } catch (err) { if (current()) results.replaceChildren(errorBox(err)); }
    };

    const q1 = h('input', { type: 'search', id: 'q-stop', autocomplete: 'off', enterkeyhint: 'search' });
    const f1 = h('form', { role: 'search' }, h('label', { for: 'q-stop' }, 'Stop number or name'), h('div', { class: 'row' }, q1, h('button', { type: 'submit', class: 'primary' }, 'Search')));
    f1.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = q1.value.trim();
      if (!q) return;
      run('Stops', async (current) => {
        const found = await api(`/api/search?q=${encodeURIComponent(q)}`);
        if (/^\d+$/.test(q) && found.length === 1 && current()) { location.hash = `#/stop/${found[0].code}`; return h('p', null, 'Opening…'); }
        if (found.length < 40) return stopList(found);
        return h('div', null, h('p', null, 'Only the first 40 stops are shown. Type more of the name to narrow it down.'), stopList(found));
      });
    });

    const q2 = h('input', { type: 'search', id: 'q-place', autocomplete: 'off', enterkeyhint: 'search' });
    const f2 = h('form', { role: 'search' }, h('label', { for: 'q-place' }, 'Address or place'), h('div', { class: 'row' }, q2, h('button', { type: 'submit', class: 'primary' }, 'Search')));
    f2.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = q2.value.trim();
      if (!q) return;
      run('Places', async () => {
        const places = await api(`/api/geocode?q=${encodeURIComponent(q)}`);
        if (!places.length) return h('p', null, 'No places found in the Edmonton area.');
        return h('ul', { class: 'list' }, places.map((p) => h('li', null,
          h('button', { type: 'button', onclick: () => run(`Stops near ${p.name}`, async () => stopList(await api(`/api/near?lat=${p.lat}&lon=${p.lon}`))) }, p.name))));
      });
    });

    const nearBtn = h('button', { type: 'button', class: 'primary' }, 'Stops near me');
    nearBtn.addEventListener('click', () => {
      if (!navigator.geolocation) { results.replaceChildren(errorBox(new Error('This browser cannot share location.'))); return; }
      const no = ++latest;
      const current = () => mine === viewNo && no === latest;
      results.replaceChildren(h('p', null, 'Finding your location…'));
      navigator.geolocation.getCurrentPosition(
        (pos) => current() && run('Stops near you', async () => stopList(await api(`/api/near?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`))),
        (err) => current() && results.replaceChildren(errorBox(new Error(err.code === 1 ? 'Location permission was denied.' : 'Your location could not be found.'))),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
    });

    main.append(f1, f2, h('div', { class: 'row' }, nearBtn), results);
  }

  // ------------------------------------------------------------ route
  function routeView(initial, context = {}) {
    view(context.stop ? `Route ${initial} at stop ${context.stop}` : 'Route');
    const mine = viewNo;
    let latest = 0;
    const results = h('div');
    if (initial && context.stop) {
      results.append(h('p', { class: 'muted' }, 'Loading stops around your stop…'));
      main.append(results);
      api(`/api/route-stops?route=${encodeURIComponent(initial)}&stop=${encodeURIComponent(context.stop)}`)
        .then((segments) => {
          if (mine !== viewNo) return;
          const matching = context.headsign ? segments.filter((s) => s.headsign === context.headsign) : segments;
          if (!matching.length) {
            results.replaceChildren(h('p', { class: 'muted' }, `Route ${initial} does not include this stop in the current schedule.`));
            return;
          }
          showRouteSegments(matching, results, true);
        })
        .catch((err) => results.replaceChildren(errorBox(err)));
      return;
    }
    const q = h('input', { type: 'search', id: 'q-route', autocomplete: 'off', inputmode: 'numeric', enterkeyhint: 'search', value: initial || '' });
    const form = h('form', { role: 'search' }, h('label', { for: 'q-route' }, 'Route number'), h('div', { class: 'row' }, q, h('button', { type: 'submit', class: 'primary' }, 'Show route')));
    const search = async (focus) => {
      const r = q.value.trim();
      if (!r) return;
      const no = ++latest;
      results.replaceChildren(h('p', null, 'Loading…'));
      try {
        const dirs = await api(`/api/route?q=${encodeURIComponent(r)}`);
        if (mine !== viewNo || no !== latest) return;
        if (!dirs.length) { results.replaceChildren(h('p', null, `No bus route ${r} found.`)); return; }
        const stopsArea = h('div');
        const h2 = h('h2', { tabindex: '-1' }, `Route ${dirs[0].route}: pick a direction`);
        results.replaceChildren(h2, h('ul', { class: 'list' }, dirs.map((d) => h('li', null,
          h('button', { type: 'button', onclick: () => {
            const sh = h('h2', { tabindex: '-1' }, `${d.route} ${d.headsign}: ${d.stops.length} stops`);
            stopsArea.replaceChildren(sh, stopList(d.stops));
            sh.focus();
          } }, `${d.headsign} (${d.stops.length} stops)`)))), stopsArea);
        if (focus) h2.focus();
        history.replaceState(null, '', `#/route/${encodeURIComponent(r)}`);
      } catch (err) { if (mine === viewNo && no === latest) results.replaceChildren(errorBox(err)); }
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); search(true); });
    main.append(form, results);
    if (initial) search(false);
  }

  // ------------------------------------------------------------ router
  function route() {
    const hash = location.hash.slice(1) || '/';
    const question = hash.indexOf('?');
    const path = question < 0 ? hash : hash.slice(0, question);
    const query = question < 0 ? '' : hash.slice(question + 1);
    const parts = path.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return s; } });
    if (parts[0] === 'stop' && parts[1]) return stopView(parts[1], new URLSearchParams(query || '').get('at'));
    if (parts[0] === 'find') return findView();
    if (parts[0] === 'route') {
      const params = new URLSearchParams(query || '');
      return routeView(parts[1], { stop: params.get('stop'), headsign: params.get('headsign') });
    }
    return savedView();
  }
  window.addEventListener('hashchange', route);
  route();
})();
