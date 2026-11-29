/* Catalogue : filtres synchronisés à l'URL, grille animée */
(() => {
  const { $, $$, esc, api, cardHTML, bindCards, metaReady, split, reduce, hasGsap } = T2G;
  const anim = hasGsap && !reduce;
  const KEYS = ['q', 'brand', 'model', 'year', 'category', 'condition', 'min', 'max', 'sort'];
  const state = Object.fromEntries(KEYS.map(k => [k, new URLSearchParams(location.search).get(k) || '']));
  const grid = $('[data-grid]');
  const f = k => $(`[data-f="${k}"]`);
  let meta = null, reqId = 0;

  grid.innerHTML = Array.from({ length: 6 }, () => `<div class="card skeleton"><div class="card-media"></div><div class="sk" style="width:60%"></div><div class="sk" style="width:30%"></div></div>`).join('');

  metaReady.then(m => {
    meta = m || { brands: [], categories: [], conditions: [] };
    f('brand').innerHTML = '<option value="">Toutes les marques</option>' + meta.brands.map(b => `<option>${esc(b.name)}</option>`).join('');
    $('[data-chips="category"]').innerHTML = meta.categories.map(c => `<button class="chip ${c.count ? '' : 'is-empty'}" data-chip="category" data-v="${esc(c.name)}">${esc(c.name)} <small>${c.count}</small></button>`).join('');
    $('[data-chips="condition"]').innerHTML = meta.conditions.map(c => `<button class="chip" data-chip="condition" data-v="${esc(c)}">${esc(c)}</button>`).join('');
    syncUI();
    load(true);
  });

  function fillModels() {
    const b = meta.brands.find(x => x.name === state.brand);
    f('model').innerHTML = '<option value="">Tous les modèles</option>' + (b ? b.models.map(m => `<option>${esc(m.name)}</option>`).join('') : '');
    f('model').disabled = !b;
    const m = b?.models.find(x => x.name === state.model);
    f('year').innerHTML = '<option value="">Toutes les années</option>' + (m ? m.years.map(y => `<option>${y}</option>`).join('') : '');
    f('year').disabled = !m;
  }

  function syncUI() {
    fillModels();
    for (const k of ['q', 'brand', 'model', 'year', 'min', 'max']) f(k).value = state[k];
    f('sort').value = state.sort || 'recent';
    $$('[data-chip]').forEach(c => c.classList.toggle('is-active', state[c.dataset.chip] === c.dataset.v));
    const labels = { brand: '', model: '', year: 'Année ', category: '', condition: '', min: 'Min ', max: 'Max ', q: '« ' };
    $('[data-active]').innerHTML = Object.entries(labels).filter(([k]) => state[k]).map(([k, l]) =>
      `<button data-clear="${k}">${esc(l + state[k])}${k === 'q' ? ' »' : ''}${k === 'min' || k === 'max' ? ' €' : ''} <span aria-hidden="true">×</span><span class="sr-only">retirer</span></button>`).join('');
    // Titre + fil d'Ariane
    const title = [state.brand, state.model, state.year].filter(Boolean).join(' ') || state.category || 'Catalogue';
    const h = $('[data-page-title]');
    if (h.dataset.current !== title) {
      h.dataset.current = title; h.textContent = title; h._split = null;
      if (anim) gsap.fromTo(split(h), { yPercent: 110 }, { yPercent: 0, duration: 1, ease: 'expo.out', stagger: .02 });
      document.title = `${title === 'Catalogue' ? 'Catalogue' : 'Pièces ' + title} — T2G.occasion`;
    }
    const crumbs = [['/', 'Accueil'], ['/catalogue', 'Catalogue']];
    if (state.brand) crumbs.push([`/catalogue?brand=${encodeURIComponent(state.brand)}`, state.brand]);
    if (state.model) crumbs.push([`/catalogue?brand=${encodeURIComponent(state.brand)}&model=${encodeURIComponent(state.model)}`, state.model]);
    if (state.year) crumbs.push([null, state.year]);
    $('[data-breadcrumb]').innerHTML = crumbs.map(([u, t], i) => (i === crumbs.length - 1 || !u) ? `<span>${esc(t)}</span>` : `<a href="${u}">${esc(t)}</a>`).join('<span>/</span>');
  }

  function pushURL() {
    const qs = new URLSearchParams(Object.entries(state).filter(([k, v]) => v && !(k === 'sort' && v === 'recent')));
    history.replaceState(null, '', location.pathname + (qs.toString() ? '?' + qs : ''));
  }

  async function load(first = false) {
    const id = ++reqId;
    const qs = new URLSearchParams(Object.entries(state).filter(([, v]) => v));
    const { total, parts } = await api('/api/parts?' + qs);
    if (id !== reqId) return;
    const out = $('[data-count-out]');
    if (anim) { const o = { v: Number(out.textContent) || 0 }; gsap.to(o, { v: total, duration: .8, ease: 'power3.out', onUpdate: () => (out.textContent = Math.round(o.v)) }); }
    else out.textContent = total;
    const applyLabel = total ? `Voir ${total} pièce${total > 1 ? 's' : ''}` : 'Aucune pièce';
    $$('.filters-apply .btn-label span').forEach(s => (s.textContent = applyLabel));
    $('.shop-count small').textContent = total > 1 ? 'pièces' : 'pièce';

    const render = () => {
      grid.innerHTML = parts.length ? parts.map(cardHTML).join('') : `
        <div class="empty" style="grid-column:1/-1">
          <p class="t-h">Aucune pièce ne correspond</p>
          <p class="muted text-normal">Essayez d'élargir la recherche, ou contactez-nous : nous avons peut-être la pièce en cours de démontage.</p>
          <button class="btn btn-outline" data-reset-all><span class="btn-label"><span>Réinitialiser les filtres</span><span aria-hidden="true">Réinitialiser les filtres</span></span></button>
        </div>`;
      bindCards(grid, parts);
      if (anim) {
        gsap.fromTo($$('.card', grid), { opacity: 0, y: 48, clipPath: 'inset(0 0 100% 0)' }, { opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)', duration: 1, ease: 'expo.out', stagger: .05, delay: first ? .2 : 0 });
        ScrollTrigger.refresh();
      }
    };
    if (anim && !first && grid.children.length) gsap.to($$('.card', grid), { opacity: 0, y: -24, duration: .25, stagger: .015, ease: 'power2.in', onComplete: render });
    else render();
  }

  const apply = () => { syncUI(); pushURL(); load(); };
  function openFilters(open) {
    const panel = $('[data-filters]');
    panel.classList.toggle('is-open', open);
    document.documentElement.classList.toggle('filters-open', open);
    document.body.classList.toggle('is-locked', open);
    if (open) { T2G.lenis()?.stop(); panel.scrollTop = 0; }
    else { T2G.lenis()?.start(); const bar = $('.shop-bar'); if (bar && matchMedia('(max-width: 1000px)').matches) scrollTo({ top: bar.getBoundingClientRect().top + scrollY - 88 }); }
  }
  addEventListener('keydown', e => { if (e.key === 'Escape') openFilters(false); });
  matchMedia('(min-width: 1001px)').addEventListener('change', e => { if (e.matches) openFilters(false); });
  let debounce;
  document.addEventListener('input', e => {
    const k = e.target.dataset?.f;
    if (!['q', 'min', 'max'].includes(k)) return;
    clearTimeout(debounce);
    debounce = setTimeout(() => { state[k] = e.target.value.trim(); apply(); }, 300);
  });
  document.addEventListener('change', e => {
    const k = e.target.dataset?.f;
    if (!['brand', 'model', 'year', 'sort'].includes(k)) return;
    state[k] = e.target.value;
    if (k === 'brand') { state.model = ''; state.year = ''; }
    if (k === 'model') state.year = '';
    apply();
  });
  document.addEventListener('click', e => {
    const chip = e.target.closest('[data-chip]');
    if (chip) { const k = chip.dataset.chip; state[k] = state[k] === chip.dataset.v ? '' : chip.dataset.v; apply(); }
    const clr = e.target.closest('[data-clear]');
    if (clr) { const k = clr.dataset.clear; state[k] = ''; if (k === 'brand') state.model = state.year = ''; if (k === 'model') state.year = ''; apply(); }
    if (e.target.closest('[data-reset-moto]')) { state.brand = state.model = state.year = ''; apply(); }
    if (e.target.closest('[data-reset-all]')) { KEYS.forEach(k => (state[k] = '')); apply(); }
    if (e.target.closest('[data-filters-open]')) openFilters(true);
    if (e.target.closest('[data-filters-close]')) openFilters(false);
  });
})();
