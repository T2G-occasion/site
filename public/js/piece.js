/* Fiche pièce : galerie zoom, achat direct, pièces liées */
(() => {
  const { $, $$, esc, euro, years, api, ARROW, label, Cart, cardHTML, bindCards, animate, split, checkout, reduce, hasGsap, fine } = T2G;
  const anim = hasGsap && !reduce;
  const id = new URLSearchParams(location.search).get('id');
  const root = $('[data-product]');

  if (!id) { location.replace('/catalogue'); return; }

  api('/api/parts/' + encodeURIComponent(id)).then(({ part: p, related }) => {
    document.title = `${p.title} ${p.brand} ${p.model} — T2G.occasion`;
    const sold = p.sold;
    root.innerHTML = `
      <div class="gallery">
        <div class="gallery-main" data-zoom data-cursor="view" data-cursor-label="Zoom"><img src="${esc(p.images[0])}" alt="${esc(p.title)}"></div>
        ${p.images.length > 1 ? `<div class="gallery-thumbs">${p.images.map((src, i) => `<button class="${i ? '' : 'is-active'}" data-thumb="${esc(src)}" aria-label="Photo ${i + 1}"><img src="${esc(src)}" alt=""></button>`).join('')}</div>` : ''}
      </div>
      <div class="product-info">
        <div>
          <nav class="breadcrumb" aria-label="Fil d'Ariane">
            <a href="/catalogue">Catalogue</a><span>/</span>
            <a href="/catalogue?brand=${encodeURIComponent(p.brand)}">${esc(p.brand)}</a><span>/</span>
            <a href="/catalogue?brand=${encodeURIComponent(p.brand)}&model=${encodeURIComponent(p.model)}">${esc(p.model)}</a>
          </nav>
          <div class="product-ref"><span>Réf. ${esc(p.ref)}</span><span>${esc(p.category)}</span></div>
          <h1 class="t-display" data-ptitle style="margin-top:8px">${esc(p.title)}</h1>
          <p class="t-sub muted" style="margin-top:8px">${esc(p.brand)} ${esc(p.model)} · ${years(p)}</p>
        </div>
        <div class="product-price" data-pfade>${euro(p.price)} <small>TTC · ${sold ? 'Vendu' : p.stock > 1 ? p.stock + ' en stock' : 'Pièce unique'}</small></div>
        ${sold ? `<p class="t-h-sm">Cette pièce a trouvé preneur.</p>` : `
        <div class="buy" data-pfade>
          ${p.stock > 1 ? `<div class="qty"><button data-pq="-1" aria-label="Moins">−</button><input data-pqty value="1" inputmode="numeric" aria-label="Quantité"><button data-pq="1" aria-label="Plus">+</button></div>` : ''}
          <div class="buy-row">
            <button class="btn btn-outline" data-padd>${label('Ajouter au panier')}${ARROW}</button>
            <button class="btn btn-giallo" data-pbuy data-magnetic=".15">${label('Acheter maintenant')}${ARROW}</button>
          </div>
        </div>`}
        <dl class="spec" data-pfade>
          <div><dt>Marque</dt><dd>${esc(p.brand)}</dd></div>
          <div><dt>Modèle</dt><dd>${esc(p.model)}</dd></div>
          <div><dt>Années compatibles</dt><dd>${years(p)}</dd></div>
          ${p.compat ? `<div><dt>Autres compatibilités</dt><dd>${esc(p.compat)}</dd></div>` : ''}
          <div><dt>État</dt><dd>${esc(p.condition)}</dd></div>
          ${p.mileage ? `<div><dt>Km moto donneuse</dt><dd>${p.mileage.toLocaleString('fr-FR')} km</dd></div>` : ''}
          <div><dt>Catégorie</dt><dd>${esc(p.category)}</dd></div>
        </dl>
        ${p.description ? `<p class="product-desc" data-pfade>${esc(p.description).replace(/\n/g, '<br>')}</p>` : ''}
        <div class="reassure" data-pfade>
          <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="3" y="6" width="18" height="13"/><path d="M3 10h18"/></svg>Paiement sécurisé Stripe</div>
          <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M3 7h11v10H3zM14 10h4l3 3v4h-7"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/></svg>Expédition 48 h suivie</div>
          <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>Retour 14 jours</div>
        </div>
      </div>`;

    // Galerie
    const main = $('[data-zoom]'), mainImg = $('img', main);
    $$('[data-thumb]').forEach(b => b.addEventListener('click', () => {
      $$('[data-thumb]').forEach(x => x.classList.toggle('is-active', x === b));
      if (anim) gsap.fromTo(mainImg, { opacity: 0, scale: 1.08 }, { opacity: 1, scale: 1, duration: .8, ease: 'expo.out', onStart: () => (mainImg.src = b.dataset.thumb) });
      else mainImg.src = b.dataset.thumb;
    }));
    if (fine) {
      main.addEventListener('mousemove', e => {
        const r = main.getBoundingClientRect();
        main.style.setProperty('--zx', (e.clientX - r.left) / r.width * 100 + '%');
        main.style.setProperty('--zy', (e.clientY - r.top) / r.height * 100 + '%');
      });
      main.addEventListener('click', () => main.classList.toggle('is-zoom'));
      main.addEventListener('mouseleave', () => main.classList.remove('is-zoom'));
    }

    // Achat
    const qtyEl = $('[data-pqty]');
    const qty = () => Math.max(1, Math.min(p.stock, parseInt(qtyEl?.value, 10) || 1));
    root.addEventListener('click', e => {
      const q = e.target.closest('[data-pq]');
      if (q && qtyEl) qtyEl.value = Math.max(1, Math.min(p.stock, qty() + Number(q.dataset.pq)));
      if (e.target.closest('[data-padd]')) { Cart.add(p, qty()); T2G.flyToCart(mainImg); setTimeout(T2G.openCart, 700); }
      const buy = e.target.closest('[data-pbuy]');
      if (buy) checkout([{ id: p.id, qty: qty() }], buy);
    });

    // Animations d'entrée
    T2G.ready.then(() => {
      T2G.magnetic(root);
      if (anim) {
        gsap.fromTo(main, { clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)', duration: 1.4, ease: 'expo.inOut' });
        gsap.fromTo(mainImg, { scale: 1.4 }, { scale: 1, duration: 1.8, ease: 'expo.out' });
        gsap.fromTo(split($('[data-ptitle]')), { yPercent: 115 }, { yPercent: 0, duration: 1.2, ease: 'expo.out', stagger: .02, delay: .3 });
        gsap.fromTo($$('[data-pfade]'), { opacity: 0, y: 32 }, { opacity: 1, y: 0, duration: 1, ease: 'expo.out', stagger: .08, delay: .5 });
      } else main.style.clipPath = 'none';
    });

    // Liées
    if (related.length) {
      const wrap = $('[data-related-wrap]'); wrap.hidden = false;
      $('[data-related-link]').href = '/catalogue?brand=' + encodeURIComponent(p.brand);
      const g = $('[data-related]');
      g.innerHTML = related.map(cardHTML).join('');
      bindCards(g, related);
      T2G.ready.then(() => { animate(wrap); if (anim) ScrollTrigger.refresh(); });
    }
  }).catch(() => {
    root.innerHTML = `<div class="empty" style="grid-column:1/-1"><p class="t-display">Pièce introuvable</p><p class="muted text-normal">Elle a peut-être déjà été vendue.</p><a class="btn btn-outline" href="/catalogue">${label('Retour au catalogue')}${ARROW}</a></div>`;
  });
})();
