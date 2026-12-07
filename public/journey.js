import { icon } from './ui.js';

const places = {
  church: { title: 'Lubaga Cathedral', location: 'Lubaga Hill, Kampala', eyebrow: '10:00 a.m. · East Africa Time', description: 'Join Martin and Pearl for their wedding Mass, celebrated by the Archbishop.', image: 'lubaga', alt: 'The twin towers at the entrance to Lubaga Cathedral' },
  route: { title: 'From church to reception', location: 'Kampala to Seguku', eyebrow: 'After Mass', description: 'Follow the route via Wankulukuku Road and Seguku Bunamwaya Road. Open directions for current traffic and turn-by-turn guidance.', image: null },
  hotel: { title: 'Nican Resort Hotel', location: 'Katale Seguku', eyebrow: 'The reception', description: 'Come through the entrance arch, follow the gold walkway and find your table in the reception hall.', image: 'arch', alt: 'Reception design looking through the arch toward the bridal stage' }
};
const origin = '0.3025,32.55208', destination = '0.229237,32.543984';
const directions = 'https://www.google.com/maps/dir/?api=1&origin=' + origin + '&destination=' + destination + '&travelmode=driving';
const churchLink = 'https://www.google.com/maps/search/?api=1&query=' + origin;
const mapCredit = '<a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function invitationHero() {
  return `<section class="wedding-cover" aria-label="Martin and Pearl’s wedding invitation">
    <div class="cover-type"><p class="cover-kicker">KAMPALA &amp; SEGUKU &nbsp; / &nbsp; UGANDA</p>
      <h1><span>The wedding of</span>Martin <i>&amp;</i> Pearl</h1>
      <p class="cover-note">Join us for Mass on Lubaga Hill and a celebration in Seguku.</p>
      <div class="cover-actions"><a class="cover-button" href="#programme/church">Explore our day ${icon('arrow',17)}</a>
        <a class="cover-portraits" href="#welcome/portraits">Our portraits</a></div>
    </div>
    <div class="cover-film" data-frame="arrived">
      <img class="arrival-photo" src="/assets/lubaga.webp" alt="Lubaga Cathedral on Lubaga Hill, Kampala" fetchpriority="high">
      <div class="fly-map" aria-hidden="true"></div>
      <div class="space-view" aria-hidden="true"><img src="/assets/earth.webp" alt=""><span>UGANDA</span></div>
      <div class="film-caption"><div><span>WEDDING MASS · 10:00 A.M. EAT</span><strong>Lubaga Cathedral</strong></div><button type="button" class="film-control">Replay arrival</button></div>
    </div></section>`;
}

export function startArrival(root) {
  const film = root.querySelector('.cover-film');
  const button = film.querySelector('button');
  let timers = [];
  function finish() {
    timers.forEach(clearTimeout);
    timers = [];
    film.dataset.frame = 'arrived';
    button.textContent = 'Replay arrival';
  }
  function play() {
    finish();
    if (reduced()) return;
    film.dataset.frame = 'earth';
    button.textContent = 'Skip arrival';
    timers.push(setTimeout(() => film.dataset.frame = 'uganda', 1450));
    timers.push(setTimeout(() => film.dataset.frame = 'hill', 2750));
    timers.push(setTimeout(finish, 4050));
  }
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const preference = () => { if (motion.matches) finish(); button.hidden = motion.matches; };
  preference();
  motion.addEventListener('change', preference);
  button.onclick = () => timers.length ? finish() : play();
  if (!sessionStorage.getItem('mp-arrival-seen') && !reduced()) {
    sessionStorage.setItem('mp-arrival-seen', '1');
    play();
  }
  return () => { finish(); motion.removeEventListener('change', preference); };
}

export function journeyMarkup() {
  return `<section class="day-map" aria-label="Interactive wedding itinerary">
    <div class="day-stops" aria-label="Journey stops">
      <button data-view="church">${icon('pin',16)} Wedding Mass</button>
      <button data-view="route">${icon('map',16)} The drive</button>
      <button data-view="hotel">${icon('home',16)} Reception</button>
    </div>
    <div class="journey-spread">
      <div class="atlas"><div class="atlas-drawing"></div>
        <div class="atlas-north" aria-hidden="true">N<span>↑</span></div>
        <button class="atlas-fit" aria-label="Show the full route">${icon('map',15)} Full route</button>
        <div class="map-source">${mapCredit}</div></div>
      <div class="place-story" aria-live="polite"></div>
    </div></section>`;
}

export function mountJourney(root, initial = 'route') {
  const container = root.querySelector('.day-map');
  const picture = container.querySelector('.atlas-drawing');
  const story = container.querySelector('.place-story');
  const buttons = [...container.querySelectorAll('[data-view]')];
  let active = Object.hasOwn(places, initial) ? initial : 'route';
  let drawing, svg, frame = 0, disposed = false;
  let view = [0,0,720,390];
  function writeView(values) {
    view = values;
    svg.setAttribute('viewBox', values.join(' '));
  }
  function zoom() {
    if (!svg) return;
    cancelAnimationFrame(frame);
    const p = drawing[active];
    const end = active === 'route' ? [0,0,720,390] : [p[0]-210, p[1]-115,420,230];
    // Keep the viewport inside the bounds of the offline cartography.
    end[0] = Math.max(0,Math.min(720-end[2],end[0]));
    end[1] = Math.max(0,Math.min(390-end[3],end[1]));
    const start = [...view], t0 = performance.now();
    const step = now => {
      const t = reduced() ? 1 : Math.min(1,(now-t0)/650);
      const ease = t*t*(3-2*t);
      writeView(start.map((v,i) => v + (end[i]-v)*ease));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    step(t0);
  }
  function show(id) {
    active = id;
    const p = places[id];
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === id)));
    const photo = p.image ? `<img class="place-photo" src="/assets/${p.image}.webp" alt="${p.alt}">` : '';
    const action = id === 'hotel' ? '<a class="story-action" href="#walk">Enter the 3D hall '+icon('arrow',15)+'</a>'
      : `<a class="story-action" target="_blank" rel="noopener" href="${id === 'church' ? churchLink : directions}">${id === 'church' ? 'Open cathedral in Maps' : 'Get driving directions'} ${icon('diagonal',15)}</a>`;
    story.innerHTML = photo + `<div class="place-copy"><small>${p.eyebrow}</small><h3>${p.title}</h3><p class="place-loc">${icon('pin',13)} ${p.location}</p><p>${p.description}</p>${action}
      ${id === 'route' && drawing ? '<span class="route-distance">'+drawing.km+' km mapped route</span>' : ''}
      ${id === 'hotel' ? '<a class="second-action" href="'+directions+'" target="_blank" rel="noopener">Driving directions ↗</a>' : ''}</div>`;
    container.dataset.view = id;
    zoom();
  }
  buttons.forEach(b => b.onclick = () => show(b.dataset.view));
  container.querySelector('.atlas-fit').onclick = () => show('route');
  show(active);
  fetch('/assets/journey-route.json').then(r => {if (!r.ok) throw Error(); return r.json();}).then(data => {
    if (disposed) return;
    drawing = data;
    const pin = (id,label) => {
      const [x,y] = data[id];
      return `<g transform="translate(${x} ${y})" class="venue-pin" data-place="${id}" tabindex="0" role="button" aria-label="Zoom to ${label}">
        <circle r="15" class="pin-hit"/><circle r="6" class="pin-dot"/><circle r="2" fill="white"/>
        <text x="14" y="5">${label}</text></g>`;
    };
    picture.innerHTML = `<svg viewBox="0 0 720 390" preserveAspectRatio="xMidYMid meet" role="group" aria-label="Driving route from Lubaga Cathedral to Nican Resort Hotel">
      <image href="/assets/kampala-map.svg" width="720" height="390"/>
      <g class="atlas-names" aria-hidden="true">${Object.entries(data.labels).map(([name,[x,y]]) => `<text x="${x}" y="${y}">${name}</text>`).join('')}</g>
      <path d="${data.path}" class="route-casing"/><path d="${data.path}" class="route-line"/>${pin('church','Lubaga Cathedral')}${pin('hotel','Nican Resort Hotel')}</svg>`;
    svg = picture.querySelector('svg');
    picture.querySelectorAll('[data-place]').forEach(pin => {
      pin.onclick = () => show(pin.dataset.place);
      pin.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(pin.dataset.place); } };
    });
    show(active);
  }).catch(() => { if (!disposed) picture.innerHTML = '<a class="map-unavailable" href="'+directions+'" target="_blank" rel="noopener">Open the route in Google Maps ↗</a>'; });
  return () => { disposed = true; cancelAnimationFrame(frame); };
}
