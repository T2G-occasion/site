/* Espace client : connexion, création de compte, commandes, informations, sécurité */
(() => {
  const { $, $$, esc, euro, api, ARROW, label, toast } = T2G;
  const root = $('[data-acc]');
  const title = $('[data-acc-title]'), sub = $('[data-acc-sub]');
  const COUNTRIES = [['FR', 'France'], ['BE', 'Belgique'], ['LU', 'Luxembourg'], ['CH', 'Suisse'], ['DE', 'Allemagne'], ['ES', 'Espagne'], ['IT', 'Italie'], ['NL', 'Pays-Bas'], ['PT', 'Portugal']];
  const post = (url, body, method = 'POST') => api(url, { method, body: JSON.stringify(body) });
  const showPw = scope => $$('[data-showpw]', scope).forEach(b => b.addEventListener('click', () => {
    const i = b.previousElementSibling, show = i.type === 'password';
    i.type = show ? 'text' : 'password'; b.textContent = show ? 'Masquer' : 'Afficher';
  }));
  const pwField = (name, lab, ac, extra = '') => `<label>${lab}<span class="pw"><input type="password" name="${name}" autocomplete="${ac}" ${extra}><button type="button" data-showpw>Afficher</button></span></label>`;
  const msg = (el, text, ok = false) => { el.innerHTML = text ? `<p class="${ok ? 'ok' : 'err'}">${esc(text)}</p>` : ''; };
  const fadeIn = el => { if (T2G.hasGsap && !T2G.reduce) gsap.fromTo(el.children, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: .7, ease: 'expo.out', stagger: .06 }); };

  async function boot() {
    const r = await api('/api/account/me').catch(() => ({ customer: null }));
    r.customer ? renderAccount(r) : renderAuth(location.hash === '#inscription' ? 'register' : 'login');
  }

  /* ------------------------- Connexion / inscription ------------------------- */
  function renderAuth(mode = 'login') {
    title.textContent = 'Espace client';
    sub.textContent = 'Connectez-vous ou créez votre compte pour suivre vos commandes.';
    root.innerHTML = `
      <div class="acc-switch" role="tablist">
        <button data-mode="login" class="${mode === 'login' ? 'is-active' : ''}" role="tab">Se connecter</button>
        <button data-mode="register" class="${mode === 'register' ? 'is-active' : ''}" role="tab">Créer un compte</button>
      </div>
      <div class="acc-auth" data-mode-current="${mode}">
        <form class="acc-card form-acc" data-login novalidate>
          <h2 class="t-h">Déjà client ?</h2>
          <label>Adresse e-mail<input type="email" name="email" required autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false"></label>
          ${pwField('password', 'Mot de passe', 'current-password', 'required')}
          <div data-msg></div>
          <button class="btn btn-giallo btn-block">${label('Se connecter')}${ARROW}</button>
          <button type="button" class="link-btn" data-forgot-open>Mot de passe oublié ?</button>
        </form>
        <form class="acc-card form-acc" data-forgot novalidate hidden>
          <h2 class="t-h">Mot de passe oublié</h2>
          <p class="hint">Saisissez l'adresse e-mail de votre compte : nous vous envoyons un lien pour choisir un nouveau mot de passe.</p>
          <label>Adresse e-mail<input type="email" name="email" required autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false"></label>
          <div data-msg></div>
          <button class="btn btn-giallo btn-block">${label('Recevoir le lien')}${ARROW}</button>
          <button type="button" class="link-btn" data-forgot-close>← Retour à la connexion</button>
        </form>
        <form class="acc-card form-acc" data-register novalidate>
          <h2 class="t-h">Nouveau client ?</h2>
          <ul class="acc-perks"><li>Suivi de vos commandes et de leur expédition</li><li>Adresse et e-mail pré-remplis au paiement</li><li>Historique de vos pièces achetées</li></ul>
          <div class="row2">
            <label>Prénom *<input name="firstName" required autocomplete="given-name"></label>
            <label>Nom *<input name="lastName" required autocomplete="family-name"></label>
          </div>
          <label>Adresse e-mail *<input type="email" name="email" required autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false"></label>
          <label>Téléphone<input type="tel" name="phone" autocomplete="tel" inputmode="tel" placeholder="Pour le transporteur (facultatif)"></label>
          ${pwField('password', 'Mot de passe * <span class="hint">8 caractères minimum</span>', 'new-password', 'required minlength="8"')}
          <label class="check"><input type="checkbox" name="consent" required> <span>J'accepte que T2G.occasion utilise mes données pour gérer mon compte et mes commandes. *</span></label>
          <label class="check"><input type="checkbox" name="newsletter"> <span>Je veux être prévenu des nouveaux arrivages (facultatif).</span></label>
          <div data-msg></div>
          <button class="btn btn-giallo btn-block">${label('Créer mon compte')}${ARROW}</button>
        </form>
      </div>`;
    const wrap = $('.acc-auth', root);
    $$('[data-mode]', root).forEach(b => b.addEventListener('click', () => {
      $$('[data-mode]', root).forEach(x => x.classList.toggle('is-active', x === b));
      wrap.dataset.modeCurrent = b.dataset.mode;
      history.replaceState(null, '', b.dataset.mode === 'register' ? '#inscription' : location.pathname);
    }));
    showPw(root);

    const login = $('[data-login]', root);
    const forgot = $('[data-forgot]', root);
    const toggleForgot = open => {
      login.hidden = open; forgot.hidden = !open;
      if (open) { forgot.email.value = login.email.value; msg($('[data-msg]', forgot), ''); $('.btn', forgot).disabled = false; forgot.email.focus(); }
      fadeIn(open ? forgot : login);
    };
    $('[data-forgot-open]', login).addEventListener('click', () => toggleForgot(true));
    $('[data-forgot-close]', forgot).addEventListener('click', () => toggleForgot(false));
    if (location.hash === '#oubli') { history.replaceState(null, '', location.pathname); toggleForgot(true); }
    forgot.addEventListener('submit', async e => {
      e.preventDefault();
      const out = $('[data-msg]', forgot), email = forgot.email.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return msg(out, 'Saisissez une adresse e-mail valide.');
      const btn = $('.btn', forgot); btn.disabled = true;
      try {
        const r = await post('/api/account/forgot', { email });
        out.innerHTML = `<p class="ok">Si un compte existe pour <b>${esc(email)}</b>, vous allez recevoir un e-mail avec un lien valable 1 heure. Pensez à vérifier vos courriers indésirables.</p>`
          + (r.previewLink ? `<p class="ok">Aperçu : aucun e-mail n'est réellement envoyé. <a href="${esc(r.previewLink)}" style="text-decoration:underline">Ouvrir le lien reçu par e-mail</a></p>` : '');
      } catch (err) { msg(out, err.message); btn.disabled = false; }
    });
    login.addEventListener('submit', async e => {
      e.preventDefault();
      const out = $('[data-msg]', login);
      if (!login.email.value || !login.password.value) return msg(out, 'Saisissez votre e-mail et votre mot de passe.');
      const btn = $('.btn', login); btn.disabled = true;
      try {
        await post('/api/account/login', { email: login.email.value, password: login.password.value });
        location.reload();
      } catch (err) { msg(out, err.message); btn.disabled = false; login.password.value = ''; }
    });

    const reg = $('[data-register]', root);
    reg.addEventListener('submit', async e => {
      e.preventDefault();
      const out = $('[data-msg]', reg);
      const missing = ['firstName', 'lastName', 'email', 'password'].filter(k => !reg[k].value.trim());
      if (missing.length) return msg(out, 'Merci de remplir les champs marqués *.');
      if (reg.password.value.length < 8) return msg(out, 'Le mot de passe doit faire au moins 8 caractères.');
      if (!reg.consent.checked) return msg(out, 'Merci de cocher la case d\'utilisation des données.');
      const btn = $('.btn', reg); btn.disabled = true;
      try {
        await post('/api/account/register', {
          firstName: reg.firstName.value, lastName: reg.lastName.value, email: reg.email.value, phone: reg.phone.value,
          password: reg.password.value, consent: true, newsletter: reg.newsletter.checked,
        });
        location.hash = 'bienvenue';
        location.reload();
      } catch (err) { msg(out, err.message); btn.disabled = false; }
    });
    fadeIn(wrap);
  }

  /* -------------------------------- Connecté -------------------------------- */
  function renderAccount({ customer: c, orders }) {
    const welcome = location.hash === '#bienvenue';
    title.textContent = `Bonjour ${c.firstName}`;
    sub.textContent = welcome ? 'Votre compte est créé. Bienvenue chez T2G.occasion !' : c.email;
    if (welcome) history.replaceState(null, '', location.pathname);
    const tab = ['commandes', 'informations', 'securite'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'commandes';
    root.innerHTML = `
      <div class="acc-bar">
        <nav class="acc-tabs" role="tablist">
          <button data-tab="commandes">Mes commandes (${orders.length})</button>
          <button data-tab="informations">Mes informations</button>
          <button data-tab="securite">Sécurité</button>
        </nav>
        <button class="btn btn-outline" data-logout>${label('Se déconnecter')}</button>
      </div>
      <div data-pane></div>`;
    const pane = $('[data-pane]', root);
    const show = t => {
      $$('[data-tab]', root).forEach(b => b.classList.toggle('is-active', b.dataset.tab === t));
      history.replaceState(null, '', '#' + t);
      ({ commandes: paneOrders, informations: paneInfo, securite: paneSecurity })[t](pane, c, orders);
      fadeIn(pane);
    };
    $$('[data-tab]', root).forEach(b => b.addEventListener('click', () => show(b.dataset.tab)));
    window.onhashchange = () => { const t = location.hash.slice(1); if (['commandes', 'informations', 'securite'].includes(t)) show(t); };
    $('[data-logout]', root).addEventListener('click', async () => { await post('/api/account/logout', {}); location.href = '/'; });
    show(tab);
  }

  function paneOrders(pane, c, orders) {
    if (!orders.length) {
      pane.innerHTML = `<div class="empty"><p class="t-h">Aucune commande pour l'instant</p><p class="muted text-normal">Vos achats effectués en étant connecté apparaîtront ici.</p><a href="/catalogue" class="btn btn-giallo">${label('Parcourir le catalogue')}${ARROW}</a></div>`;
      return;
    }
    pane.innerHTML = `<div class="acc-orders">${orders.map(o => `
      <article class="acc-order">
        <header>
          <div><span class="t-h-sm">Commande n° ${esc(o.number)}</span><br><span class="muted t-caption">${new Date(o.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</span></div>
          <span class="pill ${o.shipped ? 'on' : ''}">${o.channel === 'comptoir' ? 'Remise en main propre' : o.shipped ? 'Expédiée' : 'En préparation'}</span>
        </header>
        ${o.channel === 'comptoir' ? '' : `<ol class="acc-steps" aria-label="Avancement">
          <li class="done"><b>Payée</b><span>${new Date(o.date).toLocaleDateString('fr-FR')}</span></li>
          <li class="done"><b>En préparation</b><span>sous 48 h</span></li>
          <li class="${o.shipped ? 'done' : ''}"><b>Expédiée</b><span>${o.shipped ? new Date(o.shippedAt).toLocaleDateString('fr-FR') : 'bientôt'}</span></li>
        </ol>
        ${o.shipped ? `
        <div class="acc-track">
          <div>
            <span class="muted t-caption">${esc(o.shipment?.carrier || 'Transporteur')}</span>
            ${o.shipment?.trackingNumber ? `<span class="acc-tn">${esc(o.shipment.trackingNumber)}</span>` : '<span class="text-normal">Numéro de suivi non communiqué</span>'}
          </div>
          ${o.shipment?.trackingUrl ? `<a class="btn btn-giallo" href="${esc(o.shipment.trackingUrl)}" target="_blank" rel="noopener">${label('Suivre mon colis')}${ARROW}</a>` : ''}
        </div>` : `<p class="text-normal muted" style="font-size:14px">Nous préparons votre colis. Vous recevrez un e-mail avec le numéro de suivi dès l'expédition.</p>`}`}
        <ul>${o.items.map(i => `<li><span>${esc(i.title)} <span class="muted">· ${esc(i.ref)}${i.qty > 1 ? ' × ' + i.qty : ''}</span></span><span>${euro(i.price * i.qty)}</span></li>`).join('')}</ul>
        <footer><span class="muted">Livraison ${o.shipping ? euro(o.shipping) : 'offerte'}</span><span class="t-h-sm">${euro(o.total)}</span></footer>
        ${o.invoiceNumber || o.creditNumber ? `<div class="acc-docs">
          ${o.invoiceNumber ? `<button type="button" class="link-btn" data-doc="facture" data-num="${esc(o.number)}" data-file="Facture-${esc(o.invoiceNumber)}.pdf">Télécharger la facture ${esc(o.invoiceNumber)} (PDF)</button>` : ''}
          ${o.creditNumber ? `<button type="button" class="link-btn" data-doc="avoir" data-num="${esc(o.number)}" data-file="Avoir-${esc(o.creditNumber)}.pdf">Télécharger l'avoir ${esc(o.creditNumber)} (PDF)</button>` : ''}
        </div>` : ''}
      </article>`).join('')}</div>`;
    pane.addEventListener('click', async e => {
      const b = e.target.closest('[data-doc]'); if (!b) return;
      try {
        const r = await fetch(`/api/account/orders/${encodeURIComponent(b.dataset.num)}/${b.dataset.doc}.pdf`);
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Téléchargement impossible');
        const href = URL.createObjectURL(await r.blob());
        const a = Object.assign(document.createElement('a'), { href, download: b.dataset.file });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(href), 4000);
      } catch (err) { toast(err.message); }
    });
  }

  function paneInfo(pane, c) {
    const a = c.address || {};
    pane.innerHTML = `
      <form class="acc-card form-acc wide" data-info novalidate>
        <h2 class="t-h">Mes informations</h2>
        <div class="row2">
          <label>Prénom *<input name="firstName" value="${esc(c.firstName)}" autocomplete="given-name"></label>
          <label>Nom *<input name="lastName" value="${esc(c.lastName)}" autocomplete="family-name"></label>
        </div>
        <div class="row2">
          <label>Adresse e-mail *<input type="email" name="email" value="${esc(c.email)}" autocomplete="email" autocapitalize="none"></label>
          <label>Téléphone<input type="tel" name="phone" value="${esc(c.phone)}" autocomplete="tel"></label>
        </div>
        <h3 class="t-h-sm" style="margin-top:16px">Adresse de livraison</h3>
        <label>Adresse<input name="line1" value="${esc(a.line1)}" autocomplete="address-line1" placeholder="N° et rue"></label>
        <label>Complément<input name="line2" value="${esc(a.line2)}" autocomplete="address-line2" placeholder="Bâtiment, étage… (facultatif)"></label>
        <div class="row3">
          <label>Code postal<input name="postal_code" value="${esc(a.postal_code)}" autocomplete="postal-code" inputmode="numeric"></label>
          <label>Ville<input name="city" value="${esc(a.city)}" autocomplete="address-level2"></label>
          <label>Pays<select name="country" autocomplete="country">${COUNTRIES.map(([k, n]) => `<option value="${k}" ${(a.country || 'FR') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        </div>
        <label class="check"><input type="checkbox" name="newsletter" ${c.newsletter ? 'checked' : ''}> <span>Me prévenir des nouveaux arrivages</span></label>
        <div data-msg></div>
        <div><button class="btn btn-giallo">${label('Enregistrer')}${ARROW}</button></div>
      </form>`;
    const f = $('[data-info]', pane);
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const out = $('[data-msg]', f);
      try {
        const r = await post('/api/account/profile', {
          firstName: f.firstName.value, lastName: f.lastName.value, email: f.email.value, phone: f.phone.value, newsletter: f.newsletter.checked,
          address: { line1: f.line1.value, line2: f.line2.value, postal_code: f.postal_code.value, city: f.city.value, country: f.country.value },
        }, 'PUT');
        Object.assign(c, r.customer);
        title.textContent = `Bonjour ${c.firstName}`; sub.textContent = c.email;
        msg(out, 'Informations enregistrées.', true);
      } catch (err) { msg(out, err.message); }
    });
  }

  function paneSecurity(pane) {
    pane.innerHTML = `
      <div class="acc-grid">
        <form class="acc-card form-acc" data-pass novalidate>
          <h2 class="t-h">Changer de mot de passe</h2>
          ${pwField('current', 'Mot de passe actuel', 'current-password')}
          ${pwField('password', 'Nouveau mot de passe <span class="hint">8 caractères minimum</span>', 'new-password')}
          <label>Confirmer le nouveau mot de passe<input type="password" name="password2" autocomplete="new-password"></label>
          <div data-msg></div>
          <div><button class="btn btn-giallo">${label('Mettre à jour')}${ARROW}</button></div>
        </form>
        <form class="acc-card form-acc danger" data-delete novalidate>
          <h2 class="t-h">Supprimer mon compte</h2>
          <p class="text-normal muted">Vos informations personnelles seront effacées. Les factures de vos commandes passées sont conservées pour la comptabilité.</p>
          ${pwField('password', 'Mot de passe', 'current-password')}
          <div data-msg></div>
          <div><button class="btn btn-outline" data-del>${label('Supprimer définitivement')}</button></div>
        </form>
      </div>`;
    showPw(pane);
    const f = $('[data-pass]', pane);
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const out = $('[data-msg]', f);
      if (f.password.value !== f.password2.value) return msg(out, 'Les deux nouveaux mots de passe ne correspondent pas.');
      try { await post('/api/account/password', { current: f.current.value, password: f.password.value }); f.reset(); msg(out, 'Mot de passe mis à jour. Vos autres appareils ont été déconnectés.', true); }
      catch (err) { msg(out, err.message); }
    });
    const d = $('[data-delete]', pane);
    d.addEventListener('submit', async e => {
      e.preventDefault();
      const out = $('[data-msg]', d), btn = $('[data-del]', d);
      if (!d.password.value) return msg(out, 'Saisissez votre mot de passe pour confirmer.');
      if (!btn.classList.contains('is-confirm')) {
        btn.classList.add('is-confirm'); $$('.btn-label span', btn).forEach(s => (s.textContent = 'Cliquer à nouveau pour confirmer'));
        setTimeout(() => { btn.classList.remove('is-confirm'); $$('.btn-label span', btn).forEach(s => (s.textContent = 'Supprimer définitivement')); }, 4000);
        return;
      }
      try { await post('/api/account', { password: d.password.value }, 'DELETE'); toast('Votre compte a été supprimé'); setTimeout(() => (location.href = '/'), 1200); }
      catch (err) { msg(out, err.message); }
    });
  }

  boot();
})();
