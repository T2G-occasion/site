/* Accueil : héros cinématique, marquee, manifeste, recherche par moto, scroll horizontal */
(() => {
  const { $, $$, esc, api, cardHTML, bindCards, animate, metaReady, split, reduce, fine, hasGsap } = T2G;
  const anim = hasGsap && !reduce;

  /* ---------- Disque de frein : génération des perçages ---------- */
  const holes = $('[data-disc-holes]'), spokes = $('[data-disc-spokes]');
  const NS = 'http://www.w3.org/2000/svg';
  for (let ring = 0; ring < 3; ring++) {
    const n = 18, r = 180 + ring * 34;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * .18;
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', 300 + Math.cos(a) * r); c.setAttribute('cy', 300 + Math.sin(a) * r); c.setAttribute('r', 7);
      holes.appendChild(c);
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', 300 + Math.cos(a) * 104); c.setAttribute('cy', 300 + Math.sin(a) * 104); c.setAttribute('r', 12);
    holes.appendChild(c);
    const p = document.createElementNS(NS, 'path');
    const x1 = 300 + Math.cos(a) * 150, y1 = 300 + Math.sin(a) * 150, x2 = 300 + Math.cos(a + .35) * 262, y2 = 300 + Math.sin(a + .35) * 262;
    p.setAttribute('d', `M${x1} ${y1} Q${300 + Math.cos(a + .1) * 220} ${300 + Math.sin(a + .1) * 220} ${x2} ${y2}`);
    spokes.appendChild(p);
  }

  /* ---------------------------- Spotlight ---------------------------- */
  const hero = $('[data-hero]');
  if (fine) hero.addEventListener('mousemove', e => {
    const r = hero.getBoundingClientRect();
    hero.style.setProperty('--mx', e.clientX - r.left + 'px');
    hero.style.setProperty('--my', e.clientY - r.top + 'px');
    if (anim) {
      const dx = (e.clientX / innerWidth - .5), dy = (e.clientY / innerHeight - .5);
      gsap.to('[data-hero-disc]', { x: dx * -40, y: dy * -30, duration: 1.2, ease: 'power3.out' });
      gsap.to('[data-hero-logo]', { x: dx * 36, y: dy * 28, rotate: dx * 4, duration: 1.2, ease: 'power3.out' });
      gsap.to('[data-hero-giant]', { x: dx * 30, duration: 1.4, ease: 'power3.out' });
    }
  });

  /* ---- Le logo de la barre n'apparaît qu'une fois le grand logo sorti de l'écran ---- */
  const bigLogos = $$('[data-hero-logo], [data-hero-logo-m]');
  if ('IntersectionObserver' in window) {
    const seen = new Map();
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => seen.set(e.target, e.isIntersecting && e.target.offsetParent !== null));
      document.documentElement.classList.toggle('hero-logo-visible', [...seen.values()].some(Boolean));
    }, { rootMargin: '-72px 0px 0px 0px' });
    bigLogos.forEach(l => io.observe(l));
  }

  /* ------------------------------ Intro ------------------------------ */
  const title = $('[data-hero-title]');
  const chars = split(title);
  title._anim = true;
  if (anim) {
    gsap.set(chars, { yPercent: 120 });
    gsap.set('[data-hero-fade], [data-hero-eyebrow]', { opacity: 0, y: 32 });
    gsap.set('[data-hero-logo], [data-hero-logo-m]', { opacity: 0, scale: 1.35, filter: 'blur(16px)' });
    gsap.set('[data-hero-disc]', { opacity: 0, scale: .7, rotate: -90 });
    gsap.set('[data-hero-giant]', { opacity: 0 });
  }
  T2G.ready.then(() => {
    if (!anim) return;
    gsap.timeline({ defaults: { ease: 'expo.out' } })
      .to('[data-hero-disc]', { opacity: 1, scale: 1, rotate: 0, duration: 2.4 }, 0)
      .to('[data-hero-logo], [data-hero-logo-m]', { opacity: 1, scale: 1, filter: 'blur(0px)', duration: 1.6, ease: 'expo.out', clearProps: 'filter' }, .35)
      .to('[data-hero-eyebrow]', { opacity: 1, y: 0, duration: 1 }, .2)
      .to(chars, { yPercent: 0, duration: 1.4, stagger: .025 }, .25)
      .to('[data-hero-giant]', { opacity: 1, duration: 2 }, .6)
      .to('[data-hero-fade]', { opacity: 1, y: 0, duration: 1.2, stagger: .12 }, .9)
      .fromTo('[data-disc-caliper]', { strokeDasharray: 800, strokeDashoffset: 800 }, { strokeDashoffset: 0, duration: 2, ease: 'power2.inOut' }, .8);

    // Rotation continue + accélération au scroll
    const spin = gsap.to('[data-disc-rotor]', { rotate: 360, transformOrigin: '50% 50%', duration: 40, ease: 'none', repeat: -1 });
    ScrollTrigger.create({
      trigger: hero, start: 'top top', end: 'bottom top',
      onUpdate: self => { spin.timeScale(1 + Math.abs(self.getVelocity()) / 120); gsap.to(spin, { timeScale: 1, duration: 1.2, overwrite: true }); },
    });
    gsap.to('[data-hero-title]', { yPercent: -30, opacity: .2, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('[data-hero-disc]', { yPercent: 25, scale: 1.15, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('[data-hero-logo]', { yPercent: -40, scale: .8, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('[data-hero-giant]', { xPercent: -15, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
  });

  /* ----------------------------- Manifeste --------------------------- */
  const man = $('[data-manifesto]');
  man.innerHTML = man.textContent.trim().split(/\s+/).map(w => `<span class="word">${esc(w)}</span>`).join(' ');
  const words = $$('.word', man);
  if (anim) {
    ScrollTrigger.create({
      trigger: man, start: 'top 80%', end: 'bottom 45%', scrub: true,
      onUpdate: self => { const n = Math.round(self.progress * words.length); words.forEach((w, i) => w.classList.toggle('on', i < n)); },
    });
  } else words.forEach(w => w.classList.add('on'));

  /* ------------------------ Données catalogue ------------------------ */
  metaReady.then(meta => {
    if (!meta) return;
    // Chiffres héros
    const tot = $('[data-meta-total]');
    tot.dataset.count = meta.total; tot.textContent = anim ? '0' : meta.total;
    $('[data-meta-brands]').textContent = meta.brands.length;
    if (anim) { const o = { v: 0 }; T2G.ready.then(() => gsap.to(o, { v: meta.total, duration: 2.2, delay: 1, ease: 'power3.out', onUpdate: () => (tot.textContent = Math.round(o.v)) })); }
    tot.removeAttribute('data-count');

    // Marquee
    const track = $('[data-marquee]');
    const names = meta.brands.length ? meta.brands.map(b => b.name) : ['Yamaha', 'Honda', 'Kawasaki', 'Suzuki', 'Ducati', 'BMW', 'KTM', 'Triumph'];
    const block = `<div class="marquee-item">${names.map(n => `<a href="/catalogue?brand=${encodeURIComponent(n)}">${esc(n)}</a><i class="star"></i>`).join('')}</div>`;
    track.innerHTML = block.repeat(4);
    if (anim) {
      const loop = gsap.to(track, { xPercent: -50, duration: 40, ease: 'none', repeat: -1 });
      ScrollTrigger.create({
        onUpdate: self => {
          const v = self.getVelocity() / 300;
          gsap.to(loop, { timeScale: (self.direction || 1) * Math.max(1, Math.abs(v)), duration: .3, overwrite: true });
          gsap.to(track, { skewX: gsap.utils.clamp(-8, 8, -v * 2), duration: .5, overwrite: 'auto' });
        },
      });
      track.addEventListener('mouseenter', () => gsap.to(loop, { timeScale: .2, duration: .6, overwrite: true }));
      track.addEventListener('mouseleave', () => gsap.to(loop, { timeScale: 1, duration: .6, overwrite: true }));
    }

    // Catégories
    const cats = $('[data-cats]');
    cats.innerHTML = meta.categories.filter(c => c.count > 0).concat(meta.categories.filter(c => c.count === 0)).slice(0, 8).map(c => `
      <a class="cat" href="/catalogue?category=${encodeURIComponent(c.name)}">
        <span class="cat-count"><span>${String(c.count).padStart(2, '0')} pièce${c.count > 1 ? 's' : ''}</span><svg class="arrow" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M1 8h13M9 3l5 5-5 5"/></svg></span>
        <span class="cat-name">${esc(c.name)}</span>
      </a>`).join('');
    $$('.cat', cats).forEach(el => el.addEventListener('mouseenter', e => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--cx', e.clientX - r.left + 'px'); el.style.setProperty('--cy', e.clientY - r.top + 'px');
    }));

    initFinder(meta);
    T2G.ready.then(() => { animate(cats.parentElement); if (anim) ScrollTrigger.refresh(); });
  });

  /* ------------------------- Recherche par moto ---------------------- */
  function initFinder(meta) {
    const form = $('[data-finder]');
    const sb = $('#f-brand', form), sm = $('#f-model', form), sy = $('#f-year', form), out = $('[data-finder-result]');
    sb.innerHTML = '<option value="">Choisir une marque</option>' + meta.brands.map(b => `<option>${esc(b.name)}</option>`).join('');
    const setStep = (sel, on) => sel.closest('.finder-step').classList.toggle('is-set', on);
    const update = async () => {
      setStep(sb, !!sb.value); setStep(sm, !!sm.value); setStep(sy, !!sy.value);
      if (!sb.value) { out.textContent = 'Commencez par choisir une marque.'; return; }
      const qs = new URLSearchParams({ brand: sb.value, ...(sm.value && { model: sm.value }), ...(sy.value && { year: sy.value }), limit: 1 });
      const { total } = await api('/api/parts?' + qs);
      out.innerHTML = `<b>${total}</b> pièce${total > 1 ? 's' : ''} compatible${total > 1 ? 's' : ''} ${esc(sb.value)} ${esc(sm.value)} ${esc(sy.value)}`;
      if (anim) gsap.fromTo(out, { opacity: 0, x: -12 }, { opacity: 1, x: 0, duration: .5 });
    };
    sb.addEventListener('change', () => {
      const b = meta.brands.find(x => x.name === sb.value);
      sm.innerHTML = '<option value="">Tous les modèles</option>' + (b ? b.models.map(m => `<option>${esc(m.name)}</option>`).join('') : '');
      sm.disabled = !b; sy.innerHTML = '<option value="">Toutes les années</option>'; sy.disabled = true;
      update();
    });
    sm.addEventListener('change', () => {
      const m = meta.brands.find(x => x.name === sb.value)?.models.find(x => x.name === sm.value);
      sy.innerHTML = '<option value="">Toutes les années</option>' + (m ? m.years.map(y => `<option>${y}</option>`).join('') : '');
      sy.disabled = !m;
      update();
    });
    sy.addEventListener('change', update);
    form.addEventListener('submit', e => {
      e.preventDefault();
      const qs = new URLSearchParams();
      if (sb.value) qs.set('brand', sb.value);
      if (sm.value) qs.set('model', sm.value);
      if (sy.value) qs.set('year', sy.value);
      location.href = '/catalogue' + (qs.toString() ? '?' + qs : '');
    });
  }

  /* ---------------------------- Arrivages ---------------------------- */
  api('/api/parts?limit=8&sort=recent').then(({ parts }) => {
    const grid = $('[data-latest]');
    grid.innerHTML = parts.map(cardHTML).join('');
    grid.setAttribute('data-stagger', '');
    bindCards(grid, parts);
    T2G.ready.then(() => { animate(grid.parentElement); if (anim) ScrollTrigger.refresh(); });
  }).catch(() => {});

  /* ---------------------- Scroll horizontal épinglé ------------------ */
  T2G.ready.then(() => {
    if (!anim || innerWidth <= 720) return;
    const pin = $('[data-hpin]'), track = $('[data-htrack]');
    const dist = () => track.scrollWidth - innerWidth;
    gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: {
        trigger: pin, start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 1, invalidateOnRefresh: true,
        onUpdate: self => gsap.set('[data-hprogress]', { scaleX: self.progress }),
      },
    });
    $$('.step', track).forEach((s, i) => gsap.fromTo(s, { rotate: 4, y: 60 }, { rotate: 0, y: 0, duration: 1, ease: 'expo.out', delay: i * .05, scrollTrigger: { trigger: pin, start: 'top 60%' } }));
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
  });
  addEventListener('load', () => anim && ScrollTrigger.refresh());
})();
