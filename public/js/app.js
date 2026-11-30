/* T2G.occasion — socle commun : shell, panier, curseur, smooth scroll, animations */
(() => {
  const doc = document.documentElement;
  doc.classList.remove('no-js');
  doc.classList.add('js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hasGsap = typeof window.gsap !== 'undefined';
  if (hasGsap && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

  /* ------------------------------ Utils ------------------------------ */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const euro = cents => (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: cents % 100 ? 2 : 0 });
  const years = p => p.yearFrom === p.yearTo ? `${p.yearFrom}` : `${p.yearFrom}–${p.yearTo}`;
  const ARROW = '<svg class="arrow" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M1 8h13M9 3l5 5-5 5"/></svg>';
  const label = t => `<span class="btn-label"><span>${t}</span><span aria-hidden="true">${t}</span></span>`;
  const api = async (url, opts = {}) => {
    const r = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Erreur réseau');
    return data;
  };

  /* ------------------------------ Panier ----------------------------- */
  const Cart = {
    key: 't2g_cart_v1',
    items: [],
    load() { try { this.items = JSON.parse(localStorage.getItem(this.key)) || []; } catch { this.items = []; } },
    save() { try { localStorage.setItem(this.key, JSON.stringify(this.items)); } catch {} renderCart(); },
    add(part, qty = 1) {
      const ex = this.items.find(i => i.id === part.id);
      const max = part.stock || 1;
      if (ex) ex.qty = Math.min(max, ex.qty + qty);
      else this.items.push({ id: part.id, qty: Math.min(max, qty), title: part.title, price: part.price, image: part.images?.[0], brand: part.brand, model: part.model, years: years(part), ref: part.ref, stock: max });
      this.save();
      bumpCount();
      toast(`« ${part.title} » ajouté au panier`);
    },
    set(id, qty) { const it = this.items.find(i => i.id === id); if (!it) return; it.qty = Math.max(1, Math.min(it.stock || 99, qty)); this.save(); },
    remove(id) { this.items = this.items.filter(i => i.id !== id); this.save(); },
    clear() { this.items = []; this.save(); },
    count() { return this.items.reduce((s, i) => s + i.qty, 0); },
    subtotal() { return this.items.reduce((s, i) => s + i.qty * i.price, 0); },
  };
  Cart.load();

  let meta = null;
  const metaReady = api('/api/meta').then(m => (meta = m)).catch(() => null);
  let account = null; // { customer, orders } si un client est connecté
  const accountReady = api('/api/account/me').then(r => (account = r.customer ? r : null)).catch(() => null);

  /* ------------------------------ Shell ------------------------------ */
  const ICONS = {
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>',
    bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M4 8h16l-1.2 13H5.2z"/><path d="M8.5 8V6a3.5 3.5 0 017 0v2"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M5 5l14 14M19 5L5 19"/></svg>',
  };

  function buildShell() {
    const transparent = document.body.dataset.nav === 'transparent';
    const header = document.createElement('div');
    header.innerHTML = `
      <div class="progress"><i></i></div>
      <header class="nav ${transparent ? 'nav--transparent' : ''} is-top on-dark">
        <div class="container nav-inner">
          <button class="nav-menu-btn" data-menu-toggle aria-expanded="false" aria-controls="menu"><span class="burger"><i></i><i></i></span><span data-menu-label>Menu</span></button>
          <a href="/" class="logo" aria-label="T2G.occasion — accueil"><img src="/img/logo-t2g-800.webp" alt="T2G — Vente pièces moto d’occasion" width="800" height="377"></a>
          <div class="nav-right">
            <a class="nav-link" href="/catalogue">Catalogue</a>
            <a class="icon-btn" href="/catalogue#recherche" aria-label="Rechercher">${ICONS.search}</a>
            <a class="icon-btn account-btn" href="/compte" aria-label="Mon compte" data-account-link>${ICONS.user}<span class="account-dot"></span></a>
            <button class="icon-btn" data-cart-open aria-label="Ouvrir le panier">${ICONS.bag}<span class="cart-count">0</span></button>
          </div>
        </div>
      </header>
      <nav class="menu" id="menu" aria-hidden="true">
        <div class="menu-list">
          ${[['/', 'Accueil'], ['/catalogue', 'Catalogue'], ['/#par-moto', 'Par moto'], ['/#categories', 'Catégories'], ['/compte', 'Mon compte'], ['/#contact', 'Contact']]
            .map(([h, t], i) => `<div class="menu-item"><em>0${i + 1}</em><a href="${h}">${t}</a></div>`).join('')}
        </div>
        <div class="menu-side">
          <div><h4 class="t-caption muted" style="margin-bottom:16px">Marques en stock</h4><div class="menu-brands" data-menu-brands></div></div>
          <div class="t-caption muted">Pièces contrôlées · Expédition 48 h · Paiement sécurisé</div>
        </div>
      </nav>
      <div class="drawer-overlay" data-cart-close></div>
      <aside class="drawer" aria-label="Panier" aria-hidden="true">
        <div class="drawer-head"><h2>Panier</h2><button class="icon-btn" data-cart-close aria-label="Fermer">${ICONS.close}</button></div>
        <div class="drawer-body" data-cart-body></div>
        <div class="drawer-foot" data-cart-foot></div>
      </aside>
      <div class="toast" role="status" aria-live="polite"><i></i><span></span></div>
`;
    document.body.prepend(...header.children);

    const footerSlot = $('[data-footer]');
    if (footerSlot) footerSlot.outerHTML = `
      <footer class="footer" id="contact">
        <div class="container">
          <div class="footer-top">
            <div>
              <a href="/" class="logo logo--footer" aria-label="T2G.occasion — accueil"><span class="shine"><img src="/img/logo-t2g-800.webp" alt="T2G — Vente pièces moto d’occasion" width="800" height="377"></span></a>
              <p class="muted t-caption" style="margin-top:16px;max-width:360px">Pièces détachées moto d'occasion, démontées, contrôlées et expédiées par des passionnés.</p>
              <form class="footer-news" data-newsletter novalidate>
                <label for="nl-email" class="footer-news-title">Nouveaux arrivages</label>
                <p class="footer-news-text">Recevez un e-mail dès que de nouvelles pièces sont mises en ligne.</p>
                <div class="footer-news-row">
                  <input id="nl-email" type="email" name="email" required placeholder="Votre adresse e-mail" autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false">
                  <button class="footer-news-btn" type="submit">S'inscrire ${ARROW}</button>
                </div>
                <p class="footer-news-legal">En vous inscrivant, vous acceptez de recevoir nos e-mails d'arrivages. Désinscription en un clic dans chaque e-mail.</p>
                <p class="footer-news-msg" data-nl-msg role="status" aria-live="polite"></p>
              </form>
            </div>
            <div><h4>Boutique</h4><ul><li><a href="/catalogue">Toutes les pièces</a></li><li><a href="/catalogue?sort=recent">Nouveautés</a></li><li><a href="/#par-moto">Recherche par moto</a></li><li><a href="/#categories">Catégories</a></li></ul></div>
            <div><h4>Services</h4><ul><li><a href="/#comment">Comment ça marche</a></li><li><a href="/#comment">Livraison & retours</a></li><li><a href="/#comment">Garantie pièces</a></li></ul></div>
            <div><h4>Contact</h4><ul><li><a href="mailto:contact@t2g-occasion.fr">contact@t2g-occasion.fr</a></li><li><a href="tel:+33000000000">+33 0 00 00 00 00</a></li><li><span class="muted">Lun – Sam · 9h – 18h</span></li></ul></div>
          </div>
          <div class="footer-giant" aria-hidden="true">${'T2G'.split('').map(c => `<span>${c}</span>`).join('')}<span class="dot">.</span>${'OCCASION'.split('').map(c => `<span>${c}</span>`).join('')}</div>
          <div class="footer-bottom"><span>© ${new Date().getFullYear()} T2G.occasion · <a href="/admin" style="color:inherit">Accès gérant</a></span><span>Paiement sécurisé par Stripe · CB · Apple Pay · Google Pay</span></div>
        </div>
      </footer>`;

    accountReady.then(() => {
      const a = $('[data-account-link]');
      if (!a || !account) return;
      a.classList.add('is-logged');
      a.setAttribute('aria-label', 'Mon compte — ' + account.customer.firstName);
      a.title = 'Connecté : ' + account.customer.firstName;
      renderCart();
    });
    metaReady.then(m => {
      if (!m) return;
      $('[data-menu-brands]').innerHTML = m.brands.map(b => `<a href="/catalogue?brand=${encodeURIComponent(b.name)}">${esc(b.name)} <span class="muted">${b.count}</span></a>`).join('');
    });
  }

  /* ------------------------------ Menu ------------------------------- */
  function initMenu() {
    const btn = $('[data-menu-toggle]');
    const menu = $('#menu');
    let open = false;
    const toggle = force => {
      open = force ?? !open;
      doc.classList.toggle('is-menu-open', open);
      btn.setAttribute('aria-expanded', open);
      menu.setAttribute('aria-hidden', !open);
      $('[data-menu-label]').textContent = open ? 'Fermer' : 'Menu';
      open ? lenis?.stop() : lenis?.start();
      if (hasGsap && !reduce) {
        if (open) {
          gsap.set(menu, { visibility: 'visible' });
          gsap.to(menu, { clipPath: 'inset(0 0 0% 0)', duration: .9, ease: 'expo.inOut' });
          gsap.fromTo($$('.menu-item a', menu), { yPercent: 110 }, { yPercent: 0, duration: 1, ease: 'expo.out', stagger: .06, delay: .35 });
          gsap.fromTo($$('.menu-side > *', menu), { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: .8, stagger: .1, delay: .5 });
        } else {
          gsap.to(menu, { clipPath: 'inset(0 0 100% 0)', duration: .8, ease: 'expo.inOut', onComplete: () => gsap.set(menu, { visibility: 'hidden' }) });
        }
      } else {
        menu.style.visibility = open ? 'visible' : 'hidden';
        menu.style.clipPath = open ? 'inset(0 0 0 0)' : 'inset(0 0 100% 0)';
      }
    };
    btn.addEventListener('click', () => toggle());
    $$('a', menu).forEach(a => a.addEventListener('click', () => toggle(false)));
    addEventListener('keydown', e => { if (e.key === 'Escape') { toggle(false); closeCart(); } });
  }

  /* ----------------------------- Panier UI --------------------------- */
  function openCart() { doc.classList.add('is-cart-open'); $('.drawer').setAttribute('aria-hidden', 'false'); lenis?.stop(); }
  function closeCart() { if (!doc.classList.contains('is-cart-open')) return; doc.classList.remove('is-cart-open'); $('.drawer').setAttribute('aria-hidden', 'true'); if (!doc.classList.contains('is-menu-open')) lenis?.start(); }
  function bumpCount() { const c = $('.cart-count'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }

  function renderCart() {
    const count = Cart.count();
    const c = $('.cart-count');
    if (!c) return;
    c.textContent = count;
    c.classList.toggle('has-items', count > 0);
    const body = $('[data-cart-body]'), foot = $('[data-cart-foot]');
    if (!Cart.items.length) {
      body.innerHTML = `<div class="drawer-empty"><p class="t-h-sm">Votre panier est vide</p><a href="/catalogue" class="btn btn-outline">${label('Parcourir le catalogue')}${ARROW}</a></div>`;
      foot.innerHTML = '';
      return;
    }
    body.innerHTML = Cart.items.map(i => `
      <div class="drawer-item" data-id="${esc(i.id)}">
        <a href="/piece?id=${esc(i.id)}"><img src="${esc(i.image)}" alt=""></a>
        <div>
          <p>${esc(i.brand)} ${esc(i.model)} · ${esc(i.years)}</p>
          <h3>${esc(i.title)}</h3>
          <div class="qty"><button data-q="-1" aria-label="Moins">−</button><input value="${i.qty}" inputmode="numeric" aria-label="Quantité"><button data-q="1" aria-label="Plus">+</button></div><br>
          <button class="remove" data-remove>Retirer</button>
        </div>
        <div class="price">${euro(i.price * i.qty)}</div>
      </div>`).join('');
    const sub = Cart.subtotal();
    const ship = meta?.shipping || { cents: 990, freeFrom: 15000 };
    const shipping = sub >= ship.freeFrom ? 0 : ship.cents;
    const left = Math.max(0, ship.freeFrom - sub);
    foot.innerHTML = `
      <div class="line"><span>Sous-total</span><span>${euro(sub)}</span></div>
      <div class="line"><span>Livraison</span><span>${shipping ? euro(shipping) : 'Offerte'}</span></div>
      <div class="ship-meter"><i style="transform:scaleX(${Math.min(1, sub / ship.freeFrom)})"></i></div>
      <p class="note">${left ? `Plus que ${euro(left)} pour la livraison offerte.` : 'Livraison offerte sur votre commande.'}</p>
      <div class="line total"><span>Total</span><span>${euro(sub + shipping)}</span></div>
      <button class="btn btn-giallo btn-block" data-checkout>${label('Payer en ligne')}${ARROW}</button>
      <p class="note">Paiement 100 % sécurisé par Stripe — carte bancaire, Apple Pay, Google Pay.</p>
      ${account
        ? `<p class="note">Commande rattachée à votre compte (${esc(account.customer.email)}).</p>`
        : `<p class="note"><a href="/compte" style="text-decoration:underline">Connectez-vous ou créez un compte</a> pour suivre vos commandes (facultatif).</p>`}`;
  }

  async function checkout(items, btn) {
    try {
      if (btn) { btn.disabled = true; btn.querySelector('.btn-label span').textContent = 'Redirection…'; }
      const { url } = await api('/api/checkout', { method: 'POST', body: JSON.stringify({ items: items.map(i => ({ id: i.id, qty: i.qty })) }) });
      location.href = url;
    } catch (e) {
      toast(e.message);
      if (btn) { btn.disabled = false; btn.querySelector('.btn-label span').textContent = 'Payer en ligne'; }
    }
  }

  /* --------------------- Inscription aux nouveaux arrivages --------------------- */
  function initNewsletter() {
    const f = $('[data-newsletter]');
    if (!f) return;
    const out = $('[data-nl-msg]', f), btn = $('button', f);
    const say = (text, ok) => { out.textContent = text; out.className = 'footer-news-msg ' + (ok ? 'ok' : 'err'); };
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const email = f.email.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return say('Saisissez une adresse e-mail valide.', false);
      btn.disabled = true;
      try {
        const r = await api('/api/newsletter', { method: 'POST', body: JSON.stringify({ email }) });
        say(r.already ? 'Vous êtes déjà inscrit : vous serez prévenu des prochains arrivages.' : 'C\'est noté ! Vous serez prévenu dès les prochains arrivages.', true);
        f.reset();
      } catch (err) { say(err.message, false); }
      btn.disabled = false;
    });
  }

  function initCart() {
    renderCart();
    metaReady.then(renderCart);
    document.addEventListener('click', e => {
      if (e.target.closest('[data-cart-open]')) { e.preventDefault(); openCart(); }
      if (e.target.closest('[data-cart-close]')) closeCart();
      const item = e.target.closest('.drawer-item');
      if (item) {
        const id = item.dataset.id;
        const q = e.target.closest('[data-q]');
        if (q) Cart.set(id, Cart.items.find(i => i.id === id).qty + Number(q.dataset.q));
        if (e.target.closest('[data-remove]')) Cart.remove(id);
      }
      const co = e.target.closest('[data-checkout]');
      if (co) checkout(Cart.items, co);
    });
    document.addEventListener('change', e => {
      const item = e.target.closest('.drawer-item');
      if (item && e.target.matches('input')) Cart.set(item.dataset.id, parseInt(e.target.value, 10) || 1);
    });
    addEventListener('storage', e => { if (e.key === Cart.key) { Cart.load(); renderCart(); } });
  }

  /* ------------------------------ Toast ------------------------------ */
  let toastTimer;
  function toast(msg) {
    const t = $('.toast');
    $('span', t).textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('is-on'), 3200);
  }

  /* --------------------------- Smooth scroll ------------------------- */
  let lenis = null;
  function initScroll() {
    if (!reduce && window.Lenis) {
      lenis = new Lenis({ lerp: .085, wheelMultiplier: 1 });
      if (hasGsap && window.ScrollTrigger) {
        lenis.on('scroll', ScrollTrigger.update);
        gsap.ticker.add(t => lenis.raf(t * 1000));
        gsap.ticker.lagSmoothing(0);
      } else {
        const raf = t => { lenis.raf(t); requestAnimationFrame(raf); };
        requestAnimationFrame(raf);
      }
      $$('a[href^="#"], a[href^="/#"]').forEach(a => a.addEventListener('click', e => {
        const hash = a.getAttribute('href').replace(/^\//, '');
        if (a.getAttribute('href').startsWith('/#') && location.pathname !== '/') return;
        const target = hash.length > 1 && $(hash);
        if (target) { e.preventDefault(); lenis.scrollTo(target, { offset: -64, duration: 1.6 }); }
      }));
    }
    const nav = $('.nav'), bar = $('.progress i');
    let last = 0;
    const onScroll = () => {
      const y = scrollY;
      nav.classList.toggle('is-top', y < 40);
      nav.classList.toggle('is-hidden', y > last && y > 400 && !doc.classList.contains('is-menu-open'));
      last = y;
      const max = document.body.scrollHeight - innerHeight;
      bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    };
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* --------------------------- Magnétisme ---------------------------- */
  function magnetic(root = document) {
    if (!fine || reduce) return;
    $$('[data-magnetic]', root).forEach(el => {
      if (el._mag) return; el._mag = true;
      const s = Number(el.dataset.magnetic) || .3;
      el.addEventListener('mousemove', e => {
        const r = el.getBoundingClientRect();
        el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * s}px, ${(e.clientY - r.top - r.height / 2) * s}px)`;
      });
      el.addEventListener('mouseleave', () => { el.style.transition = 'transform .6s cubic-bezier(.16,1,.3,1)'; el.style.transform = ''; setTimeout(() => (el.style.transition = ''), 600); });
    });
  }

  /* ---------------------------- Split text --------------------------- */
  function split(el, { chars = true } = {}) {
    if (el._split) return el._split;
    const lines = el.innerHTML.split(/<br\s*\/?>/i);
    el.innerHTML = lines.map(line => {
      const tmp = document.createElement('div'); tmp.innerHTML = line;
      const wrapNode = node => {
        if (node.nodeType === 3) {
          return node.textContent.split(/(\s+)/).map(w => {
            if (!w.trim()) return w ? ' ' : '';
            return chars ? `<span class="split-word">${[...w].map(ch => `<span class="split-char">${esc(ch)}</span>`).join('')}</span>` : `<span class="split-word"><span class="split-char">${esc(w)}</span></span>`;
          }).join('');
        }
        if (node.nodeType === 1) { const clone = node.cloneNode(false); clone.innerHTML = [...node.childNodes].map(wrapNode).join(''); return clone.outerHTML; }
        return '';
      };
      return `<span class="split-line">${[...tmp.childNodes].map(wrapNode).join('')}</span>`;
    }).join('');
    el._split = $$('.split-char', el);
    return el._split;
  }

  /* -------------------------- Animations scroll ---------------------- */
  function animate(root = document) {
    if (!hasGsap || reduce) { $$('[data-reveal]', root).forEach(el => (el.style.opacity = 1)); $$('.reveal-img', root).forEach(el => (el.style.clipPath = 'none')); return; }
    $$('[data-split]', root).forEach(el => {
      if (el._anim) return; el._anim = true;
      const chars = split(el, { chars: el.dataset.split !== 'words' });
      gsap.fromTo(chars, { yPercent: 115, rotate: 6 }, {
        yPercent: 0, rotate: 0, duration: 1.2, ease: 'expo.out', stagger: el.dataset.split === 'words' ? .06 : .018,
        scrollTrigger: { trigger: el, start: 'top 88%' },
      });
    });
    $$('[data-reveal]', root).forEach(el => {
      if (el._anim) return; el._anim = true;
      gsap.fromTo(el, { opacity: 0, y: 48 }, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', delay: Number(el.dataset.delay || 0), scrollTrigger: { trigger: el, start: 'top 90%' } });
    });
    $$('[data-stagger]', root).forEach(group => {
      if (group._anim) return; group._anim = true;
      const kids = [...group.children];
      gsap.fromTo(kids, { opacity: 0, y: 64 }, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: .08, scrollTrigger: { trigger: group, start: 'top 85%' } });
    });
    $$('.reveal-img', root).forEach(el => {
      if (el._anim) return; el._anim = true;
      const img = $('img', el);
      gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 88%' } })
        .to(el, { clipPath: 'inset(0% 0 0 0)', duration: 1.3, ease: 'expo.inOut' })
        .fromTo(img, { scale: 1.4 }, { scale: 1, duration: 1.6, ease: 'expo.out' }, 0);
    });
    $$('[data-parallax]', root).forEach(el => {
      if (el._anim) return; el._anim = true;
      gsap.to(el, { yPercent: Number(el.dataset.parallax) * 100, ease: 'none', scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
    $$('[data-count]', root).forEach(el => {
      if (el._anim) return; el._anim = true;
      const end = Number(el.dataset.count); const o = { v: 0 };
      gsap.to(o, { v: end, duration: 2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 90%' }, onUpdate: () => (el.firstChild.nodeValue = Math.round(o.v).toLocaleString('fr-FR')) });
    });
  }

  /* --------------------------- Cartes pièces ------------------------- */
  function cardHTML(p) {
    return `
      <article class="card" data-id="${esc(p.id)}">
        <div class="card-media" data-cursor="view" data-cursor-label="Voir">
          <span class="card-tag">${esc(p.condition)}</span>
          <img src="${esc(p.images[0])}" alt="${esc(p.title)} ${esc(p.brand)} ${esc(p.model)}" loading="lazy">
          <a class="card-link-overlay" href="/piece?id=${esc(p.id)}" aria-label="${esc(p.title)}"></a>
          <div class="card-quick">
            <a href="/piece?id=${esc(p.id)}">Détails</a>
            <button data-add="${esc(p.id)}">+ Panier</button>
          </div>
        </div>
        <div class="card-body">
          <div class="card-meta"><span>${esc(p.ref)}</span><span>${esc(p.category)}</span></div>
          <h3 class="card-title"><a href="/piece?id=${esc(p.id)}">${esc(p.title)}</a></h3>
          <div class="card-price">${euro(p.price)}</div>
          <div class="card-fit">${esc(p.brand)} ${esc(p.model)} · ${years(p)}</div>
        </div>
      </article>`;
  }
  const partCache = new Map();
  function bindCards(root, parts) {
    parts.forEach(p => partCache.set(p.id, p));
    $$('.card', root).forEach(card => {
      if (card._b) return; card._b = true;
      const media = $('.card-media', card);
      if (fine && !reduce) {
        media.addEventListener('mousemove', e => {
          const r = media.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
          media.style.setProperty('--gx', px * 100 + '%'); media.style.setProperty('--gy', py * 100 + '%');
          media.style.transform = `perspective(800px) rotateY(${(px - .5) * 8}deg) rotateX(${(.5 - py) * 8}deg)`;
        });
        media.addEventListener('mouseleave', () => { media.style.transition = 'transform .8s cubic-bezier(.16,1,.3,1)'; media.style.transform = ''; setTimeout(() => (media.style.transition = ''), 800); });
      }
    });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-add]');
    if (!b) return;
    e.preventDefault();
    const p = partCache.get(b.dataset.add);
    if (p) { Cart.add(p); flyToCart(b.closest('.card')?.querySelector('img')); }
  });
  function flyToCart(img) {
    if (!img || !hasGsap || reduce) return;
    const target = $('[data-cart-open]').getBoundingClientRect();
    const r = img.getBoundingClientRect();
    const ghost = img.cloneNode();
    Object.assign(ghost.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', zIndex: 300, objectFit: 'cover', pointerEvents: 'none' });
    document.body.appendChild(ghost);
    gsap.to(ghost, { left: target.left + target.width / 2 - 10, top: target.top + target.height / 2 - 10, width: 20, height: 20, opacity: .3, duration: .9, ease: 'expo.inOut', onComplete: () => ghost.remove() });
  }

  /* --------------------------- Préchargeur --------------------------- */
  function preloader() {
    const pl = $('.preloader');
    if (!pl) return Promise.resolve();
    if (!hasGsap || reduce || sessionStorage.getItem('t2g_seen')) { pl.classList.add('is-done'); return Promise.resolve(); }
    try { sessionStorage.setItem('t2g_seen', '1'); } catch {}
    return new Promise(res => {
      const n = { v: 0 }; const count = $('.preloader-count', pl);
      gsap.timeline({ onComplete: () => { pl.classList.add('is-done'); res(); } })
        .fromTo($('.preloader-logo img', pl), { clipPath: 'inset(0 100% 0 0)', x: -40 }, { clipPath: 'inset(0 0% 0 0)', x: 0, duration: 1.3, ease: 'expo.inOut' }, 0)
        .to($('.preloader-bar i', pl), { scaleX: 1, duration: 1.4, ease: 'power2.inOut' }, .1)
        .to(n, { v: 100, duration: 1.4, ease: 'power2.inOut', onUpdate: () => (count.textContent = String(Math.round(n.v)).padStart(3, '0')) }, .1)
        .to($('.preloader-logo img', pl), { clipPath: 'inset(0 0 0 100%)', x: 40, duration: .8, ease: 'expo.in' }, 1.6)
        .to(pl, { clipPath: 'inset(0 0 100% 0)', duration: 1, ease: 'expo.inOut' }, 1.9);
    });
  }

  /* ------------------------------ Boot ------------------------------- */
  buildShell();
  initMenu();
  initCart();
  initNewsletter();
  initScroll();
  const ready = preloader();
  ready.then(() => { magnetic(); animate(); });

  window.T2G = { $, $$, esc, euro, years, api, ARROW, label, Cart, meta: () => meta, metaReady, toast, split, animate, magnetic, cardHTML, bindCards, checkout, ready, reduce, fine, hasGsap, lenis: () => lenis, flyToCart, openCart, account: () => account, accountReady };
})();
