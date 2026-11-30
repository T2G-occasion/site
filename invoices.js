// Factures et avoirs : numérotation sans trou, figés à l'émission, rendus en PDF (pdfkit)
const path = require('path');
const PDFDocument = require('pdfkit');

const LOGO = path.join(__dirname, 'public', 'img', 'logo-email.png');

const VAT_MODES = {
  franchise: { label: 'Franchise de TVA', mention: 'TVA non applicable, art. 293 B du CGI.' },
  marge: { label: 'Biens d’occasion (TVA sur la marge)', mention: 'Régime particulier – Biens d’occasion (art. 297 A du CGI). TVA non récupérable par l’acheteur.' },
  normal: { label: 'TVA au taux normal (20 %)', mention: 'TVA au taux normal de 20 % incluse.' },
};

const DEFAULT_COMPANY = {
  name: 'T2G',
  tradeName: 'T2G PIECES MOTO',
  legalForm: 'SAS',
  capital: '1 000 €',
  address: '14 B rue d’Ezy',
  postalCode: '27540',
  city: 'Ivry-la-Bataille',
  siret: '130 808 942 00010',
  rcsCity: 'Évreux',
  vatMode: 'franchise',
  vatNumber: '',
  email: '',
  phone: '',
  legalNotes: 'Pièces d’occasion contrôlées avant expédition. Garantie légale de conformité (art. L217-3 et suivants du Code de la consommation) et garantie des vices cachés (art. 1641 et suivants du Code civil). Droit de rétractation de 14 jours à compter de la réception.',
};

const euro = c => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }).replace(/ /g, ' ').replace(/ /g, ' ');
const neg = v => (v ? -v : 0); // évite « -0,00 € »
const frDate = iso => new Date(iso).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' });
const siren = siret => String(siret || '').replace(/\D/g, '').slice(0, 9).replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');

function sellerLines(co) {
  return [
    co.tradeName && co.tradeName !== co.name ? `${co.name} (${co.tradeName})` : co.name,
    `${co.legalForm}${co.capital ? ' au capital de ' + co.capital : ''}`,
    co.address,
    `${co.postalCode} ${co.city}, France`,
    `SIRET ${co.siret}${co.rcsCity ? ` · RCS ${co.rcsCity} ${siren(co.siret)}` : ''}`,
    co.vatMode !== 'franchise' && co.vatNumber ? `N° TVA ${co.vatNumber}` : '',
    [co.email, co.phone].filter(Boolean).join(' · '),
  ].filter(Boolean);
}

// Montants : les prix du site sont TTC (centimes). En TVA normale, on calcule le HT ligne par ligne.
function computeLines(items, shippingCents, vatMode, withShipping = true) {
  const lines = items.map(i => ({ title: i.title, ref: i.ref, detail: i.detail || '', qty: i.qty, unit: i.price, total: i.price * i.qty }));
  if (withShipping) lines.push({ title: 'Livraison', ref: '', detail: shippingCents ? '' : 'Offerte', qty: 1, unit: shippingCents, total: shippingCents });
  const totalTTC = lines.reduce((s, l) => s + l.total, 0);
  if (vatMode === 'normal') {
    lines.forEach(l => { l.unitHT = Math.round(l.unit / 1.2); l.totalHT = l.unitHT * l.qty; });
    const totalHT = lines.reduce((s, l) => s + l.totalHT, 0);
    return { lines, totalHT, vat: totalTTC - totalHT, totalTTC };
  }
  return { lines, totalHT: null, vat: null, totalTTC };
}

// Crée la facture d'une commande payée (une seule fois). Le contenu est figé : modifier ensuite
// les informations de l'entreprise ne change pas les factures déjà émises.
function issueInvoice(db, order, partsById = {}) {
  if (order.invoice || order.status !== 'paid') return order.invoice || null;
  const co = { ...DEFAULT_COMPANY, ...(db.data.company || {}) };
  // Date de facture = date d'émission (les numéros et les dates restent dans le même ordre) ;
  // date de vente = date du paiement.
  const date = new Date().toISOString();
  const saleDate = order.paidAt || date;
  const year = new Date(date).getFullYear();
  db.data.invoiceSeq ??= {};
  db.data.invoiceSeq[year] = (db.data.invoiceSeq[year] || 0) + 1;
  const items = order.items.map(i => {
    const p = partsById[i.id];
    return { ...i, detail: p ? `${p.brand} ${p.model} ${p.yearFrom === p.yearTo ? p.yearFrom : p.yearFrom + '–' + p.yearTo} · ${p.condition}` : '' };
  });
  order.invoice = {
    number: `F-${year}-${String(db.data.invoiceSeq[year]).padStart(4, '0')}`,
    date, saleDate,
    orderNumber: order.id.slice(0, 8).toUpperCase(),
    // Vente sur place : pas de droit de rétractation (réservé à la vente à distance)
    seller: order.channel === 'comptoir' ? { ...co, legalNotes: String(co.legalNotes || '').replace(/[^.]*rétractation[^.]*\.\s*/gi, '').trim() } : co,
    customer: { name: order.customer?.name || '', email: order.customer?.email || '', phone: order.customer?.phone || '', address: order.customer?.address || null },
    payment: order.paymentLabel || (order.demo ? 'Carte bancaire (démonstration)' : 'Carte bancaire (Stripe)'),
    delivery: order.channel === 'comptoir' ? 'Remise en main propre' : 'Envoi par transporteur',
    vatMode: co.vatMode,
    ...computeLines(items, order.shipping || 0, co.vatMode, order.channel !== 'comptoir' || order.shipping > 0),
  };
  return order.invoice;
}

// Avoir : annule tout ou partie d'une facture (ici : la totalité de la commande)
function issueCreditNote(db, order, reason = '') {
  if (!order.invoice || order.creditNote) return order.creditNote || null;
  const date = new Date().toISOString();
  const year = new Date(date).getFullYear();
  db.data.creditSeq ??= {};
  db.data.creditSeq[year] = (db.data.creditSeq[year] || 0) + 1;
  const inv = order.invoice;
  order.creditNote = {
    number: `A-${year}-${String(db.data.creditSeq[year]).padStart(4, '0')}`,
    date, invoiceNumber: inv.number, orderNumber: inv.orderNumber, reason: String(reason || '').slice(0, 300),
    seller: { ...DEFAULT_COMPANY, ...(db.data.company || {}) }, customer: inv.customer, vatMode: inv.vatMode, payment: inv.payment, delivery: inv.delivery,
    lines: inv.lines.map(l => ({ ...l, unit: neg(l.unit), total: neg(l.total), ...(l.unitHT != null ? { unitHT: neg(l.unitHT), totalHT: neg(l.totalHT) } : {}) })),
    totalHT: inv.totalHT != null ? neg(inv.totalHT) : null, vat: inv.vat != null ? neg(inv.vat) : null, totalTTC: neg(inv.totalTTC),
  };
  return order.creditNote;
}

// ----------------------------------------------------------------- PDF
function renderPdf(docData, kind = 'invoice') {
  return new Promise((resolve, reject) => {
    const isCredit = kind === 'credit';
    const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: `${isCredit ? 'Avoir' : 'Facture'} ${docData.number}`, Author: docData.seller.name } });
    const chunks = [];
    doc.on('data', c => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject);
    const W = doc.page.width, M = 42, INK = '#1b1d20', MUTE = '#7d7d7d', LINE = '#e3e3e3', BLUE = '#00aeef';
    const co = docData.seller;

    // Bandeau
    doc.rect(0, 0, W, 96).fill('#000');
    try { doc.image(LOGO, M, 18, { width: 128 }); } catch { doc.fill('#fff').font('Helvetica-Bold').fontSize(22).text('T2G', M, 36); }
    doc.fill('#fff').font('Helvetica-Bold').fontSize(24).text(isCredit ? 'AVOIR' : 'FACTURE', 0, 30, { width: W - M, align: 'right', characterSpacing: 2 });
    doc.fill('#bdbdbd').font('Helvetica').fontSize(10).text(`N° ${docData.number}`, 0, 60, { width: W - M, align: 'right' });

    // Vendeur / client
    let y = 122;
    const label = (t, x, yy) => doc.fill(MUTE).font('Helvetica-Bold').fontSize(8).text(t.toUpperCase(), x, yy, { characterSpacing: 0.6 });
    label('Vendeur', M, y);
    label('Client', W / 2 + 10, y);
    doc.fill(INK).font('Helvetica').fontSize(9.5);
    const sl = sellerLines(co);
    doc.font('Helvetica-Bold').text(sl[0], M, y + 14, { width: W / 2 - M - 10 });
    doc.font('Helvetica').text(sl.slice(1).join('\n'), { width: W / 2 - M - 10, lineGap: 1.5 });
    const yLeft = doc.y;
    const a = docData.customer.address;
    doc.font('Helvetica-Bold').text(docData.customer.name || '—', W / 2 + 10, y + 14, { width: W / 2 - M - 10 });
    doc.font('Helvetica').text([a?.line1, a?.line2, a ? `${a.postal_code || ''} ${a.city || ''}`.trim() : '', a?.country && a.country !== 'FR' ? a.country : (a ? 'France' : ''), docData.customer.email, docData.customer.phone].filter(Boolean).join('\n'), { width: W / 2 - M - 10, lineGap: 1.5 });
    if (docData.delivery) { doc.moveDown(0.5); label('Livraison', W / 2 + 10, doc.y); doc.fill(INK).font('Helvetica').fontSize(9.5).text(docData.delivery, W / 2 + 10, doc.y + 4, { width: W / 2 - M - 10 }); }
    y = Math.max(yLeft, doc.y) + 18;

    // Méta
    doc.moveTo(M, y).lineTo(W - M, y).lineWidth(0.7).stroke(LINE);
    const meta = isCredit
      ? [['Date de l’avoir', frDate(docData.date)], ['Facture concernée', docData.invoiceNumber], ['Commande', 'N° ' + docData.orderNumber], ['Mode', 'Remboursement']]
      : [['Date de facture', frDate(docData.date)], ['Date de vente', frDate(docData.saleDate || docData.date)], ['Commande', 'N° ' + docData.orderNumber], ['Paiement', docData.payment]];
    const cw = (W - 2 * M) / 4;
    meta.forEach(([k, v], i) => { label(k, M + i * cw, y + 10); doc.fill(INK).font('Helvetica-Bold').fontSize(9.5).text(v, M + i * cw, y + 23, { width: cw - 8 }); });
    y += 50;
    doc.moveTo(M, y).lineTo(W - M, y).stroke(LINE);
    y += 20;

    // Tableau
    const vatNormal = docData.vatMode === 'normal';
    const cols = vatNormal
      ? [['Désignation', M, 250, 'left'], ['Qté', M + 250, 40, 'right'], ['P.U. HT', M + 290, 75, 'right'], ['TVA', M + 365, 45, 'right'], ['Total HT', M + 410, W - 2 * M - 410, 'right']]
      : [['Désignation', M, 300, 'left'], ['Qté', M + 300, 45, 'right'], ['Prix unitaire', M + 345, 80, 'right'], ['Total', M + 425, W - 2 * M - 425, 'right']];
    cols.forEach(([t, x, w, al]) => doc.fill(MUTE).font('Helvetica-Bold').fontSize(8).text(t.toUpperCase(), x, y, { width: w, align: al, characterSpacing: 0.5 }));
    y += 14;
    doc.moveTo(M, y).lineTo(W - M, y).lineWidth(1.4).stroke(INK);
    y += 8;
    for (const l of docData.lines) {
      const sub = [l.ref ? 'Réf. ' + l.ref : '', l.detail].filter(Boolean).join(' · ');
      doc.fill(INK).font('Helvetica').fontSize(10).text(l.title, cols[0][1], y, { width: cols[0][2] - 8 });
      let yy = doc.y;
      if (sub) { doc.fill(MUTE).fontSize(8).text(sub, cols[0][1], yy + 1, { width: cols[0][2] - 8 }); yy = doc.y; }
      const vals = vatNormal ? [String(l.qty), euro(l.unitHT), '20 %', euro(l.totalHT)] : [String(l.qty), euro(l.unit), euro(l.total)];
      vals.forEach((v, i) => doc.fill(INK).font('Helvetica').fontSize(10).text(v, cols[i + 1][1], y, { width: cols[i + 1][2], align: 'right' }));
      y = Math.max(yy, y + 14) + 8;
      doc.moveTo(M, y - 4).lineTo(W - M, y - 4).lineWidth(0.6).stroke(LINE);
      y += 4;
    }

    // Totaux
    y += 8;
    const tx = W - M - 200;
    const row = (k, v, bold) => { doc.fill(INK).font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 14 : 10).text(k, tx, y, { width: 110 }); doc.text(v, tx + 100, y, { width: 100, align: 'right' }); y += bold ? 22 : 16; };
    if (vatNormal) { row('Total HT', euro(docData.totalHT)); row('TVA 20 %', euro(docData.vat)); }
    doc.moveTo(tx, y + 2).lineTo(W - M, y + 2).lineWidth(1.4).stroke(INK); y += 10;
    row(isCredit ? 'Total remboursé' : vatNormal ? 'Total TTC' : 'Total payé', euro(Math.abs(docData.totalTTC)), true);

    // Tampon
    const stamp = isCredit ? `AVOIR SUR ${docData.invoiceNumber}` : `PAYÉE LE ${frDate(docData.saleDate || docData.date)}`;
    doc.font('Helvetica-Bold').fontSize(9);
    const sw = doc.widthOfString(stamp) + 20;
    doc.rect(M, y - 34, sw, 22).fill(BLUE);
    doc.fill('#00222f').text(stamp, M + 10, y - 27, { characterSpacing: 0.5 });

    // Mentions
    y += 14;
    doc.moveTo(M, y).lineTo(W - M, y).lineWidth(0.7).stroke(LINE);
    y += 12;
    const mention = (VAT_MODES[docData.vatMode] || VAT_MODES.franchise).mention;
    doc.fill(INK).font('Helvetica-Bold').fontSize(8.5).text(mention, M, y, { width: W - 2 * M });
    doc.moveDown(0.4).fill('#55595e').font('Helvetica').fontSize(8);
    if (isCredit) {
      doc.text(`Cet avoir annule la facture ${docData.invoiceNumber}. Le montant de ${euro(Math.abs(docData.totalTTC))} est remboursé sur le moyen de paiement utilisé lors de la commande.${docData.reason ? ' Motif : ' + docData.reason : ''}`, { width: W - 2 * M, lineGap: 1.5 });
    } else {
      doc.text(`Facture acquittée : réglée intégralement le ${frDate(docData.saleDate || docData.date)}. Aucun escompte pour paiement anticipé.`, { width: W - 2 * M, lineGap: 1.5 });
      if (co.legalNotes) doc.moveDown(0.3).text(co.legalNotes, { width: W - 2 * M, lineGap: 1.5 });
    }

    // Pied de page
    const H = doc.page.height;
    doc.rect(0, H - 34, W, 34).fill('#f3f4f5');
    doc.fill(MUTE).font('Helvetica').fontSize(7.5).text(`${co.name} · ${co.legalForm}${co.capital ? ' au capital de ' + co.capital : ''} · ${co.address}, ${co.postalCode} ${co.city} · SIRET ${co.siret}${co.rcsCity ? ' · RCS ' + co.rcsCity + ' ' + siren(co.siret) : ''}`, M, H - 22, { width: W - 2 * M, align: 'center', lineBreak: false });
    doc.end();
  });
}

// Journal des ventes (CSV « ; » pour Excel) : factures et avoirs d'une période
function salesJournalCsv(entries) {
  const cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const num = c => (c / 100).toFixed(2).replace('.', ',');
  const rows = [['DATE', 'TYPE', 'NUMERO', 'COMMANDE', 'CANAL', 'PAIEMENT', 'CLIENT', 'EMAIL', 'TOTAL_HT', 'TVA', 'TOTAL_TTC', 'REGIME_TVA', 'FACTURE_LIEE']]
    .concat(entries.map(e => [frDate(e.doc.date), e.kind === 'credit' ? 'Avoir' : 'Facture', e.doc.number, e.doc.orderNumber,
      e.doc.delivery === 'Remise en main propre' ? 'Vente sur place' : 'Site internet', e.doc.payment || '', e.doc.customer.name, e.doc.customer.email,
      num(e.doc.totalHT ?? e.doc.totalTTC), num(e.doc.vat ?? 0), num(e.doc.totalTTC), (VAT_MODES[e.doc.vatMode] || {}).label || '', e.kind === 'credit' ? e.doc.invoiceNumber : '']));
  return '﻿' + rows.map(r => r.map(cell).join(';')).join('\r\n');
}

module.exports = { VAT_MODES, DEFAULT_COMPANY, issueInvoice, issueCreditNote, renderPdf, salesJournalCsv, sellerLines };
