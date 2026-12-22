// Draws the guilloche engraving behind the page: the woven line pattern used on banknotes.
// Each ring is a family of sine waves around a circle. WebGL moves them, so it stays smooth.
window.Engraving = (() => {
  const canvas = document.getElementById('engraving');
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true });
  const RINGS = 4, LINES = 26, POINTS = 1100;

  // Per theme, per ring: radius, wave height, waves around the circle, slow bulges.
  const SHAPES = {
    kes: [[1.12, .10, 24, 8], [1.42, .19, 12, 6], [1.86, .25, 18, 9], [2.42, .34, 9, 3]],
    ugx: [[1.14, .12, 16, 4], [1.50, .24, 8, 8], [1.98, .22, 32, 8], [2.46, .36, 12, 4]],
    ghs: [[1.10, .08, 30, 10], [1.40, .20, 10, 5], [1.88, .30, 15, 5], [2.50, .28, 25, 5]],
    ngn: [[1.13, .11, 21, 7], [1.46, .21, 14, 7], [1.90, .24, 7, 7], [2.40, .38, 14, 2]],
    gbp: [[1.12, .10, 36, 12], [1.40, .17, 6, 6], [1.80, .28, 12, 12], [2.44, .32, 18, 6]]
  };
  const css = (el, name) => getComputedStyle(el).getPropertyValue(name).trim();
  const rgb = hex => {
    const h = hex.length === 4 ? hex.replace(/[^#]/g, '$&$&') : hex;
    return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  };
  if (!gl) return { set() {}, pause() {} };

  const VS = `
    attribute vec2 p;                       // x: position along the line, y: line number, both 0 to 1
    uniform vec2 centre, view, mouse;
    uniform vec3 wave;                      // x, y: where the page was clicked, z: seconds since
    uniform float size, time, blend, push, grow, spin;
    uniform vec4 from, to;
    varying float along;
    vec2 ring(vec4 s, float t) {
      float phase = p.y * 6.28318;
      float bulge = .62 + .38 * cos(s.w * t + phase * .5 + time * .35);
      float r = s.x + s.y * bulge * sin(s.z * t + phase + time * spin);
      r += .035 * sin(3. * t - time * .4 + phase);
      return r * vec2(cos(t), sin(t));
    }
    void main() {
      float t = p.x * 6.2831853;
      vec2 q = mix(ring(from, t), ring(to, t), blend) * size * grow;
      vec2 at = centre + q;
      vec2 d = at - mouse;
      at += normalize(d + .001) * push * size * .34 * exp(-dot(d, d) / (size * size * .3));
      vec2 o = at - wave.xy;
      float far = length(o) / size, front = far - wave.z * 2.1;
      at += o / (far * size + 1.) * size * .3 * exp(-front * front * 14.) * exp(-wave.z * 1.1);
      along = p.x;
      gl_Position = vec4(at.x / view.x * 2. - 1., 1. - at.y / view.y * 2., 0., 1.);
    }`;
  const FS = `
    precision mediump float;
    uniform vec3 ink; uniform float alpha, drawn;
    varying float along;
    void main() { float a = alpha * step(along, drawn); gl_FragColor = vec4(ink * a, a); }`;
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, make(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const u = {};
  for (const n of ['centre', 'view', 'mouse', 'wave', 'size', 'time', 'blend', 'push', 'grow', 'spin', 'from', 'to', 'ink', 'alpha', 'drawn']) u[n] = gl.getUniformLocation(prog, n);
  const data = new Float32Array(LINES * POINTS * 2);
  for (let l = 0, i = 0; l < LINES; l++) for (let k = 0; k < POINTS; k++) { data[i++] = k / (POINTS - 1); data[i++] = l / LINES; }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(prog, 0, 'p');
  gl.linkProgram(prog);
  gl.useProgram(prog);
  for (const n in u) u[n] = gl.getUniformLocation(prog, n);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const root = document.documentElement;
  const portrait = document.getElementById('portrait'), contact = document.getElementById('contact');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let from = SHAPES[root.dataset.theme], to = from, blend = 1, inks = [], paused = still.matches;
  let time = 0, last = 0, drawn = still.matches ? 1 : 0, w = 0, h = 0, queued = false, born = 0;
  const wave = { x: 0, y: 0, age: 99 };
  const mouse = { x: -9999, y: -9999, push: 0, want: 0 };

  function colours() { inks = ['--b', '--a', '--c', '--b'].map(n => rgb(css(root, n))); }
  function resize() {
    const d = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth; h = canvas.clientHeight;
    canvas.width = w * d; canvas.height = h * d;
    gl.viewport(0, 0, canvas.width, canvas.height);
    ask();
  }
  function frame(now) {
    queued = false;
    born = born || now;
    const dt = Math.min(.05, (now - last) / 1000 || 0);
    last = now;
    if (!paused) time += dt;
    if (drawn < 1) drawn = Math.min(1, (now - born) / 1800);  // real time, so a slow first load still finishes
    if (blend < 1) blend = Math.min(1, blend + dt / 1.1);
    if (wave.age < 5) wave.age += dt;
    mouse.push += (mouse.want - mouse.push) * Math.min(1, dt * 6);

    const a = portrait.getBoundingClientRect(), b = contact.getBoundingClientRect();
    const low = b.top < h, seen = low || a.bottom > -h * .6;
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (seen) {
      const c = low ? [w / 2, b.top + b.height * .46] : [a.left + a.width / 2, a.bottom - a.width / 2];
      const size = low ? Math.min(w * .47, h * .39) : a.width / 2;
      const ease = blend * blend * (3 - 2 * blend), e = 1 - Math.pow(1 - drawn, 3);
      gl.uniform2f(u.view, w, h);
      gl.uniform2f(u.centre, c[0], c[1]);
      gl.uniform2f(u.mouse, mouse.x, mouse.y);
      gl.uniform3f(u.wave, wave.x, wave.y, wave.age);
      gl.uniform1f(u.size, size);
      gl.uniform1f(u.time, time);
      gl.uniform1f(u.blend, ease);
      gl.uniform1f(u.push, mouse.push);
      gl.uniform1f(u.grow, 1 + (low ? 0 : Math.max(0, scrollY) / h * .35));
      gl.uniform1f(u.drawn, e);
      const fade = low ? .5 : 1, fine = devicePixelRatio > 1 ? .85 : .6;
      for (let r = 0; r < RINGS; r++) {
        gl.uniform4fv(u.from, from[r]);
        gl.uniform4fv(u.to, to[r]);
        gl.uniform3fv(u.ink, inks[r]);
        gl.uniform1f(u.spin, (r % 2 ? -.5 : .42) / (1 + r * .25));
        gl.uniform1f(u.alpha, [1, .9, .75, .55][r] * fine * fade);
        for (let l = 0; l < LINES; l++) gl.drawArrays(gl.LINE_STRIP, l * POINTS, POINTS);
      }
    }
    if ((seen && !paused) || drawn < 1 || blend < 1 || wave.age < 5 || Math.abs(mouse.want - mouse.push) > .01) ask();
  }
  function ask() { if (!queued) { queued = true; requestAnimationFrame(frame); } }

  addEventListener('resize', resize);
  addEventListener('scroll', ask, { passive: true });
  if (!still.matches) {
    addEventListener('pointerdown', e => { wave.x = e.clientX; wave.y = e.clientY; wave.age = 0; ask(); }, { passive: true });
    addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; mouse.x = e.clientX; mouse.y = e.clientY; mouse.want = paused ? 0 : 1; ask(); }, { passive: true });
    document.addEventListener('pointerleave', () => { mouse.want = 0; ask(); });
  }
  colours();
  resize();
  return {
    set(theme) { from = to; to = SHAPES[theme]; blend = still.matches ? 1 : 0; colours(); ask(); },
    pause(on) { paused = on; if (on) mouse.want = 0; last = performance.now(); ask(); }
  };
})();
