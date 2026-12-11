import { invitationHero, startArrival, journeyMarkup, mountJourney } from './journey.js';
import { $, api, esc, icon, notify, hallMap, bindMap, formatTime } from './ui.js';
const layout = await fetch('/layout.json').then(r => r.json());
const main = $('#main');
const pages = [['welcome', 'Welcome'], ['walk', '3D walkthrough'], ['seating', 'Seating'], ['programme', 'Programme']];
let guest = null,
  cleanup = () => {},
  revision = 0,
  active = '';
const inviteHash = new URLSearchParams(location.hash.slice(1));
if (inviteHash.has('invite')) {
  sessionStorage.setItem('mk-invitation', inviteHash.get('invite').trim().toUpperCase());
  history.replaceState(null, '', location.pathname + '#seating');
}
async function refreshGuest() {
  const code = sessionStorage.getItem('mk-invitation');
  if (!code) return;
  try {
    const next = await api('invitation', {
      code
    });
    if (sessionStorage.getItem('mk-invitation') !== code) return;
    const changed = JSON.stringify(next) !== JSON.stringify(guest);
    guest = next;
    if (changed) {
      window.dispatchEvent(new CustomEvent('assignment', {
        detail: guest
      }));
      if (active === 'seating') seatPage();
      updateInvite();
    }
  } catch (e) {
    if (e.status === 404 && sessionStorage.getItem('mk-invitation') === code) {
      sessionStorage.removeItem('mk-invitation');
      guest = null;
      notify(e.message);
      if (active === 'seating') seatPage();
      updateInvite();
    }
  }
}
function updateInvite() {
  $('#my-invite').innerHTML = icon('ticket', 17) + '<span>' + (guest ? 'My seat' : 'My invitation') + '</span>';
}
function heading(k, t, sub) {
  return '<div class="page-heading"><div class="eyebrow">' + k + '</div><h1>' + t + '</h1><p>' + sub + '</p></div>';
}
function card(href, img, title, sub, ic) {
  return '<a class="guide-card" href="#' + href + '"><div class="card-image"><img src="/assets/' + img + '.webp" alt="" loading="lazy"><span class="card-symbol">' + icon(ic, 18) + '</span></div><div class="card-content"><div><h3>' + title + '</h3><p>' + sub + '</p></div><span class="card-arrow">' + icon('diagonal', 17) + '</span></div></a>';
}
function welcome(focus) {
  main.innerHTML = `<div class="wrap landing wedding-landing">${invitationHero()}
    <section class="journey-section"><div class="section-head"><div><div class="eyebrow">THE WEDDING DAY</div><h2>From Mass to the reception</h2></div><a class="inline-link" href="#programme">Programme ${icon('arrow',15)}</a></div>
      ${journeyMarkup()}</section>
    <section class="couple-album" aria-labelledby="portrait-title">
      <div class="section-head"><h2 id="portrait-title" tabindex="-1">Our Kwanjula portraits</h2></div>
      <div class="couple-portraits">
        <img src="/assets/martin-pearl-standing.webp" width="1024" height="1536" loading="lazy" alt="Martin and Pearl standing together in a beige blazer and a champagne gomesi.">
        <img src="/assets/martin-pearl-holding-hands.webp" width="1536" height="1024" loading="lazy" alt="Pearl and Martin holding hands and smiling for the camera.">
      </div>
    </section>
    <section class="guide"><div class="section-head"><div><div class="eyebrow">AT THE RECEPTION</div><h2>Inside the hall</h2></div></div><div class="cards">
    ${card('walk','arch','Enter the 3D hall','Walk through the entrance arch.','cube')}
    ${card('walk/preview-S03','serpentine','A seat at the table','Look across the dance floor from an S-table.','chair')}
    ${card('seating','round','Find your seat','Open your private table and chair assignment.','ticket')}</div></section>
    <details class="image-credits"><summary>Image and map credits</summary><p>Earth photograph by NASA’s Apollo 17 crew. Cathedral photograph by <a href="https://commons.wikimedia.org/wiki/File:LUBAGA_CATHEDRAL.jpg">Alvinategyeka</a>, resized and cropped under <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. Driving route by OSRM using <a href="https://www.openstreetmap.org/copyright">OpenStreetMap data</a>.</p></details></div>`;
  const endArrival = startArrival(main);
  const endMap = mountJourney(main);
  if (focus === 'portraits') {
    const title = document.getElementById('portrait-title');
    title.focus({ preventScroll: true });
    title.scrollIntoView({ block: 'start' });
  }
  cleanup = () => { endArrival(); endMap(); };
}
function seatPage() {
  const g = guest;
  const id = g?.table_id;
  main.innerHTML = '<div class="wrap subpage">' + heading('GUEST SEATING', 'Find your seat', 'Use your private invitation to see your assigned table and chair.') + '<div class="split"><section class="panel">' + (g ? '<div class="round-icon">' + icon('ticket', 24) + '</div><h2>' + esc(g.name) + '</h2><div class="assignment"><small>YOUR ASSIGNMENT</small><strong>' + (id ? 'Table ' + esc(id) + ' <i>·</i> Seat ' + g.seat : 'Awaiting a seat') + '</strong></div>' + (id ? '<a class="btn primary" href="#walk/seat">' + icon('pin') + ' Walk to my seat</a>' : '<p>Your seat will appear here when the organiser assigns it.</p>') + '<button class="text-btn" id="forget">Use another invitation</button>' : '<div class="round-icon">' + icon('ticket', 25) + '</div><h2>Your invitation</h2><form id="invitation-form"><label for="invite-code">Invitation code</label><input id="invite-code" autocomplete="off" placeholder="Enter the code from your invitation" required maxlength="64"><button class="btn primary" type="submit">Find my seat ' + icon('arrow', 16) + '</button><p class="form-error" role="alert"></p></form>') + '</section><section class="panel"><div class="panel-head"><h2>Table map</h2>' + icon('map') + '</div><div id="seat-map">' + hallMap(layout, id, false) + '</div><p class="muted">Facing the stage, Y tables are on the left and T tables on the right. S-tables flank the dance floor.</p><a class="inline-link" href="#walk">Explore the hall ' + icon('arrow', 15) + '</a></section></div></div>';
  if (g) {
    $('#forget').onclick = () => {
      sessionStorage.removeItem('mk-invitation');
      guest = null;
      updateInvite();
      seatPage();
    };
  } else $('#invitation-form').onsubmit = async e => {
    e.preventDefault();
    const code = $('#invite-code').value.trim().toUpperCase();
    const form = e.currentTarget;
    try {
      const answer = await api('invitation', {
        code
      });
      sessionStorage.setItem('mk-invitation', code);
      guest = answer;
      updateInvite();
      if (active === 'seating') seatPage();
    } catch (err) {
      $('.form-error', form).textContent = err.message;
    }
  };
}
async function programme(n, focus) {
  const lineUp = '<section class="reception-lineup" aria-label="Order of the day"><div id="lineup" class="panel" aria-live="polite">Loading programme…</div></section>';
  const map = journeyMarkup();
  main.innerHTML = '<div class="wrap subpage wedding-programme">' + heading('MARTIN AND PEARL', 'Wedding programme', 'All times are local to Uganda (East Africa Time).') + (focus ? map + lineUp : lineUp + map) + '</div>';
  const endMap = mountJourney(main, focus || 'church');
  let timer;
  cleanup = () => { endMap(); clearInterval(timer); };
  function visitLocation(place) {
    const name = place.trim().toLowerCase();
    if (name === 'kampala to seguku') return '#programme/route';
    if (/lubaga|rubaga|cathedral/.test(name)) return '#programme/church';
    if (/nican|resort|seguku/.test(name)) return '#programme/hotel';
    const table = layout.tables.find(t => name === t.id.toLowerCase() || name === 'table ' + t.id.toLowerCase());
    if (table) return '#walk/preview-' + table.id;
    const spots = [
      [/\be[123]\b/, name.includes('e1') ? 'e1' : name.includes('e2') ? 'e2' : 'entrance'],
      [/arch|\ba1\b/, 'arch'], [/tea|juice|\ba2\b/, 'tea'], [/cocktail|\ba3\b/, 'cocktail'],
      [/band|musician|\ba4\b/, 'band'], [/dance|\ba5\b/, 'floor'], [/stage|high table|\ba6\b/, 'stage'], [/buffet|serving/, 'buffet']
    ];
    const hit = spots.find(([pattern]) => pattern.test(name));
    return hit ? '#walk/stop-' + hit[1] : '';
  }
  function programmeEntry(item) {
    const target = visitLocation(item.place);
    const place = target ? '<a class="inline-link" href="' + target + '">' + esc(item.place) + ' ' + icon('arrow',13) + '</a>' : esc(item.place);
    return '<div class="timeline"><span>' + esc(formatTime(item.time)) + '</span><div><h3>' + esc(item.title) + '</h3>' + (place ? '<p>' + place + '</p>' : '') + '</div></div>';
  }
  const load = async () => {
    try {
      const s = await api('programme');
      if (n !== revision) return;
      $('#lineup').innerHTML = s.published ? s.items.map(programmeEntry).join('') : '<p>The organisers will share the programme here.</p>';
    } catch (e) {
      if (n === revision) $('#lineup').textContent = e.message;
    }
  };
  await load();
  if (n === revision) {
    timer = setInterval(load, 20000);
  }
}
async function route() {
  cleanup();
  cleanup = () => {};
  const n = ++revision;
  const [hash, focus] = location.hash.slice(1).split('/');
  const organiser = /^\/(admin|organiser)\/?$/.test(location.pathname);
  active = organiser ? 'organiser' : pages.some(p => p[0] === hash) ? hash : 'welcome';
  $('#nav').innerHTML = pages.map(([id, label]) => '<a href="/#' + id + '" ' + (active === id ? 'aria-current="page"' : '') + '>' + label + '</a>').join('');
  updateInvite();
  window.scrollTo(0, 0);
  try {
    if (active === 'welcome') welcome(focus);
    if (active === 'seating') seatPage();
    if (active === 'programme') await programme(n, focus);
    if (active === 'walk' || active === 'organiser') {
      main.innerHTML = '<div class="wrap subpage">Opening ' + (active === 'walk' ? 'the hall' : 'the organiser desk') + '…</div>';
      const module = await import(active === 'walk' ? './walk.js' : './desk.js');
      if (n !== revision) return;
      const stop = await module.mount({
        main,
        layout,
        guest,
        focus,
        isCurrent: () => n === revision
      });
      if (n === revision) cleanup = stop || (() => {});else stop?.();
    }
  } catch (e) {
    if (n === revision) {
      main.innerHTML = '<div class="wrap subpage"><h1>Unable to open this view</h1><p>' + esc(e.message) + '</p><a class="btn primary" href="/#welcome">Back to welcome</a></div>';
    }
  }
}
window.addEventListener('hashchange', route);
await refreshGuest();
route();
setInterval(() => {
  if (!document.hidden) refreshGuest();
}, 15000);
window.addEventListener('focus', refreshGuest);
