import * as T from '/vendor/three.module.min.js';
import { Reflector } from './reflector.js';
import { positions } from './ui.js';

// Plan coordinates use x from the left wall and d from the buffet wall towards the stage.
// Three's vertical axis is y; increasing plan depth points towards negative z.
export function buildHall(canvas, layout) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'low-power'
  });
  const gl = renderer.getContext(),
    debug = gl.getExtension('WEBGL_debug_renderer_info');
  const device = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : '';
  const software = /swiftshader|llvmpipe|software|basic render/i.test(device);
  renderer.setPixelRatio(Math.min(devicePixelRatio, software ? 1 : 1.5));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new T.Scene();
  scene.background = new T.Color(0xf6e9d8);
  const camera = new T.PerspectiveCamera(65, 1, .045, 90);
  scene.add(new T.HemisphereLight(0xfff4df, 0xb39c8e, 2));
  const sun = new T.DirectionalLight(0xffeedb, 2.15);
  sun.position.set(5, 11, 4);
  scene.add(sun);
  const fill = new T.DirectionalLight(0xffe3bc, .9);
  fill.position.set(22, 6, -9);
  scene.add(fill);
  const geo = {
    box: new T.BoxGeometry(),
    round: new T.CylinderGeometry(1, 1, 1, 24),
    ball: new T.SphereGeometry(1, 10, 8),
    ring: new T.TorusGeometry(1, .10, 7, 26),
    crystal: new T.OctahedronGeometry(1),
    cone: new T.ConeGeometry(1, 1, 16)
  };
  const mats = {},
    batches = new Map(),
    disposables = [];
  const mat = (key, c, metal = 0, rough = .7, emissive = 0) => {
    mats[key] = new T.MeshStandardMaterial({
      color: c,
      metalness: metal,
      roughness: rough,
      emissive,
      side: T.DoubleSide
    });
  };
  mat('white', 0xf6f3ee, .12, .27);
  mat('ivory', 0xf2dfc2);
  mat('linen', 0xc5a98d);
  mat('blush', 0xd9b8a3);
  mat('plum', 0x553342);
  mat('gold', 0xc09244, .64, .25);
  mat('mirror', 0xe1aa3e, .86, .105);
  mat('wood', 0x76563b);
  mat('wall', 0xddc9b2);
  mat('crease', 0xc3ac92);
  mat('black', 0x282528, .22, .4);
  mat('lamp', 0xffdfa0, 0, .3, 0xffb657);
  mat('glass', 0xd8eee8, .32, .18);
  mats.glass.transparent = true;
  mats.glass.opacity = .46;
  mats.glass.depthWrite = false;
  mat('floral', 0xffead3);
  mat('rose', 0xe8bda2);
  mat('leaf', 0x657056);
  mat('red', 0x8e3d38);
  mat('green', 0x668249);
  mat('orange', 0xea9232);
  mat('crystal', 0xffeed7, .55, .15, 0x5c492e);
  mat('shadow', 0xc9bca9);
  const helper = new T.Object3D();
  function unit(shape, m, x, d, y, w, h, depth, rx = 0, ry = 0, rz = 0) {
    const k = shape + '|' + m;
    if (!batches.has(k)) batches.set(k, []);
    helper.position.set(x, y, -d);
    helper.scale.set(w, h, depth);
    helper.rotation.set(rx, ry, rz);
    helper.updateMatrix();
    batches.get(k).push(helper.matrix.clone());
  }
  const box = (m, x, d, y, w, dep, h, ry = 0) => unit('box', m, x, d, y, w, h, dep, 0, ry);
  const cyl = (m, x, d, y, r, h) => unit('round', m, x, d, y, r, h, r);
  const ball = (m, x, d, y, r) => unit('ball', m, x, d, y, r, r, r);
  const glow = (x, d, y, r = .032) => ball('lamp', x, d, y, r);
  function mesh(geometry, material, x = 0, d = 0, y = 0) {
    const obj = new T.Mesh(geometry, material);
    obj.position.set(x, y, -d);
    scene.add(obj);
    disposables.push(geometry);
    return obj;
  }
  function texture(fn, w, h) {
    const elt = document.createElement('canvas');
    elt.width = w;
    elt.height = h;
    fn(elt.getContext('2d'), w, h);
    const tx = new T.CanvasTexture(elt);
    tx.colorSpace = T.SRGBColorSpace;
    disposables.push(tx);
    return tx;
  }
  const env = texture((c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#fff8ed');
    g.addColorStop(.42, '#d9b586');
    g.addColorStop(.49, '#fff5df');
    g.addColorStop(.55, '#8e7153');
    g.addColorStop(.86, '#e2c397');
    g.addColorStop(1, '#faf0d9');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let j = 0; j < 24; j++) {
      c.fillStyle = j % 3 ? '#ffe8bb' : '#8e6b44';
      c.fillRect(j * w / 24, 28, 4, 23);
    }
  }, 256, 128);
  env.mapping = T.EquirectangularReflectionMapping;
  scene.environment = env;
  scene.environmentIntensity = .76;
  function signage(text, x, d, y, width, height, bg = '#4b3038', fg = '#fff2d5', angle = 0) {
    const tx = texture((c, w, h) => {
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      c.fillStyle = fg;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = 'bold ' + Math.floor(Math.min(h * .65, w / Math.max(1, text.length) * 1.5)) + 'px Georgia';
      c.fillText(text, w / 2, h / 2, w * .93);
    }, 256, 64);
    const m = new T.MeshBasicMaterial({
      map: tx,
      side: T.DoubleSide
    });
    disposables.push(m);
    const plane = mesh(new T.PlaneGeometry(width, height), m, x, d, y);
    plane.rotation.y = angle;
    return plane;
  }
  function flower(x, d, y) {
    for (let j = 0; j < 7; j++) {
      const a = j * 2.4;
      ball(j % 4 ? 'floral' : 'rose', x + .09 * Math.cos(a), d + .075 * Math.sin(a), y + .038 * (j % 3), .063);
    }
    for (let j = 0; j < 3; j++) {
      const a = j * 2.1;
      ball('leaf', x + .12 * Math.cos(a), d + .11 * Math.sin(a), y - .035, .045);
    }
  }
  function arch(x, d, base, rx, rz, stem, band, depth) {
    const shape = new T.Shape();
    shape.moveTo(-rx, 0);
    shape.lineTo(-rx, stem);
    for (let j = 0; j <= 48; j++) {
      const a = Math.PI - j * Math.PI / 48;
      shape.lineTo(rx * Math.cos(a), stem + rz * Math.sin(a));
    }
    shape.lineTo(rx, 0);
    shape.lineTo(rx - band, 0);
    shape.lineTo(rx - band, stem);
    for (let j = 0; j <= 48; j++) {
      const a = j * Math.PI / 48;
      shape.lineTo((rx - band) * Math.cos(a), stem + (rz - band) * Math.sin(a));
    }
    shape.lineTo(-rx + band, 0);
    shape.closePath();
    mesh(new T.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: false
    }), mats.ivory, x, d, base);
  }
  box('white', 13.2, 4.8, -.07, 26.4, 15.6, .14);
  // Interior curtain pleats are confined to the hall. The serving strip has plain walls.
  box('wall', 13.2, 12.65, 3, 26.4, .12, 6);
  for (const x of [0, 26.4]) {
    box('wall', x, 6.3, 3, .1, 12.6, 6);
    box('ivory', x, -1.5, 3, .1, 3, 6);
  }
  for (let i = 0; i < 94; i++) {
    const x = .13 + i * .28;
    unit('round', 'ivory', x, 12.55, 3, .14, 6, .075);
    if (i % 3 === 0) for (let j = 0; j < 10; j++) glow(x, 12.45, .35 + j * .55);
  }
  for (const x of [.09, 26.31]) for (let i = 0; i < 44; i++) {
    const d = .14 + i * .28;
    unit('round', 'ivory', x, d, 3, .06, 6, .14);
    if (i % 4 === 0) for (let j = 0; j < 9; j++) glow(x + (x < 1 ? .08 : -.08), d, .4 + j * .6);
  }
  box('ivory', 13.2, 4.8, 6.06, 26.4, 15.6, .10);
  let start = 0;
  for (const e of layout.doors) {
    const edge = e.x - e.width / 2;
    box('ivory', (edge + start) / 2, 0, 3, edge - start, .14, 6);
    box('ivory', e.x, 0, 4.175, e.width, .14, 3.65);
    signage(e.id, e.x, -.08, 2.62, .6, .25);
    start = e.x + e.width / 2;
  }
  box('ivory', (26.4 + start) / 2, 0, 3, 26.4 - start, .14, 6);
  box('mirror', 13.2, 5.4, .075, 8, 6, .15);
  box('mirror', 12.7, 1.4, .075, 3, 2, .15);
  const deckOutline = new T.Shape();
  const deckCorners = [[11.2, .4], [14.2, .4], [14.2, 2.4], [17.2, 2.4], [17.2, 8.4], [9.2, 8.4], [9.2, 2.4], [11.2, 2.4]];
  deckCorners.forEach(([x, d], i) => i ? deckOutline.lineTo(x, d) : deckOutline.moveTo(x, d));
  deckOutline.closePath();
  // Use image-based reflections on constrained devices to keep navigation responsive.
  if (!software && canvas.clientWidth >= 640 && gl.getExtension('EXT_color_buffer_float')) {
    const deckGeometry = new T.ShapeGeometry(deckOutline);
    const deckMirror = new Reflector(deckGeometry, {
      color: 0xe6b669,
      textureWidth: 512,
      textureHeight: 256,
      clipBias: .003,
      multisample: 0
    });
    deckMirror.rotation.x = -Math.PI / 2;
    deckMirror.position.y = .151;
    scene.add(deckMirror);
    disposables.push(deckGeometry, deckMirror);
  }
  for (const x of [9.52, 16.88]) for (const d of [2.72, 8.08]) {
    for (let j = 0; j < 5; j++) {
      const a = j * 2 * Math.PI / 5;
      unit('ball', 'ivory', x + .075 * Math.cos(a), d + .075 * Math.sin(a), .153, .064, .004, .044, 0, a);
    }
  }
  const monogram = texture((c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.font = '140px Georgia';
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    c.fillStyle = '#56361d';
    c.fillText('M & K', w / 2, h / 2);
  }, 512, 170);
  const floorInk = new T.MeshBasicMaterial({
    map: monogram,
    transparent: true,
    depthWrite: false
  });
  disposables.push(floorInk);
  const txt = mesh(new T.PlaneGeometry(2.5, .86), floorInk, 13.2, 5.4, .153);
  txt.rotation.x = -Math.PI / 2;
  // The near cross-arm and the short forward arm share a level with A5.
  box('mirror', 13.2, 2.41, .072, 2, .04, .144);
  arch(13.2, 2.18, .15, 1.18, 1.12, 1.50, .22, .24);
  for (let j = 0; j < 9; j++) {
    const a = 2.1 + j * .12;
    flower(13.2 + 1.07 * Math.cos(a), 1.94, 1.65 + 1.04 * Math.sin(a));
  }
  for (const x of [12.13, 14.27]) flower(x, 1.98, .25);
  for (const [x, d] of layout.columns) {
    box('ivory', x, d, 3, .60, .60, 6);
    box('linen', x, d, .10, .7, .7, .2);
    box('linen', x, d, 5.82, .72, .72, .15);
  }
  box('ivory', 13.2, 11.1, .25, 12, 3, .50);
  for (let j = 0; j < 3; j++) {
    const h = .15 + (j + 1) * .0875;
    box('white', 13.2, 8.6 + j * .4, h / 2, 2, .40, h);
  }
  const pixels = texture((c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#47222a');
    g.addColorStop(.55, '#975d32');
    g.addColorStop(1, '#47232b');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let j = 0; j < 1500; j++) {
      c.fillStyle = j % 3 ? '#c28d58' : '#ffe1a0';
      c.fillRect(j * 463 % w, (j * j * 71 + j * 11) % h, j % 3 + 1, 1);
    }
    c.fillStyle = '#ffe3a8';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '130px Georgia';
    c.fillText('M & K', w / 2, h * .42);
  }, 1024, 256);
  const led = new T.MeshBasicMaterial({
    map: pixels
  });
  disposables.push(led);
  mesh(new T.PlaneGeometry(12, 3), led, 13.2, 12.41, 2);
  arch(13.2, 11.9, .5, 3.8, 2.76, 0, .25, .20);
  for (const x of [9.85, 16.55]) arch(x, 11.64, .5, 2.35, 1.88, 0, .24, .19);
  for (const x of [10.5, 11.5, 14.9, 15.9]) flower(x, 11.40, x === 11.5 || x === 14.9 ? 2.84 : 2.19);
  for (const x of [8.4, 10.2, 16.2, 18]) for (let j = 0; j < 5; j++) flower(x + (j - 2) * .16, 11.4, .63);
  for (const x of [12.45, 13.95]) {
    unit('ball', 'ivory', x, 10.82, .96, .38, .13, .37);
    unit('ball', 'ivory', x, 11.08, 1.23, .39, .35, .15);
    box('blush', x, 10.98, 1.17, .40, .10, .28);
    for (const sign of [-1, 1]) {
      unit('ball', 'ivory', x + sign * .34, 10.80, 1.10, .085, .17, .32);
      for (const d of [10.55, 11.05]) cyl('gold', x + sign * .27, d, .68, .023, .36);
    }
  }
  cyl('gold', 13.2, 10.8, .84, .23, .68);
  flower(13.2, 10.8, 1.25);
  for (const [[ax,ad],[bx,bd]] of layout.screens) {
    const x = (ax+bx)/2, d = (ad+bd)/2;
    const angle = Math.atan((bd-ad)/(bx-ax));
    for (const fraction of [.24,.76]) box('linen', ax+(bx-ax)*fraction, ad+(bd-ad)*fraction, .75, .24,.24,1.5);
    const m = new T.MeshBasicMaterial({
      map: pixels,
      side: T.DoubleSide
    });
    disposables.push(m);
    mesh(new T.PlaneGeometry(4, 3), m, x, d, 3).rotation.y = angle;
  }
  function fixture(x, d, y, i) {
    if (i % 2 === 0) {
      box('black', x, d, y - .11, .23, .2, .20);
      ball('black', x, d, y - .23, .105);
    } else {
      cyl('black', x, d, y - .115, .115, .15);
      for (let n = 0; n < 6; n++) {
        const a = n * Math.PI / 3;
        glow(x + .062 * Math.cos(a), d + .062 * Math.sin(a), y - .192, .02);
      }
    }
    glow(x, d, y - (i % 2 === 0 ? .31 : .20), i % 2 === 0 ? .069 : .025);
  }
  for (const d of [2.4, 5.4, 8.4]) box('linen', 13.2, d, 3.25, 8.2, .19, .2);
  for (const x of [9.2, 17.2]) box('linen', x, 5.4, 3.25, .19, 6.18, .2);
  for (const d of [2.4, 8.4]) for (let j = 0; j < 9; j++) fixture(9.55 + j * .91, d, 3.15, j);
  for (const x of [9.2, 17.2]) for (let j = 0; j < 5; j++) fixture(x, 3.0 + j * 1.15, 3.15, j);
  for (const x of [9.2, 17.2]) for (const d of [2.4, 8.4]) cyl('black', x, d, 4.65, .009, 2.8);
  for (const [i, x] of [11.05, 13.2, 15.35].entries()) {
    const y = [2.79, 2.60, 2.71][i],
      r = i === 1 ? .30 : .24;
    cyl('gold', x, 5.4, (3.15 + y) / 2, .012, 3.15 - y);
    for (const [rr, drop] of [[r, 0], [r * .67, .10], [r * .32, .19]]) {
      unit('ring', 'gold', x, 5.4, y - drop, rr, rr, .045, Math.PI / 2);
      for (let j = 0; j < 18; j++) {
        const a = j * Math.PI / 9;
        unit('crystal', 'crystal', x + rr * Math.cos(a), 5.4 + rr * Math.sin(a), y - drop - .05, .025, .068, .025);
      }
    }
    for (let j = 0; j < 8; j++) {
      const a = j * Math.PI / 4;
      for (let k = 1; k < 7; k++) {
        const u = k / 7;
        ball('gold', x + r * u * Math.cos(a), 5.4 + r * u * Math.sin(a), y + .16 * (1 - u) ** 2, .014);
      }
      glow(x + r * .72 * Math.cos(a), 5.4 + r * .72 * Math.sin(a), y + .03, .028);
    }
    unit('crystal', 'lamp', x, 5.4, y - .27, .036, .072, .036);
  }
  for (const x of [.40, 26.0]) {
    box('linen', x, 6.3, 4.35, .22, 11.9, .22);
    for (let j = 0; j < 12; j++) fixture(x, .9 + j * .97, 4.24, j);
  }
  function chair(x, d, a, narrow) {
    const w = narrow ? .21 : .37;
    box('ivory', x, d, .48, w, .32, .10, a);
    const dx = Math.sin(a),
      dd = -Math.cos(a);
    unit('ring', 'gold', x + dx * .15, d + dd * .15, .76, w * .47, .22, .13, 0, a);
    for (const sign of [-1, 1]) box('gold', x + sign * w * .32 * Math.cos(a), d + sign * w * .32 * Math.sin(a), .23, .03, .19, .45, a);
  }
  for (const t of layout.tables) {
    if (t.kind === 'round') {
      cyl('shadow', t.x, t.d, .003, .94, .005);
      cyl('linen', t.x, t.d, .38, .9, .76);
      cyl('ivory', t.x, t.d, .765, .91, .025);
    } else {
      const path = new T.Shape();
      const edges = [];
      for (let j = 0; j <= 30; j++) {
        const u = j / 30;
        edges.push([t.x - .18 * Math.sin(u * 2 * Math.PI), t.d - 1 + 2 * u]);
      }
      path.moveTo(edges[0][0] - .28, edges[0][1]);
      for (const [x, d] of edges) path.lineTo(x - .28, d);
      for (const [x, d] of edges.reverse()) path.lineTo(x + .28, d);
      path.closePath();
      const surface = mesh(new T.ExtrudeGeometry(path, {
        depth: .71,
        bevelEnabled: false
      }), mats.linen, 0, 0, .05);
      surface.rotation.x = -Math.PI / 2;
    }
    for (const p of positions(t)) {
      chair(p.x, p.d, p.a, t.kind !== 'round');
      const x = p.x - .30 * Math.sin(p.a),
        d = p.d + .30 * Math.cos(p.a);
      cyl('gold', x, d, .785, t.kind === 'round' ? .118 : .083, .012);
      cyl('white', x, d, .796, t.kind === 'round' ? .10 : .065, .015);
      const wide = t.kind === 'round';
      const lateral = wide ? .137 : .096;
      const dx = Math.sin(p.a), dd = -Math.cos(p.a);
      for (const sign of [-1,1]) {
        box('gold', x+sign*lateral*Math.cos(p.a), d+sign*lateral*dx, .802, .012,.15,.009,p.a);
      }
      box('blush',x,d,.809,wide ? .076:.053,.12,.011,p.a);
      // Three distinct profiles at each setting: stemmed wine, soda tumbler, tall beer glass.
      const gx=x-.15*dx, gd=d-.15*dd;
      for (const [j,h] of [.13,.095,.15].entries()) {
        const shift=(j-1)*(wide ? .075:.055);
        const xx=gx+shift*Math.cos(p.a), zz=gd+shift*dx;
        if (j===0) {
          cyl('glass',xx,zz,.79,.029,.007);
          cyl('glass',xx,zz,.815,.007,.05);
          unit('ball','glass',xx,zz,.867,.032,.042,.032);
        } else cyl('glass',xx,zz,.781+h/2,j===1 ? .026:.032,h);
      }
    }
    cyl('gold', t.x, t.d, .88, .075, .22);
    flower(t.x, t.d, 1.04);
    for (const off of [-.22, .24]) {
      cyl('glass', t.x + off, t.d, .95, .046, .32);
      ball('lamp', t.x + off, t.d, 1.10, .035);
    }
    for (const [j,m] of ['wood','orange','green','wood','wood','red','green'].entries()) {
      const bx=t.x+(j%4-1.5)*.083, bd=t.d+.25+Math.floor(j/4)*.095;
      const wine=j>=5, h=wine ? .23:.15;
      cyl(m,bx,bd,.78+h/2,wine ? .037:.031,h);
      cyl(m,bx,bd,.81+h,.017,.06);
      cyl('gold',bx,bd,.845+h,.018,.009);
    }
    for (const off of [-.105,.105]) {
      const px=t.x+off,pd=t.d-.29;
      box('glass',px,pd,.807,.16,.14,.05);
      for (let n=0;n<9;n++) ball('red',px+(n%3-1)*.043,pd+(Math.floor(n/3)-1)*.038,.82,.024);
      box('glass',px,pd,.846,.16,.14,.006);
    }
    signage(t.id, t.x, t.d - .12, 1.22, .33, .14);
  }
  // Instruments sit to the right of the walkway, viewed from the entrance.
  box('ivory', 16.0, 1.35, .12, 2.2, 1.8, .24);
  for (const [x, d, r] of [[15.8, 1.4, .28], [15.55, 1.61, .17], [16.10, 1.6, .17]]) {
    cyl('wood', x, d, .63, r, .4);
    cyl('white', x, d, .84, r, .025);
  }
  for (const x of [15.38, 16.35]) {
    cyl('black', x, 1.45, .67, .02, .86);
    cyl('gold', x, 1.45, 1.1, .20, .026);
  }
  box('black', 16.55, 1, .77, .72, .28, .11);
  for (let k = 0; k < 9; k++) box('white', 16.24 + k * .073, .95, .834, .057, .14, .013);
  unit('cone', 'gold', 16.58, 1.8, .84, .1, .37, .1, .2);
  cyl('gold', 16.52, 1.82, .67, .032, .55);
  for (const [x, d, w, l, name] of [[.50, 6, .6, 4, 'Tea & juice'], [1.2, .7, 2, .6, 'Cocktails']]) {
    box('linen', x, d, .5, w, l, 1);
    signage(name, x, d - l / 2 - .02, .71, Math.min(1.45, w), .23);
    for (let j = 0; j < 5; j++) cyl(j % 2 ? 'glass' : 'green', x + (w > .8 ? (j - 2) * .26 : 0), d + (l > 1 ? (j - 2) * .57 : 0), 1.18, .065, .34);
  }
  for (const [i, x] of layout.buffetCounters.entries()) {
    box('linen', x, -2.7, .50, 2, .6, 1);
    if (i < 4) {
      for (const off of [-.48, .22]) {
        box('glass', x + off, -2.70, 1.09, .43, .40, .15);
        box(i % 2 ? 'orange' : 'wood', x + off, -2.70, 1.17, .33, .31, .03);
      }
      cyl('white', x + .7, -2.70, 1.09, .13, .17);
    } else for (let j = 0; j < 8; j++) {
      const px = x - .78 + .20 * j;
      if (i === 4) ball(j % 2 ? 'orange' : 'green', px, -2.70, 1.1, .09);else cyl(j % 2 ? 'glass' : 'green', px, -2.70, 1.18, .064, .36);
    }
  }
  signage('Gents', 1, -2.8, 1.7, 1.25, .38, undefined, undefined, Math.PI);
  signage('Ladies', 25.3, -2.8, 1.7, 1.25, .38, undefined, undefined, Math.PI);
  for (const [k, matrices] of batches) {
    const [shape, m] = k.split('|');
    const group = new T.InstancedMesh(geo[shape], mats[m], matrices.length);
    matrices.forEach((mx, i) => group.setMatrixAt(i, mx));
    group.computeBoundingSphere();
    scene.add(group);
  }
  const marker = new T.Group();
  const halo = new T.Mesh(new T.TorusGeometry(.25, .028, 9, 32), new T.MeshBasicMaterial({
    color: 0x963c64
  }));
  halo.rotation.x = -Math.PI / 2;
  marker.add(halo);
  const pointer = new T.Mesh(new T.ConeGeometry(.105, .25, 12), new T.MeshBasicMaterial({
    color: 0x9b365b
  }));
  pointer.rotation.z = Math.PI;
  pointer.position.y = 1.20;
  marker.add(pointer);
  marker.visible = false;
  scene.add(marker);
  function highlight(p) {
    marker.visible = !!p;
    if (p) marker.position.set(p.x, .52, -p.d);
  }
  function render(pose) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      ratio = renderer.getPixelRatio();
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }
    camera.position.set(pose.x, pose.y, -pose.d);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = -pose.yaw;
    camera.rotation.x = pose.pitch;
    renderer.render(scene, camera);
  }
  return {
    render,
    highlight,
    dispose() {
      for (const a of scene.children) if (a.isInstancedMesh) a.dispose();
      Object.values(geo).forEach(g => g.dispose());
      Object.values(mats).forEach(m => m.dispose());
      disposables.forEach(v => v.dispose());
      for (const part of marker.children) {
        part.geometry.dispose();
        part.material.dispose();
      }
      renderer.dispose();
    }
  };
}
