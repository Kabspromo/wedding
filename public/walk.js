import { $, icon, hallMap, bindMap, positions, esc } from './ui.js';
const stops = {
  arch: {
    name: 'Entrance arch',
    x: 13.2,
    d: .45,
    to: [13.2, 10],
    icon: 'home'
  },
  floor: {
    name: 'Dance floor',
    x: 13.2,
    d: 3.25,
    to: [13.2, 10.6],
    icon: 'cube'
  },
  stage: {
    name: 'Bridal stage',
    x: 12.4,
    d: 7.85,
    to: [13.2, 11.6],
    icon: 'pin'
  },
  band: {
    name: 'Musicians',
    x: 15.1,
    d: 2.65,
    to: [16, 1.3],
    icon: 'pin'
  },
  buffet: {
    name: 'Buffet',
    x: 12.9,
    d: -.9,
    to: [13.5, -2.5],
    icon: 'pin'
  },
  tea: {
    name: 'Tea & juice · A2',
    x: 2,
    d: 3.4,
    to: [.55, 5.1],
    icon: 'pin'
  },
  cocktail: { name: 'Cocktails · A3', x: 1.2, d: 2.1, to: [1.2,.7], icon: 'pin' },
  e1: { name: 'Entrance E1', x: 3.9, d: -1, to: [3.9,1.5], icon: 'pin' },
  e2: { name: 'Entrance E2', x: 22.9, d: -1, to: [22.9,1.5], icon: 'pin' },
  entrance: {
    name: 'Entrance E3',
    x: 8.6,
    d: -1.15,
    to: [8.6, 1.3],
    icon: 'pin'
  }
};
function navigable(x, d, l) {
  if (x < .18 || x > l.width - .18 || d < -2.82 || d > l.depth - .2) return false;
  if (Math.abs(d) < .18 && !l.doors.some(e => Math.abs(x - e.x) < e.width / 2 - .09)) return false;
  if (l.columns.some(([cx, cd]) => Math.abs(x - cx) < .40 && Math.abs(d - cd) < .40)) return false;
  if (l.tables.some(t => t.kind === 'round' ? Math.hypot(x - t.x, d - t.d) < .94 : Math.abs(d - t.d) < 1.04 && Math.abs(x - (t.x - .18 * Math.sin(Math.PI * (d - t.d + 1)))) < .32)) return false;
  if (x > 7.1 && x < 19.3 && d > 9.54) return false;
  if (x > .08 && x < .9 && d > 3.9 && d < 8.1 || x > .1 && x < 2.3 && d > .3 && d < 1.1) return false;
  if (x > 14.85 && x < 17.2 && d > .35 && d < 2.26) return false;
  if (d < -2.3 && l.buffetCounters.some(cx => Math.abs(x - cx) < 1.10)) return false;
  if (Math.abs(d - 2.10) < .20 && [12.12, 14.28].some(cx => Math.abs(x - cx) < .17)) return false;
  return true;
}

// Breadth-first search on a quarter-metre grid. Reused for venue stops and chairs.
function routeTo(from, target, layout) {
  const cell = .24,
    W = Math.ceil(layout.width / cell),
    H = Math.ceil((layout.depth + 3) / cell);
  const coords = id => ({
    x: (id % W + .5) * cell,
    d: (Math.floor(id / W) + .5) * cell - 3
  });
  function nearest(pos) {
    let win = -1,
      score = Infinity;
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const id = z * W + x,
        p = coords(id),
        dist = (p.x - pos.x) ** 2 + (p.d - pos.d) ** 2;
      if (dist < score && navigable(p.x, p.d, layout)) {
        win = id;
        score = dist;
      }
    }
    return win;
  }
  const first = nearest(from),
    last = nearest(target);
  if (first < 0 || last < 0) return [];
  const prev = new Int32Array(W * H).fill(-1),
    q = [first];
  prev[first] = first;
  for (let i = 0; i < q.length && prev[last] < 0; i++) {
    const k = q[i],
      cx = k % W,
      cz = Math.floor(k / W);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = cx + dx,
        zz = cz + dz;
      if (xx < 0 || xx >= W || zz < 0 || zz >= H) continue;
      const n = zz * W + xx;
      if (prev[n] >= 0) continue;
      const p = coords(n);
      if (!navigable(p.x, p.d, layout)) continue;
      prev[n] = k;
      q.push(n);
    }
  }
  if (prev[last] < 0) return [];
  const ids = [last];
  while (ids.at(-1) !== first) ids.push(prev[ids.at(-1)]);
  ids.reverse();
  const trimmed = ids.filter((id, i) => i === 0 || i === ids.length - 1 || ids[i + 1] - id !== id - ids[i - 1]);
  return trimmed.map(coords);
}
export async function mount({
  main,
  layout,
  guest,
  focus,
  isCurrent
}) {
  main.innerHTML = '<div class="wrap subpage"><div class="page-heading"><div class="eyebrow">EXPLORE THE RECEPTION</div><h1>The 3D hall</h1><p>Look around the venue, walk to a table or follow your personal seat route.</p></div><div class="walk-shell"><div><div class="viewport" id="viewport"><canvas id="scene" tabindex="0" aria-label="Interactive three-dimensional wedding hall"></canvas><span id="tour-status" class="tour-status" role="status">Entering the hall…</span><div class="pad">' + [['up', 'forward', 'Forward'], ['left', 'left', 'Turn left'], ['down', 'back', 'Back'], ['chevron', 'right', 'Turn right']].map(([ic, k, t]) => '<button data-move="' + k + '" aria-label="' + t + '">' + icon(ic, 16) + '</button>').join('') + '</div></div><p class="walk-hint muted">Drag to look around. Use W, A, S, D to walk or use the arrow controls.</p></div><aside class="walk-aside panel"><h2>Where to?</h2><div class="walk-dests">' + Object.entries(stops).map(([k, s]) => '<button class="spot" data-stop="' + k + '">' + icon(s.icon, 15) + s.name + '</button>').join('') + '</div><label for="tour-table">Numbered table</label><select id="tour-table">' + layout.tables.slice().sort((a, b) => a.id.localeCompare(b.id)).map(t => '<option>' + t.id + '</option>').join('') + '</select><button id="go-table" class="btn secondary">Walk to table</button><div id="personal-tour"></div></aside></div><details class="panel walk-map"><summary>Open the numbered floor plan</summary><div id="walk-map">' + hallMap(layout, guest?.table_id) + '</div></details></div>';
  const canvas = $('#scene'),
    viewport = $('#viewport');
  const previewId = focus?.startsWith('preview-') ? focus.slice(8) : null;
  $('#walk-map').insertAdjacentHTML('afterend','<a class="inline-link" href="/assets/hall-plan-r05.pdf?guest=2" target="_blank" rel="noopener">Open the dimensioned R05 drawing '+icon('diagonal',15)+'</a>');
  const presetTable = layout.tables.find(t => t.id === previewId);
  const selection = $('#tour-table');
  if (presetTable) selection.value = presetTable.id;
  $('#go-table').insertAdjacentHTML('afterend','<div class="chair-controls"><label for="tour-chair">Preview a chair</label><select id="tour-chair"></select><button class="btn secondary" id="preview-chair">Sit at this table</button></div>');
  const updateChairs = () => {
    const table = layout.tables.find(t => t.id === selection.value);
    $('#tour-chair').innerHTML = positions(table).map(p => '<option value="'+p.n+'">Seat '+p.n+'</option>').join('');
  };
  selection.onchange = updateChairs;
  updateChairs();
  const snippets = `<section class="table-snippets"><h2>At the guest tables</h2><div class="cards">${[
    ['S03','serpentine','At an S-table','Look across the table towards the dance floor.'],
    ['Y03','round','At a round table','See the place settings, then look around from a chair.']
  ].map(([id,img,title,desc]) => '<a class="guide-card" href="#walk/preview-'+id+'" data-example="'+id+'"><div class="card-image"><img loading="lazy" src="/assets/'+img+'.webp" alt="'+title+' set with gold chairs, flowers, glassware and drinks"></div><div class="card-content"><div><h3>'+title+'</h3><p>'+desc+'</p></div>'+icon('arrow',17)+'</div></a>').join('')}</div></section>`;
  main.querySelector('.walk-map').insertAdjacentHTML('afterend',snippets);
  let hall;
  try {
    const m = await import('./scene.js');
    if (!isCurrent()) return;
    hall = m.buildHall(canvas, layout);
  } catch (err) {
    if (!isCurrent()) return;
    viewport.innerHTML = '<div class="walk-fallback"><h2>Hall floor plan</h2><p>3D graphics are unavailable in this browser. Select a table to locate it on the plan.</p><div id="fallback-map"></div><div id="fallback-status" role="status"></div></div>';
    const show = t => {
      $('#fallback-map').innerHTML = hallMap(layout, t);
      bindMap($('#fallback-map'), show);
      $('#fallback-status').textContent = t ? 'Table ' + t + (guest?.table_id === t ? ' · Your seat ' + guest.seat : '') : '';
    };
    show(presetTable?.id || guest?.table_id);
    $('.chair-controls').remove();
    bindMap($('#walk-map'), show);
    $('#go-table').onclick = () => show($('#tour-table').value);
    $('.walk-dests').remove();
    $('.walk-hint').remove();
    $('#go-table').textContent = 'Locate table';
    const sync = e => {
      guest = e.detail;
      show(guest?.table_id);
    };
    window.addEventListener('assignment', sync);
    return () => window.removeEventListener('assignment', sync);
  }
  const keys = new Set();
  let pose = {
    x: 13.2,
    d: .45,
    y: 1.62,
    yaw: 0,
    pitch: .035
  };
  let path = [],
    target = null,
    drag = null,
    last = 0,
    raf = 0,
    dirty = true,
    ownRoute = false,
    seated = false;
  function status(s) {
    $('#tour-status').textContent = s;
  }
  function setView(p, to) {
    pose.x = p.x;
    pose.d = p.d;
    pose.yaw = Math.atan2(to[0] - p.x, to[1] - p.d);
    pose.pitch = -.045;
    dirty = true;
  }
  function stop(k) {
    path = [];
    target = null;
    ownRoute = false;
    seated = false;
    hall.highlight(null);
    const s = stops[k];
    setView(s, s.to);
    status(s.name);
    document.querySelectorAll('[data-stop]').forEach(b => b.classList.toggle('active', b.dataset.stop === k));
  }
  function go(id, seat, personal = false) {
    const t = layout.tables.find(t => t.id === id);
    if (!t) return;
    $('#tour-table').value = id;
    updateChairs();
    const p = seat ? positions(t)[seat - 1] : null;
    target = {
      x: p?.x ?? t.x,
      d: p?.d ?? t.d,
      label: 'Table ' + id + (p ? ' · Seat ' + seat : '')
    };
    ownRoute = personal;
    seated = false;
    hall.highlight(p || {
      x: t.x,
      d: t.d
    });
    dirty = true;
    const a = p?.a ?? Math.PI,
      offset = p ? .85 : 1.25;
    const finish = {
      x: (p?.x ?? t.x) + Math.sin(a) * offset,
      d: (p?.d ?? t.d) - Math.cos(a) * offset
    };
    const points = [];
    if (personal) {
      setView(stops.entrance, stops.entrance.to);
      points.push({
        x: 8.6,
        d: .6
      }, {
        x: 13.2,
        d: 1.05
      }, {
        x: 13.2,
        d: 3.2
      });
    }
    points.push(finish);
    let pos = {
      ...pose
    };
    path = [];
    for (const next of points) {
      const leg = routeTo(pos, next, layout);
      if (!leg.length) {
        path = [];
        status('Use the numbered plan to locate ' + target.label + '.');
        return;
      }
      path.push(...leg);
      pos = leg.at(-1);
    }
    document.querySelectorAll('[data-stop]').forEach(b => b.classList.remove('active'));
    status('Walking to ' + target.label);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const end = path.at(-1);
      path = [];
      setView(end, [target.x, target.d]);
      status(target.label);
    }
  }
  function sit(id, seat, personal = false) {
    const table = layout.tables.find(t => t.id === id);
    if (!table) return;
    const chair = positions(table)[seat - 1];
    if (!chair) return;
    path = [];
    ownRoute = personal;
    seated = true;
    hall.highlight(null);
    selection.value = id;
    updateChairs();
    $('#tour-chair').value = seat;
    setView(chair, [chair.x - Math.sin(chair.a), chair.d + Math.cos(chair.a)]);
    document.querySelectorAll('[data-stop].active').forEach(b => b.classList.remove('active'));
    status('From table ' + table.id + ' · Seat ' + seat);
  }
  $('#preview-chair').onclick = () => sit(selection.value, Number($('#tour-chair').value));
  main.querySelectorAll('[data-example]').forEach(a => a.onclick = e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    sit(a.dataset.example, 1);
    canvas.focus({preventScroll:true});
    viewport.scrollIntoView({block:'center'});
  });
  function personalButton() {
    const box = $('#personal-tour');
    box.innerHTML = guest?.table_id ? '<button class="btn primary" id="own-seat">' + icon('chair', 16) + ' Walk to my seat</button><button class="btn secondary" id="sit">View from my chair</button>' : '<a href="#seating" class="inline-link">Find my seat ' + icon('arrow', 14) + '</a>';
    if ($('#own-seat')) {
      $('#own-seat').onclick = () => go(guest.table_id, guest.seat, true);
      $('#sit').onclick = () => sit(guest.table_id, guest.seat, true);
    }
  }
  function assignment(e) {
    guest = e.detail;
    personalButton();
    if (ownRoute) {
      if (guest?.table_id) go(guest.table_id, guest.seat, true);else stop('arch');
    }
  }
  function manual() {
    if (path.length) {
      path = [];
      status('Free walk');
    }
    ownRoute = false;
  }
  document.querySelectorAll('[data-stop]').forEach(b => b.onclick = () => stop(b.dataset.stop));
  $('#go-table').onclick = () => go($('#tour-table').value);
  bindMap($('#walk-map'), id => go(id));
  function key(e, down) {
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (!['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) return;
    if (down) {
      e.preventDefault();
      manual();
      keys.add(k);
    } else keys.delete(k);
  }
  const kd = e => key(e, true),
    ku = e => key(e, false),
    blur = () => keys.clear();
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  window.addEventListener('blur', blur);
  window.addEventListener('assignment', assignment);
  canvas.onpointerdown = e => {
    manual();
    canvas.focus();
    canvas.setPointerCapture(e.pointerId);
    drag = [e.clientX, e.clientY];
  };
  canvas.onpointermove = e => {
    if (!drag) return;
    pose.yaw -= (e.clientX - drag[0]) * .004;
    pose.pitch = Math.max(-1.15, Math.min(1.15, pose.pitch + (e.clientY - drag[1]) * .003));
    drag = [e.clientX, e.clientY];
    dirty = true;
  };
  canvas.onpointerup = canvas.onpointercancel = () => drag = null;
  for (const b of viewport.querySelectorAll('[data-move]')) {
    const k = {
      forward: 'w',
      back: 's',
      left: 'arrowleft',
      right: 'arrowright'
    }[b.dataset.move];
    b.onpointerdown = e => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      manual();
      keys.add(k);
    };
    b.onpointerup = b.onpointercancel = () => keys.delete(k);
  }
  const ro = new ResizeObserver(() => dirty = true);
  ro.observe(viewport);
  function frame(now) {
    if (!isCurrent()) return;
    const dt = Math.min(.045, (now - (last || now)) / 1000);
    last = now;
    if (path.length) {
      const dest = path[0],
        dx = dest.x - pose.x,
        dd = dest.d - pose.d,
        dist = Math.hypot(dx, dd),
        step = dt * 3.6;
      if (dist <= Math.max(step, .045)) {
        pose.x = dest.x;
        pose.d = dest.d;
        path.shift();
        if (!path.length) {
          setView(pose, [target.x, target.d]);
          pose.pitch = -.29;
          status(target.label);
        }
      } else {
        pose.x += dx / dist * step;
        pose.d += dd / dist * step;
        const angle = Math.atan2(dx, dd) - pose.yaw;
        pose.yaw += Math.atan2(Math.sin(angle), Math.cos(angle)) * Math.min(1, dt * 7);
        pose.pitch = -.08;
      }
      dirty = true;
    } else if (keys.size) {
      pose.yaw += dt * 1.65 * (Number(keys.has('arrowright')) - Number(keys.has('arrowleft')));
      const f = Number(keys.has('w') || keys.has('arrowup')) - Number(keys.has('s') || keys.has('arrowdown'));
      const side = Number(keys.has('d')) - Number(keys.has('a')),
        speed = dt * 2.3 / Math.max(1, Math.hypot(f, side));
      const x = pose.x + (f * Math.sin(pose.yaw) + side * Math.cos(pose.yaw)) * speed,
        d = pose.d + (f * Math.cos(pose.yaw) - side * Math.sin(pose.yaw)) * speed;
      if (f || side) seated = false;
      if (navigable(x, pose.d, layout)) pose.x = x;
      if (navigable(pose.x, d, layout)) pose.d = d;
      dirty = true;
    }
    if (dirty) {
      const deck = pose.x >= 9.2 && pose.x <= 17.2 && pose.d >= 2.4 && pose.d <= 8.4 || pose.x >= 11.2 && pose.x <= 14.2 && pose.d >= .4 && pose.d <= 2.4;
      pose.y = (seated ? 1.18 : 1.63) + (deck ? .15 : 0);
      hall.render(pose);
      dirty = false;
    }
    raf = requestAnimationFrame(frame);
  }
  personalButton();
  if (focus === 'seat' && guest?.table_id) go(guest.table_id, guest.seat, true);
  else if (presetTable) sit(presetTable.id, 1);
  else if (focus?.startsWith('stop-') && Object.hasOwn(stops,focus.slice(5))) stop(focus.slice(5));
  else stop('arch');
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('keydown', kd);
    window.removeEventListener('keyup', ku);
    window.removeEventListener('blur', blur);
    window.removeEventListener('assignment', assignment);
    hall.dispose();
  };
}
