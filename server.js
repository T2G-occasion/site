// T2G.occasion — serveur boutique de pièces moto d'occasion
// Express + stockage JSON + paiement Stripe Checkout
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');

loadEnv(path.join(__dirname, '.env'));

const PORT = Number(process.env.PORT || 3000);
const BASE_URL = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const ADMIN_USER = process.env.ADMIN_USER || 'gerant';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change-moi';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
const SHIPPING_CENTS = Number(process.env.SHIPPING_CENTS || 990);
const FREE_SHIPPING_FROM_CENTS = Number(process.env.FREE_SHIPPING_FROM_CENTS || 15000);
const SHIP_COUNTRIES = (process.env.SHIP_COUNTRIES || 'FR,BE,LU,CH,DE,ES,IT,NL,PT').split(',').map(s => s.trim()).filter(Boolean);

const stripe = STRIPE_SECRET_KEY ? require('stripe')(STRIPE_SECRET_KEY) : null;
const mailer = require('./mailer')({ baseUrl: BASE_URL });
const invoices = require('./invoices');
const JSZip = require('jszip');
const RESET_MINUTES = 60;

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const UPLOAD_DIR = path.join(__dirname, 'public', 'uploads');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

/* ------------------------------------------------------------------ */
/* Stockage                                                            */
/* ------------------------------------------------------------------ */
const db = {
  data: { parts: [], orders: [], seq: 0 },
  load() {
    if (fs.existsSync(DB_FILE)) {
      this.data = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    } else {
      this.data = require('./seed')();
      this.save();
    }
  },
  save() {
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, DB_FILE);
  },
  nextRef() {
    this.data.seq = (this.data.seq || 0) + 1;
    return 'T2G-' + String(this.data.seq).padStart(4, '0');
  },
};
db.load();
db.data.customers ??= [];
db.data.subscribers ??= [];
db.data.company ??= { ...invoices.DEFAULT_COMPANY };

const CATEGORIES = [
  'Moteur', 'Échappement', 'Freinage', 'Carénage', 'Éclairage', 'Électricité',
  'Suspension', 'Roues & Jantes', 'Cadre & Châssis', 'Réservoir', 'Commandes', 'Selle', 'Transmission', 'Accessoires',
];
// Transporteurs : {n} est remplacé par le numéro de suivi
const CARRIERS = {
  colissimo: { name: 'Colissimo', url: 'https://www.laposte.fr/outils/suivre-vos-envois?code={n}' },
  mondialrelay: { name: 'Mondial Relay', url: 'https://www.mondialrelay.fr/suivi-de-colis/?numeroExpedition={n}' },
  chronopost: { name: 'Chronopost', url: 'https://www.chronopost.fr/tracking-no-cms/suivi-page?listeNumerosLT={n}' },
  dpd: { name: 'DPD', url: 'https://trace.dpd.fr/fr/trace/{n}' },
  gls: { name: 'GLS', url: 'https://gls-group.com/FR/fr/suivi-colis?match={n}' },
  ups: { name: 'UPS', url: 'https://www.ups.com/track?loc=fr_FR&tracknum={n}' },
  dhl: { name: 'DHL', url: 'https://www.dhl.com/fr-fr/home/tracking/tracking-express.html?tracking-id={n}' },
  autre: { name: 'Autre transporteur', url: '' },
};
const trackingUrl = (carrier, number, custom) => {
  if (custom && /^https?:\/\//.test(custom)) return custom;
  const c = CARRIERS[carrier];
  return c && c.url && number ? c.url.replace('{n}', encodeURIComponent(number)) : null;
};
const shipmentOf = o => o.shippedAt ? {
  carrier: o.carrier ? (CARRIERS[o.carrier]?.name || o.carrier) : null,
  trackingNumber: o.trackingNumber || null,
  trackingUrl: trackingUrl(o.carrier, o.trackingNumber, o.trackingUrl),
} : null;

const CONDITIONS = ['Comme neuf', 'Très bon état', 'Bon état', 'État d\'usage', 'À restaurer'];

const isAvailable = p => p.status === 'active' && p.stock > 0;
const publicPart = p => ({
  id: p.id, ref: p.ref, title: p.title, brand: p.brand, model: p.model,
  yearFrom: p.yearFrom, yearTo: p.yearTo, category: p.category, condition: p.condition,
  price: p.price, stock: p.stock, description: p.description, compat: p.compat || '',
  mileage: p.mileage || null, images: p.images, createdAt: p.createdAt, sold: p.stock <= 0,
});

/* ------------------------------------------------------------------ */
/* App                                                                 */
/* ------------------------------------------------------------------ */
const app = express();
app.disable('x-powered-by');

// Webhook Stripe : corps brut obligatoire, avant express.json()
app.post('/api/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  if (!stripe || !STRIPE_WEBHOOK_SECRET) return res.status(400).send('Webhook non configuré');
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    return res.status(400).send(`Signature invalide: ${err.message}`);
  }
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const s = event.data.object;
    if (s.payment_status === 'paid') fulfillOrder(s.id, s);
  }
  if (event.type === 'checkout.session.expired') releaseOrder(event.data.object.id);
  res.json({ received: true });
});

app.use(express.json({ limit: '1mb' }));

// Front + librairies
app.use('/vendor/gsap', express.static(path.join(__dirname, 'node_modules/gsap/dist')));
app.use('/vendor/lenis', express.static(path.join(__dirname, 'node_modules/lenis/dist')));
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

/* ---------------------------- Catalogue --------------------------- */
app.get('/api/meta', (req, res) => {
  const tree = {};
  for (const p of db.data.parts.filter(isAvailable)) {
    tree[p.brand] ??= {};
    tree[p.brand][p.model] ??= new Set();
    for (let y = p.yearFrom; y <= p.yearTo; y++) tree[p.brand][p.model].add(y);
  }
  const brands = Object.keys(tree).sort().map(brand => ({
    name: brand,
    count: db.data.parts.filter(p => isAvailable(p) && p.brand === brand).length,
    models: Object.keys(tree[brand]).sort().map(model => ({
      name: model,
      years: [...tree[brand][model]].sort((a, b) => b - a),
    })),
  }));
  const counts = {};
  for (const p of db.data.parts.filter(isAvailable)) counts[p.category] = (counts[p.category] || 0) + 1;
  res.json({
    brands,
    categories: CATEGORIES.map(name => ({ name, count: counts[name] || 0 })),
    conditions: CONDITIONS,
    total: db.data.parts.filter(isAvailable).length,
    shipping: { cents: SHIPPING_CENTS, freeFrom: FREE_SHIPPING_FROM_CENTS },
    paymentMode: stripe ? 'stripe' : 'demo',
  });
});

app.get('/api/parts', (req, res) => {
  const { brand, model, year, category, condition, q, sort, min, max, limit } = req.query;
  let list = db.data.parts.filter(isAvailable);
  if (brand) list = list.filter(p => p.brand === brand);
  if (model) list = list.filter(p => p.model === model);
  if (year) { const y = Number(year); list = list.filter(p => y >= p.yearFrom && y <= p.yearTo); }
  if (category) list = list.filter(p => p.category === category);
  if (condition) list = list.filter(p => p.condition === condition);
  if (min) list = list.filter(p => p.price >= Number(min) * 100);
  if (max) list = list.filter(p => p.price <= Number(max) * 100);
  if (q) {
    const terms = normalize(q).split(/\s+/).filter(Boolean);
    list = list.filter(p => {
      const hay = normalize([p.title, p.brand, p.model, p.category, p.ref, p.compat, p.description].join(' '));
      return terms.every(t => hay.includes(t));
    });
  }
  const sorters = {
    recent: (a, b) => b.createdAt.localeCompare(a.createdAt),
    'prix-asc': (a, b) => a.price - b.price,
    'prix-desc': (a, b) => b.price - a.price,
    annee: (a, b) => b.yearTo - a.yearTo,
  };
  list = [...list].sort(sorters[sort] || sorters.recent);
  const total = list.length;
  if (limit) list = list.slice(0, Number(limit));
  res.json({ total, parts: list.map(publicPart) });
});

app.get('/api/parts/:id', (req, res) => {
  const p = db.data.parts.find(x => x.id === req.params.id && x.status === 'active');
  if (!p) return res.status(404).json({ error: 'Pièce introuvable' });
  const related = db.data.parts
    .filter(x => x.id !== p.id && isAvailable(x) && (x.brand === p.brand))
    .sort((a, b) => (b.model === p.model) - (a.model === p.model))
    .slice(0, 4).map(publicPart);
  res.json({ part: publicPart(p), related });
});

/* ----------------------------- Paiement --------------------------- */
app.post('/api/checkout', async (req, res) => {
  try {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    if (!items.length) return res.status(400).json({ error: 'Panier vide' });
    const lines = [];
    for (const it of items) {
      const p = db.data.parts.find(x => x.id === it.id);
      const qty = Math.max(1, Math.floor(Number(it.qty) || 1));
      if (!p || !isAvailable(p)) return res.status(409).json({ error: `« ${p ? p.title : it.id} » n'est plus disponible` });
      if (qty > p.stock) return res.status(409).json({ error: `Stock insuffisant pour « ${p.title} » (${p.stock} dispo)` });
      lines.push({ part: p, qty });
    }
    const subtotal = lines.reduce((s, l) => s + l.part.price * l.qty, 0);
    const shipping = subtotal >= FREE_SHIPPING_FROM_CENTS ? 0 : SHIPPING_CENTS;

    const order = {
      id: crypto.randomUUID(),
      sessionId: null,
      status: 'pending',
      items: lines.map(l => ({ id: l.part.id, ref: l.part.ref, title: l.part.title, price: l.part.price, qty: l.qty })),
      subtotal, shipping, total: subtotal + shipping,
      customer: null,
      createdAt: new Date().toISOString(),
    };
    const client = currentCustomer(req);
    if (client) order.customerId = client.id;

    if (!stripe) {
      // Mode démo : aucune clé Stripe configurée, on simule un paiement réussi
      order.sessionId = 'demo_' + order.id;
      order.demo = true;
      db.data.orders.push(order);
      db.save();
      fulfillOrder(order.sessionId, { customer_details: client
        ? { name: fullName(client), email: client.email, phone: client.phone || null, address: client.address }
        : { name: 'Client démo', email: 'demo@exemple.fr' } });
      return res.json({ url: `/succes?session_id=${order.sessionId}` });
    }

    const canShowImages = BASE_URL.startsWith('https://');
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      locale: 'fr',
      line_items: lines.map(l => ({
        quantity: l.qty,
        price_data: {
          currency: 'eur',
          unit_amount: l.part.price,
          product_data: {
            name: `${l.part.title} — ${l.part.brand} ${l.part.model}`,
            description: `Réf. ${l.part.ref} · ${l.part.yearFrom}–${l.part.yearTo} · ${l.part.condition}`,
            ...(canShowImages && l.part.images[0] ? { images: [BASE_URL + l.part.images[0]] } : {}),
          },
        },
      })),
      shipping_address_collection: { allowed_countries: SHIP_COUNTRIES },
      shipping_options: [{
        shipping_rate_data: {
          type: 'fixed_amount',
          display_name: shipping === 0 ? 'Livraison offerte' : 'Livraison suivie',
          fixed_amount: { amount: shipping, currency: 'eur' },
          delivery_estimate: { minimum: { unit: 'business_day', value: 2 }, maximum: { unit: 'business_day', value: 5 } },
        },
      }],
      phone_number_collection: { enabled: true },
      ...(client ? { customer_email: client.email } : {}),
      expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
      success_url: `${BASE_URL}/succes?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${BASE_URL}/annule`,
      metadata: { orderId: order.id },
    });
    order.sessionId = session.id;
    db.data.orders.push(order);
    db.save();
    res.json({ url: session.url });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Impossible de créer le paiement. Réessayez dans un instant.' });
  }
});

// Vérification au retour du client (filet de sécurité si le webhook n'est pas encore arrivé)
app.get('/api/order/:sessionId', async (req, res) => {
  const order = db.data.orders.find(o => o.sessionId === req.params.sessionId);
  if (!order) return res.status(404).json({ error: 'Commande introuvable' });
  if (order.status === 'pending' && stripe) {
    try {
      const s = await stripe.checkout.sessions.retrieve(order.sessionId);
      if (s.payment_status === 'paid') fulfillOrder(s.id, s);
    } catch (e) { console.error(e.message); }
  }
  res.json({
    number: order.id.slice(0, 8).toUpperCase(), status: order.status,
    items: order.items, subtotal: order.subtotal, shipping: order.shipping, total: order.total,
    email: order.customer?.email || null, demo: !!order.demo,
    confirmationEmail: !(order.demo && !order.customerId),
  });
});

function fulfillOrder(sessionId, session) {
  const order = db.data.orders.find(o => o.sessionId === sessionId);
  if (!order || order.status === 'paid') return;
  order.status = 'paid';
  order.paidAt = new Date().toISOString();
  const cd = session.customer_details || {};
  order.customer = {
    name: cd.name || null, email: cd.email || null, phone: cd.phone || null,
    address: session.shipping_details?.address || session.collected_information?.shipping_details?.address || cd.address || null,
  };
  if (session.amount_total) order.total = session.amount_total;
  for (const it of order.items) {
    const p = db.data.parts.find(x => x.id === it.id);
    if (p) p.stock = Math.max(0, p.stock - it.qty);
  }
  invoices.issueInvoice(db, order, Object.fromEntries(db.data.parts.map(p => [p.id, p])));
  db.save();
  console.log(`✓ Commande payée ${order.id} — ${(order.total / 100).toFixed(2)} € — facture ${order.invoice.number}`);
  // Pas d'e-mail pour une commande de démonstration passée sans compte (adresse fictive)
  if (order.customer.email && !(order.demo && !order.customerId)) {
    invoices.renderPdf(order.invoice)
      .then(pdf => mailer.orderConfirmation(order, pdf))
      .then(() => { order.confirmationSentAt = new Date().toISOString(); db.save(); })
      .catch(e => console.error('E-mail de confirmation de commande :', e.message));
  }
}
function releaseOrder(sessionId) {
  const order = db.data.orders.find(o => o.sessionId === sessionId);
  if (order && order.status === 'pending') { order.status = 'expired'; db.save(); }
}

/* ------------------------------ Admin ----------------------------- */
// Identifiants du gérant : stockés chiffrés (scrypt) dans data/db.json.
// Au premier démarrage ils sont créés depuis ADMIN_USER / ADMIN_PASSWORD (.env).
// ADMIN_RESET=1 dans .env réinitialise les identifiants depuis .env (mot de passe oublié).
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(String(password), salt, 64).toString('hex') };
}
function checkPassword(password, cred) {
  const h = Buffer.from(hashPassword(password, cred.salt).hash, 'hex');
  return crypto.timingSafeEqual(h, Buffer.from(cred.hash, 'hex'));
}
if (!db.data.admin || process.env.ADMIN_RESET === '1') {
  db.data.admin = { user: ADMIN_USER, ...hashPassword(ADMIN_PASSWORD), v: (db.data.admin?.v || 0) + 1, updatedAt: new Date().toISOString() };
  db.save();
  if (process.env.ADMIN_RESET === '1') console.log('  ↺  Identifiants gérant réinitialisés depuis .env — retirez ADMIN_RESET=1');
}
const sameText = (a, b) => {
  const x = crypto.createHash('sha256').update(String(a).trim().toLowerCase()).digest();
  const y = crypto.createHash('sha256').update(String(b).trim().toLowerCase()).digest();
  return crypto.timingSafeEqual(x, y);
};

function sign(payload) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex');
}
function readCookie(req, name) {
  const m = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(name + '='));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : null;
}
const SESSION_HOURS = 12;
function setSession(res) {
  const exp = Date.now() + SESSION_HOURS * 3600 * 1000;
  const v = db.data.admin.v;
  const secure = BASE_URL.startsWith('https://') ? '; Secure' : '';
  res.setHeader('Set-Cookie', `t2g_admin=${exp}.${v}.${sign(`admin:${exp}:${v}`)}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${SESSION_HOURS * 3600}${secure}`);
}
function requireAdmin(req, res, next) {
  const tok = readCookie(req, 't2g_admin');
  if (tok) {
    const [exp, v, sig] = tok.split('.');
    const expected = sign(`admin:${exp}:${v}`);
    // v = version des identifiants : changer de mot de passe déconnecte les autres sessions
    if (sig && sig.length === expected.length && Number(exp) > Date.now() && Number(v) === db.data.admin.v
      && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return next();
  }
  res.status(401).json({ error: 'Non autorisé' });
}

const loginAttempts = new Map();
app.post('/api/admin/login', (req, res) => {
  const ip = req.ip;
  const a = loginAttempts.get(ip) || { n: 0, t: Date.now() };
  if (Date.now() - a.t > 15 * 60 * 1000) { a.n = 0; a.t = Date.now(); }
  if (a.n >= 8) return res.status(429).json({ error: 'Trop de tentatives. Réessayez dans 15 minutes.' });
  const { username = '', password = '' } = req.body || {};
  const userOk = sameText(username, db.data.admin.user);
  const passOk = checkPassword(password, db.data.admin);
  if (!userOk || !passOk) {
    a.n++; loginAttempts.set(ip, a);
    return res.status(401).json({ error: 'Identifiant ou mot de passe incorrect' });
  }
  loginAttempts.delete(ip);
  setSession(res);
  res.json({ ok: true });
});
app.post('/api/admin/logout', (req, res) => {
  res.setHeader('Set-Cookie', 't2g_admin=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0');
  res.json({ ok: true });
});
app.get('/api/admin/me', requireAdmin, (req, res) => res.json({
  ok: true, user: db.data.admin.user, paymentMode: stripe ? 'stripe' : 'demo',
  categories: CATEGORIES, conditions: CONDITIONS, carriers: Object.entries(CARRIERS).map(([id, c]) => ({ id, name: c.name })), paymentMethods: PAYMENT_METHODS, mailConfigured: mailer.configured, nextRef: 'T2G-' + String((db.data.seq || 0) + 1).padStart(4, '0'),
}));
app.post('/api/admin/account', requireAdmin, (req, res) => {
  const { current = '', username = '', password = '' } = req.body || {};
  if (!checkPassword(current, db.data.admin)) return res.status(400).json({ error: 'Mot de passe actuel incorrect' });
  const user = String(username).trim() || db.data.admin.user;
  if (!/^[\w.@-]{3,40}$/.test(user)) return res.status(400).json({ error: 'Identifiant : 3 à 40 caractères (lettres, chiffres, . _ - @)' });
  if (password && String(password).length < 8) return res.status(400).json({ error: 'Le nouveau mot de passe doit faire au moins 8 caractères' });
  const cred = password ? hashPassword(password) : { salt: db.data.admin.salt, hash: db.data.admin.hash };
  db.data.admin = { user, ...cred, v: db.data.admin.v + (password ? 1 : 0), updatedAt: new Date().toISOString() };
  db.save();
  setSession(res);
  res.json({ ok: true, user });
});

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => {
      const ext = ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif' })[file.mimetype] || '.jpg';
      cb(null, Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex') + ext);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 12 },
  fileFilter: (req, file, cb) => cb(null, /^image\/(jpeg|png|webp|avif)$/.test(file.mimetype)),
});

function partFromBody(body, existing = {}) {
  const yearFrom = parseInt(body.yearFrom, 10);
  const yearTo = parseInt(body.yearTo, 10) || yearFrom;
  const price = Math.round(parseFloat(String(body.price).replace(',', '.')) * 100);
  const ref = String(body.ref || '').trim().toUpperCase().replace(/\s+/g, '-');
  const errors = [];
  if (!body.title?.trim()) errors.push('Titre requis');
  if (!body.brand?.trim()) errors.push('Marque requise');
  if (!body.model?.trim()) errors.push('Modèle requis');
  if (!yearFrom || yearFrom < 1950 || yearFrom > 2100) errors.push('Année de début invalide');
  if (yearTo < yearFrom) errors.push('L\'année de fin doit être ≥ année de début');
  if (!Number.isFinite(price) || price <= 0) errors.push('Prix invalide');
  if (ref && !/^[A-Z0-9][A-Z0-9._/-]{0,39}$/.test(ref)) errors.push('Référence : lettres, chiffres, - _ . / (40 max)');
  if (ref && db.data.parts.some(p => p.ref === ref && p.id !== existing.id)) errors.push(`La référence ${ref} existe déjà`);
  return {
    errors, ref,
    part: {
      ...existing,
      title: body.title?.trim(), brand: capitalize(body.brand?.trim()), model: body.model?.trim(),
      yearFrom, yearTo, price,
      category: CATEGORIES.includes(body.category) ? body.category : 'Accessoires',
      condition: CONDITIONS.includes(body.condition) ? body.condition : 'Bon état',
      stock: Math.max(0, parseInt(body.stock, 10) || 0),
      description: (body.description || '').trim(),
      compat: (body.compat || '').trim(),
      mileage: parseInt(body.mileage, 10) || null,
      status: body.status === 'hidden' ? 'hidden' : 'active',
    },
  };
}

// Ordre des photos envoyé par l'interface : URL existante, ou "new:N" pour le N-ième fichier envoyé
function orderImages(body, files, existingImages = []) {
  const uploaded = (files || []).map(f => '/uploads/' + f.filename);
  let order = [];
  try { order = JSON.parse(body.imageOrder || '[]'); } catch {}
  const used = new Set();
  const images = [];
  for (const o of Array.isArray(order) ? order : []) {
    const m = /^new:(\d+)$/.exec(o);
    const url = m ? uploaded[Number(m[1])] : existingImages.includes(o) ? o : null;
    if (url && !used.has(url)) { used.add(url); images.push(url); }
  }
  uploaded.forEach(u => { if (!used.has(u)) images.push(u); }); // fichiers non listés : ajoutés à la fin
  return images.slice(0, 12);
}

app.get('/api/admin/parts', requireAdmin, (req, res) => {
  res.json([...db.data.parts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
});
app.post('/api/admin/parts', requireAdmin, upload.array('images', 12), (req, res) => {
  const { errors, part, ref } = partFromBody(req.body);
  if (errors.length) { cleanupFiles(req.files); return res.status(400).json({ error: errors.join(' · ') }); }
  part.id = crypto.randomBytes(6).toString('hex');
  part.ref = ref || db.nextRef();
  // Duplication : on peut réutiliser les photos d'un autre article (copie des fichiers)
  const source = req.body.duplicateOf && db.data.parts.find(p => p.id === req.body.duplicateOf);
  const reusable = source ? source.images.filter(i => !i.includes('placeholder')) : [];
  let images = orderImages(req.body, req.files, reusable);
  images = images.map(u => (reusable.includes(u) ? copyUpload(u) : u));
  part.images = images.length ? images : ['/img/parts/placeholder.svg'];
  part.createdAt = new Date().toISOString();
  db.data.parts.push(part);
  db.save();
  res.json(part);
});
app.put('/api/admin/parts/:id', requireAdmin, upload.array('images', 12), (req, res) => {
  const existing = db.data.parts.find(p => p.id === req.params.id);
  if (!existing) { cleanupFiles(req.files); return res.status(404).json({ error: 'Introuvable' }); }
  const { errors, part, ref } = partFromBody(req.body, existing);
  if (errors.length) { cleanupFiles(req.files); return res.status(400).json({ error: errors.join(' · ') }); }
  if (ref) part.ref = ref;
  const images = req.body.imageOrder === undefined ? existing.images : orderImages(req.body, req.files, existing.images);
  for (const img of existing.images) if (!images.includes(img)) removeUpload(img);
  part.images = images.length ? images : ['/img/parts/placeholder.svg'];
  part.updatedAt = new Date().toISOString();
  Object.assign(existing, part);
  db.save();
  res.json(existing);
});
app.delete('/api/admin/parts/:id', requireAdmin, (req, res) => {
  const i = db.data.parts.findIndex(p => p.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Introuvable' });
  const [p] = db.data.parts.splice(i, 1);
  p.images.forEach(removeUpload);
  db.save();
  res.json({ ok: true });
});
app.get('/api/admin/orders', requireAdmin, (req, res) => {
  res.json([...db.data.orders].filter(o => o.status !== 'expired').sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(o => ({ ...o, shipment: shipmentOf(o) })));
});
app.patch('/api/admin/orders/:id', requireAdmin, async (req, res) => {
  const o = db.data.orders.find(x => x.id === req.params.id);
  if (!o) return res.status(404).json({ error: 'Introuvable' });
  const b = req.body || {};
  if (b.shipped === false) {
    Object.assign(o, { shippedAt: null, carrier: null, trackingNumber: null, trackingUrl: null });
    db.save();
    return res.json(o);
  }
  if (b.shipped === true) {
    if (o.status !== 'paid') return res.status(400).json({ error: 'Seule une commande payée peut être expédiée' });
    const carrier = CARRIERS[b.carrier] ? b.carrier : null;
    const number = String(b.trackingNumber || '').trim().replace(/\s+/g, '').slice(0, 60);
    const custom = String(b.trackingUrl || '').trim().slice(0, 300);
    if (custom && !/^https?:\/\//.test(custom)) return res.status(400).json({ error: 'Le lien de suivi doit commencer par https://' });
    o.shippedAt = o.shippedAt || new Date().toISOString();
    Object.assign(o, { carrier, trackingNumber: number || null, trackingUrl: custom || null });
    db.save();
    let emailed = false;
    if (b.notify && o.customer?.email && !(o.demo && !o.customerId)) {
      try { await mailer.orderShipped(o, shipmentOf(o)); o.shippedEmailAt = new Date().toISOString(); db.save(); emailed = true; }
      catch (e) { console.error('E-mail d\'expédition :', e.message); return res.status(502).json({ error: 'Suivi enregistré, mais l\'e-mail n\'a pas pu partir : ' + e.message, order: o }); }
    }
    return res.json({ ...o, emailed, emailSimulated: emailed && !mailer.configured });
  }
  res.status(400).json({ error: 'Requête invalide' });
});

function copyUpload(url) {
  if (!url.startsWith('/uploads/')) return url;
  const name = Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex') + path.extname(url);
  try { fs.copyFileSync(path.join(UPLOAD_DIR, path.basename(url)), path.join(UPLOAD_DIR, name)); return '/uploads/' + name; } catch { return url; }
}

/* --------------------------- Comptes clients --------------------------- */
// Session client : cookie signé « id.exp.v.sig », valable 30 jours.
// v = version du mot de passe : le changer déconnecte les autres appareils.
const CLIENT_DAYS = 30;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const normEmail = e => String(e || '').trim().toLowerCase();
const clean = (s, n = 80) => String(s ?? '').trim().slice(0, n);
const fullName = c => [c.firstName, c.lastName].filter(Boolean).join(' ');
const publicCustomer = c => ({
  id: c.id, email: c.email, firstName: c.firstName, lastName: c.lastName, phone: c.phone || '',
  address: c.address || null, newsletter: !!c.newsletter, createdAt: c.createdAt,
});
function setClientSession(res, c) {
  const exp = Date.now() + CLIENT_DAYS * 864e5;
  const secure = BASE_URL.startsWith('https://') ? '; Secure' : '';
  res.setHeader('Set-Cookie', `t2g_client=${c.id}.${exp}.${c.v}.${sign(`client:${c.id}:${exp}:${c.v}`)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${CLIENT_DAYS * 86400}${secure}`);
}
function clearClientSession(res) {
  res.setHeader('Set-Cookie', 't2g_client=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
}
function currentCustomer(req) {
  const tok = readCookie(req, 't2g_client');
  if (!tok) return null;
  const [id, exp, v, sig] = tok.split('.');
  const expected = sign(`client:${id}:${exp}:${v}`);
  if (!sig || sig.length !== expected.length || Number(exp) < Date.now() || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const c = db.data.customers.find(x => x.id === id);
  return c && c.v === Number(v) ? c : null;
}
function requireClient(req, res, next) {
  const c = currentCustomer(req);
  if (!c) return res.status(401).json({ error: 'Connectez-vous pour continuer' });
  req.customer = c; next();
}
function addressFromBody(a) {
  if (!a || typeof a !== 'object') return null;
  const addr = { line1: clean(a.line1, 120), line2: clean(a.line2, 120), postal_code: clean(a.postal_code, 12), city: clean(a.city, 80), country: clean(a.country, 2).toUpperCase() || 'FR' };
  return addr.line1 || addr.city ? addr : null;
}
const ordersOf = c => db.data.orders
  .filter(o => o.status === 'paid' && (o.customerId === c.id || normEmail(o.customer?.email) === c.email))
  .sort((a, b) => (b.paidAt || b.createdAt).localeCompare(a.paidAt || a.createdAt))
  .map(o => ({
    number: o.id.slice(0, 8).toUpperCase(), date: o.paidAt || o.createdAt, items: o.items,
    subtotal: o.subtotal, shipping: o.shipping, total: o.total, shipped: !!o.shippedAt, shippedAt: o.shippedAt || null, shipment: shipmentOf(o),
    address: o.customer?.address || null, demo: !!o.demo,
    invoiceNumber: o.invoice?.number || null, creditNumber: o.creditNote?.number || null, channel: o.channel || 'web',
  }));

const clientAttempts = new Map();
function tooMany(key) {
  const a = clientAttempts.get(key) || { n: 0, t: Date.now() };
  if (Date.now() - a.t > 15 * 60 * 1000) { a.n = 0; a.t = Date.now(); }
  clientAttempts.set(key, a);
  return a;
}

app.post('/api/account/register', (req, res) => {
  const b = req.body || {};
  const email = normEmail(b.email);
  const errors = [];
  if (!clean(b.firstName)) errors.push('Prénom requis');
  if (!clean(b.lastName)) errors.push('Nom requis');
  if (!EMAIL_RE.test(email) || email.length > 120) errors.push('Adresse e-mail invalide');
  if (String(b.password || '').length < 8) errors.push('Mot de passe : 8 caractères minimum');
  if (!b.consent) errors.push('Merci d\'accepter l\'utilisation de vos données pour gérer votre compte');
  if (errors.length) return res.status(400).json({ error: errors.join(' · ') });
  const a = tooMany('reg:' + req.ip);
  if (a.n >= 10) return res.status(429).json({ error: 'Trop de créations de compte. Réessayez plus tard.' });
  a.n++;
  if (db.data.customers.some(c => c.email === email)) return res.status(409).json({ error: 'Un compte existe déjà avec cette adresse e-mail. Connectez-vous.' });
  const c = {
    id: crypto.randomBytes(8).toString('hex'), email,
    firstName: clean(b.firstName, 60), lastName: clean(b.lastName, 60), phone: clean(b.phone, 30),
    address: null, newsletter: !!b.newsletter, ...hashPassword(b.password), v: 1,
    createdAt: new Date().toISOString(), consentAt: new Date().toISOString(),
  };
  db.data.customers.push(c);
  db.save();
  setClientSession(res, c);
  res.json({ ok: true, customer: publicCustomer(c) });
  mailer.welcome(c).catch(e => console.error('E-mail de bienvenue :', e.message));
});

app.post('/api/account/login', (req, res) => {
  const email = normEmail(req.body?.email);
  const a = tooMany('login:' + req.ip + ':' + email);
  if (a.n >= 8) return res.status(429).json({ error: 'Trop de tentatives. Réessayez dans 15 minutes.' });
  const c = db.data.customers.find(x => x.email === email);
  // on calcule toujours un hash pour ne pas révéler si l'e-mail existe
  const ok = c ? checkPassword(req.body?.password || '', c) : (hashPassword('x'), false);
  if (!ok) { a.n++; return res.status(401).json({ error: 'E-mail ou mot de passe incorrect' }); }
  clientAttempts.delete('login:' + req.ip + ':' + email);
  c.lastLoginAt = new Date().toISOString(); db.save();
  setClientSession(res, c);
  res.json({ ok: true, customer: publicCustomer(c) });
});

app.post('/api/account/logout', (req, res) => { clearClientSession(res); res.json({ ok: true }); });

// Renvoie toujours 200 : { customer: null } si personne n'est connecté
app.get('/api/account/me', (req, res) => {
  const c = currentCustomer(req);
  res.json(c ? { customer: publicCustomer(c), orders: ordersOf(c) } : { customer: null });
});

app.put('/api/account/profile', requireClient, (req, res) => {
  const b = req.body || {}, c = req.customer;
  if (!clean(b.firstName) || !clean(b.lastName)) return res.status(400).json({ error: 'Prénom et nom requis' });
  const email = b.email !== undefined ? normEmail(b.email) : c.email;
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Adresse e-mail invalide' });
  if (email !== c.email && db.data.customers.some(x => x.email === email)) return res.status(409).json({ error: 'Cette adresse e-mail est déjà utilisée' });
  Object.assign(c, {
    firstName: clean(b.firstName, 60), lastName: clean(b.lastName, 60), phone: clean(b.phone, 30), email,
    address: addressFromBody(b.address), newsletter: !!b.newsletter, updatedAt: new Date().toISOString(),
    ...(!!b.newsletter && !c.newsletter ? { newsletterAt: new Date().toISOString() } : {}),
  });
  db.save();
  res.json({ ok: true, customer: publicCustomer(c) });
});

app.post('/api/account/password', requireClient, (req, res) => {
  const c = req.customer;
  if (!checkPassword(req.body?.current || '', c)) return res.status(400).json({ error: 'Mot de passe actuel incorrect' });
  if (String(req.body?.password || '').length < 8) return res.status(400).json({ error: 'Nouveau mot de passe : 8 caractères minimum' });
  Object.assign(c, hashPassword(req.body.password), { v: c.v + 1, updatedAt: new Date().toISOString() });
  delete c.resetHash; delete c.resetExp;
  db.save();
  setClientSession(res, c);
  res.json({ ok: true });
  mailer.passwordChanged(c).catch(e => console.error('E-mail de confirmation :', e.message));
});

// Mot de passe oublié : envoie un lien unique (valable RESET_MINUTES) par e-mail.
// La réponse est toujours la même, pour ne pas révéler quelles adresses ont un compte.
const tokenHash = t => crypto.createHash('sha256').update(String(t)).digest('hex');
app.post('/api/account/forgot', (req, res) => {
  const email = normEmail(req.body?.email);
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Adresse e-mail invalide' });
  const byIp = tooMany('forgot-ip:' + req.ip), byMail = tooMany('forgot:' + email);
  if (byIp.n >= 10 || byMail.n >= 3) return res.status(429).json({ error: 'Trop de demandes. Réessayez dans 15 minutes.' });
  byIp.n++; byMail.n++;
  res.json({ ok: true });
  const c = db.data.customers.find(x => x.email === email);
  if (!c) return;
  const token = crypto.randomBytes(32).toString('base64url');
  c.resetHash = tokenHash(token);
  c.resetExp = Date.now() + RESET_MINUTES * 60 * 1000;
  db.save();
  mailer.passwordReset(c, `${BASE_URL}/reinitialiser?token=${token}`, RESET_MINUTES)
    .catch(e => console.error('E-mail de réinitialisation :', e.message));
});
const customerByToken = token => {
  if (!token || String(token).length < 20) return null;
  const h = tokenHash(token);
  return db.data.customers.find(x => x.resetHash && x.resetHash.length === h.length
    && crypto.timingSafeEqual(Buffer.from(x.resetHash), Buffer.from(h)) && x.resetExp > Date.now()) || null;
};
app.get('/api/account/reset', (req, res) => {
  const c = customerByToken(req.query.token);
  res.json(c ? { valid: true, firstName: c.firstName, email: c.email.replace(/^(.{2}).*(@.*)$/, '$1•••$2') } : { valid: false });
});
app.post('/api/account/reset', (req, res) => {
  const a = tooMany('reset:' + req.ip);
  if (a.n >= 20) return res.status(429).json({ error: 'Trop de tentatives. Réessayez dans 15 minutes.' });
  a.n++;
  const c = customerByToken(req.body?.token);
  if (!c) return res.status(400).json({ error: 'Ce lien n\'est plus valable. Faites une nouvelle demande.' });
  if (String(req.body?.password || '').length < 8) return res.status(400).json({ error: 'Mot de passe : 8 caractères minimum' });
  Object.assign(c, hashPassword(req.body.password), { v: c.v + 1, updatedAt: new Date().toISOString(), lastLoginAt: new Date().toISOString() });
  delete c.resetHash; delete c.resetExp; // lien à usage unique
  db.save();
  setClientSession(res, c);
  res.json({ ok: true, customer: publicCustomer(c) });
  mailer.passwordChanged(c).catch(e => console.error('E-mail de confirmation :', e.message));
});

// Droit à l'effacement (RGPD) : supprime le compte ; les commandes restent pour la comptabilité, détachées du compte
app.delete('/api/account', requireClient, (req, res) => {
  const c = req.customer;
  if (!checkPassword(req.body?.password || '', c)) return res.status(400).json({ error: 'Mot de passe incorrect' });
  db.data.orders.forEach(o => { if (o.customerId === c.id) delete o.customerId; });
  db.data.customers = db.data.customers.filter(x => x.id !== c.id);
  db.data.subscribers = db.data.subscribers.filter(s => s.email !== c.email);
  db.save();
  clearClientSession(res);
  res.json({ ok: true });
});

app.get('/api/admin/customers', requireAdmin, (req, res) => {
  res.json(db.data.customers.map(c => {
    const o = ordersOf(c);
    return { ...publicCustomer(c), lastLoginAt: c.lastLoginAt || null, orders: o.length, spent: o.reduce((s, x) => s + x.total, 0) };
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
});

/* ----------------------- Abonnés aux nouveaux arrivages ----------------------- */
// Deux sources : le formulaire du pied de page (db.data.subscribers) et les clients
// ayant coché « me prévenir des nouveaux arrivages » (customer.newsletter).
// Chaque abonné a un jeton de désinscription utilisé dans les liens des e-mails.
const newToken = () => crypto.randomBytes(18).toString('base64url');
const unsubscribeUrl = token => `${BASE_URL}/desinscription?token=${token}`;
function customerNewsletterToken(c) {
  if (!c.newsletterToken) { c.newsletterToken = newToken(); db.save(); }
  return c.newsletterToken;
}

app.post('/api/newsletter', (req, res) => {
  const email = normEmail(req.body?.email);
  if (!EMAIL_RE.test(email) || email.length > 120) return res.status(400).json({ error: 'Adresse e-mail invalide' });
  const a = tooMany('nl:' + req.ip);
  if (a.n >= 10) return res.status(429).json({ error: 'Trop de tentatives. Réessayez plus tard.' });
  a.n++;
  const customer = db.data.customers.find(c => c.email === email);
  let sub = db.data.subscribers.find(s => s.email === email);
  if (sub || customer?.newsletter) return res.json({ ok: true, already: true });
  if (customer) {
    customer.newsletter = true; customer.newsletterAt = new Date().toISOString();
    db.save();
    res.json({ ok: true });
    mailer.newsletterWelcome(email, unsubscribeUrl(customerNewsletterToken(customer))).catch(e => console.error('E-mail arrivages :', e.message));
    return;
  }
  sub = { email, token: newToken(), source: 'pied de page', createdAt: new Date().toISOString(), consent: 'formulaire « Nouveaux arrivages » du site' };
  db.data.subscribers.push(sub);
  db.save();
  res.json({ ok: true });
  mailer.newsletterWelcome(email, unsubscribeUrl(sub.token)).catch(e => console.error('E-mail arrivages :', e.message));
});

function findByUnsubToken(token) {
  if (!token || String(token).length < 16) return null;
  const sub = db.data.subscribers.find(s => s.token === token);
  if (sub) return { email: sub.email, remove: () => { db.data.subscribers = db.data.subscribers.filter(s => s !== sub); } };
  const c = db.data.customers.find(x => x.newsletterToken === token);
  if (c) return { email: c.email, remove: () => { c.newsletter = false; } };
  return null;
}
app.get('/api/newsletter/unsubscribe', (req, res) => {
  const f = findByUnsubToken(req.query.token);
  res.json(f ? { valid: true, email: f.email.replace(/^(.{2}).*(@.*)$/, '$1•••$2') } : { valid: false });
});
app.post('/api/newsletter/unsubscribe', (req, res) => {
  const f = findByUnsubToken(req.body?.token);
  if (f) { f.remove(); db.save(); }
  res.json({ ok: true }); // même réponse si déjà désinscrit
});

// Espace gérant : liste fusionnée (sans doublons) + export CSV pour Brevo / Mailjet
function subscriberList() {
  const list = db.data.subscribers.map(s => ({ email: s.email, firstName: '', lastName: '', source: 'Pied de page', createdAt: s.createdAt, unsubscribeUrl: unsubscribeUrl(s.token) }));
  for (const c of db.data.customers.filter(x => x.newsletter)) {
    if (list.some(s => s.email === c.email)) continue;
    list.push({ email: c.email, firstName: c.firstName, lastName: c.lastName, source: 'Compte client', createdAt: c.newsletterAt || c.createdAt, unsubscribeUrl: unsubscribeUrl(customerNewsletterToken(c)) });
  }
  return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
app.get('/api/admin/subscribers', requireAdmin, (req, res) => res.json(subscriberList()));
app.get('/api/admin/subscribers.csv', requireAdmin, (req, res) => {
  const cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['EMAIL', 'PRENOM', 'NOM', 'SOURCE', 'DATE_INSCRIPTION', 'LIEN_DESINSCRIPTION']]
    .concat(subscriberList().map(s => [s.email, s.firstName, s.lastName, s.source, s.createdAt.slice(0, 10), s.unsubscribeUrl]));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="abonnes-t2g-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send('﻿' + rows.map(r => r.map(cell).join(';')).join('\r\n'));
});
app.delete('/api/admin/subscribers/:email', requireAdmin, (req, res) => {
  const email = normEmail(req.params.email);
  db.data.subscribers = db.data.subscribers.filter(s => s.email !== email);
  const c = db.data.customers.find(x => x.email === email);
  if (c) c.newsletter = false;
  db.save();
  res.json({ ok: true });
});

/* -------------------------------- Factures -------------------------------- */
const partsIndex = () => Object.fromEntries(db.data.parts.map(p => [p.id, p]));
const sendPdf = (res, buf, filename) => {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(buf);
};
// Commandes payées avant l'arrivée des factures : on les facture dans l'ordre chronologique
(() => {
  const todo = db.data.orders.filter(o => o.status === 'paid' && !o.invoice).sort((a, b) => (a.paidAt || a.createdAt).localeCompare(b.paidAt || b.createdAt));
  if (!todo.length) return;
  const idx = partsIndex();
  todo.forEach(o => invoices.issueInvoice(db, o, idx));
  db.save();
  console.log(`  Factures      →  ${todo.length} facture(s) émise(s) pour des commandes déjà payées`);
})();

// Informations de l'entreprise (onglet « Mon entreprise »)
app.get('/api/admin/company', requireAdmin, (req, res) => res.json({ company: db.data.company, vatModes: invoices.VAT_MODES, mailConfigured: mailer.configured }));
app.put('/api/admin/company', requireAdmin, (req, res) => {
  const b = req.body || {};
  const str = (k, n = 120) => String(b[k] ?? '').trim().slice(0, n);
  const co = {
    name: str('name'), tradeName: str('tradeName'), legalForm: str('legalForm', 40), capital: str('capital', 40),
    address: str('address'), postalCode: str('postalCode', 12), city: str('city', 80), siret: str('siret', 20),
    rcsCity: str('rcsCity', 60), vatMode: invoices.VAT_MODES[b.vatMode] ? b.vatMode : 'franchise', vatNumber: str('vatNumber', 30),
    email: str('email'), phone: str('phone', 30), legalNotes: str('legalNotes', 1200),
    accountantEmail: normEmail(b.accountantEmail),
  };
  if (co.accountantEmail && !EMAIL_RE.test(co.accountantEmail)) return res.status(400).json({ error: 'E-mail de la comptable invalide' });
  const missing = [['name', 'Dénomination'], ['legalForm', 'Forme juridique'], ['address', 'Adresse'], ['postalCode', 'Code postal'], ['city', 'Ville'], ['siret', 'SIRET']].filter(([k]) => !co[k]).map(([, l]) => l);
  if (missing.length) return res.status(400).json({ error: 'À compléter : ' + missing.join(', ') });
  if (co.siret.replace(/\s/g, '').length !== 14 || /\D/.test(co.siret.replace(/\s/g, ''))) return res.status(400).json({ error: 'Le SIRET doit comporter 14 chiffres' });
  if (co.vatMode !== 'franchise' && !co.vatNumber) return res.status(400).json({ error: 'Indiquez votre numéro de TVA intracommunautaire pour ce régime' });
  db.data.company = co;
  db.save();
  res.json({ ok: true, company: co });
});
// Facture d'exemple avec les informations actuelles (rien n'est numéroté ni enregistré)
app.get('/api/admin/invoices/sample.pdf', requireAdmin, async (req, res) => {
  const fake = { data: { company: db.data.company, invoiceSeq: {} } };
  const order = {
    id: 'exemple0-0000', status: 'paid', paidAt: new Date().toISOString(), shipping: 0,
    items: db.data.parts.slice(0, 2).map(p => ({ id: p.id, title: p.title, ref: p.ref, price: p.price, qty: 1 })),
    customer: { name: 'Client Exemple', email: 'client@exemple.fr', address: { line1: '1 rue de l\'Exemple', postal_code: '75001', city: 'Paris', country: 'FR' } },
  };
  invoices.issueInvoice(fake, order, partsIndex());
  order.invoice.number = 'F-EXEMPLE';
  sendPdf(res, await invoices.renderPdf(order.invoice), 'Facture-exemple.pdf');
});
app.get('/api/admin/orders/:id/invoice.pdf', requireAdmin, async (req, res) => {
  const o = db.data.orders.find(x => x.id === req.params.id);
  if (!o?.invoice) return res.status(404).json({ error: 'Facture introuvable' });
  sendPdf(res, await invoices.renderPdf(o.invoice), `Facture-${o.invoice.number}.pdf`);
});
app.get('/api/admin/orders/:id/credit.pdf', requireAdmin, async (req, res) => {
  const o = db.data.orders.find(x => x.id === req.params.id);
  if (!o?.creditNote) return res.status(404).json({ error: 'Avoir introuvable' });
  sendPdf(res, await invoices.renderPdf(o.creditNote, 'credit'), `Avoir-${o.creditNote.number}.pdf`);
});
// Avoir (remboursement) : annule la facture. Le remboursement lui-même se fait dans Stripe.
app.post('/api/admin/orders/:id/credit', requireAdmin, (req, res) => {
  const o = db.data.orders.find(x => x.id === req.params.id);
  if (!o?.invoice) return res.status(400).json({ error: 'Cette commande n\'a pas de facture' });
  if (o.creditNote) return res.status(400).json({ error: 'Un avoir existe déjà pour cette commande' });
  invoices.issueCreditNote(db, o, req.body?.reason);
  if (req.body?.restock) for (const it of o.items) { const p = db.data.parts.find(x => x.id === it.id); if (p) p.stock += it.qty; }
  o.refundedAt = new Date().toISOString();
  db.save();
  res.json({ ok: true, creditNote: o.creditNote });
});
// Export comptable : toutes les factures et avoirs d'un mois (ZIP de PDF + journal des ventes)
app.get('/api/admin/invoices/export', requireAdmin, async (req, res) => {
  const month = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : new Date().toISOString().slice(0, 7);
  const { entries, buf } = await monthArchive(month);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="factures-T2G-${month}.zip"`);
  res.setHeader('X-Count', String(entries.length));
  res.send(buf);
});
// Le client télécharge sa facture depuis « Mes commandes »
app.get('/api/account/orders/:number/:kind.pdf', requireClient, async (req, res) => {
  const c = req.customer;
  const o = db.data.orders.find(x => x.status === 'paid' && x.id.slice(0, 8).toUpperCase() === String(req.params.number).toUpperCase()
    && (x.customerId === c.id || normEmail(x.customer?.email) === c.email));
  const d = req.params.kind === 'avoir' ? o?.creditNote : req.params.kind === 'facture' ? o?.invoice : null;
  if (!d) return res.status(404).json({ error: 'Document introuvable' });
  sendPdf(res, await invoices.renderPdf(d, req.params.kind === 'avoir' ? 'credit' : 'invoice'), `${req.params.kind === 'avoir' ? 'Avoir' : 'Facture'}-${d.number}.pdf`);
});

/* ---------------------- Ventes en main propre (comptoir) ---------------------- */
// Même numérotation de factures que le site : la facture est émise par issueInvoice.
const PAYMENT_METHODS = { especes: 'Espèces', cb: 'Carte bancaire (sur place)', cheque: 'Chèque', virement: 'Virement bancaire', autre: 'Autre' };
app.post('/api/admin/counter-sales', requireAdmin, async (req, res) => {
  const b = req.body || {};
  const name = String(b.customer?.name || '').trim().slice(0, 100);
  const email = normEmail(b.customer?.email);
  if (!name) return res.status(400).json({ error: 'Le nom du client est obligatoire sur une facture' });
  if (email && !EMAIL_RE.test(email)) return res.status(400).json({ error: 'Adresse e-mail du client invalide' });
  if (!PAYMENT_METHODS[b.payment]) return res.status(400).json({ error: 'Choisissez le moyen de paiement' });
  const today = new Date().toISOString().slice(0, 10);
  const saleDay = /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : today;
  if (saleDay > today) return res.status(400).json({ error: 'La date de vente ne peut pas être dans le futur' });
  const lines = Array.isArray(b.items) ? b.items : [];
  if (!lines.length) return res.status(400).json({ error: 'Ajoutez au moins un article' });
  const items = [];
  for (const l of lines) {
    const qty = Math.floor(Number(l.qty));
    const price = Math.round(parseFloat(String(l.price).replace(',', '.')) * 100);
    if (!(qty >= 1 && qty <= 999)) return res.status(400).json({ error: 'Quantité invalide' });
    if (!(price > 0)) return res.status(400).json({ error: 'Chaque article doit avoir un prix' });
    if (l.id) {
      const p = db.data.parts.find(x => x.id === l.id);
      if (!p) return res.status(400).json({ error: 'Un article n\'existe plus dans le catalogue' });
      if (qty > p.stock) return res.status(409).json({ error: `Stock insuffisant pour « ${p.title} » (${p.stock} disponible)` });
      items.push({ id: p.id, ref: p.ref, title: p.title, price, qty });
    } else {
      const title = String(l.title || '').trim().slice(0, 120);
      if (!title) return res.status(400).json({ error: 'Donnez une désignation à chaque ligne libre' });
      items.push({ id: null, ref: String(l.ref || '').trim().slice(0, 40), title, price, qty });
    }
  }
  const a = b.customer?.address || {};
  const address = a.line1 || a.city ? { line1: String(a.line1 || '').slice(0, 120), line2: '', postal_code: String(a.postal_code || '').slice(0, 12), city: String(a.city || '').slice(0, 80), country: 'FR' } : null;
  const total = items.reduce((s, i) => s + i.price * i.qty, 0);
  const paidAt = saleDay === today ? new Date().toISOString() : `${saleDay}T12:00:00.000Z`;
  const order = {
    id: crypto.randomUUID(), sessionId: null, status: 'paid', channel: 'comptoir',
    items, subtotal: total, shipping: 0, total,
    customer: { name, email: email || null, phone: String(b.customer?.phone || '').trim().slice(0, 30) || null, address },
    paymentLabel: PAYMENT_METHODS[b.payment], createdAt: new Date().toISOString(), paidAt, shippedAt: paidAt,
    customerId: email ? (db.data.customers.find(c => c.email === email)?.id || undefined) : undefined,
  };
  order.sessionId = 'comptoir_' + order.id;
  for (const it of items) if (it.id) { const p = db.data.parts.find(x => x.id === it.id); p.stock = Math.max(0, p.stock - it.qty); }
  db.data.orders.push(order);
  invoices.issueInvoice(db, order, partsIndex());
  db.save();
  console.log(`✓ Vente sur place ${order.id} — ${(total / 100).toFixed(2)} € — facture ${order.invoice.number}`);
  let emailed = false;
  if (b.sendEmail && email) {
    try { await mailer.counterInvoice(order, await invoices.renderPdf(order.invoice)); emailed = true; }
    catch (e) { console.error('E-mail facture comptoir :', e.message); }
  }
  res.json({ ok: true, order: { ...order, shipment: null }, emailed, emailSimulated: emailed && !mailer.configured });
});

// Envoi à la comptable : factures et avoirs du mois (ZIP) par e-mail
async function monthArchive(month) {
  const entries = [];
  for (const o of db.data.orders) {
    if (o.invoice && o.invoice.date.startsWith(month)) entries.push({ kind: 'invoice', doc: o.invoice });
    if (o.creditNote && o.creditNote.date.startsWith(month)) entries.push({ kind: 'credit', doc: o.creditNote });
  }
  entries.sort((x, y) => x.doc.date.localeCompare(y.doc.date) || x.doc.number.localeCompare(y.doc.number));
  const zip = new JSZip();
  zip.file(`journal-des-ventes-${month}.csv`, invoices.salesJournalCsv(entries));
  for (const e of entries) zip.file(`${e.kind === 'credit' ? 'Avoir' : 'Facture'}-${e.doc.number}.pdf`, await invoices.renderPdf(e.doc, e.kind));
  return { entries, buf: await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }) };
}
app.post('/api/admin/invoices/send', requireAdmin, async (req, res) => {
  const month = /^\d{4}-\d{2}$/.test(req.body?.month || '') ? req.body.month : new Date().toISOString().slice(0, 7);
  const to = normEmail(db.data.company?.accountantEmail);
  if (!EMAIL_RE.test(to)) return res.status(400).json({ error: 'Indiquez l\'e-mail de votre comptable dans « Mon entreprise »' });
  const { entries, buf } = await monthArchive(month);
  if (!entries.length) return res.status(400).json({ error: 'Aucune facture ni aucun avoir pour ce mois' });
  try {
    await mailer.accountantExport(to, month, buf, entries, db.data.company);
    res.json({ ok: true, to, count: entries.length, simulated: !mailer.configured });
  } catch (e) { res.status(502).json({ error: 'L\'e-mail n\'a pas pu partir : ' + e.message }); }
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Image trop lourde (10 Mo max)' : 'Erreur serveur' });
});
app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', '404.html')));

app.listen(PORT, () => {
  console.log(`\n  T2G.occasion  →  ${BASE_URL}`);
  console.log(`  Back-office   →  ${BASE_URL}/admin`);
  console.log(`  E-mails       →  ${mailer.configured ? 'SMTP ' + process.env.SMTP_HOST : 'NON CONFIGURÉS (affichés ici dans la console — voir SMTP_* dans .env)'}`);
  console.log(`  Paiement      →  ${stripe ? 'Stripe (' + (STRIPE_SECRET_KEY.startsWith('sk_live') ? 'LIVE' : 'test') + ')' : 'MODE DÉMO (ajoutez STRIPE_SECRET_KEY dans .env)'}`);
  if (db.data.admin && checkPassword('change-moi', db.data.admin)) console.log('  ⚠  Mot de passe par défaut : changez-le dans Espace gérant > Mon compte');
  console.log('');
});

/* ------------------------------ Utils ----------------------------- */
function normalize(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function capitalize(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
function cleanupFiles(files) { (files || []).forEach(f => fs.unlink(f.path, () => {})); }
function removeUpload(url) {
  if (url.startsWith('/uploads/')) fs.unlink(path.join(UPLOAD_DIR, path.basename(url)), () => {});
}
function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
