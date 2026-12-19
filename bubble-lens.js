/* Bubble lens
   A soap-bubble lens for any HTML. It rides under the pointer and magnifies a second, more detailed layer,
   bending it at the rim with a thin rainbow split. Press, and the bubble swells from where it is until it
   covers the box, diving into the thing you pressed; it goes flat when it lands, and that layer is the new screen.
   close() shrinks it back into the spot it came from.

   Or skip the hover: reveal(button) blows a bubble out of the button you tapped, with the next screen
   inside it. The button stays the calm middle of the bubble while it grows past the far corner, and the
   next screen, a little magnified at first, lands flat at 1:1. Swap it in as the box's own content and reset().

   No canvas and no WebGL: a CSS transform does the magnifying, an SVG displacement filter bends the rim
   (one radial map, moved and sized per frame) and clip-path draws the wobbling outline.

   const lens = new BubbleLens(box, detailLayer, { radius: 92, zoom: 2 });
   lens.open(detailLayer.querySelector('[data-day="17"]'));   // dive into it
   lens.close();                                               // and back out
   lens.reveal(button).then(() => { box.replaceChildren(...next.childNodes); lens.reset(); }); // tap version

   Detail layer: laid out like the box itself (same size, same grid), just with more in it. The engine sets
   --bl-zoom on it every frame, so its CSS can swap levels of detail as you dive in, e.g.
   .names { opacity: clamp(0, calc(4 - var(--bl-zoom)), 1) }. */

const DEFAULTS = {
  radius: 92,          // lens radius while hovering, px
  zoom: 2,             // magnification while hovering
  refraction: 0.3,    // how hard the rim bends, 0 = flat glass
  dispersion: 0.06,    // rainbow split at the rim, 0 = none
  wobble: 1,           // soap-film wobble, 0 = a rigid circle
  hover: true,         // follow the pointer while it is over the box
  follow: { stiffness: 240, damping: 24 },
  bloom: { stiffness: 230, damping: 15 },
  dive: { stiffness: 52, damping: 13 },
  rise: { stiffness: 30, damping: 10 },  // reveal()
  swell: 1.3,          // reveal(): how magnified the next screen is when the bubble is small
  back: { stiffness: 70, damping: 16 },
  fill: null,          // colour the rim samples past the box's edge (defaults to the box's background)
  onLand: null,        // called when a dive lands, with the target
  onBack: null,        // called when close() has shrunk the bubble away
};

const RM = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const MAP_REACH = 1.22; // the displacement maps cover 1.22 x the radius, so a stretched outline stays on them
const EXP = 3;          // rim falloff: the offset grows with (r / R)^3, so the middle stays flat and the edge compresses
let uid = 0;
const maps = {};

/* Three radial maps, one per colour channel, all read with the same scale. The rainbow split lives in the maps
   (red bends a little more than green, blue a little less, and only near the rim), so the flat middle of the
   lens stays sharp: Chrome samples displacement maps without interpolation, and three different scales
   would round each channel to a different pixel. */
function radialMaps(d) {
  const key = d.toFixed(3);
  if (maps[key]) return maps[key];
  const N = 256, F = (x, s) => Math.pow(x, EXP) + s * d * Math.pow(x, 6), fmax = F(MAP_REACH, 1);
  maps[key] = [1, 0, -1].map((s) => {
    const c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'), img = g.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = ((i + 0.5) / N * 2 - 1) * MAP_REACH, v = ((j + 0.5) / N * 2 - 1) * MAP_REACH, r = Math.hypot(u, v);
      const f = r > 1e-6 ? F(Math.min(r, MAP_REACH), s) / fmax / r : 0; // normalised offset / r
      const k = (j * N + i) * 4;
      img.data[k] = Math.round(127.5 + 127.5 * f * u); img.data[k + 1] = Math.round(127.5 + 127.5 * f * v);
      img.data[k + 2] = 128; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  });
  maps[key].fmax = fmax;
  // a soft ring: where the rim compresses hardest, the lens is drawn very slightly soft, like a real film edge,
  // so squeezed lines don't turn into stair steps
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const r = Math.hypot(((i + 0.5) / N * 2 - 1), ((j + 0.5) / N * 2 - 1)) * MAP_REACH;
    const t = Math.max(0, Math.min(1, (r - 0.6) / 0.32));
    img.data[(j * N + i) * 4 + 3] = Math.round(255 * t * t * (3 - 2 * t));
  }
  g.putImageData(img, 0, 0);
  maps[key].ring = c.toDataURL('image/png');
  return maps[key];
}

class Spring {
  constructor(v, cfg) { this.value = this.target = v; this.v = 0; this.cfg(cfg); }
  cfg(c) { if (c) { this.k = c.stiffness ?? this.k; this.c = c.damping ?? this.c; } return this; }
  step(dt) {
    const n = Math.ceil(dt / 0.004), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (-this.k * (this.value - this.target) - this.c * this.v) * h; this.value += this.v * h; }
    return Math.abs(this.v) > 1e-3 || Math.abs(this.value - this.target) > 1e-3;
  }
  jump(v) { this.value = this.target = v; this.v = 0; }
}

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class BubbleLens {
  constructor(root, detail, opts = {}) {
    this.o = { ...DEFAULTS, ...opts };
    this.root = root;
    if (getComputedStyle(root).position === 'static') root.style.position = 'relative';
    if (!detail) { // no detail layer: magnify a copy of the box itself
      detail = document.createElement('div');
      for (const n of root.children) detail.append(n.cloneNode(true));
    }
    this.layer = detail;
    const id = 'bl' + ++uid;
    this.lens = document.createElement('div');
    this.lens.className = 'bl-lens';
    this.lens.setAttribute('aria-hidden', 'true');
    Object.assign(this.lens.style, { position: 'absolute', inset: '0', overflow: 'hidden', pointerEvents: 'none', visibility: 'hidden', zIndex: 2 });
    Object.assign(detail.style, { position: 'absolute', left: '0', top: '0', transformOrigin: '0 0' });
    this.lens.append(detail);
    // the rim: a hairline plus a faint soap-film sheen, drawn over the lens in SVG
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('class', 'bl-rim');
    this.svg.setAttribute('aria-hidden', 'true');
    Object.assign(this.svg.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none', zIndex: 3, visibility: 'hidden' });
    const m = radialMaps(this.o.dispersion), bg = getComputedStyle(root).backgroundColor;
    const fill = this.o.fill || (bg && !/rgba\(.*,\s*0\)$|transparent/.test(bg) ? bg : '#fff');
    this.fmax = m.fmax;
    this.svg.innerHTML = `
      <defs>
        <filter id="${id}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB" x="0" y="0" width="1" height="1">
          <feFlood flood-color="${fill}" result="fill"/>
          <feComposite in="SourceGraphic" in2="fill" operator="over" result="src"/>
          <feImage href="${m[0]}" preserveAspectRatio="none" x="0" y="0" width="1" height="1" result="mr"/>
          <feImage href="${m[1]}" preserveAspectRatio="none" x="0" y="0" width="1" height="1" result="mg"/>
          <feImage href="${m[2]}" preserveAspectRatio="none" x="0" y="0" width="1" height="1" result="mb"/>
          <feDisplacementMap in="src" in2="mr" scale="0" xChannelSelector="R" yChannelSelector="G" result="dr"/>
          <feDisplacementMap in="src" in2="mg" scale="0" xChannelSelector="R" yChannelSelector="G" result="dg"/>
          <feDisplacementMap in="src" in2="mb" scale="0" xChannelSelector="R" yChannelSelector="G" result="db"/>
          <feColorMatrix in="dr" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
          <feColorMatrix in="dg" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>
          <feColorMatrix in="db" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>
          <feComposite in="r" in2="g" operator="arithmetic" k2="1" k3="1" result="rg"/>
          <feComposite in="rg" in2="b" operator="arithmetic" k2="1" k3="1" result="lens"/>
          <feImage href="${m.ring}" preserveAspectRatio="none" x="0" y="0" width="1" height="1" result="ring"/>
          <feGaussianBlur in="lens" stdDeviation="0.55" result="soft"/>
          <feComposite in="soft" in2="ring" operator="in" result="softRing"/>
          <feComposite in="softRing" in2="lens" operator="over"/>
        </filter>
        <linearGradient id="${id}f" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#ff9ad5"/><stop offset=".3" stop-color="#9ee7ff"/>
          <stop offset=".55" stop-color="#fff3a6"/><stop offset=".8" stop-color="#b9a8ff"/><stop offset="1" stop-color="#9ee7ff"/>
        </linearGradient>
        <radialGradient id="${id}s" gradientUnits="userSpaceOnUse">
          <stop offset=".72" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".07"/>
        </radialGradient>
      </defs>
      <path class="bl-shade" fill="url(#${id}s)"/>
      <path class="bl-film" fill="none" stroke="url(#${id}f)" stroke-width="3" opacity=".55" style="mix-blend-mode:multiply"/>
      <path class="bl-line" fill="none" stroke="rgba(0,0,0,.14)" stroke-width="1"/>
      <path class="bl-shine" fill="none" stroke="rgba(255,255,255,.9)" stroke-width="2" stroke-linecap="round"/>`;
    root.append(this.lens, this.svg);
    this.lens.inert = true;
    const q = (s) => this.svg.querySelector(s);
    this.f = { el: q('filter'), img: [...this.svg.querySelectorAll('feImage')], d: [...this.svg.querySelectorAll('feDisplacementMap')],
      shade: q('.bl-shade'), film: q('.bl-film'), line: q('.bl-line'), shine: q('.bl-shine'), filmG: q('linearGradient'), shadeG: q('radialGradient') };
    this.filterURL = `url(#${id})`;
    this.lens.style.filter = 'none';

    // the box is measured here, on resize and at the start of each bubble, never inside the animation frame
    let w = 0, h = 0;
    const W = () => w, H = () => h;
    this.W = W; this.H = H;
    const size = () => { w = root.clientWidth; h = root.clientHeight; Object.assign(detail.style, { width: w + 'px', height: h + 'px' }); };
    this._measure = size;
    size();
    if (typeof ResizeObserver === 'function') { this.ro = new ResizeObserver(size); this.ro.observe(root); }
    this.x = new Spring(W() / 2, this.o.follow); this.y = new Spring(H() / 2, this.o.follow);
    this.r = new Spring(0, this.o.bloom);
    this.q = new Spring(0, this.o.dive);
    this.modes = [2, 3, 4].map((k, i) => ({ k, a: 0, v: 0, w: [17, 24, 31][i], phi: [0.4, 1.9, 2.7][i] }));
    this.state = 'idle';
    this.t = 0; this.last = 0; this.raf = 0;
    this.inside = false;

    this._move = (e) => {
      if (!this.o.hover) return;
      const b = root.getBoundingClientRect(), k = b.width / root.offsetWidth || 1;
      const px = (e.clientX - b.left) / k, py = (e.clientY - b.top) / k;
      const inside = px >= 0 && py >= 0 && px <= W() && py <= H();
      this.pointer = { x: px, y: py };
      this.inside = inside;
      if (inside && this.state === 'idle') this._hover(true);
      else if (!inside && this.state === 'hover' && this.r.target) this._hover(false);
      else if (inside && this.state === 'hover' && !this.r.target) this._hover(true);
      this._wake();
    };
    this._leave = () => { this.inside = false; if (this.state === 'hover') this._hover(false); };
    addEventListener('pointermove', this._move, { passive: true });
    document.addEventListener('pointerleave', this._leave);
    root.addEventListener('pointerleave', this._leave);
  }

  /* kick the soap film: a short wobble on every mode */
  kick(s = 1) { if (RM.matches) return; this.modes.forEach((m, i) => (m.v += (i === 0 ? 0.9 : 0.55) * s * this.o.wobble)); this._wake(); }

  _hover(on) {
    if (on) {
      if (this.state === 'idle') { this.x.jump(this.pointer.x); this.y.jump(this.pointer.y); this.kick(1); this.root.dispatchEvent(new CustomEvent('bubblelens:bloom')); }
      this.state = 'hover'; this.r.cfg(this.o.bloom).target = this.o.radius;
    } else { this.r.cfg(this.o.bloom).target = 0; }
    this._wake();
  }

  /* where a target sits in detail-layer coordinates */
  _rect(target) {
    if (!(target instanceof Element)) return target;
    const k = this.root.getBoundingClientRect().width / this.root.offsetWidth || 1;
    if (this.layer.contains(target)) {
      const lb = this.layer.getBoundingClientRect(), r = target.getBoundingClientRect(), z = (lb.width / this.layer.offsetWidth) || 1;
      return { x: (r.left - lb.left) / z, y: (r.top - lb.top) / z, w: r.width / z, h: r.height / z };
    }
    const rb = this.root.getBoundingClientRect(), r = target.getBoundingClientRect();
    return { x: (r.left - rb.left) / k, y: (r.top - rb.top) / k, w: r.width / k, h: r.height / k };
  }

  /* dive into a target (an element in the detail layer or the box, or {x, y, w, h}) */
  open(target) {
    this._measure();
    const t = this._rect(target), W = this.W(), H = this.H();
    if (this.state === 'idle') { const c = { x: t.x + t.w / 2, y: t.y + t.h / 2 }; this.x.jump(c.x); this.y.jump(c.y); }
    const z0 = this._z ?? this.o.zoom, cx = this.x.value, cy = this.y.value;
    this.from = { cx, cy, R: Math.max(this.r.value, 1), lz: Math.log(z0), px: this._p ? this._p.x : cx, py: this._p ? this._p.y : cy, qx: this._qq ? this._qq.x : cx, qy: this._qq ? this._qq.y : cy, c: 1 };
    const Z = Math.max(W / t.w, H / t.h);
    this.to = { cx: W / 2, cy: H / 2, R: Math.hypot(W, H) / 2 * 1.18, lz: Math.log(Z), px: t.x + t.w / 2, py: t.y + t.h / 2, qx: W / 2, qy: H / 2, c: 0 };
    this.target = target; this.mode = 'dive'; this.home = { x: this.to.px, y: this.to.py }; this.state = 'opening';
    this.q.cfg(this.o.dive); this.q.jump(0); this.q.target = 1;
    this.kick(1.3);
    this.lens.style.pointerEvents = 'auto';
    this._wake();
    return new Promise((res) => (this._landed = res));
  }

  /* blow a bubble out of a point (an element's centre, or {x, y} in box px) with the detail layer inside it:
     the next screen, magnified a little while the bubble is small, at exactly 1:1 when it lands */
  reveal(from) {
    this._measure();
    const W = this.W(), H = this.H();
    let p = from, r0 = 14;
    if (from instanceof Element) { const t = this._rect(from); p = { x: t.x + t.w / 2, y: t.y + t.h / 2 }; r0 = Math.max(10, Math.min(t.w, t.h) / 2 - 6); }
    const lz = Math.log(this.o.swell);
    this.from = { cx: p.x, cy: p.y, R: r0, lz, px: p.x, py: p.y, qx: p.x, qy: p.y, c: 1 };
    // the bubble stays centred on the button and grows until it covers the far corner, so the button is
    // the calm middle of the lens the whole way and the rim sweeps out across the box
    const far = Math.max(Math.hypot(p.x, p.y), Math.hypot(W - p.x, p.y), Math.hypot(p.x, H - p.y), Math.hypot(W - p.x, H - p.y));
    this.to = { cx: p.x, cy: p.y, R: far * 1.06, lz: 0, px: p.x, py: p.y, qx: p.x, qy: p.y, c: 0 };
    this.target = from; this.mode = 'reveal'; this.home = p; this.state = 'opening';
    this.q.cfg(this.o.rise); this.q.jump(0); this.q.target = 1;
    this.kick(1.4);
    this.lens.style.pointerEvents = 'auto';
    this._wake();
    return new Promise((res) => (this._landed = res));
  }

  /* after a reveal lands, if you have made the next screen the box's own content, drop the lens without a frame of change */
  reset() {
    cancelAnimationFrame(this.raf); this.raf = 0;
    this.state = 'idle'; this.r.jump(0); this.q.jump(0);
    this._screen(false); this._flat(false); this.lens.style.filter = 'none';
    this.lens.style.visibility = 'hidden'; this.svg.style.visibility = 'hidden'; this.lens.style.pointerEvents = 'none';
  }

  /* change options while it runs (the playground's sliders use this); a new dispersion re-bakes the rim maps */
  set(opts = {}) {
    const d = this.o.dispersion;
    Object.assign(this.o, opts);
    if (this.o.dispersion !== d) {
      const m = radialMaps(this.o.dispersion);
      this.f.img.forEach((el, i) => el.setAttribute('href', i < 3 ? m[i] : m.ring));
      this.fmax = m.fmax;
    }
    this._wake();
    return this;
  }

  /* shrink back into the spot the dive (or the reveal) came from */
  close() {
    if (this.state !== 'open' && this.state !== 'opening') return Promise.resolve();
    const f = this.to, t = this.from;
    this.from = { ...f, c: 0 };
    const h = this.home || { x: f.px, y: f.py };
    this.to = this.mode === 'reveal'
      ? { cx: h.x, cy: h.y, R: 0, lz: Math.log(this.o.swell), px: h.x, py: h.y, qx: h.x, qy: h.y, c: 1 }
      : { cx: f.px, cy: f.py, R: 0, lz: Math.log(1.15), px: f.px, py: f.py, qx: f.px, qy: f.py, c: 1 };
    this.state = 'closing'; this.lens.style.pointerEvents = 'none'; this._screen(false);
    this.q.cfg(this.o.back); this.q.jump(0); this.q.target = 1;
    this._flat(false);
    this._wake();
    return new Promise((res) => (this._backed = res));
  }

  destroy() {
    cancelAnimationFrame(this.raf); this.ro && this.ro.disconnect(); this._screen(false);
    removeEventListener('pointermove', this._move);
    document.removeEventListener('pointerleave', this._leave);
    this.root.removeEventListener('pointerleave', this._leave);
    this.lens.remove(); this.svg.remove();
  }

  /* while it's a lens the detail layer is decoration; once a dive lands it is the screen and the box underneath sleeps */
  _screen(on) {
    if (on) this.lens.removeAttribute('aria-hidden'); else this.lens.setAttribute('aria-hidden', 'true');
    this.lens.inert = !on;
    for (const n of this.root.children) if (n !== this.lens && n !== this.svg) n.inert = on;
  }

  _wake() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame((n) => this._tick(n)); } }

  /* once a dive lands the bubble is the screen: drop the filter and the clip so it is a plain layer */
  _flat(on) {
    this.lens.style.filter = on ? 'none' : this.filterURL;
    this.lens.style.clipPath = on ? 'none' : this.lens.style.clipPath;
    this.svg.style.visibility = on ? 'hidden' : 'visible';
  }

  _tick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000)); this.last = now; this.t += dt;
    const o = this.o, W = this.W(), H = this.H(), rm = RM.matches;
    let moving = false;

    // springs
    if (this.state === 'hover' || this.state === 'idle') {
      if (this.pointer && this.inside) { this.x.target = this.pointer.x; this.y.target = this.pointer.y; }
      if (rm) { this.x.jump(this.x.target); this.y.jump(this.y.target); this.r.jump(this.r.target); }
      moving = this.x.step(dt) | this.y.step(dt) | this.r.step(dt);
    }
    if (this.state === 'opening' || this.state === 'closing') { if (rm) this.q.jump(1); moving = this.q.step(dt) || moving; }
    for (const m of this.modes) { // damped soap-film modes
      const n = Math.ceil(dt / 0.004), h = dt / n;
      for (let i = 0; i < n; i++) { m.v += (-m.w * m.w * m.a - 2 * 0.16 * m.w * m.v) * h; m.a += m.v * h; }
      if (Math.abs(m.a) > 1e-4 || Math.abs(m.v) > 1e-3) moving = true;
    }

    // the lens: centre, radius, zoom, focus point, rim strength
    let cx, cy, R, z, px, py, qx, qy, c;
    if (this.state === 'opening' || this.state === 'closing') {
      const q = this.q.value, f = this.from, t = this.to, opening = this.state === 'opening';
      cx = lerp(f.cx, t.cx, q); cy = lerp(f.cy, t.cy, q);
      R = Math.max(0, lerp(f.R, t.R, q)); z = Math.exp(lerp(f.lz, t.lz, q));
      px = lerp(f.px, t.px, q); py = lerp(f.py, t.py, q); qx = lerp(f.qx, t.qx, q); qy = lerp(f.qy, t.qy, q);
      // the rim keeps bending while it sweeps out over the box, then the whole lens relaxes flat as it lands
      c = opening ? 1 - smooth(0.62, 1, q) : smooth(0, 0.35, q);
    } else if (this.state === 'open') {
      const t = this.to; cx = t.cx; cy = t.cy; R = t.R; z = Math.exp(t.lz); px = t.px; py = t.py; qx = t.qx; qy = t.qy; c = 0;
    } else {
      cx = this.x.value; cy = this.y.value; R = Math.max(0, this.r.value); z = o.zoom; px = qx = cx; py = qy = cy; c = 1;
    }
    this._z = z; this._p = { x: px, y: py }; this._qq = { x: qx, y: qy };

    // stretch along the direction of travel, like a bubble dragged through air
    const vx = this.x.v, vy = this.y.v, sp = Math.hypot(vx, vy);
    const st = this.state === 'hover' && !rm ? Math.min(0.1, sp / 5200) * o.wobble : 0, dir = Math.atan2(vy, vx);
    const idle = rm ? 0 : 0.006 * o.wobble;

    // outline
    const N = 120, pts = [], rr = [];
    for (let i = 0; i < N; i++) {
      const th = (i / N) * Math.PI * 2;
      let k = 1 + st * Math.cos(2 * (th - dir)) + idle * Math.sin(3 * th + this.t * 1.3) + idle * 0.7 * Math.sin(2 * th - this.t * 0.9);
      for (const m of this.modes) k += m.a * Math.cos(m.k * (th - m.phi));
      const r = R * k; rr.push(r);
      pts.push([cx + Math.cos(th) * r, cy + Math.sin(th) * r]);
    }
    const visible = R > 0.5;
    this.lens.style.visibility = visible ? 'visible' : 'hidden';
    // a hidden lens drops its filter too: the filter's flood would otherwise still paint over the box
    if (this.state !== 'open') this.lens.style.filter = visible ? this.filterURL : 'none';
    if (this.state !== 'open') this.svg.style.visibility = visible ? 'visible' : 'hidden';

    if (visible && this.state !== 'open') {
      this.lens.style.clipPath = 'polygon(' + pts.map((p) => p[0].toFixed(1) + 'px ' + p[1].toFixed(1) + 'px').join(',') + ')';
      // the map follows the bubble
      // the maps (and the filter region) follow the bubble; outside them the lens draws nothing
      // the bend grows with the bubble but is capped, so a bubble the size of the box bends its rim, not the whole screen
      const Rm = R * MAP_REACH, S = 2 * o.refraction * c * Math.min(R, o.radius * 1.8) * this.fmax;
      const box = (r) => ({ x: (cx - r).toFixed(1), y: (cy - r).toFixed(1), width: (r * 2).toFixed(1), height: (r * 2).toFixed(1) });
      const mb = box(Rm), fb = box(Rm + S / 2 + 4); // the filter region also holds every point the rim samples from
      // nothing outside the box is ever seen, so a bubble bigger than the box filters only the box (plus what the rim samples)
      const m = S / 2 + 4, x0 = Math.max(+fb.x, -m), y0 = Math.max(+fb.y, -m);
      const x1 = Math.min(+fb.x + +fb.width, W + m), y1 = Math.min(+fb.y + +fb.height, H + m);
      Object.assign(fb, { x: x0.toFixed(1), y: y0.toFixed(1), width: Math.max(1, x1 - x0).toFixed(1), height: Math.max(1, y1 - y0).toFixed(1) });
      for (const k in fb) this.f.el.setAttribute(k, fb[k]);
      for (const el of this.f.img) for (const k in mb) el.setAttribute(k, mb[k]);
      this.f.d.forEach((el) => el.setAttribute('scale', S.toFixed(2)));
      this._shift = S / 510; // the map's "no offset" is 128/255, not exactly half: move the layer to cancel it
      const path = 'M' + pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + 'Z';
      this.f.shade.setAttribute('d', path); this.f.line.setAttribute('d', path); this.f.film.setAttribute('d', path);
      for (const [k, v] of Object.entries({ cx, cy, r: R * 1.05 })) this.f.shadeG.setAttribute(k, v.toFixed(1));
      for (const [k, v] of Object.entries({ x1: cx - R, y1: cy - R, x2: cx + R, y2: cy + R })) this.f.filmG.setAttribute(k, v.toFixed(1));
      // a short highlight on the upper left of the rim
      const a0 = Math.round(N * 0.6), a1 = Math.round(N * 0.7);
      this.f.shine.setAttribute('d', 'M' + pts.slice(a0, a1).map((p, i) => { const th = ((a0 + i) / N) * Math.PI * 2, r = rr[a0 + i] - 5; return (cx + Math.cos(th) * r).toFixed(1) + ',' + (cy + Math.sin(th) * r).toFixed(1); }).join('L'));
      const rimA = c * c; // the rim fades a little ahead of the bend, so a huge bubble never greys the corners
      this.svg.style.opacity = rimA.toFixed(3);
    }

    // the magnified layer
    const sh = this.state === 'open' ? 0 : this._shift || 0;
    this.layer.style.transform = `translate(${(qx - z * px + sh).toFixed(2)}px, ${(qy - z * py + sh).toFixed(2)}px) scale(${z.toFixed(4)})`;
    this.layer.style.setProperty('--bl-zoom', z.toFixed(3));

    // states that end
    if (this.state === 'hover' && this.r.target === 0 && this.r.value < 0.5 && !moving) { this.state = 'idle'; this.r.jump(0); }
    if (this.state === 'opening' && Math.abs(this.q.value - 1) < 0.003 && Math.abs(this.q.v) < 0.05) {
      this.state = 'open'; this.q.jump(1); this._flat(true); this._screen(true);
      o.onLand && o.onLand(this.target); this.root.dispatchEvent(new CustomEvent('bubblelens:land', { detail: this.target }));
      this._landed && this._landed();
    }
    if (this.state === 'closing' && this.q.value > 0.985 && R < 0.5) {
      this.state = 'idle'; this.r.jump(0); this.q.jump(0); this.lens.style.visibility = 'hidden'; this.lens.style.filter = 'none'; this.svg.style.visibility = 'hidden';
      this.x.jump(cx); this.y.jump(cy);
      o.onBack && o.onBack(this.target); this.root.dispatchEvent(new CustomEvent('bubblelens:back', { detail: this.target }));
      this._backed && this._backed();
      moving = true;
    }

    const keep = moving || this.state === 'hover' || this.state === 'opening' || this.state === 'closing';
    this.raf = keep ? requestAnimationFrame((n) => this._tick(n)) : 0;
  }
}

export default BubbleLens;
