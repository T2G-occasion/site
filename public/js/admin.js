/* Espace gérant : connexion (identifiant + mot de passe), articles, photos, commandes, compte */
(() => {
  const { $, $$, esc, euro, years, ARROW, label, toast } = T2G;
  const root = $('[data-admin]');
  let me = null, parts = [], orders = [], customers = [], subscribers = [], tab = 'list', listFilter = { q: '', status: 'all' };
  const LOGO = '<img src="/img/logo-t2g-800.webp" alt="T2G" width="800" height="377">';

  const req = async (url, opts = {}) => {
    const r = await fetch(url, opts);
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && !url.endsWith('/login')) { renderLogin('Votre session a expiré, reconnectez-vous.'); throw new Error('Session expirée'); }
    if (!r.ok) throw new Error(data.error || 'Erreur');
    return data;
  };
  const jsonReq = (url, method, body) => req(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  async function boot() {
    try {
      const r = await fetch('/api/admin/me');
      if (r.status === 401) return renderLogin();
      me = await r.json();
      await refresh();
    } catch { renderLogin(); }
  }
  async function refresh(editing) {
    [parts, orders, me, customers, subscribers] = await Promise.all([req('/api/admin/parts'), req('/api/admin/orders'), req('/api/admin/me'), req('/api/admin/customers'), req('/api/admin/subscribers')]);
    $('#dl-brands').innerHTML = [...new Set(parts.map(p => p.brand))].sort().map(b => `<option value="${esc(b)}">`).join('');
    render(editing);
  }

  /* ------------------------------ Connexion ------------------------------ */
  function renderLogin(msg = '') {
    root.innerHTML = `
      <div class="adm-login-wrap">
        <form class="adm-login form" data-login autocomplete="on">
          ${LOGO}
          <div><span class="section-index">Accès réservé</span><h1 class="t-display" style="margin-top:12px">Espace gérant</h1></div>
          ${msg ? `<p class="ok">${esc(msg)}</p>` : ''}
          <label>Identifiant<input name="username" required autocomplete="username" autocapitalize="none" spellcheck="false" autofocus></label>
          <label>Mot de passe<span class="pw"><input type="password" name="password" required autocomplete="current-password"><button type="button" data-showpw>Afficher</button></span></label>
          <div data-err></div>
          <button class="btn btn-giallo btn-block">${label('Se connecter')}${ARROW}</button>
          <a href="/" class="btn btn-ghost">← Retour au site</a>
        </form>
      </div>`;
    const form = $('[data-login]');
    bindShowPw(form);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = $('button.btn-giallo', form); btn.disabled = true;
      try {
        await jsonReq('/api/admin/login', 'POST', { username: form.username.value, password: form.password.value });
        boot();
      } catch (err) {
        $('[data-err]', form).innerHTML = `<p class="err">${esc(err.message)}</p>`;
        form.password.value = ''; form.password.focus(); btn.disabled = false;
      }
    });
  }
  function bindShowPw(scope) {
    $$('[data-showpw]', scope).forEach(b => b.addEventListener('click', () => {
      const i = b.previousElementSibling; const show = i.type === 'password';
      i.type = show ? 'text' : 'password'; b.textContent = show ? 'Masquer' : 'Afficher';
    }));
  }

  /* ---------------------------- Tableau de bord --------------------------- */
  function render(editing = null) {
    const online = parts.filter(p => p.status === 'active' && p.stock > 0);
    const paid = orders.filter(o => o.status === 'paid');
    const month = new Date().toISOString().slice(0, 7);
    const revenue = paid.filter(o => !o.creditNote && (o.paidAt || o.createdAt).startsWith(month)).reduce((s, o) => s + o.total, 0);
    const toShip = paid.filter(o => !o.shippedAt).length;
    root.innerHTML = `
      <div class="adm"><div class="container">
        <div class="adm-top">
          <div><span class="section-index">Espace gérant</span><h1 class="t-display-lg" style="margin-top:12px">Tableau de bord</h1>
            <p class="who">Connecté : ${esc(me.user)}</p></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <a class="btn btn-outline" href="/" target="_blank" rel="noopener">${label('Voir le site')}</a>
            <button class="btn btn-outline" data-logout>${label('Déconnexion')}</button>
          </div>
        </div>
        ${me.paymentMode === 'demo' ? `<p class="banner-demo"><b>Mode démo :</b> aucune clé Stripe n'est configurée, les paiements sont simulés. Ajoutez <code>STRIPE_SECRET_KEY</code> dans <code>.env</code> pour encaisser réellement.</p>` : ''}
        <div class="adm-stats">
          <div><strong>${online.length}</strong><span>Articles en ligne</span></div>
          <div><strong>${parts.filter(p => p.stock <= 0).length}</strong><span>Articles vendus</span></div>
          <div><strong>${euro(revenue)}</strong><span>Ventes du mois</span></div>
          <div><strong>${toShip}</strong><span>Commandes à expédier</span></div>
        </div>
        <nav class="adm-tabs" role="tablist">
          <button data-tab="list" class="${tab === 'list' ? 'is-active' : ''}">Articles (${parts.length})</button>
          <button data-tab="orders" class="${tab === 'orders' ? 'is-active' : ''}">Commandes${toShip ? ` (${toShip} à expédier)` : ''}</button>
          <button data-tab="counter" class="${tab === 'counter' ? 'is-active' : ''}">Vente sur place</button>
          <button data-tab="customers" class="${tab === 'customers' ? 'is-active' : ''}">Clients (${customers.length})</button>
          <button data-tab="subscribers" class="${tab === 'subscribers' ? 'is-active' : ''}">Abonnés (${subscribers.length})</button>
          <button data-tab="company" class="${tab === 'company' ? 'is-active' : ''}">Mon entreprise</button>
          <button data-tab="account" class="${tab === 'account' ? 'is-active' : ''}">Mon compte</button>
          <button data-tab="form" class="new ${tab === 'form' ? 'is-active' : ''}">${editing?.id ? '✎ Modifier l\'article' : '+ Nouvel article'}</button>
        </nav>
        <div data-pane></div>
      </div></div>`;
    const pane = $('[data-pane]');
    ({ list: renderList, form: p => renderForm(p, editing), orders: renderOrders, customers: renderCustomers, counter: p => renderCounter(p), subscribers: renderSubscribers, company: renderCompany, account: renderAccount })[tab](pane);
    if (T2G.hasGsap && !T2G.reduce) gsap.fromTo(pane, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: .5, ease: 'expo.out' });
    $$('[data-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; render(); scrollTo({ top: 0 }); }));
    $('[data-logout]').addEventListener('click', async () => { await fetch('/api/admin/logout', { method: 'POST' }); me = null; renderLogin('Vous êtes déconnecté.'); });
  }

  /* -------------------------------- Articles ------------------------------ */
  const statusOf = p => (p.stock <= 0 ? 'sold' : p.status === 'active' ? 'online' : 'hidden');
  // Ventes d'une pièce : une pastille cliquable par facture (la plus récente d'abord)
  function salesPill(p) {
    const sold = orders.filter(x => x.invoice && x.items.some(i => i.id === p.id)).sort((a, b) => b.invoice.date.localeCompare(a.invoice.date));
    return sold.map(o => `<button type="button" class="pill inv-pill" data-part-inv="${esc(o.id)}" title="Télécharger la facture${o.creditNote ? ' (remboursée, avoir ' + esc(o.creditNote.number) + ')' : ''}">${o.creditNote ? '<s>' : ''}${esc(o.invoice.number)}${o.creditNote ? '</s>' : ''} · PDF</button>`).join('');
  }
  function renderList(pane) {
    if (!parts.length) {
      pane.innerHTML = `<div class="empty"><p class="t-h">Aucun article</p><button class="btn btn-giallo" data-goto-form>${label('Publier mon premier article')}${ARROW}</button></div>`;
      $('[data-goto-form]', pane).addEventListener('click', () => { tab = 'form'; render(); });
      return;
    }
    pane.innerHTML = `
      <div class="toolbar">
        <input type="search" placeholder="Rechercher : référence, titre, marque, modèle…" value="${esc(listFilter.q)}" data-q aria-label="Rechercher">
        <select data-st aria-label="Statut">
          ${[['all', 'Tous les articles'], ['online', 'En ligne'], ['hidden', 'Masqués'], ['sold', 'Vendus']].map(([v, t]) => `<option value="${v}" ${listFilter.status === v ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
      </div>
      <div class="tbl-wrap"><table class="tbl">
        <thead><tr><th></th><th>Réf.</th><th>Article</th><th>Moto</th><th>Prix</th><th>Stock</th><th>Statut</th><th></th></tr></thead>
        <tbody data-rows></tbody>
      </table></div>
      <p class="muted t-caption" data-none hidden style="padding:24px 0">Aucun article ne correspond.</p>`;
    const rows = $('[data-rows]', pane);
    const draw = () => {
      const q = listFilter.q.toLowerCase().trim();
      const list = parts.filter(p => (listFilter.status === 'all' || statusOf(p) === listFilter.status)
        && (!q || [p.ref, p.title, p.brand, p.model, p.category].join(' ').toLowerCase().includes(q)));
      $('[data-none]', pane).hidden = list.length > 0;
      rows.innerHTML = list.map(p => {
        const st = statusOf(p);
        return `
        <tr data-id="${esc(p.id)}">
          <td class="c-img"><img src="${esc(p.images[0])}" alt="" loading="lazy"></td>
          <td class="muted" style="white-space:nowrap">${esc(p.ref)}</td>
          <td>${esc(p.title)}<br><span class="muted t-caption">${esc(p.category)} · ${esc(p.condition)} · ${p.images.filter(i => !i.includes('placeholder')).length} photo(s)</span></td>
          <td class="c-moto">${esc(p.brand)} ${esc(p.model)}<br><span class="muted t-caption">${years(p)}</span></td>
          <td style="white-space:nowrap">${euro(p.price)}</td>
          <td class="c-stock">${p.stock}</td>
          <td>${st === 'sold' ? '<span class="pill">Vendu</span>' : st === 'online' ? '<span class="pill on">En ligne</span>' : '<span class="pill">Masqué</span>'}${salesPill(p)}</td>
          <td class="c-act"><div class="actions">
            <button data-act="edit">Modifier</button>
            <button data-act="dup">Dupliquer</button>
            <button data-act="toggle">${p.status === 'active' ? 'Masquer' : 'Publier'}</button>
            <a href="/piece?id=${esc(p.id)}" target="_blank" rel="noopener">Voir</a>
            <button data-act="del">Supprimer</button>
          </div></td>
        </tr>`;
      }).join('');
    };
    draw();
    $('[data-q]', pane).addEventListener('input', e => { listFilter.q = e.target.value; draw(); });
    $('[data-st]', pane).addEventListener('change', e => { listFilter.status = e.target.value; draw(); });
    rows.addEventListener('click', async e => {
      const inv = e.target.closest('[data-part-inv]');
      if (inv) { const o = orders.find(x => x.id === inv.dataset.partInv); return download(`/api/admin/orders/${o.id}/invoice.pdf`, `Facture-${o.invoice.number}.pdf`); }
      const b = e.target.closest('[data-act]'); if (!b) return;
      const p = parts.find(x => x.id === b.closest('tr').dataset.id);
      const act = b.dataset.act;
      if (act === 'edit') { tab = 'form'; render(p); scrollTo({ top: 0 }); }
      if (act === 'dup') {
        tab = 'form';
        render({ ...p, id: null, ref: '', title: p.title + ' (copie)', duplicateOf: p.id, status: 'hidden', stock: Math.max(1, p.stock) });
        scrollTo({ top: 0 }); toast('Copie prête : vérifiez puis enregistrez');
      }
      if (act === 'toggle') {
        try {
          await req('/api/admin/parts/' + p.id, { method: 'PUT', body: fieldsToFormData({ ...p, price: (p.price / 100).toFixed(2), status: p.status === 'active' ? 'hidden' : 'active' }) });
          toast(p.status === 'active' ? 'Article masqué du site' : 'Article publié sur le site'); refresh();
        } catch (err) { toast(err.message); }
      }
      if (act === 'del') {
        // double clic de confirmation (pas de boîte de dialogue)
        if (!b.classList.contains('is-confirm')) {
          b.classList.add('is-confirm'); b.textContent = 'Confirmer ?';
          setTimeout(() => { b.classList.remove('is-confirm'); b.textContent = 'Supprimer'; }, 3000);
          return;
        }
        try { await req('/api/admin/parts/' + p.id, { method: 'DELETE' }); toast(`« ${p.title} » supprimé`); refresh(); } catch (err) { toast(err.message); }
      }
    });
  }

  const FIELDS = ['ref', 'title', 'brand', 'model', 'yearFrom', 'yearTo', 'category', 'condition', 'price', 'stock', 'description', 'compat', 'mileage', 'status'];
  function fieldsToFormData(v) {
    const fd = new FormData();
    FIELDS.forEach(k => fd.append(k, v[k] ?? ''));
    return fd;
  }

  /* --------------------------- Formulaire article -------------------------- */
  function renderForm(pane, p) {
    const isEdit = !!p?.id;
    const v = p || { stock: 1, condition: 'Bon état', category: 'Moteur', status: 'active' };
    // photos : {kind:'old', url} | {kind:'new', file, url}
    let photos = (p?.images || []).filter(i => !i.includes('placeholder')).map(url => ({ kind: 'old', url }));
    const yNow = new Date().getFullYear() + 1;
    pane.innerHTML = `
      <div class="editor">
        <form class="form" data-form novalidate>
          <fieldset class="fs">
            <legend>1 · Identification</legend>
            <label class="s6">Titre de l'article *<input name="title" required maxlength="120" value="${esc(v.title)}" placeholder="Ex. Disque de frein avant Brembo"></label>
            <label class="s3">Référence<input name="ref" maxlength="40" value="${esc(isEdit ? v.ref : '')}" placeholder="Automatique : ${esc(me.nextRef)}" autocapitalize="characters"><span class="hint">Laissez vide pour une référence automatique.</span></label>
            <label class="s3">Catégorie<select name="category">${me.categories.map(c => `<option ${c === v.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
          </fieldset>
          <fieldset class="fs">
            <legend>2 · Moto compatible</legend>
            <label class="s3">Marque *<input name="brand" required list="dl-brands" value="${esc(v.brand)}" placeholder="Ex. KTM"></label>
            <label class="s3">Modèle *<input name="model" required list="dl-models" value="${esc(v.model)}" placeholder="Ex. 250 SX-F"></label>
            <label class="s2 wide">Année de début *<input name="yearFrom" type="number" inputmode="numeric" min="1950" max="${yNow}" required value="${esc(v.yearFrom)}" placeholder="2016"></label>
            <label class="s2 wide">Année de fin<input name="yearTo" type="number" inputmode="numeric" min="1950" max="${yNow}" value="${esc(v.yearTo)}" placeholder="2022"><span class="hint">Vide = même année.</span></label>
            <label class="s2 wide">Km moto donneuse<input name="mileage" type="number" inputmode="numeric" min="0" value="${esc(v.mileage)}" placeholder="Optionnel"></label>
            <label class="s6">Autres modèles compatibles<input name="compat" value="${esc(v.compat)}" placeholder="Ex. 350 SX-F 2016-2022, Husqvarna FC 250"></label>
          </fieldset>
          <fieldset class="fs">
            <legend>3 · Vente</legend>
            <label class="s2 wide">Prix TTC (€) *<input name="price" type="text" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" required value="${v.price ? (v.price / 100).toFixed(2).replace('.', ',') : ''}" placeholder="89,90"></label>
            <label class="s2">Quantité en stock<input name="stock" type="number" inputmode="numeric" min="0" value="${esc(v.stock)}"></label>
            <label class="s2">État<select name="condition">${me.conditions.map(c => `<option ${c === v.condition ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
            <label class="s6">Description<textarea name="description" placeholder="État détaillé, mesures, défauts éventuels, contenu du colis…">${esc(v.description)}</textarea></label>
          </fieldset>
          <fieldset class="fs">
            <legend>4 · Photos</legend>
            <div class="s6">
              <div class="drop" data-drop tabindex="0" role="button">Glissez vos photos ici ou <u>cliquez pour les choisir</u><br><span class="hint">JPG, PNG ou WEBP · 12 photos max · 10 Mo max chacune · la photo n° 1 est la photo principale</span>
                <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden data-file></div>
              <div class="thumbs" data-thumbs></div>
            </div>
          </fieldset>
          <fieldset class="fs">
            <legend>5 · Publication</legend>
            <label class="s3">Visibilité<select name="status"><option value="active" ${v.status === 'active' ? 'selected' : ''}>En ligne sur le site</option><option value="hidden" ${v.status === 'hidden' ? 'selected' : ''}>Masqué (brouillon)</option></select></label>
          </fieldset>
          <div data-err></div>
          <div class="form-actions">
            <button class="btn btn-giallo" type="submit" data-submit>${label(isEdit ? 'Enregistrer les modifications' : 'Publier l\'article')}${ARROW}</button>
            <button class="btn btn-outline" type="button" data-cancel>${label('Annuler')}</button>
          </div>
        </form>
        <aside>
          <span class="t-caption muted">Aperçu sur le site</span>
          <div class="preview-card" data-preview></div>
          <p class="hint t-caption muted" style="text-transform:none;letter-spacing:.01em">Les champs marqués * sont obligatoires. L'article apparaît dans le catalogue, trié par marque, modèle et années.</p>
        </aside>
      </div>`;

    const form = $('[data-form]', pane);
    const syncModels = () => { $('#dl-models').innerHTML = [...new Set(parts.filter(x => x.brand.toLowerCase() === form.brand.value.trim().toLowerCase()).map(x => x.model))].map(m => `<option value="${esc(m)}">`).join(''); };
    form.brand.addEventListener('input', syncModels); syncModels();

    // Aperçu en direct
    const preview = $('[data-preview]', pane);
    const drawPreview = () => {
      const f = Object.fromEntries(new FormData(form));
      const yf = parseInt(f.yearFrom, 10) || '—';
      preview.innerHTML = T2G.cardHTML({
        id: 'apercu', ref: f.ref || (isEdit ? v.ref : me.nextRef), title: f.title || 'Titre de l\'article', brand: f.brand || 'Marque', model: f.model || 'Modèle',
        yearFrom: yf, yearTo: parseInt(f.yearTo, 10) || yf, category: f.category, condition: f.condition,
        price: Math.round((parseFloat(String(f.price).replace(',', '.')) || 0) * 100), images: [photos[0]?.url || '/img/parts/placeholder.svg'],
      });
      $$('a', preview).forEach(a => a.removeAttribute('href'));
    };
    form.addEventListener('input', drawPreview);

    // Photos
    const thumbs = $('[data-thumbs]', pane);
    const drawThumbs = () => {
      thumbs.innerHTML = photos.map((ph, i) => `
        <figure>
          <img src="${esc(ph.url)}" alt="Photo ${i + 1}">
          <span class="num">${i === 0 ? '1 · Principale' : i + 1}</span>
          <div class="tools">
            <button type="button" data-ph="left" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Avancer">←</button>
            <button type="button" data-ph="main" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Photo principale">★</button>
            <button type="button" data-ph="right" data-i="${i}" ${i === photos.length - 1 ? 'disabled' : ''} aria-label="Reculer">→</button>
            <button type="button" data-ph="del" data-i="${i}" aria-label="Retirer">✕</button>
          </div>
        </figure>`).join('');
      drawPreview();
    };
    thumbs.addEventListener('click', e => {
      const b = e.target.closest('[data-ph]'); if (!b) return;
      const i = Number(b.dataset.i), a = b.dataset.ph;
      if (a === 'left') [photos[i - 1], photos[i]] = [photos[i], photos[i - 1]];
      if (a === 'right') [photos[i + 1], photos[i]] = [photos[i], photos[i + 1]];
      if (a === 'main') photos.unshift(photos.splice(i, 1)[0]);
      if (a === 'del') photos.splice(i, 1);
      drawThumbs();
    });
    const drop = $('[data-drop]', pane), fileIn = $('[data-file]', pane);
    const addFiles = list => {
      const ok = [...list].filter(f => /^image\/(jpeg|png|webp|avif)$/.test(f.type));
      const big = ok.filter(f => f.size > 10 * 1024 * 1024);
      if (big.length) toast(`${big.length} photo(s) trop lourde(s) (10 Mo max) ignorée(s)`);
      const room = 12 - photos.length;
      ok.filter(f => f.size <= 10 * 1024 * 1024).slice(0, room).forEach(file => photos.push({ kind: 'new', file, url: URL.createObjectURL(file) }));
      if (ok.length > room) toast('12 photos maximum par article');
      drawThumbs();
    };
    drop.addEventListener('click', () => fileIn.click());
    drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileIn.click(); } });
    fileIn.addEventListener('change', () => { addFiles(fileIn.files); fileIn.value = ''; });
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('is-over'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('is-over'); }));
    drop.addEventListener('drop', e => addFiles(e.dataTransfer.files));
    drawThumbs();

    $('[data-cancel]', pane).addEventListener('click', () => { tab = 'list'; render(); });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const errBox = $('[data-err]', form);
      const missing = [...form.querySelectorAll('[required]')].filter(i => !i.value.trim()).map(i => i.closest('label').firstChild.textContent.replace('*', '').trim());
      if (missing.length) { errBox.innerHTML = `<p class="err">À compléter : ${esc(missing.join(', '))}</p>`; form.querySelector('[required]:placeholder-shown, [required]:invalid')?.focus(); return; }
      const btn = $('[data-submit]', form); btn.disabled = true;
      const fd = fieldsToFormData(Object.fromEntries(new FormData(form)));
      let n = 0;
      const order = photos.map(ph => (ph.kind === 'old' ? ph.url : 'new:' + n++));
      photos.filter(ph => ph.kind === 'new').forEach(ph => fd.append('images', ph.file));
      fd.append('imageOrder', JSON.stringify(order));
      if (p?.duplicateOf) fd.append('duplicateOf', p.duplicateOf);
      try {
        const saved = await req(isEdit ? '/api/admin/parts/' + p.id : '/api/admin/parts', { method: isEdit ? 'PUT' : 'POST', body: fd });
        toast(isEdit ? `« ${saved.title} » mis à jour` : `« ${saved.title} » publié — réf. ${saved.ref}`);
        tab = 'list'; await refresh(); scrollTo({ top: 0 });
      } catch (err) {
        errBox.innerHTML = `<p class="err">${esc(err.message)}</p>`;
        btn.disabled = false;
      }
    });
  }

  /* ------------------------------- Commandes ------------------------------ */
  let orderFilter = 'toship';
  function renderOrders(pane) {
    const paid = orders.filter(o => o.status === 'paid');
    if (!paid.length) { pane.innerHTML = `<div class="empty"><p class="t-h">Aucune commande pour l'instant</p></div>`; return; }
    const toShip = paid.filter(o => !o.shippedAt), shipped = paid.filter(o => o.shippedAt);
    const list = orderFilter === 'toship' ? toShip : orderFilter === 'shipped' ? shipped : paid;
    const carrierOpts = sel => me.carriers.map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
    const shipForm = o => `
      <form class="ship-form" data-shipform="${esc(o.id)}" novalidate>
        <label>Transporteur<select name="carrier">${carrierOpts(o.carrier || 'colissimo')}</select></label>
        <label>Numéro de suivi<input name="trackingNumber" value="${esc(o.trackingNumber || '')}" placeholder="Ex. 6A12345678901" autocapitalize="characters" spellcheck="false"></label>
        <label class="ship-url" ${o.carrier === 'autre' ? '' : 'hidden'}>Lien de suivi (autre transporteur)<input name="trackingUrl" value="${esc(o.trackingUrl || '')}" placeholder="https://…" inputmode="url"></label>
        <label class="ship-notify"><input type="checkbox" name="notify" ${o.customer?.email && !(o.demo && !o.customerId) ? 'checked' : 'disabled'}> Prévenir le client par e-mail${o.customer?.email ? ` (${esc(o.customer.email)})` : ''}</label>
        <div class="ship-actions">
          <button class="btn btn-giallo" type="submit">${label(o.shippedAt ? 'Enregistrer le suivi' : 'Marquer expédiée')}${ARROW}</button>
          ${o.shippedAt ? `<button class="btn btn-outline" type="button" data-cancel-edit>${label('Annuler')}</button>` : ''}
        </div>
        <div data-msg></div>
      </form>`;
    pane.innerHTML = `
      <div class="toolbar seg">
        <button data-of="toship" class="${orderFilter === 'toship' ? 'is-active' : ''}">À expédier (${toShip.length})</button>
        <button data-of="shipped" class="${orderFilter === 'shipped' ? 'is-active' : ''}">Expédiées (${shipped.length})</button>
        <button data-of="all" class="${orderFilter === 'all' ? 'is-active' : ''}">Toutes (${paid.length})</button>
      </div>
      <div class="inv-export">
        <label>Factures et avoirs du mois
          <select data-month>${invoiceMonths().map(m => `<option value="${m}">${new Date(m + '-15').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</option>`).join('')}</select>
        </label>
        <button class="btn btn-outline" type="button" data-export-inv>${label('Télécharger (ZIP)')}</button>
        <button class="btn btn-outline" type="button" data-send-inv>${label('Envoyer à la comptable')}</button>
      </div>
      ${!me.mailConfigured ? `<p class="banner-demo" style="margin:0 0 16px">E-mails non configurés : les avis d'expédition sont affichés dans la console du serveur au lieu de partir. Voir « Configurer l'envoi des e-mails » dans le README.</p>` : ''}
      ${list.length ? '' : `<p class="muted" style="padding:32px 0">${orderFilter === 'toship' ? 'Tout est expédié 👍' : 'Aucune commande.'}</p>`}
      ${list.map(o => {
        const a = o.customer?.address, s = o.shipment;
        return `
        <article class="order" data-order="${esc(o.id)}">
          <header>
            <div><span class="t-h-sm">N° ${esc(o.id.slice(0, 8).toUpperCase())}</span> ${o.demo ? '<span class="pill">Démo</span>' : ''} ${o.customerId ? '<span class="pill">Client inscrit</span>' : ''} ${o.creditNote ? '<span class="pill">Remboursée</span>' : o.channel === 'comptoir' ? '<span class="pill on">Vente sur place</span>' : o.shippedAt ? '<span class="pill on">Expédiée</span>' : '<span class="pill warn">À expédier</span>'}</div>
            <div class="t-h-sm">${euro(o.total)}</div>
          </header>
          <p class="muted">${o.channel === 'comptoir' ? `Remise en main propre le ${new Date(o.paidAt).toLocaleDateString('fr-FR')} · payée par ${esc(o.paymentLabel || '')}` : `Payée le ${new Date(o.paidAt || o.createdAt).toLocaleString('fr-FR')}${o.confirmationSentAt ? ' · e-mail de confirmation envoyé' : ''}`}</p>
          <div class="order-items">
            <p>${o.items.map(i => `${esc(i.ref)} — ${esc(i.title)} × ${i.qty} (${euro(i.price * i.qty)})`).join('<br>')}</p>
            <div class="inv-docs">
              ${o.invoice ? `<button type="button" class="inv-link" data-pdf="invoice">Facture ${esc(o.invoice.number)} · PDF</button><button type="button" class="inv-link" data-print="invoice">Imprimer la facture</button>` : ''}
              ${o.creditNote ? `<button type="button" class="inv-link" data-pdf="credit">Avoir ${esc(o.creditNote.number)} · PDF</button>` : ''}
            </div>
          </div>
          ${o.invoice && !o.creditNote ? `
          <details class="credit-box">
            <summary>Rembourser cette commande (avoir)</summary>
            <form data-creditform novalidate>
              <p class="hint">1. Remboursez d'abord le client depuis votre tableau de bord Stripe (Paiements → la commande → Rembourser). 2. Émettez ici l'avoir : il annule la facture ${esc(o.invoice.number)} dans votre comptabilité.</p>
              <label>Motif (facultatif)<input name="reason" maxlength="300" placeholder="Ex. pièce non conforme, retour sous 14 jours"></label>
              <label class="ship-notify"><input type="checkbox" name="restock" checked> Remettre les pièces en vente (stock +1)</label>
              <div class="ship-actions"><button class="btn btn-outline" type="submit">${label('Émettre l\'avoir')}</button></div>
              <div data-msg></div>
            </form>
          </details>` : ''}
          <p><b style="font-weight:400">${esc(o.customer?.name || '')}</b> · ${esc(o.customer?.email || '')} ${o.customer?.phone ? '· ' + esc(o.customer.phone) : ''}<br>
          ${a ? esc([a.line1, a.line2, `${a.postal_code || ''} ${a.city || ''}`, a.country].filter(Boolean).join(', ')) : '<span class="muted">Adresse non renseignée</span>'}</p>
          ${o.channel === 'comptoir' ? '' : o.shippedAt ? `
            <div class="ship-info" data-shipinfo>
              <p>Expédiée le ${new Date(o.shippedAt).toLocaleDateString('fr-FR')}${s?.carrier ? ` · ${esc(s.carrier)}` : ''}${s?.trackingNumber ? ` · n° <b style="font-weight:400;letter-spacing:.05em">${esc(s.trackingNumber)}</b>` : ''}${o.shippedEmailAt ? ' · client prévenu par e-mail' : ''}</p>
              <div class="ship-actions">
                ${s?.trackingUrl ? `<a class="btn btn-outline" href="${esc(s.trackingUrl)}" target="_blank" rel="noopener">${label('Voir le suivi')}</a>` : ''}
                <button class="btn btn-outline" type="button" data-edit-ship>${label('Modifier le suivi')}</button>
                <button class="btn btn-ghost" type="button" data-unship>Annuler l'expédition</button>
              </div>
            </div>
            <div data-editbox hidden>${shipForm(o)}</div>` : shipForm(o)}
        </article>`;
      }).join('')}`;

    $$('[data-of]', pane).forEach(b => b.addEventListener('click', () => { orderFilter = b.dataset.of; renderOrders(pane); }));
    $$('[data-shipform]', pane).forEach(f => {
      f.carrier.addEventListener('change', () => { $('.ship-url', f).hidden = f.carrier.value !== 'autre'; });
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const out = $('[data-msg]', f), btn = $('.btn-giallo', f);
        if (f.carrier.value !== 'autre' && !f.trackingNumber.value.trim() && !confirmTwice(btn, 'Envoyer sans numéro ?')) return;
        btn.disabled = true;
        try {
          const r = await jsonReq('/api/admin/orders/' + f.dataset.shipform, 'PATCH', {
            shipped: true, carrier: f.carrier.value, trackingNumber: f.trackingNumber.value, trackingUrl: f.trackingUrl.value, notify: f.notify.checked,
          });
          toast(r.emailed ? (r.emailSimulated ? 'Expédiée · e-mail affiché dans la console (SMTP non configuré)' : 'Expédiée · le client a été prévenu par e-mail') : 'Suivi enregistré');
          await refresh();
        } catch (err) { out.innerHTML = `<p class="err">${esc(err.message)}</p>`; btn.disabled = false; }
      });
    });
    $$('[data-creditform]', pane).forEach(f => f.addEventListener('submit', async e => {
      e.preventDefault();
      const id = f.closest('[data-order]').dataset.order, btn = $('.btn', f);
      if (!confirmTwice(btn, 'Confirmer l\'avoir ?')) return;
      btn.disabled = true;
      try {
        const r = await jsonReq('/api/admin/orders/' + id + '/credit', 'POST', { reason: f.reason.value, restock: f.restock.checked });
        toast(`Avoir ${r.creditNote.number} émis`); await refresh();
      } catch (err) { $('[data-msg]', f).innerHTML = `<p class="err">${esc(err.message)}</p>`; btn.disabled = false; }
    }));
    $('[data-send-inv]', pane)?.addEventListener('click', async e => {
      const b = e.currentTarget, m = $('[data-month]', pane).value;
      if (!confirmTwice(b, 'Confirmer l\'envoi ?')) return;
      b.disabled = true;
      try {
        const r = await jsonReq('/api/admin/invoices/send', 'POST', { month: m });
        toast(r.simulated ? `Envoi simulé à ${r.to} (${r.count} document(s)) : e-mails non configurés` : `${r.count} document(s) envoyé(s) à ${r.to}`);
      } catch (err) { toast(err.message); }
      b.disabled = false;
    });
    $('[data-export-inv]', pane)?.addEventListener('click', async () => {
      const m = $('[data-month]', pane).value;
      await download(`/api/admin/invoices/export?month=${m}`, `factures-T2G-${m}.zip`, 'Export téléchargé');
    });
    pane.addEventListener('click', async e => {
      const art = e.target.closest('[data-order]'); if (!art) return;
      const pr = e.target.closest('[data-print]');
      if (pr) { const o = orders.find(x => x.id === art.dataset.order); return printPdf(`/api/admin/orders/${o.id}/invoice.pdf`); }
      const pdf = e.target.closest('[data-pdf]');
      if (pdf) {
        const o = orders.find(x => x.id === art.dataset.order), credit = pdf.dataset.pdf === 'credit';
        const d = credit ? o.creditNote : o.invoice;
        return download(`/api/admin/orders/${o.id}/${credit ? 'credit' : 'invoice'}.pdf`, `${credit ? 'Avoir' : 'Facture'}-${d.number}.pdf`);
      }
      if (e.target.closest('[data-edit-ship]')) { $('[data-shipinfo]', art).hidden = true; $('[data-editbox]', art).hidden = false; }
      if (e.target.closest('[data-cancel-edit]')) { $('[data-shipinfo]', art).hidden = false; $('[data-editbox]', art).hidden = true; }
      const un = e.target.closest('[data-unship]');
      if (un) {
        if (!confirmTwice(un, 'Confirmer l\'annulation ?')) return;
        try { await jsonReq('/api/admin/orders/' + art.dataset.order, 'PATCH', { shipped: false }); toast('Commande repassée « à expédier »'); await refresh(); } catch (err) { toast(err.message); }
      }
    });
  }
  // Mois ayant des factures ou avoirs (le plus récent en premier), mois en cours inclus
  function invoiceMonths() {
    const set = new Set([new Date().toISOString().slice(0, 7)]);
    orders.forEach(o => { if (o.invoice) set.add(o.invoice.date.slice(0, 7)); if (o.creditNote) set.add(o.creditNote.date.slice(0, 7)); });
    return [...set].sort().reverse();
  }
  // Téléchargement d'un fichier protégé (cookie de session) : fetch → fichier
  async function download(url, filename, okMsg) {
    try {
      const r = await fetch(url);
      if (r.status === 401) return renderLogin('Votre session a expiré, reconnectez-vous.');
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Téléchargement impossible');
      const href = URL.createObjectURL(await r.blob());
      const a = Object.assign(document.createElement('a'), { href, download: filename });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 4000);
      if (okMsg) toast(okMsg);
    } catch (err) { toast(err.message); }
  }
  async function printPdf(url) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Impression impossible');
      const href = URL.createObjectURL(await r.blob());
      document.querySelectorAll('iframe[data-print-frame]').forEach(f => f.remove());
      const f = Object.assign(document.createElement('iframe'), { src: href });
      f.setAttribute('data-print-frame', ''); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
      f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch { window.open(href, '_blank'); } };
      document.body.appendChild(f);
      toast('Ouverture de l\'impression…');
    } catch (err) { toast(err.message); }
  }
  // Double clic de confirmation (pas de boîte de dialogue)
  function confirmTwice(btn, text) {
    if (btn.dataset.armed) return true;
    btn.dataset.armed = '1';
    const span = $$('.btn-label span', btn), old = span.length ? span[0].textContent : btn.textContent;
    span.length ? span.forEach(s => (s.textContent = text)) : (btn.textContent = text);
    setTimeout(() => { delete btn.dataset.armed; span.length ? span.forEach(s => (s.textContent = old)) : (btn.textContent = old); }, 3500);
    return false;
  }

  /* -------------------------------- Clients ------------------------------- */
  function renderCustomers(pane) {
    if (!customers.length) { pane.innerHTML = `<div class="empty"><p class="t-h">Aucun client inscrit pour l'instant</p><p class="muted text-normal">Les comptes créés depuis la page « Mon compte » du site apparaîtront ici.</p></div>`; return; }
    pane.innerHTML = `
      <div class="toolbar"><input type="search" placeholder="Rechercher : nom, e-mail, ville…" data-cq aria-label="Rechercher un client"></div>
      <div class="tbl-wrap"><table class="tbl tbl-clients">
        <thead><tr><th>Client</th><th>Contact</th><th>Ville</th><th>Inscrit le</th><th>Commandes</th><th>Total</th><th>Arrivages</th></tr></thead>
        <tbody data-crows></tbody>
      </table></div>`;
    const rows = $('[data-crows]', pane);
    const draw = q => {
      q = (q || '').toLowerCase().trim();
      rows.innerHTML = customers.filter(c => !q || [c.firstName, c.lastName, c.email, c.phone, c.address?.city].join(' ').toLowerCase().includes(q)).map(c => `
        <tr>
          <td>${esc(c.firstName)} ${esc(c.lastName)}</td>
          <td><a href="mailto:${esc(c.email)}" style="text-decoration:underline;text-transform:none">${esc(c.email)}</a>${c.phone ? `<br><span class="muted t-caption">${esc(c.phone)}</span>` : ''}</td>
          <td>${esc(c.address ? [c.address.postal_code, c.address.city].filter(Boolean).join(' ') : '—')}</td>
          <td style="white-space:nowrap">${new Date(c.createdAt).toLocaleDateString('fr-FR')}</td>
          <td>${c.orders}</td>
          <td style="white-space:nowrap">${euro(c.spent)}</td>
          <td>${c.newsletter ? '<span class="pill on">Oui</span>' : '<span class="pill">Non</span>'}</td>
        </tr>`).join('');
    };
    draw();
    $('[data-cq]', pane).addEventListener('input', e => draw(e.target.value));
  }

  /* -------------------------------- Abonnés ------------------------------- */
  function renderSubscribers(pane) {
    pane.innerHTML = `
      <div class="adm-top" style="align-items:center;margin-bottom:16px">
        <p class="text-normal" style="max-width:640px;font-size:15px;letter-spacing:.01em">Personnes inscrites aux <b style="font-weight:400">nouveaux arrivages</b> : via le formulaire en bas du site ou en cochant la case dans leur compte client. Exportez la liste pour l'importer dans Brevo (ou Mailjet) et leur envoyer vos e-mails.</p>
        <button class="btn btn-giallo" data-export ${subscribers.length ? '' : 'disabled'}>${label('Exporter (CSV)')}${ARROW}</button>
      </div>
      ${subscribers.length ? `
      <div class="toolbar"><input type="search" placeholder="Rechercher une adresse…" data-sq aria-label="Rechercher un abonné"></div>
      <div class="tbl-wrap"><table class="tbl tbl-subs">
        <thead><tr><th>E-mail</th><th>Nom</th><th>Source</th><th>Inscrit le</th><th></th></tr></thead>
        <tbody data-srows></tbody>
      </table></div>` : `<div class="empty"><p class="t-h">Aucun abonné pour l'instant</p><p class="muted text-normal">Les inscriptions du formulaire « Nouveaux arrivages » apparaîtront ici.</p></div>`}`;
    const rows = $('[data-srows]', pane);
    const draw = q => {
      q = (q || '').toLowerCase().trim();
      rows.innerHTML = subscribers.filter(s => !q || (s.email + ' ' + s.firstName + ' ' + s.lastName).toLowerCase().includes(q)).map(s => `
        <tr data-email="${esc(s.email)}">
          <td style="text-transform:none">${esc(s.email)}</td>
          <td>${esc([s.firstName, s.lastName].filter(Boolean).join(' ') || '—')}</td>
          <td><span class="pill ${s.source === 'Compte client' ? 'on' : ''}">${esc(s.source)}</span></td>
          <td style="white-space:nowrap">${new Date(s.createdAt).toLocaleDateString('fr-FR')}</td>
          <td><div class="actions"><button data-unsub>Retirer</button></div></td>
        </tr>`).join('');
    };
    if (rows) {
      draw();
      $('[data-sq]', pane).addEventListener('input', e => draw(e.target.value));
      rows.addEventListener('click', async e => {
        const b = e.target.closest('[data-unsub]'); if (!b) return;
        if (!confirmTwice(b, 'Confirmer ?')) return;
        try { await req('/api/admin/subscribers/' + encodeURIComponent(b.closest('tr').dataset.email), { method: 'DELETE' }); toast('Adresse retirée de la liste'); await refresh(); } catch (err) { toast(err.message); }
      });
    }
    $('[data-export]', pane).addEventListener('click', async () => {
      try {
        const r = await fetch('/api/admin/subscribers.csv');
        if (!r.ok) throw new Error('Export impossible');
        const url = URL.createObjectURL(await r.blob());
        const a = Object.assign(document.createElement('a'), { href: url, download: `abonnes-t2g-${new Date().toISOString().slice(0, 10)}.csv` });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        toast(`${subscribers.length} adresse(s) exportée(s)`);
      } catch (err) { toast(err.message); }
    });
  }

  /* ------------------------------ Vente sur place ---------------------------- */
  function renderCounter(pane) {
    let lines = [], company = null, vatModes = {}, done = null;
    const today = new Date().toISOString().slice(0, 10);
    req('/api/admin/company').then(r => { company = r.company; vatModes = r.vatModes; }).catch(() => {});
    pane.innerHTML = `
      <div class="toolbar seg cs-tabs" role="tablist">
        <button type="button" data-cs-view="edit" class="is-active" role="tab">Saisie</button>
        <button type="button" data-cs-view="preview" role="tab">Aperçu de la facture</button>
      </div>
      <div class="cs-preview" data-cs-preview hidden>
        <div class="cs-preview-bar" data-cs-pbar></div>
        <div class="tbl-wrap"><div class="inv-sheet" data-cs-sheet></div></div>
      </div>
      <div class="editor" data-cs-edit>
        <form class="form" data-counter novalidate>
          <p class="text-normal" style="font-size:15px;letter-spacing:.01em;margin:0">Pour une pièce vendue et remise en main propre (atelier, salon, retrait sur place). La facture prend <b style="font-weight:400">le numéro suivant</b>, dans la même série que les ventes du site, et la pièce est retirée du stock.</p>
          <fieldset class="fs">
            <legend>1 · Client</legend>
            <label class="s6">Nom et prénom (ou raison sociale) *<input name="name" required autocomplete="off"></label>
            <label class="s3">E-mail <span class="hint">pour lui envoyer la facture</span><input name="email" type="email" autocomplete="off" autocapitalize="none"></label>
            <label class="s3">Téléphone<input name="phone" type="tel" autocomplete="off"></label>
            <label class="s6">Adresse<input name="line1" autocomplete="off" placeholder="N° et rue"></label>
            <label class="s2 wide">Code postal<input name="postal_code" inputmode="numeric" autocomplete="off"></label>
            <label class="s3 wide">Ville<input name="city" autocomplete="off"></label>
          </fieldset>
          <fieldset class="fs">
            <legend>2 · Articles</legend>
            <div class="s6 cs-search">
              <input type="search" placeholder="Chercher une pièce du catalogue : référence, titre, marque, modèle…" data-cs-q aria-label="Chercher une pièce">
              <div class="cs-results" data-cs-results hidden></div>
            </div>
            <div class="s6"><button type="button" class="btn btn-outline" data-cs-free>${label('+ Ligne libre (hors catalogue)')}</button></div>
            <div class="s6 tbl-wrap"><table class="tbl cs-lines"><thead><tr><th>Désignation</th><th>Réf.</th><th>Qté</th><th>Prix TTC (€)</th><th>Total</th><th></th></tr></thead><tbody data-cs-lines></tbody></table></div>
            <p class="s6 hint" data-cs-empty>Aucun article pour l'instant.</p>
          </fieldset>
          <fieldset class="fs">
            <legend>3 · Paiement</legend>
            <label class="s2 wide">Date de la vente<input name="date" type="date" value="${today}" max="${today}"></label>
            <label class="s3 wide">Moyen de paiement *<select name="payment"><option value="">Choisir…</option>${Object.entries(me.paymentMethods || {}).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
            <label class="s6 ship-notify cs-check"><input type="checkbox" name="sendEmail" checked> Envoyer la facture au client par e-mail (si une adresse est indiquée)</label>
          </fieldset>
          <div data-err></div>
          <div class="form-actions">
            <button class="btn btn-giallo" type="submit">${label('Valider la vente et créer la facture')}${ARROW}</button>
            <button class="btn btn-outline" type="button" data-cs-view="preview">${label('Aperçu de la facture')}</button>
            <span class="cs-total">Total : <b data-cs-total>0,00 €</b></span>
          </div>
        </form>
        <aside>
          <span class="t-caption muted">Facture</span>
          <div class="preview-card text-normal" data-cs-done style="font-size:14px;letter-spacing:.01em;display:grid;gap:10px">
            <p>Numéro qui sera attribué : <b style="font-weight:400">${esc(nextInvoiceNumber())}</b></p>
            <p>Mentions automatiques : « Remise en main propre », moyen de paiement, et pas de droit de rétractation (il ne concerne que la vente à distance).</p>
          </div>
        </aside>
      </div>`;
    const form = $('[data-counter]', pane), tbody = $('[data-cs-lines]', pane), results = $('[data-cs-results]', pane);
    const cents = v => Math.round((parseFloat(String(v).replace(',', '.')) || 0) * 100);
    const frDate = d => new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('fr-FR');
    // Données de la facture : brouillon (formulaire en cours) ou facture validée
    const draftData = () => ({
      draft: true, number: nextInvoiceNumber(), invoiceDate: today, saleDate: form.date.value || today,
      customer: { name: form.name.value.trim(), email: form.email.value.trim(), phone: form.phone.value.trim(), line1: form.line1.value.trim(), postal: form.postal_code.value.trim(), city: form.city.value.trim() },
      payment: (me.paymentMethods || {})[form.payment.value] || '',
      lines: lines.map(l => ({ title: l.title || '', ref: l.ref || '', qty: parseInt(l.qty, 10) || 0, unit: cents(l.price), detail: l.detail || '' })),
    });
    const sheet = d => {
      const co = company || {};
      const vat = co.vatMode || 'franchise', normal = vat === 'normal';
      const ht = c => Math.round(c / 1.2);
      const total = d.lines.reduce((t, l) => t + l.unit * l.qty, 0);
      const totalHT = d.lines.reduce((t, l) => t + ht(l.unit) * l.qty, 0);
      const siren = String(co.siret || '').replace(/\D/g, '').slice(0, 9).replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');
      const sellerName = co.tradeName && co.tradeName !== co.name ? `${co.name} (${co.tradeName})` : (co.name || '');
      const ids = `SIRET ${co.siret || ''}${co.rcsCity ? ` · RCS ${co.rcsCity} ${siren}` : ''}`;
      const notes = String(co.legalNotes || '').replace(/[^.]*rétractation[^.]*\.\s*/gi, '').trim();
      const c = d.customer, missing = [];
      if (!c.name) missing.push('nom du client');
      if (!c.line1 || !c.city) missing.push('adresse complète du client');
      if (!d.lines.length) missing.push('au moins un article');
      if (!d.payment) missing.push('moyen de paiement');
      const rows = d.lines.map(l => normal
        ? `<tr><td>${esc(l.title) || '<i class="ph">Désignation</i>'}${l.ref || l.detail ? `<small>${esc([l.ref ? 'Réf. ' + l.ref : '', l.detail].filter(Boolean).join(' · '))}</small>` : ''}</td><td class="n">${l.qty}</td><td class="n">${euro(ht(l.unit))}</td><td class="n">20 %</td><td class="n">${euro(ht(l.unit) * l.qty)}</td></tr>`
        : `<tr><td>${esc(l.title) || '<i class="ph">Désignation</i>'}${l.ref || l.detail ? `<small>${esc([l.ref ? 'Réf. ' + l.ref : '', l.detail].filter(Boolean).join(' · '))}</small>` : ''}</td><td class="n">${l.qty}</td><td class="n">${euro(l.unit)}</td><td class="n">${euro(l.unit * l.qty)}</td></tr>`).join('');
      return `
        ${d.draft ? '<div class="inv-wm">BROUILLON</div>' : ''}
        <header class="inv-band"><img src="/img/logo-t2g-800.webp" alt="T2G" width="800" height="377"><div><b>FACTURE</b><span>N° ${esc(d.number)}${d.draft ? ' (provisoire)' : ''}</span></div></header>
        <div class="inv-body">
          ${d.draft && missing.length ? `<p class="inv-warn">À compléter avant validation : ${esc(missing.join(', '))}.</p>` : ''}
          <div class="inv-parties">
            <div><h4>Vendeur</h4><p><b>${esc(sellerName)}</b><br>${esc(co.legalForm || '')}${co.capital ? ' au capital de ' + esc(co.capital) : ''}<br>${esc(co.address || '')}<br>${esc(co.postalCode || '')} ${esc(co.city || '')}, France<br>${esc(ids)}${vat !== 'franchise' && co.vatNumber ? '<br>N° TVA ' + esc(co.vatNumber) : ''}${co.email || co.phone ? '<br>' + esc([co.email, co.phone].filter(Boolean).join(' · ')) : ''}</p></div>
            <div><h4>Client</h4><p><b>${esc(c.name) || '<i class="ph">Nom du client</i>'}</b>${c.line1 ? '<br>' + esc(c.line1) : ''}${c.postal || c.city ? '<br>' + esc([c.postal, c.city].filter(Boolean).join(' ')) : ''}${c.line1 || c.city ? '<br>France' : ''}${c.email ? '<br>' + esc(c.email) : ''}${c.phone ? '<br>' + esc(c.phone) : ''}</p>
              <h4>Livraison</h4><p>Remise en main propre</p></div>
          </div>
          <div class="inv-meta">
            <div><h4>Date de facture</h4><p>${frDate(d.invoiceDate)}</p></div>
            <div><h4>Date de vente</h4><p>${frDate(d.saleDate)}</p></div>
            <div><h4>Commande</h4><p>${d.order ? 'N° ' + esc(d.order) : '—'}</p></div>
            <div><h4>Paiement</h4><p>${esc(d.payment) || '<i class="ph">À choisir</i>'}</p></div>
          </div>
          <table class="inv-table"><thead><tr><th>Désignation</th><th class="n">Qté</th>${normal ? '<th class="n">P.U. HT</th><th class="n">TVA</th><th class="n">Total HT</th>' : '<th class="n">Prix unitaire</th><th class="n">Total</th>'}</tr></thead>
            <tbody>${rows || `<tr><td colspan="${normal ? 5 : 4}"><i class="ph">Aucun article</i></td></tr>`}</tbody></table>
          <div class="inv-foot">
            <span class="inv-stamp">PAYÉE LE ${frDate(d.saleDate)}</span>
            <div class="inv-totals">${normal ? `<div><span>Total HT</span><span>${euro(totalHT)}</span></div><div><span>TVA 20 %</span><span>${euro(total - totalHT)}</span></div>` : ''}<div class="g"><span>${normal ? 'Total TTC' : 'Total payé'}</span><span>${euro(total)}</span></div></div>
          </div>
          <div class="inv-legal"><p><b>${esc((vatModes[vat] || {}).mention || '')}</b></p><p>Facture acquittée : réglée intégralement le ${frDate(d.saleDate)}. Aucun escompte pour paiement anticipé.</p>${notes ? `<p>${esc(notes)}</p>` : ''}</div>
        </div>
        <footer class="inv-footer">${esc(co.name || '')} · ${esc(co.legalForm || '')}${co.capital ? ' au capital de ' + esc(co.capital) : ''} · ${esc(co.address || '')}, ${esc(co.postalCode || '')} ${esc(co.city || '')} · ${esc(ids)}</footer>`;
    };
    const showView = v => {
      $$('[data-cs-view]', pane).forEach(b => b.classList.toggle('is-active', b.dataset.csView === v && b.closest('.cs-tabs')));
      $('[data-cs-edit]', pane).hidden = v !== 'edit';
      $('[data-cs-preview]', pane).hidden = v !== 'preview';
      if (v === 'preview') {
        const d = done || draftData();
        const sh = $('[data-cs-sheet]', pane);
        sh.innerHTML = sheet(d);
        sh.style.zoom = Math.min(1, (sh.parentElement.clientWidth - 2) / 796); // A4 réduite sur petit écran
        $('[data-cs-pbar]', pane).innerHTML = d.draft
          ? `<p class="hint">Brouillon : la facture n'existe pas encore. Elle recevra son numéro définitif à la validation.</p>
             <button type="button" class="btn btn-outline" data-cs-view="edit">${label('← Modifier')}</button>
             <button type="button" class="btn btn-giallo" data-cs-submit>${label('Valider la vente et créer la facture')}${ARROW}</button>`
          : `<p class="ok" style="margin:0">Facture ${esc(d.number)} enregistrée.</p>
             <button type="button" class="btn btn-giallo" data-cs-print2>${label('Imprimer la facture')}${ARROW}</button>
             <button type="button" class="btn btn-outline" data-cs-pdf2>${label('Télécharger le PDF')}</button>
             <button type="button" class="btn btn-ghost" data-cs-new2>Nouvelle vente</button>`;
      }
      scrollTo({ top: $('.cs-tabs', pane).getBoundingClientRect().top + scrollY - 90 });
    };
    pane.addEventListener('click', e => {
      const v = e.target.closest('[data-cs-view]');
      if (v) { if (v.dataset.csView === 'preview' && done && (lines.length || form.name.value)) done = null; return showView(v.dataset.csView); }
      if (e.target.closest('[data-cs-submit]')) { showView('edit'); form.requestSubmit(); }
      if (e.target.closest('[data-cs-print2]')) printPdf(`/api/admin/orders/${done.id}/invoice.pdf`);
      if (e.target.closest('[data-cs-pdf2]')) download(`/api/admin/orders/${done.id}/invoice.pdf`, `Facture-${done.number}.pdf`);
      if (e.target.closest('[data-cs-new2]')) renderCounter(pane);
    });
    const draw = () => {
      tbody.innerHTML = lines.map((l, i) => `
        <tr data-i="${i}">
          <td>${l.id ? esc(l.title) : `<input data-f="title" value="${esc(l.title)}" placeholder="Désignation *">`}</td>
          <td>${l.id ? esc(l.ref) : `<input data-f="ref" value="${esc(l.ref)}" placeholder="Facultatif" style="max-width:110px">`}</td>
          <td><input data-f="qty" type="number" min="1" max="${l.id ? l.stock : 999}" value="${l.qty}" style="width:70px"></td>
          <td><input data-f="price" inputmode="decimal" value="${esc(l.price)}" style="width:100px"></td>
          <td style="white-space:nowrap">${euro(cents(l.price) * (parseInt(l.qty, 10) || 0))}</td>
          <td><div class="actions"><button type="button" data-rm>Retirer</button></div></td>
        </tr>`).join('');
      $('[data-cs-empty]', pane).hidden = lines.length > 0;
      $('[data-cs-total]', pane).textContent = euro(lines.reduce((t, l) => t + cents(l.price) * (parseInt(l.qty, 10) || 0), 0));
    };
    tbody.addEventListener('input', e => {
      const tr = e.target.closest('[data-i]'); if (!tr || !e.target.dataset.f) return;
      lines[tr.dataset.i][e.target.dataset.f] = e.target.value;
      if (e.target.dataset.f !== 'title' && e.target.dataset.f !== 'ref') {
        tr.children[4].textContent = euro(cents(lines[tr.dataset.i].price) * (parseInt(lines[tr.dataset.i].qty, 10) || 0));
        $('[data-cs-total]', pane).textContent = euro(lines.reduce((t, l) => t + cents(l.price) * (parseInt(l.qty, 10) || 0), 0));
      }
    });
    tbody.addEventListener('click', e => { const tr = e.target.closest('[data-i]'); if (tr && e.target.closest('[data-rm]')) { lines.splice(tr.dataset.i, 1); draw(); } });
    $('[data-cs-free]', pane).addEventListener('click', () => { lines.push({ id: null, title: '', ref: '', qty: 1, price: '' }); draw(); tbody.querySelector('tr:last-child [data-f=title]')?.focus(); });
    const q = $('[data-cs-q]', pane);
    q.addEventListener('input', () => {
      const t = q.value.toLowerCase().trim();
      if (!t) { results.hidden = true; return; }
      const found = parts.filter(p => p.stock > 0 && [p.ref, p.title, p.brand, p.model].join(' ').toLowerCase().includes(t)).slice(0, 8);
      results.innerHTML = found.length ? found.map(p => `<button type="button" data-add-part="${esc(p.id)}"><span>${esc(p.ref)} — ${esc(p.title)}<small>${esc(p.brand)} ${esc(p.model)} · ${p.stock} en stock</small></span><b>${euro(p.price)}</b></button>`).join('') : '<p class="hint" style="padding:12px">Aucune pièce en stock ne correspond. Utilisez une ligne libre.</p>';
      results.hidden = false;
    });
    results.addEventListener('click', e => {
      const b = e.target.closest('[data-add-part]'); if (!b) return;
      const p = parts.find(x => x.id === b.dataset.addPart);
      const ex = lines.find(l => l.id === p.id);
      if (ex) ex.qty = Math.min(p.stock, (parseInt(ex.qty, 10) || 0) + 1);
      else lines.push({ id: p.id, title: p.title, ref: p.ref, stock: p.stock, qty: 1, price: (p.price / 100).toFixed(2).replace('.', ',') });
      q.value = ''; results.hidden = true; draw();
    });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const out = $('[data-err]', form), btn = $('.btn-giallo', form);
      if (!form.name.value.trim()) { out.innerHTML = '<p class="err">Le nom du client est obligatoire sur une facture.</p>'; form.name.focus(); return; }
      if (!lines.length) { out.innerHTML = '<p class="err">Ajoutez au moins un article.</p>'; q.focus(); return; }
      if (!form.payment.value) { out.innerHTML = '<p class="err">Choisissez le moyen de paiement.</p>'; form.payment.focus(); return; }
      btn.disabled = true;
      try {
        const r = await jsonReq('/api/admin/counter-sales', 'POST', {
          customer: { name: form.name.value, email: form.email.value, phone: form.phone.value, address: { line1: form.line1.value, postal_code: form.postal_code.value, city: form.city.value } },
          items: lines.map(l => ({ id: l.id, title: l.title, ref: l.ref, qty: l.qty, price: l.price })),
          date: form.date.value, payment: form.payment.value, sendEmail: form.sendEmail.checked,
        });
        const o = r.order;
        const snap = draftData();
        done = { ...snap, draft: false, id: o.id, number: o.invoice.number, order: o.id.slice(0, 8).toUpperCase(),
          lines: o.items.map(i => { const pp = parts.find(x => x.id === i.id); return { title: i.title, ref: i.ref, qty: i.qty, unit: i.price, detail: pp ? `${pp.brand} ${pp.model} ${pp.yearFrom === pp.yearTo ? pp.yearFrom : pp.yearFrom + '–' + pp.yearTo} · ${pp.condition}` : '' }; }) };
        [parts, orders] = await Promise.all([req('/api/admin/parts'), req('/api/admin/orders')]);
        $('[data-cs-done]', pane).innerHTML = `
          <p class="ok" style="margin:0">Vente enregistrée : facture <b style="font-weight:400">${esc(o.invoice.number)}</b> (${euro(o.total)})${r.emailed ? (r.emailSimulated ? ', e-mail simulé (e-mails non configurés)' : ', envoyée au client par e-mail') : ''}.</p>
          <button type="button" class="btn btn-giallo btn-block" data-cs-view="preview">${label('Voir la facture')}${ARROW}</button>
          <button type="button" class="btn btn-outline btn-block" data-cs-print>${label('Imprimer la facture')}</button>
          <button type="button" class="btn btn-outline btn-block" data-cs-pdf>${label('Télécharger le PDF')}</button>
          <button type="button" class="btn btn-ghost" data-cs-new>Nouvelle vente</button>`;
        $('[data-cs-print]', pane).addEventListener('click', () => printPdf(`/api/admin/orders/${o.id}/invoice.pdf`));
        $('[data-cs-pdf]', pane).addEventListener('click', () => download(`/api/admin/orders/${o.id}/invoice.pdf`, `Facture-${o.invoice.number}.pdf`));
        $('[data-cs-new]', pane).addEventListener('click', () => renderCounter(pane));
        form.reset(); form.date.value = today; lines = []; draw(); out.innerHTML = '';
        toast(`Facture ${o.invoice.number} créée`);
        showView('preview');
      } catch (err) { out.innerHTML = `<p class="err">${esc(err.message)}</p>`; }
      btn.disabled = false;
    });
    draw();
  }
  // Prochain numéro de facture (indicatif : attribué à la validation)
  function nextInvoiceNumber() {
    const y = new Date().getFullYear();
    const n = orders.filter(o => o.invoice && o.invoice.number.startsWith(`F-${y}-`)).length + 1;
    return `F-${y}-${String(n).padStart(4, '0')}`;
  }

  /* ------------------------------ Mon entreprise ---------------------------- */
  async function renderCompany(pane) {
    pane.innerHTML = '<p class="muted">Chargement…</p>';
    const { company: c, vatModes } = await req('/api/admin/company');
    const f = (name, lab, extra = '', cls = 's3') => `<label class="${cls}">${lab}<input name="${name}" value="${esc(c[name] || '')}" ${extra}></label>`;
    pane.innerHTML = `
      <div class="editor">
        <form class="form" data-company novalidate>
          <fieldset class="fs">
            <legend>Identité de l'entreprise</legend>
            ${f('name', 'Dénomination *', 'required')}
            ${f('tradeName', 'Nom commercial')}
            ${f('legalForm', 'Forme juridique *', 'required placeholder="SAS"', 's2 wide')}
            ${f('capital', 'Capital social', 'placeholder="1 000 €"', 's2 wide')}
            ${f('siret', 'SIRET (14 chiffres) *', 'required inputmode="numeric"', 's2 wide')}
            ${f('rcsCity', 'Ville du RCS', 'placeholder="Évreux"', 's2 wide')}
          </fieldset>
          <fieldset class="fs">
            <legend>Siège social</legend>
            ${f('address', 'Adresse *', 'required', 's6')}
            ${f('postalCode', 'Code postal *', 'required inputmode="numeric"', 's2 wide')}
            ${f('city', 'Ville *', 'required', 's2 wide')}
          </fieldset>
          <fieldset class="fs">
            <legend>TVA</legend>
            <label class="s3">Régime<select name="vatMode">${Object.entries(vatModes).map(([k, v]) => `<option value="${k}" ${c.vatMode === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select></label>
            ${f('vatNumber', 'N° de TVA intracommunautaire', 'placeholder="Inutile en franchise"')}
            <p class="s6 hint" data-vat-mention></p>
          </fieldset>
          <fieldset class="fs">
            <legend>Contact et mentions (facultatif)</legend>
            ${f('email', 'E-mail affiché sur les factures', 'type="email"')}
            ${f('phone', 'Téléphone affiché')}
            ${f('accountantEmail', 'E-mail de votre comptable', 'type="email" placeholder="Pour « Envoyer à la comptable »"')}
            <label class="s6">Mentions en bas de facture<textarea name="legalNotes">${esc(c.legalNotes || '')}</textarea></label>
          </fieldset>
          <div data-err></div>
          <div class="form-actions">
            <button class="btn btn-giallo" type="submit">${label('Enregistrer')}${ARROW}</button>
            <button class="btn btn-outline" type="button" data-sample>${label('Voir une facture d\'exemple')}</button>
          </div>
        </form>
        <aside>
          <span class="t-caption muted">Bon à savoir</span>
          <div class="preview-card text-normal" style="font-size:14px;letter-spacing:.01em;display:grid;gap:10px">
            <p>Ces informations apparaissent sur chaque <b style="font-weight:400">nouvelle</b> facture. Les factures déjà émises ne changent pas : la loi interdit de modifier une facture.</p>
            <p>La numérotation (F-${new Date().getFullYear()}-0001, 0002…) se suit automatiquement, sans trou. Les remboursements créent un avoir (A-${new Date().getFullYear()}-0001…).</p>
            <p>Vous dépassez le plafond de la franchise de TVA ? Changez le régime ici à la date du dépassement, puis prévenez votre comptable.</p>
          </div>
        </aside>
      </div>`;
    const form = $('[data-company]', pane);
    const mention = () => { $('[data-vat-mention]', form).textContent = 'Mention imprimée : « ' + (vatModes[form.vatMode.value]?.mention || '') + ' »'; };
    form.vatMode.addEventListener('change', mention); mention();
    $('[data-sample]', pane).addEventListener('click', () => download('/api/admin/invoices/sample.pdf', 'Facture-exemple.pdf'));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      try {
        await jsonReq('/api/admin/company', 'PUT', Object.fromEntries(new FormData(form)));
        $('[data-err]', form).innerHTML = '<p class="ok">Enregistré. Les prochaines factures utiliseront ces informations.</p>';
      } catch (err) { $('[data-err]', form).innerHTML = `<p class="err">${esc(err.message)}</p>`; }
    });
  }

  /* ------------------------------- Mon compte ----------------------------- */
  function renderAccount(pane) {
    pane.innerHTML = `
      <form class="form account" data-account autocomplete="off">
        <fieldset class="fs">
          <legend>Identifiants de connexion</legend>
          <label>Identifiant<input name="username" value="${esc(me.user)}" autocomplete="username" autocapitalize="none" spellcheck="false" required><span class="hint">3 à 40 caractères : lettres, chiffres, . _ - @</span></label>
          <label>Nouveau mot de passe<span class="pw"><input type="password" name="password" autocomplete="new-password" minlength="8" placeholder="Laisser vide pour ne pas changer"><button type="button" data-showpw>Afficher</button></span><span class="hint">8 caractères minimum. Changer le mot de passe déconnecte les autres appareils.</span></label>
          <label>Confirmer le nouveau mot de passe<input type="password" name="password2" autocomplete="new-password"></label>
        </fieldset>
        <fieldset class="fs">
          <legend>Validation</legend>
          <label>Mot de passe actuel *<span class="pw"><input type="password" name="current" required autocomplete="current-password"><button type="button" data-showpw>Afficher</button></span></label>
        </fieldset>
        <div data-err></div>
        <div><button class="btn btn-giallo" type="submit">${label('Enregistrer')}${ARROW}</button></div>
      </form>`;
    const form = $('[data-account]', pane);
    bindShowPw(form);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const out = $('[data-err]', form);
      if (form.password.value !== form.password2.value) { out.innerHTML = '<p class="err">Les deux nouveaux mots de passe ne correspondent pas.</p>'; return; }
      if (!form.current.value) { out.innerHTML = '<p class="err">Saisissez votre mot de passe actuel pour valider.</p>'; form.current.focus(); return; }
      try {
        const r = await jsonReq('/api/admin/account', 'POST', { username: form.username.value, password: form.password.value, current: form.current.value });
        me.user = r.user;
        form.reset(); form.username.value = r.user;
        out.innerHTML = '<p class="ok">Identifiants mis à jour.</p>';
        $('.who').textContent = 'Connecté : ' + r.user;
      } catch (err) { out.innerHTML = `<p class="err">${esc(err.message)}</p>`; }
    });
  }

  boot();
})();
