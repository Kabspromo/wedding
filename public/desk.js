import { $, api, esc, icon, notify, hallMap, bindMap, positions } from './ui.js';
export async function mount({
  main,
  layout,
  isCurrent
}) {
  let desk,
    tab = 'seats',
    edit = null,
    table = '',
    seat = null,
    name = '',
    filter = '',
    draft = [];
  const title = '<div class="eyebrow">RECEPTION MANAGEMENT</div><h1>Organiser desk</h1>';
  function login() {
    main.innerHTML = '<div class="wrap subpage"><div class="page-heading">' + title + '</div><section class="panel login-panel"><div class="round-icon">' + icon('lock', 24) + '</div><h2>Organiser sign-in</h2><form id="login"><label for="key">Organiser key</label><input type="password" id="key" autocomplete="current-password" required><button class="btn primary">Open desk ' + icon('arrow', 16) + '</button><p class="form-error" role="alert"></p></form></section></div>';
    $('#login').onsubmit = async e => {
      e.preventDefault();
      const form = e.currentTarget;
      try {
        await api('login', {
          key: $('#key').value
        });
        await load();
      } catch (err) {
        $('.form-error', form).textContent = err.message;
      }
    };
  }
  async function load() {
    try {
      desk = await api('desk');
      if (!isCurrent()) return;
      draft = desk.programme.items.map(x => ({
        ...x
      }));
      draw();
    } catch (e) {
      if (!isCurrent()) return;
      if (e.status === 401) login();else throw e;
    }
  }
  function reset() {
    edit = null;
    table = '';
    seat = null;
    name = '';
  }
  function selectGuest(g) {
    edit = g;
    table = g.table_id || '';
    seat = g.seat;
    name = g.name;
    draw();
  }
  function draw() {
    if (!isCurrent()) return;
    main.innerHTML = '<div class="wrap subpage"><div class="desk-head page-heading"><div>' + title + '</div><button class="btn secondary" id="signout">Sign out</button></div><div class="wall-tabs"><button class="pill ' + (tab === 'seats' ? 'active' : '') + '" id="tab-seats">Guest seating</button><button class="pill ' + (tab === 'programme' ? 'active' : '') + '" id="tab-programme">Programme editor</button></div><div id="desk-body"></div></div>';
    $('#signout').onclick = async () => {
      try {
        await api('logout', {});
        reset();
        login();
      } catch (e) {
        notify(e.message);
      }
    };
    $('#tab-seats').onclick = () => {
      tab = 'seats';
      draw();
    };
    $('#tab-programme').onclick = () => {
      tab = 'programme';
      draw();
    };
    if (tab === 'seats') drawSeating();else drawProgramme();
  }
  function showGuests() {
    const list = $('#guests');
    if (!list) return;
    const matches = desk.guests.filter(g => g.name.toLowerCase().includes(filter.toLowerCase()));
    list.innerHTML = matches.length ? matches.map(g => '<button class="guest ' + (edit?.id === g.id ? 'active' : '') + '" data-gid="' + g.id + '"><b>' + esc(g.name) + '</b><small>' + esc(g.table_id ? g.table_id + ' · Seat ' + g.seat : 'Unassigned') + '</small></button>').join('') : '<p class="muted">' + (filter ? 'No guests match this search.' : 'Your guest list is empty. Add the first guest to create their invitation.') + '</p>';
    list.querySelectorAll('[data-gid]').forEach(b => b.onclick = () => selectGuest(desk.guests.find(g => g.id === Number(b.dataset.gid))));
  }
  function drawSeating() {
    const assigned = desk.guests.filter(g => g.table_id).length;
    $('#desk-body').innerHTML = '<div class="desk-grid"><div class="desk-stack"><section class="panel"><div class="panel-head"><h2>Seating plan</h2>' + icon('map') + '</div><p>Choose a table on the plan, then choose a numbered chair.</p><div id="admin-map">' + hallMap(layout, table) + '</div><p class="muted">' + assigned + ' assigned · ' + (282 - assigned) + ' available guest chairs</p></section><section class="panel"><div class="desk-tools"><h2>Guest list</h2><button id="new" class="btn secondary">' + icon('plus', 15) + ' Add guest</button></div><label for="filter">Search guests</label><input type="search" id="filter" placeholder="Search by name" value="' + esc(filter) + '"><div class="guest-list" id="guests"></div></section></div><section class="panel" id="guest-editor"><h2>' + (edit ? 'Edit guest' : 'Add a guest') + '</h2><form id="guest-form"><label for="guest-name">Guest name</label><input id="guest-name" maxlength="120" required value="' + esc(name) + '" placeholder="Full name"><label for="table">Table</label><select id="table"><option value="">Unassigned</option>' + layout.tables.slice().sort((a, b) => a.id.localeCompare(b.id)).map(t => '<option ' + (table === t.id ? 'selected' : '') + '>' + t.id + '</option>').join('') + '</select><div id="chairs"></div><button class="btn primary">' + (edit ? 'Save assignment' : 'Create invitation') + '</button><p class="form-error" role="alert"></p></form><div id="invite-result"></div></section></div>';
    const selectTable = id => {
      table = id;
      seat = null;
      $('#table').value = id;
      $('#admin-map').innerHTML = hallMap(layout, table);
      bindMap($('#admin-map'), selectTable);
      drawChairs();
    };
    bindMap($('#admin-map'), selectTable);
    $('#table').onchange = e => selectTable(e.target.value);
    $('#guest-name').oninput = e => name = e.target.value;
    $('#new').onclick = () => {
      reset();
      draw();
      $('#guest-name').focus();
    };
    $('#filter').oninput = e => {
      filter = e.target.value;
      showGuests();
    };
    showGuests();
    drawChairs();
    invitation();
    $('#guest-form').onsubmit = async e => {
      e.preventDefault();
      const form = e.currentTarget;
      const button = $('button[type=submit]', form) || $('.btn.primary', form);
      if (table && !seat) {
        $('.form-error', form).textContent = 'Select a numbered chair.';
        return;
      }
      button.disabled = true;
      try {
        const g = await api('guest', {
          id: edit?.id ?? null,
          rev: edit?.rev ?? null,
          name: name.trim(),
          table_id: table || null,
          seat: table ? seat : null
        });
        desk = await api('desk');
        if (isCurrent()) {
          selectGuest(g);
          notify('Guest invitation saved.');
        }
      } catch (err) {
        $('.form-error', form).textContent = err.message;
        if (err.status === 409) {
          try {
            desk = await api('desk');
            if (isCurrent()) {
              showGuests();
              drawChairs();
            }
          } catch {/* Preserve the original conflict message. */}
        }
      } finally {
        button.disabled = false;
      }
    };
  }
  function drawChairs() {
    const box = $('#chairs');
    const t = layout.tables.find(t => t.id === table);
    if (!t) {
      box.innerHTML = '';
      return;
    }
    const taken = new Map(desk.guests.filter(g => g.table_id === table && g.id !== edit?.id).map(g => [g.seat, g.name]));
    const points = positions(t);
    const round = t.kind === 'round';
    const elements = points.map(p => {
      const x = round ? 50 + (p.x - t.x) * 33 : 50 + (p.x - t.x) * 30,
        y = round ? 50 - (p.d - t.d) * 33 : 50 - (p.d - t.d) * 43;
      const disabled = taken.has(p.n),
        active = seat === p.n;
      return '<button type="button" class="chair-pick ' + (active ? 'chosen' : '') + '" style="left:' + x + '%;top:' + y + '%" data-seat="' + p.n + '" ' + (disabled ? 'disabled' : '') + ' aria-pressed="' + active + '" aria-label="Seat ' + p.n + (disabled ? ' occupied' : '') + '" title="' + esc(disabled ? taken.get(p.n) : 'Seat ' + p.n) + '">' + p.n + '</button>';
    });
    box.innerHTML = '<label>Chair at ' + esc(table) + '</label><div class="chair-diagram ' + (round ? 'round' : 'serp') + '"><span class="table-face">' + table + '</span>' + elements.join('') + '</div><p class="muted">' + (seat ? 'Selected chair ' + seat + '. ' : '') + 'Shaded chairs are already assigned.</p>';
    box.querySelectorAll('[data-seat]').forEach(b => b.onclick = () => {
      seat = Number(b.dataset.seat);
      drawChairs();
    });
  }
  function invitation() {
    if (!edit) return;
    const url = location.origin + '/#invite=' + edit.invite;
    $('#invite-result').innerHTML = '<div class="invite-box"><label for="guest-link">Private guest link</label><div class="inline-input"><input id="guest-link" value="' + esc(url) + '" readonly><button class="btn secondary" id="copy">' + icon('copy', 15) + ' Copy</button></div><p class="muted">Invitation code <strong>' + esc(edit.invite) + '</strong></p></div>';
    $('#copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(url);
        notify('Invitation link copied.');
      } catch {
        $('#guest-link').focus();
        $('#guest-link').select();
        notify('Link selected. Use the copy command.');
      }
    };
  }
  function drawProgramme() {
    const body = $('#desk-body');
    body.innerHTML = '<section class="panel"><div class="desk-tools"><div><h2>Guest programme</h2><p>' + (desk.programme.published ? 'The saved line-up is visible to guests.' : 'These are draft entries. Guests see them after publication.') + '</p></div><button class="btn secondary" id="add-item">' + icon('plus', 15) + ' Add item</button></div><div id="entries"></div><label class="publish-check"><input id="publish" type="checkbox" ' + (desk.programme.published ? 'checked' : '') + '>Publish the saved programme to guests</label><button id="save-programme" class="btn primary">Save programme</button><p class="form-error" role="alert"></p></section>';
    function entries() {
      $('#entries').innerHTML = draft.map((v, i) => '<div class="programme-edit"><div><label for="time-' + i + '">Time</label><input type="time" id="time-' + i + '" data-field="time" data-i="' + i + '" value="' + esc(v.time) + '"></div><div><label for="item-' + i + '">Programme item</label><input id="item-' + i + '" data-field="title" data-i="' + i + '" maxlength="100" value="' + esc(v.title) + '"></div><div><label for="place-' + i + '">Location</label><input id="place-' + i + '" data-field="place" data-i="' + i + '" maxlength="100" value="' + esc(v.place) + '"></div><div class="row-actions"><button data-order="-1" data-i="' + i + '" aria-label="Move item up" ' + (!i ? 'disabled' : '') + '>↑</button><button data-order="1" data-i="' + i + '" aria-label="Move item down" ' + (i === draft.length - 1 ? 'disabled' : '') + '>↓</button><button data-remove="' + i + '" aria-label="Remove item">×</button></div></div>').join('');
      $('#entries').querySelectorAll('[data-field]').forEach(el => el.oninput = () => draft[+el.dataset.i][el.dataset.field] = el.value);
      $('#entries').querySelectorAll('[data-order]').forEach(b => b.onclick = () => {
        const i = +b.dataset.i,
          j = i + Number(b.dataset.order);
        [draft[i], draft[j]] = [draft[j], draft[i]];
        entries();
      });
      $('#entries').querySelectorAll('[data-remove]').forEach(b => b.onclick = () => {
        draft.splice(+b.dataset.remove, 1);
        entries();
      });
    }
    entries();
    $('#add-item').onclick = () => {
      draft.push({
        time: '',
        title: '',
        place: ''
      });
      entries();
      $('#item-' + (draft.length - 1)).focus();
    };
    $('#save-programme').onclick = async e => {
      const button = e.currentTarget;
      button.disabled = true;
      try {
        desk.programme = await api('programme', {
          rev: desk.programme.rev,
          items: draft,
          published: $('#publish').checked
        });
        if (isCurrent()) {
          draw();
          notify(desk.programme.published ? 'Programme published.' : 'Draft saved.');
        }
      } catch (err) {
        $('.form-error', body).textContent = err.message;
        if (err.status === 409) {
          const refresh = document.createElement('button');
          refresh.className = 'text-btn';
          refresh.textContent = 'Reload saved programme';
          refresh.onclick = load;
          $('.form-error', body).append(' ', refresh);
        }
      } finally {
        button.disabled = false;
      }
    };
  }
  await load();
}
