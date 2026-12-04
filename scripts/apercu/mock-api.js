/* Aperçu : simule l'API du serveur dans le navigateur (données gardées dans ce navigateur) */
(() => {
  // Aperçu : paramètres passés après « #? » ; un changement de paramètres recharge la page
  addEventListener('hashchange', () => { if (location.hash.startsWith('#?')) location.reload(); });
  const KEY = 't2g_preview_db_v1';
  const CATEGORIES = ['Moteur', 'Échappement', 'Freinage', 'Carénage', 'Éclairage', 'Électricité', 'Suspension', 'Roues & Jantes', 'Cadre & Châssis', 'Réservoir', 'Commandes', 'Selle', 'Transmission', 'Accessoires'];
  const CONDITIONS = ['Comme neuf', 'Très bon état', 'Bon état', "État d'usage", 'À restaurer'];
  const SHIP = 990, FREE = 15000;
  let db;
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch {}
  if (!db) db = JSON.parse(JSON.stringify(window.T2G_SEED));
  db.admin ??= { user: 'gerant', password: 'demo' };
  db.customers ??= [];
  db.subscribers ??= [];
  const CKEY = 't2g_preview_client';
  const me = () => { try { return db.customers.find(c => c.id === localStorage.getItem(CKEY)) || null; } catch { return null; } };
  const setMe = id => { try { id ? localStorage.setItem(CKEY, id) : localStorage.removeItem(CKEY); } catch {} };
  const pubC = c => ({ id: c.id, email: c.email, firstName: c.firstName, lastName: c.lastName, phone: c.phone || '', address: c.address || null, newsletter: !!c.newsletter, createdAt: c.createdAt });
  const CARRIERS = {
    colissimo: ['Colissimo', 'https://www.laposte.fr/outils/suivre-vos-envois?code={n}'], mondialrelay: ['Mondial Relay', 'https://www.mondialrelay.fr/suivi-de-colis/?numeroExpedition={n}'],
    chronopost: ['Chronopost', 'https://www.chronopost.fr/tracking-no-cms/suivi-page?listeNumerosLT={n}'], dpd: ['DPD', 'https://trace.dpd.fr/fr/trace/{n}'],
    gls: ['GLS', 'https://gls-group.com/FR/fr/suivi-colis?match={n}'], ups: ['UPS', 'https://www.ups.com/track?loc=fr_FR&tracknum={n}'],
    dhl: ['DHL', 'https://www.dhl.com/fr-fr/home/tracking/tracking-express.html?tracking-id={n}'], autre: ['Autre transporteur', ''],
  };
  const shipmentOf = o => o.shippedAt ? {
    carrier: o.carrier ? (CARRIERS[o.carrier]?.[0] || o.carrier) : null, trackingNumber: o.trackingNumber || null,
    trackingUrl: o.trackingUrl || (CARRIERS[o.carrier]?.[1] && o.trackingNumber ? CARRIERS[o.carrier][1].replace('{n}', encodeURIComponent(o.trackingNumber)) : null),
  } : null;
  const ordersOf = c => db.orders.filter(o => o.status === 'paid' && o.customerId === c.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(o => ({ number: o.id.slice(0, 8).toUpperCase(), date: o.paidAt || o.createdAt, items: o.items, subtotal: o.subtotal, shipping: o.shipping, total: o.total, shipped: !!o.shippedAt, shippedAt: o.shippedAt || null, channel: o.channel || 'web', shipment: shipmentOf(o), invoiceNumber: o.invoice?.number || null, creditNumber: o.creditNote?.number || null, address: o.customer?.address || null, demo: true }));
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* quota : on garde en mémoire */ } };
  const isAdmin = () => { try { return sessionStorage.getItem('t2g_preview_admin') === '1'; } catch { return false; } };
  const setAdmin = v => { try { v ? sessionStorage.setItem('t2g_preview_admin', '1') : sessionStorage.removeItem('t2g_preview_admin'); } catch {} };
  const avail = p => p.status === 'active' && p.stock > 0;
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const pub = p => ({ ...p, sold: p.stock <= 0 });
  const rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  const fileToURL = f => new Promise(res => {
    const img = new Image(), url = URL.createObjectURL(f);
    img.onload = () => { const s = Math.min(1, 1200 / img.width), c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .8)); };
    img.onerror = () => res(null); img.src = url;
  });

  function fulfill(order) {
    order.status = 'paid'; order.paidAt = new Date().toISOString();
    const c = me();
    if (c) { order.customerId = c.id; order.customer = { name: c.firstName + ' ' + c.lastName, email: c.email, phone: c.phone, address: c.address }; }
    else order.customer = { name: 'Client démo', email: 'demo@exemple.fr', phone: '06 00 00 00 00', address: { line1: '12 rue des Pistons', postal_code: '69000', city: 'Lyon', country: 'FR' } };
    for (const it of order.items) { const p = db.parts.find(x => x.id === it.id); if (p) p.stock = Math.max(0, p.stock - it.qty); }
    // Facture (aperçu : numéro et montants seulement, le PDF est fabriqué par le vrai serveur)
    const y = new Date().getFullYear(); db.invoiceSeq ??= {}; db.invoiceSeq[y] = (db.invoiceSeq[y] || 0) + 1;
    order.invoice = { number: `F-${y}-${String(db.invoiceSeq[y]).padStart(4, '0')}`, date: order.paidAt, saleDate: order.paidAt, totalTTC: order.total };
  }
  const COMPANY = { name: 'T2G', tradeName: 'T2G PIECES MOTO', legalForm: 'SAS', capital: '1 000 €', address: '14 B rue d\u2019Ezy', postalCode: '27540', city: 'Ivry-la-Bataille', siret: '130 808 942 00010', rcsCity: 'Évreux', vatMode: 'franchise', vatNumber: '', email: '', phone: '', legalNotes: 'Pièces d\u2019occasion contrôlées avant expédition. Garantie légale de conformité et garantie des vices cachés. Droit de rétractation de 14 jours à compter de la réception.' };
  const VAT_MODES = { franchise: { label: 'Franchise de TVA', mention: 'TVA non applicable, art. 293 B du CGI.' }, marge: { label: 'Biens d\u2019occasion (TVA sur la marge)', mention: 'Régime particulier – Biens d\u2019occasion (art. 297 A du CGI).' }, normal: { label: 'TVA au taux normal (20 %)', mention: 'TVA au taux normal de 20 % incluse.' } };
  const PAYMENT_METHODS = { especes: 'Espèces', cb: 'Carte bancaire (sur place)', cheque: 'Chèque', virement: 'Virement bancaire', autre: 'Autre' };
  const NO_PDF = () => json({ error: 'Aperçu : les PDF (factures, avoirs, export) sont fabriqués par le vrai serveur, pas dans cet aperçu.' }, 501);

  async function partFromForm(fd, existing = {}) {
    const g = k => (fd.get(k) ?? '').toString().trim();
    const yearFrom = parseInt(g('yearFrom'), 10), yearTo = parseInt(g('yearTo'), 10) || yearFrom;
    const price = Math.round(parseFloat(g('price').replace(',', '.')) * 100);
    const errors = [];
    if (!g('title')) errors.push('Titre requis');
    if (!g('brand')) errors.push('Marque requise');
    if (!g('model')) errors.push('Modèle requis');
    if (!yearFrom || yearFrom < 1950 || yearFrom > 2100) errors.push('Année de début invalide');
    if (yearTo < yearFrom) errors.push("L'année de fin doit être ≥ année de début");
    if (!Number.isFinite(price) || price <= 0) errors.push('Prix invalide');
    const ref = g('ref').toUpperCase().replace(/\s+/g, '-');
    if (ref && !/^[A-Z0-9][A-Z0-9._/-]{0,39}$/.test(ref)) errors.push('Référence : lettres, chiffres, - _ . / (40 max)');
    if (ref && db.parts.some(p => p.ref === ref && p.id !== existing.id)) errors.push(`La référence ${ref} existe déjà`);
    const newImgs = (await Promise.all(fd.getAll('images').filter(f => f && f.size).map(fileToURL))).filter(Boolean);
    const src = g('duplicateOf') && db.parts.find(p => p.id === g('duplicateOf'));
    const allowed = [...(existing.images || []), ...(src ? src.images : [])];
    let order = null; try { order = fd.has('imageOrder') ? JSON.parse(g('imageOrder')) : null; } catch {}
    let images;
    if (order === null) images = existing.images || [];
    else {
      images = order.map(o => { const m = /^new:(\d+)$/.exec(o); return m ? newImgs[+m[1]] : allowed.includes(o) ? o : null; }).filter(Boolean);
      newImgs.forEach(u => { if (!images.includes(u)) images.push(u); });
    }
    images = images.filter(i => !i.includes('placeholder')).slice(0, 12);
    const b = g('brand');
    return { errors, ref, part: { ...existing, title: g('title'), brand: b.charAt(0).toUpperCase() + b.slice(1), model: g('model'), yearFrom, yearTo, price,
      category: CATEGORIES.includes(g('category')) ? g('category') : 'Accessoires', condition: CONDITIONS.includes(g('condition')) ? g('condition') : 'Bon état',
      stock: Math.max(0, parseInt(g('stock'), 10) || 0), description: g('description'), compat: g('compat'), mileage: parseInt(g('mileage'), 10) || null,
      status: g('status') === 'hidden' ? 'hidden' : 'active', images: images.length ? images : ['img/parts/placeholder.svg'] } };
  }

  async function handle(url, opts) {
    const method = (opts.method || 'GET').toUpperCase();
    const path = url.pathname.replace(/^.*?\/api\//, '/api/');
    const q = url.searchParams;
    const body = typeof opts.body === 'string' ? JSON.parse(opts.body || '{}') : opts.body;
    let m;

    if (path === '/api/meta') {
      const tree = {};
      for (const p of db.parts.filter(avail)) { tree[p.brand] ??= {}; tree[p.brand][p.model] ??= new Set(); for (let y = p.yearFrom; y <= p.yearTo; y++) tree[p.brand][p.model].add(y); }
      const counts = {}; db.parts.filter(avail).forEach(p => (counts[p.category] = (counts[p.category] || 0) + 1));
      return json({
        brands: Object.keys(tree).sort().map(b => ({ name: b, count: db.parts.filter(p => avail(p) && p.brand === b).length, models: Object.keys(tree[b]).sort().map(mm => ({ name: mm, years: [...tree[b][mm]].sort((x, y) => y - x) })) })),
        categories: CATEGORIES.map(name => ({ name, count: counts[name] || 0 })), conditions: CONDITIONS,
        total: db.parts.filter(avail).length, shipping: { cents: SHIP, freeFrom: FREE }, paymentMode: 'demo',
      });
    }
    if (path === '/api/parts') {
      let l = db.parts.filter(avail);
      const f = k => q.get(k);
      if (f('brand')) l = l.filter(p => p.brand === f('brand'));
      if (f('model')) l = l.filter(p => p.model === f('model'));
      if (f('year')) { const y = +f('year'); l = l.filter(p => y >= p.yearFrom && y <= p.yearTo); }
      if (f('category')) l = l.filter(p => p.category === f('category'));
      if (f('condition')) l = l.filter(p => p.condition === f('condition'));
      if (f('min')) l = l.filter(p => p.price >= +f('min') * 100);
      if (f('max')) l = l.filter(p => p.price <= +f('max') * 100);
      if (f('q')) { const t = norm(f('q')).split(/\s+/).filter(Boolean); l = l.filter(p => { const h = norm([p.title, p.brand, p.model, p.category, p.ref, p.compat, p.description].join(' ')); return t.every(x => h.includes(x)); }); }
      const s = { 'prix-asc': (a, b) => a.price - b.price, 'prix-desc': (a, b) => b.price - a.price, annee: (a, b) => b.yearTo - a.yearTo };
      l = [...l].sort(s[f('sort')] || ((a, b) => b.createdAt.localeCompare(a.createdAt)));
      const total = l.length; if (f('limit')) l = l.slice(0, +f('limit'));
      return json({ total, parts: l.map(pub) });
    }
    if ((m = path.match(/^\/api\/parts\/([^/]+)$/))) {
      const p = db.parts.find(x => x.id === m[1] && x.status === 'active');
      if (!p) return json({ error: 'Pièce introuvable' }, 404);
      const related = db.parts.filter(x => x.id !== p.id && avail(x) && x.brand === p.brand).slice(0, 4).map(pub);
      return json({ part: pub(p), related });
    }
    if (path === '/api/checkout') {
      const lines = [];
      for (const it of body.items || []) {
        const p = db.parts.find(x => x.id === it.id), qty = Math.max(1, Math.floor(+it.qty || 1));
        if (!p || !avail(p)) return json({ error: `« ${p ? p.title : it.id} » n'est plus disponible` }, 409);
        if (qty > p.stock) return json({ error: `Stock insuffisant pour « ${p.title} » (${p.stock} dispo)` }, 409);
        lines.push({ p, qty });
      }
      if (!lines.length) return json({ error: 'Panier vide' }, 400);
      const subtotal = lines.reduce((s, l) => s + l.p.price * l.qty, 0), shipping = subtotal >= FREE ? 0 : SHIP;
      const order = { id: crypto.randomUUID(), status: 'pending', demo: true, items: lines.map(l => ({ id: l.p.id, ref: l.p.ref, title: l.p.title, price: l.p.price, qty: l.qty })), subtotal, shipping, total: subtotal + shipping, createdAt: new Date().toISOString() };
      order.sessionId = 'demo_' + order.id;
      fulfill(order); db.orders.push(order); save();
      return json({ url: 'succes.html#?session_id=' + order.sessionId });
    }
    if (path === '/api/account/me') { const c = me(); return json(c ? { customer: pubC(c), orders: ordersOf(c) } : { customer: null }); }
    if (path === '/api/account/register') {
      const b = body, email = String(b.email || '').trim().toLowerCase(), err = [];
      if (!String(b.firstName || '').trim()) err.push('Prénom requis');
      if (!String(b.lastName || '').trim()) err.push('Nom requis');
      if (!EMAIL_RE.test(email)) err.push('Adresse e-mail invalide');
      if (String(b.password || '').length < 8) err.push('Mot de passe : 8 caractères minimum');
      if (!b.consent) err.push("Merci d'accepter l'utilisation de vos données pour gérer votre compte");
      if (err.length) return json({ error: err.join(' · ') }, 400);
      if (db.customers.some(c => c.email === email)) return json({ error: 'Un compte existe déjà avec cette adresse e-mail. Connectez-vous.' }, 409);
      const c = { id: rid(8), email, firstName: b.firstName.trim(), lastName: b.lastName.trim(), phone: String(b.phone || '').trim(), address: null, newsletter: !!b.newsletter, password: b.password, createdAt: new Date().toISOString() };
      db.customers.push(c); save(); setMe(c.id);
      return json({ ok: true, customer: pubC(c) });
    }
    if (path === '/api/account/login') {
      const c = db.customers.find(x => x.email === String(body.email || '').trim().toLowerCase());
      if (!c || c.password !== body.password) return json({ error: 'E-mail ou mot de passe incorrect' }, 401);
      setMe(c.id); return json({ ok: true, customer: pubC(c) });
    }
    if (path === '/api/account/logout') { setMe(null); return json({ ok: true }); }
    // Nouveaux arrivages (aperçu : pas d'e-mail réel)
    if (path === '/api/newsletter') {
      const email = String(body.email || '').trim().toLowerCase();
      if (!EMAIL_RE.test(email)) return json({ error: 'Adresse e-mail invalide' }, 400);
      const c = db.customers.find(x => x.email === email);
      if (db.subscribers.some(x => x.email === email) || c?.newsletter) return json({ ok: true, already: true });
      if (c) { c.newsletter = true; c.newsletterAt = new Date().toISOString(); }
      else db.subscribers.push({ email, token: rid(18), createdAt: new Date().toISOString() });
      save(); return json({ ok: true });
    }
    if (path === '/api/newsletter/unsubscribe') {
      const token = method === 'GET' ? url.searchParams.get('token') : body.token;
      const sub = token && db.subscribers.find(x => x.token === token);
      if (method === 'GET') return json(sub ? { valid: true, email: sub.email.replace(/^(.{2}).*(@.*)$/, '$1•••$2') } : { valid: false });
      if (sub) { db.subscribers = db.subscribers.filter(x => x !== sub); save(); }
      return json({ ok: true });
    }
    // Mot de passe oublié (aperçu : pas d'envoi réel, le lien est renvoyé pour être affiché)
    if (path === '/api/account/forgot') {
      const email = String(body.email || '').trim().toLowerCase();
      if (!EMAIL_RE.test(email)) return json({ error: 'Adresse e-mail invalide' }, 400);
      const c = db.customers.find(x => x.email === email);
      if (!c) return json({ ok: true });
      c.resetToken = rid(24); c.resetExp = Date.now() + 3600e3; save();
      return json({ ok: true, previewLink: 'reinitialiser.html#?token=' + c.resetToken });
    }
    if (path === '/api/account/reset') {
      const token = method === 'GET' ? url.searchParams.get('token') : body.token;
      const c = token && db.customers.find(x => x.resetToken === token && x.resetExp > Date.now());
      if (method === 'GET') return json(c ? { valid: true, firstName: c.firstName, email: c.email.replace(/^(.{2}).*(@.*)$/, '$1•••$2') } : { valid: false });
      if (!c) return json({ error: "Ce lien n'est plus valable. Faites une nouvelle demande." }, 400);
      if (String(body.password || '').length < 8) return json({ error: 'Mot de passe : 8 caractères minimum' }, 400);
      c.password = body.password; delete c.resetToken; delete c.resetExp; save(); setMe(c.id);
      return json({ ok: true, customer: pubC(c) });
    }
    if (path.startsWith('/api/account')) {
      const c = me();
      if (!c) return json({ error: 'Connectez-vous pour continuer' }, 401);
      if (path === '/api/account/profile') {
        const email = String(body.email || '').trim().toLowerCase();
        if (!String(body.firstName || '').trim() || !String(body.lastName || '').trim()) return json({ error: 'Prénom et nom requis' }, 400);
        if (!EMAIL_RE.test(email)) return json({ error: 'Adresse e-mail invalide' }, 400);
        if (email !== c.email && db.customers.some(x => x.email === email)) return json({ error: 'Cette adresse e-mail est déjà utilisée' }, 409);
        const a = body.address || {};
        Object.assign(c, { firstName: body.firstName.trim(), lastName: body.lastName.trim(), email, phone: String(body.phone || '').trim(), newsletter: !!body.newsletter,
          address: a.line1 || a.city ? { line1: a.line1 || '', line2: a.line2 || '', postal_code: a.postal_code || '', city: a.city || '', country: a.country || 'FR' } : null });
        save(); return json({ ok: true, customer: pubC(c) });
      }
      if (path === '/api/account/password') {
        if (body.current !== c.password) return json({ error: 'Mot de passe actuel incorrect' }, 400);
        if (String(body.password || '').length < 8) return json({ error: 'Nouveau mot de passe : 8 caractères minimum' }, 400);
        c.password = body.password; save(); return json({ ok: true });
      }
      if (path === '/api/account' && method === 'DELETE') {
        if (body.password !== c.password) return json({ error: 'Mot de passe incorrect' }, 400);
        db.orders.forEach(o => { if (o.customerId === c.id) delete o.customerId; });
        db.customers = db.customers.filter(x => x.id !== c.id); db.subscribers = db.subscribers.filter(x => x.email !== c.email); save(); setMe(null);
        return json({ ok: true });
      }
    }
    if ((m = path.match(/^\/api\/order\/(.+)$/))) {
      const o = db.orders.find(x => x.sessionId === decodeURIComponent(m[1]));
      if (!o) return json({ error: 'Commande introuvable' }, 404);
      return json({ number: o.id.slice(0, 8).toUpperCase(), status: o.status, items: o.items, subtotal: o.subtotal, shipping: o.shipping, total: o.total, email: o.customer?.email, demo: true, invoiceNumber: o.invoice?.number || null, creditNumber: o.creditNote?.number || null, confirmationEmail: !!o.customerId });
    }
    if (path === '/api/admin/login') {
      const okUser = String(body.username || '').trim().toLowerCase() === db.admin.user.toLowerCase();
      if (!okUser || String(body.password) !== db.admin.password) return json({ error: 'Identifiant ou mot de passe incorrect (aperçu : gerant / demo)' }, 401);
      setAdmin(true); return json({ ok: true });
    }
    if (path === '/api/admin/logout') { setAdmin(false); return json({ ok: true }); }
    if (path.startsWith('/api/admin/') && !isAdmin()) return json({ error: 'Non autorisé' }, 401);
    if (path === '/api/admin/me') return json({ ok: true, paymentMethods: PAYMENT_METHODS, carriers: Object.entries(CARRIERS).map(([id, c]) => ({ id, name: c[0] })), mailConfigured: false, user: db.admin.user, paymentMode: 'demo', categories: CATEGORIES, conditions: CONDITIONS, nextRef: 'T2G-' + String((db.seq || 0) + 1).padStart(4, '0') });
    if (path === '/api/admin/account') {
      if (String(body.current) !== db.admin.password) return json({ error: 'Mot de passe actuel incorrect' }, 400);
      const user = String(body.username || '').trim() || db.admin.user;
      if (!/^[\w.@-]{3,40}$/.test(user)) return json({ error: 'Identifiant : 3 à 40 caractères (lettres, chiffres, . _ - @)' }, 400);
      if (body.password && String(body.password).length < 8) return json({ error: 'Le nouveau mot de passe doit faire au moins 8 caractères' }, 400);
      db.admin = { user, password: body.password || db.admin.password }; save();
      return json({ ok: true, user });
    }
    if (path === '/api/admin/parts' && method === 'GET') return json([...db.parts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    if (path === '/api/admin/parts' && method === 'POST') {
      const { errors, part, ref } = await partFromForm(body);
      if (errors.length) return json({ error: errors.join(' · ') }, 400);
      if (!ref) db.seq = (db.seq || 0) + 1;
      Object.assign(part, { id: rid(6), ref: ref || 'T2G-' + String(db.seq).padStart(4, '0'), createdAt: new Date().toISOString() });
      db.parts.push(part); save(); return json(part);
    }
    if ((m = path.match(/^\/api\/admin\/parts\/([^/]+)$/))) {
      const i = db.parts.findIndex(p => p.id === m[1]);
      if (i < 0) return json({ error: 'Introuvable' }, 404);
      if (method === 'DELETE') { db.parts.splice(i, 1); save(); return json({ ok: true }); }
      const { errors, part, ref } = await partFromForm(body, db.parts[i]);
      if (errors.length) return json({ error: errors.join(' · ') }, 400);
      if (ref) part.ref = ref;
      db.parts[i] = part; save(); return json(part);
    }
    if (/\.pdf$|\/invoices\/export$/.test(path)) return NO_PDF();
    // Vente sur place : même numérotation de factures
    if (path === '/api/admin/counter-sales') {
      const cust = body.customer || {};
      if (!String(cust.name || '').trim()) return json({ error: 'Le nom du client est obligatoire sur une facture' }, 400);
      if (!PAYMENT_METHODS[body.payment]) return json({ error: 'Choisissez le moyen de paiement' }, 400);
      const items = [];
      for (const l of body.items || []) {
        const qty = Math.floor(+l.qty), price = Math.round(parseFloat(String(l.price).replace(',', '.')) * 100);
        if (!(qty >= 1) || !(price > 0)) return json({ error: 'Quantité ou prix invalide' }, 400);
        if (l.id) {
          const p = db.parts.find(x => x.id === l.id);
          if (!p || qty > p.stock) return json({ error: `Stock insuffisant pour « ${p ? p.title : '?'} »` }, 409);
          items.push({ id: p.id, ref: p.ref, title: p.title, price, qty });
        } else {
          if (!String(l.title || '').trim()) return json({ error: 'Donnez une désignation à chaque ligne libre' }, 400);
          items.push({ id: null, ref: l.ref || '', title: l.title.trim(), price, qty });
        }
      }
      if (!items.length) return json({ error: 'Ajoutez au moins un article' }, 400);
      items.forEach(it => { if (it.id) { const p = db.parts.find(x => x.id === it.id); p.stock -= it.qty; } });
      const total = items.reduce((t, i) => t + i.price * i.qty, 0), now = new Date().toISOString();
      const a = cust.address || {};
      const o = { id: crypto.randomUUID(), status: 'paid', channel: 'comptoir', items, subtotal: total, shipping: 0, total, paymentLabel: PAYMENT_METHODS[body.payment],
        customer: { name: cust.name.trim(), email: cust.email || null, phone: cust.phone || null, address: a.line1 || a.city ? { line1: a.line1, postal_code: a.postal_code, city: a.city, country: 'FR' } : null },
        createdAt: now, paidAt: now, shippedAt: now };
      o.sessionId = 'comptoir_' + o.id;
      const y = new Date().getFullYear(); db.invoiceSeq ??= {}; db.invoiceSeq[y] = (db.invoiceSeq[y] || 0) + 1;
      o.invoice = { number: `F-${y}-${String(db.invoiceSeq[y]).padStart(4, '0')}`, date: now, saleDate: now, totalTTC: total };
      db.orders.push(o); save();
      return json({ ok: true, order: o, emailed: !!(body.sendEmail && cust.email), emailSimulated: true });
    }
    if (path === '/api/admin/invoices/send') {
      const to = db.company?.accountantEmail;
      if (!to) return json({ error: 'Indiquez l\'e-mail de votre comptable dans « Mon entreprise »' }, 400);
      const n = db.orders.filter(o => o.invoice?.date.startsWith(body.month)).length + db.orders.filter(o => o.creditNote?.date.startsWith(body.month)).length;
      if (!n) return json({ error: 'Aucune facture ni aucun avoir pour ce mois' }, 400);
      return json({ ok: true, to, count: n, simulated: true });
    }
    if (path === '/api/admin/company') {
      db.company ??= { ...COMPANY };
      if (method === 'PUT') {
        if (String(body.siret || '').replace(/\s/g, '').length !== 14) return json({ error: 'Le SIRET doit comporter 14 chiffres' }, 400);
        db.company = { ...db.company, ...body }; save();
      }
      return json({ ok: true, company: db.company, vatModes: VAT_MODES });
    }
    if ((m = path.match(/^\/api\/admin\/orders\/([^/]+)\/credit$/))) {
      const o = db.orders.find(x => x.id === m[1]);
      if (!o?.invoice || o.creditNote) return json({ error: 'Avoir impossible pour cette commande' }, 400);
      const y = new Date().getFullYear(); db.creditSeq ??= {}; db.creditSeq[y] = (db.creditSeq[y] || 0) + 1;
      o.creditNote = { number: `A-${y}-${String(db.creditSeq[y]).padStart(4, '0')}`, date: new Date().toISOString(), invoiceNumber: o.invoice.number };
      if (body.restock) o.items.forEach(it => { const p = db.parts.find(x => x.id === it.id); if (p) p.stock += it.qty; });
      save(); return json({ ok: true, creditNote: o.creditNote });
    }
    if (path.startsWith('/api/admin/subscribers')) {
      const list = db.subscribers.map(x => ({ email: x.email, firstName: '', lastName: '', source: 'Pied de page', createdAt: x.createdAt, unsubscribeUrl: 'desinscription.html#?token=' + x.token }));
      db.customers.filter(c => c.newsletter && !list.some(x => x.email === c.email)).forEach(c => list.push({ email: c.email, firstName: c.firstName, lastName: c.lastName, source: 'Compte client', createdAt: c.newsletterAt || c.createdAt, unsubscribeUrl: '' }));
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (method === 'DELETE') {
        const email = decodeURIComponent(path.split('/').pop());
        db.subscribers = db.subscribers.filter(x => x.email !== email);
        const c = db.customers.find(x => x.email === email); if (c) c.newsletter = false;
        save(); return json({ ok: true });
      }
      if (path.endsWith('.csv')) {
        const cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const rows = [['EMAIL', 'PRENOM', 'NOM', 'SOURCE', 'DATE_INSCRIPTION', 'LIEN_DESINSCRIPTION']].concat(list.map(x => [x.email, x.firstName, x.lastName, x.source, x.createdAt.slice(0, 10), x.unsubscribeUrl]));
        return new Response('\ufeff' + rows.map(r => r.map(cell).join(';')).join('\r\n'), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
      }
      return json(list);
    }
    if (path === '/api/admin/customers') return json(db.customers.map(c => { const o = ordersOf(c); return { ...pubC(c), orders: o.length, spent: o.reduce((t, x) => t + x.total, 0) }; }));
    if (path === '/api/admin/orders') return json([...db.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(o => ({ ...o, confirmationSentAt: o.customerId ? o.paidAt : null, shipment: shipmentOf(o) })));
    if ((m = path.match(/^\/api\/admin\/orders\/([^/]+)$/))) {
      const o = db.orders.find(x => x.id === m[1]);
      if (!o) return json({ error: 'Introuvable' }, 404);
      if (body.shipped === false) Object.assign(o, { shippedAt: null, carrier: null, trackingNumber: null, trackingUrl: null });
      if (body.shipped === true) {
        const custom = String(body.trackingUrl || '').trim();
        if (custom && !/^https?:\/\//.test(custom)) return json({ error: 'Le lien de suivi doit commencer par https://' }, 400);
        Object.assign(o, { shippedAt: o.shippedAt || new Date().toISOString(), carrier: CARRIERS[body.carrier] ? body.carrier : null,
          trackingNumber: String(body.trackingNumber || '').replace(/\s+/g, '') || null, trackingUrl: custom || null });
        const emailed = !!(body.notify && o.customerId);
        if (emailed) o.shippedEmailAt = new Date().toISOString();
        save(); return json({ ...o, emailed, emailSimulated: emailed });
      }
      save(); return json(o);
    }
    return json({ error: 'Introuvable' }, 404);
  }

  const realFetch = window.fetch.bind(window);
  window.fetch = (input, opts = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (!/\/api\//.test(url.pathname) && !String(input).startsWith('/api/')) return realFetch(input, opts);
    return handle(url, opts).catch(e => json({ error: e.message || 'Erreur' }, 500));
  };
  window.T2G_PREVIEW_RESET = () => { try { localStorage.removeItem(KEY); } catch {} location.reload(); };
})();
