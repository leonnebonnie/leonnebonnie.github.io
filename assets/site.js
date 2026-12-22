(() => {
  const $ = (s, el = document) => el.querySelector(s), all = (s, el = document) => [...el.querySelectorAll(s)];
  const root = document.documentElement, still = matchMedia('(prefers-reduced-motion: reduce)');
  root.classList.add('js');

  /* Colour themes, named after currencies */
  const purse = $('#purse'), pause = $('#pause');
  function wear(theme) {
    root.dataset.theme = theme;
    all('.cur').forEach(el => { el.textContent = theme.toUpperCase(); });
    all('[data-set]', purse).forEach(b => b.setAttribute('aria-pressed', b.dataset.set === theme));
    $('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
  }
  wear(root.dataset.theme);
  purse.hidden = false;
  purse.addEventListener('click', e => {
    const b = e.target.closest('[data-set]');
    if (!b || b.dataset.set === root.dataset.theme) return;
    const change = () => { wear(b.dataset.set); Engraving.set(b.dataset.set); };
    try { localStorage.setItem('theme', b.dataset.set); } catch (err) { /* storage is off: the theme lasts for this visit */ }
    if (!document.startViewTransition || still.matches) return change();
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(change).ready.then(() => root.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
      { duration: 750, easing: 'cubic-bezier(.6,0,.2,1)', pseudoElement: '::view-transition-new(root)' }
    )).catch(() => {});
  });
  let was = scrollY;
  addEventListener('scroll', () => {           // step aside while reading down, come back on the way up
    if (Math.abs(scrollY - was) < 12) return;
    purse.classList.toggle('away', scrollY > was && scrollY > 80);
    was = scrollY;
  }, { passive: true });
  function hold(on) { pause.setAttribute('aria-pressed', on); Engraving.pause(on); }
  hold(still.matches);
  pause.addEventListener('click', () => hold(pause.getAttribute('aria-pressed') !== 'true'));

  /* Small engraved seals: rose curves drawn as SVG */
  all('.seal').forEach(svg => {
    const [petals, depth, turns] = svg.dataset.seal.split(',').map(Number);
    let d = '';
    for (let l = 0; l < turns; l++) {
      const base = 14 + 30 * l / turns, phase = l / turns * Math.PI * 2;
      for (let k = 0; k <= 240; k++) {
        const t = k / 240 * Math.PI * 2;
        const r = base + (depth + base * .12) * Math.sin(petals * t + phase);
        d += (k ? 'L' : 'M') + (50 + r * Math.cos(t)).toFixed(1) + ' ' + (50 + r * Math.sin(t)).toFixed(1);
      }
    }
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.innerHTML = `<path stroke="currentColor" d="${d}"/>`;
  });

  /* Reconciliation demo: match by reference and amount, then show what is left over */
  const run = $('#run'), lists = $('#lists'), wires = $('#wires'), findings = $('#findings');
  const pairs = all('#left tr[data-k]:not([data-x])').map(a => [a, $(`#right tr[data-k="${a.dataset.k}"]:not([data-x])`)]);
  let drawn = 0, state = 'ready';
  run.hidden = false;

  // Visitors can mark the payments they suspect. A mark covers the whole row.
  $('#ask').textContent = 'Mark the ones you think are wrong, then check yourself.';
  const rows = all('tbody tr', lists);
  rows.forEach(row => {
    const cell = row.cells[0], b = document.createElement('button');
    b.type = 'button';
    b.className = 'pick';
    b.textContent = cell.textContent;
    b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', `Mark ${cell.textContent}, ${row.cells[1].textContent}, as wrong`);
    cell.replaceChildren(b);
    b.addEventListener('click', () => {
      if (state === 'ready') b.setAttribute('aria-pressed', row.classList.toggle('marked'));
    });
  });
  const score = $('#score');
  function mark() {
    const picked = rows.filter(r => r.classList.contains('marked'));
    const right = r => !!r.closest('#right');
    const name = r => r.cells[0].textContent;
    const errorOf = r => name(r) === 'A1045' || name(r) === 'A1048' || (name(r) === 'A1043' && right(r)) ? name(r) : null;
    const found = new Set(picked.map(errorOf).filter(Boolean)).size;
    const fine = picked.filter(r => !errorOf(r)).length;
    score.hidden = !picked.length;
    score.textContent = found === 3 && !fine ? 'You found all three. Well spotted.'
      : `You found ${found} of the 3 problems` + (fine ? `, and marked ${fine} that ${fine === 1 ? 'was' : 'were'} fine.` : '.');
  }
  function draw(live) {
    const box = wires.getBoundingClientRect();
    wires.replaceChildren(...pairs.slice(0, drawn).map(([a, b]) => {
      const mid = el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2 - box.top; };
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'), w = box.width, y1 = mid(a), y2 = mid(b);
      p.setAttribute('d', `M0 ${y1}C${w / 2} ${y1} ${w / 2} ${y2} ${w} ${y2}`);
      return p;
    }));
    const last = wires.lastElementChild;
    if (live && last && !still.matches) {
      const n = last.getTotalLength();
      last.animate([{ strokeDasharray: n, strokeDashoffset: n }, { strokeDasharray: n, strokeDashoffset: 0 }], { duration: 300, easing: 'ease-out' });
    }
  }
  function step() {
    if (drawn === pairs.length) {
      all('[data-x]', lists).forEach(r => r.classList.add('bad'));
      mark();
      findings.classList.add('on');
      run.textContent = 'Start again';
      run.disabled = false;
      state = 'done';
      return;
    }
    const [a, b] = pairs[drawn++];
    a.classList.add('ok');
    b.classList.add('ok');
    draw(true);
    still.matches ? step() : setTimeout(step, 340);
  }
  run.addEventListener('click', () => {
    if (state === 'done') {
      drawn = 0;
      draw();
      rows.forEach(r => { r.classList.remove('ok', 'bad', 'marked'); $('.pick', r).setAttribute('aria-pressed', 'false'); });
      findings.classList.remove('on');
      run.textContent = 'Click to reconcile';
      state = 'ready';
    } else if (state === 'ready') {
      state = 'running';
      run.disabled = true;
      run.textContent = 'Matching';
      step();
    }
  });
  addEventListener('resize', () => draw());

  /* Career path: a woven ribbon that fills in as you scroll */
  const path = $('#path'), ribbon = $('.ribbon', path), stops = all('li', path), seals = all('.panel .seal');
  let fill;
  function weave() {
    const w = ribbon.clientWidth, len = path.clientHeight, strands = 14;
    let d = '';
    for (let s = 0; s < strands; s++) for (let y = 0; y <= len; y += 7) {
      const x = w / 2 + (w / 2 - 2) * (.45 + .5 * Math.sin(y / 95 + 1)) * Math.sin(y / 46 + s / strands * Math.PI * 2);
      d += (y ? 'L' : 'M') + x.toFixed(1) + ' ' + y;
    }
    ribbon.setAttribute('viewBox', `0 0 ${w} ${len}`);
    ribbon.innerHTML = `<defs><clipPath id="so-far"><rect x="-9" width="${w + 18}" height="0"/></clipPath></defs><path class="faint" d="${d}"/><path clip-path="url(#so-far)" d="${d}"/>`;
    fill = $('rect', ribbon);
    follow();
  }
  function follow() {
    const box = path.getBoundingClientRect(), to = still.matches ? box.height : innerHeight * .68 - box.top;
    fill.setAttribute('height', Math.max(0, Math.min(box.height, to)));
    stops.forEach(li => li.classList.toggle('lit', li.offsetTop + 30 < to));
    if (!still.matches) seals.forEach((s, i) => { s.style.rotate = (i % 2 ? -1 : 1) * scrollY * .06 + 'deg'; });
  }
  weave();
  document.fonts.ready.then(weave);
  addEventListener('resize', weave);
  addEventListener('scroll', follow, { passive: true });

  /* Hours: the saved blocks empty one by one when the row comes into view */
  const cut = row => {
    const gone = all('i', row).slice(+row.dataset.to).reverse();
    gone.forEach((b, n) => still.matches ? b.classList.add('gone') : setTimeout(() => b.classList.add('gone'), 350 + n * 260));
  };
  const watch = 'IntersectionObserver' in window && new IntersectionObserver(seen => seen.forEach(e => {
    if (e.isIntersecting) { watch.unobserve(e.target); cut(e.target); }
  }), { threshold: .7 });
  all('.row').forEach(row => {
    row.innerHTML = '<i></i>'.repeat(+row.dataset.from);
    watch ? watch.observe(row) : cut(row);
  });

  /* Project notes tilt towards the pointer */
  if (!still.matches && matchMedia('(hover: hover)').matches) all('.banknote').forEach(n => {
    n.addEventListener('pointermove', e => {
      const r = n.getBoundingClientRect();
      n.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 14 + 'deg');
      n.style.setProperty('--rx', (.5 - (e.clientY - r.top) / r.height) * 14 + 'deg');
    });
    n.addEventListener('pointerleave', () => { n.style.removeProperty('--rx'); n.style.removeProperty('--ry'); });
  });
})();
