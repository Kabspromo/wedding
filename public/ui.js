const shapes = {
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  diagonal: '<path d="M6 18 18 6M7 6h11v11"/>',
  chair: '<path d="M6 12V7a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v5M5 12h14v5H5zM7 17v4m10-4v4"/>',
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  ticket: '<path d="M3 6h18v5a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM15 6v2m0 3v2m0 3v2"/>',
  map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
  play: '<path d="m7 4 12 8-12 8z"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m1 3c3 0 4 2 4 5"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',
  home: '<path d="m3 11 9-8 9 8m-3-2v12H6V9"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  plus: '<path d="M12 4v16m-8-8h16"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>'
};
export function icon(name, size = 19) {
  return '<svg aria-hidden="true" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + (shapes[name] || '') + '</svg>';
}
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[c]);
}
export async function api(path, data) {
  const res = await fetch('/api/' + path, data === undefined ? {
    cache: 'no-store'
  } : {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-MK-Request': '1'
    },
    body: JSON.stringify(data)
  });
  const result = await res.json();
  if (!res.ok) {
    const e = new Error(result.error || 'The request failed.');
    e.status = res.status;
    throw e;
  }
  return result;
}
export const $ = (s, root = document) => root.querySelector(s);
let timer;
export function notify(message) {
  const t = $('#toast');
  t.textContent = message;
  t.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => t.classList.remove('show'), 3500);
}
export function positions(t) {
  return Array.from({
    length: t.capacity
  }, (_, i) => {
    if (t.kind === 'round') {
      const a = i * Math.PI * 2 / t.capacity;
      return {
        n: i + 1,
        x: t.x + Math.sin(a) * 1.07,
        d: t.d - Math.cos(a) * 1.07,
        a
      };
    }
    const u = (.12 + i * 1.76 / (t.capacity - 1)) / 2;
    return {
      n: i + 1,
      x: t.x - .18 * Math.sin(2 * Math.PI * u) + .55 * t.side,
      d: t.d - 1 + 2 * u,
      a: t.side * Math.PI / 2
    };
  });
}
export function hallMap(layout, selected, clickable = true) {
  const Y = d => 12.8 - d;
  const rect = (x, d, w, h, cl) => '<rect class="' + cl + '" x="' + x + '" y="' + Y(d + h) + '" width="' + w + '" height="' + h + '"/>';
  const seatGroup = t => {
    const selectedTable = t.id === selected;
    const shape = t.kind === 'round' ? '<circle r=".86"/>' : '<path d="M-.05 -1 C.57 -.43 -.58 .35 .05 1" fill="none" stroke="currentColor" stroke-width=".62"/>';
    return '<g class="map-table ' + (selectedTable ? 'sel' : '') + '" transform="translate(' + t.x + ' ' + Y(t.d) + ')" ' + (clickable ? 'role="button" tabindex="0" data-table="' + t.id + '" aria-label="Table ' + t.id + '"' : '') + '><title>Table ' + t.id + '</title>' + shape + '<text y=".15">' + t.id + '</text></g>';
  };
  let segments = '',
    start = 0;
  for (const door of layout.doors) {
    segments += rect(start, -.075, door.x - door.width / 2 - start, .15, 'map-wall');
    start = door.x + door.width / 2;
  }
  segments += rect(start, -.075, 26.4 - start, .15, 'map-wall');
  const label = (x,d,s) => `<text x="${x}" y="${Y(d)}" class="map-label">${s}</text>`;
  const line = (ax,ad,bx,bd) => `<path d="M${ax},${Y(ad)} L${bx},${Y(bd)}" fill="none" stroke="#806754" stroke-width=".11"/>`;
  return [
    '<svg class="hall-map" viewBox="-1 -.7 28.4 17.8" aria-label="Hall plan with 29 numbered tables" role="group"><rect x="0" y=".2" width="26.4" height="12.6" class="map-room"/>',
    rect(0,-3,26.4,3,'map-buffet'), rect(7.2,9.6,12,3,'map-stage'), label(13.2,11,'A6 · BRIDAL STAGE'),
    rect(9.2,2.4,8,6,'map-dance'),label(13.2,5.2,'M &amp; K · A5'),
    '<polygon class="map-dance" points="'+layout.walkway.map(([x,d]) => x+','+Y(d)).join(' ')+'"/>',label(12.3,1.1,'A7'),
    line(12.2,2.2,14.2,2.2),label(13.2,2.65,'A1'),
    [8.4,8.7,9,9.3,9.6].map(d => line(12.2,d,14.2,d)).join(''),
    rect(.2,4,.6,4,'map-stage'),label(1.5,5.9,'A2'),rect(.2,.4,2,.6,'map-stage'),label(1.2,1.2,'A3'),
    rect(14.9,.4,2.2,1.8,'map-stage'),label(16,1.2,'A4'),
    layout.screens.map(([[ax,ad],[bx,bd]]) => line(ax,ad,bx,bd)).join(''),
    layout.tables.map(seatGroup).join(''),layout.columns.map(([x,d]) => rect(x-.3,d-.3,.6,.6,'map-pillar')).join(''),segments,
    layout.doors.map(e => label(e.x,-.55,e.id)).join(''),layout.buffetCounters.map(x => rect(x-1,-3,2,.6,'map-stage')).join(''),
    label(13.2,-1.6,'BUFFET &amp; SERVING AREA'),label(1.5,-2.6,'GENTS'),label(24.8,-2.6,'LADIES'),'</svg>'
  ].join('');
}
export function bindMap(root, fn) {
  root.querySelectorAll('[data-table]').forEach(el => {
    el.onclick = () => fn(el.dataset.table);
    el.onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        el.click();
      }
    };
  });
}
export function formatTime(s) {
  if (!s) return '';
  const [h, m] = s.split(':').map(Number);
  return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + ' ' + (h >= 12 ? 'pm' : 'am');
}
