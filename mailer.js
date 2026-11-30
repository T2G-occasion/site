// Envoi des e-mails (SMTP) : Brevo, Mailjet, OVH, Gmail, serveur de l'hébergeur…
// Sans configuration SMTP, les e-mails ne partent pas : ils sont affichés dans la console du serveur.
const nodemailer = require('nodemailer');

module.exports = function createMailer({ baseUrl }) {
  const host = process.env.SMTP_HOST;
  const from = process.env.MAIL_FROM || `T2G.occasion <${process.env.SMTP_USER || 'no-reply@localhost'}>`;
  const transport = host
    ? nodemailer.createTransport({
        host,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === 'true' || Number(process.env.SMTP_PORT) === 465,
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      })
    : null;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Gabarit HTML compatible clients mail (tableaux, styles en ligne)
  function layout({ title, intro, button, after = '' }) {
    const logo = baseUrl.startsWith('http://localhost') ? '' : `<img src="${baseUrl}/img/logo-email.png" width="200" alt="T2G — Vente pièces moto d'occasion" style="display:block;border:0;width:200px;height:auto">`;
    return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,Helvetica,sans-serif;color:#202020">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f5"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff">
    <tr><td style="background:#000000;padding:24px 32px">${logo || '<span style="color:#fff;font-size:24px;letter-spacing:1px">T2G<span style="color:#00aeef">.</span>OCCASION</span>'}</td></tr>
    <tr><td style="padding:32px">
      <h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;text-transform:uppercase;letter-spacing:.5px">${esc(title)}</h1>
      ${intro}
      ${button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td style="background:#00aeef">
        <a href="${esc(button.url)}" style="display:inline-block;padding:16px 28px;color:#000000;text-decoration:none;font-size:15px;text-transform:uppercase;letter-spacing:.5px">${esc(button.label)} →</a>
      </td></tr></table>
      <p style="margin:0 0 16px;font-size:13px;color:#7d7d7d">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br><a href="${esc(button.url)}" style="color:#202020;word-break:break-all">${esc(button.url)}</a></p>` : ''}
      ${after}
    </td></tr>
    <tr><td style="padding:20px 32px;background:#181818;color:#969696;font-size:12px">T2G.occasion — Pièces détachées moto d'occasion<br><a href="${baseUrl}" style="color:#969696">${esc(baseUrl.replace(/^https?:\/\//, ''))}</a></td></tr>
  </table>
</td></tr></table></body></html>`;
  }
  const p = t => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6">${t}</p>`;
  const euro = c => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
  const firstName = name => (String(name || '').trim().split(/\s+/)[0]) || 'et merci';
  const formatAddress = a => a ? [a.line1, a.line2, [a.postal_code, a.city].filter(Boolean).join(' '), a.country && a.country !== 'FR' ? a.country : ''].filter(Boolean).join(', ') : '';

  async function send({ to, subject, html, text, attachments }) {
    if (!transport) {
      const pj = (attachments || []).map(a => a.filename).join(', ');
      console.log(`\n✉  [E-MAIL NON ENVOYÉ — SMTP non configuré]\n   À : ${to}\n   Objet : ${subject}${pj ? '\n   Pièce jointe : ' + pj : ''}\n   ${text.replace(/\n/g, '\n   ')}\n`);
      return { simulated: true };
    }
    return transport.sendMail({ from, to, subject, html, text, attachments });
  }

  return {
    configured: !!transport,
    verify: () => (transport ? transport.verify() : Promise.resolve(false)),

    passwordReset(c, url, minutes) {
      return send({
        to: c.email,
        subject: 'Réinitialisation de votre mot de passe — T2G.occasion',
        text: `Bonjour ${c.firstName},\n\nVous avez demandé à réinitialiser le mot de passe de votre compte T2G.occasion.\nChoisissez un nouveau mot de passe ici (lien valable ${minutes} minutes, utilisable une seule fois) :\n${url}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe reste inchangé.\n\nT2G.occasion`,
        html: layout({
          title: 'Mot de passe oublié',
          intro: p(`Bonjour ${esc(c.firstName)},`) + p('Vous avez demandé à réinitialiser le mot de passe de votre compte T2G.occasion. Cliquez sur le bouton ci-dessous pour en choisir un nouveau.'),
          button: { url, label: 'Choisir un nouveau mot de passe' },
          after: p(`<span style="color:#7d7d7d;font-size:13px">Ce lien est valable ${minutes} minutes et ne peut servir qu'une fois. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe reste inchangé.</span>`),
        }),
      });
    },

    passwordChanged(c) {
      const url = `${baseUrl}/compte`;
      return send({
        to: c.email,
        subject: 'Votre mot de passe a été modifié — T2G.occasion',
        text: `Bonjour ${c.firstName},\n\nLe mot de passe de votre compte T2G.occasion vient d'être modifié (${new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })}).\nSi ce n'est pas vous, utilisez « Mot de passe oublié » sur ${url} et contactez-nous.\n\nT2G.occasion`,
        html: layout({
          title: 'Mot de passe modifié',
          intro: p(`Bonjour ${esc(c.firstName)},`) + p(`Le mot de passe de votre compte vient d'être modifié le ${esc(new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }))}.`) + p('Si c\'est bien vous, vous n\'avez rien à faire. Sinon, réinitialisez-le immédiatement et contactez-nous.'),
          button: { url, label: 'Accéder à mon compte' },
        }),
      });
    },

    orderConfirmation(o, invoicePdf) {
      const first = firstName(o.customer?.name);
      const num = o.id.slice(0, 8).toUpperCase();
      const lines = o.items.map(i => `${i.title} (réf. ${i.ref})${i.qty > 1 ? ' × ' + i.qty : ''} — ${euro(i.price * i.qty)}`);
      const rows = o.items.map(i => `<tr><td style="padding:8px 0;border-bottom:1px solid #e1e1e1;font-size:14px">${esc(i.title)}<br><span style="color:#7d7d7d;font-size:12px">Réf. ${esc(i.ref)}${i.qty > 1 ? ' × ' + i.qty : ''}</span></td><td align="right" style="padding:8px 0;border-bottom:1px solid #e1e1e1;font-size:14px;white-space:nowrap">${euro(i.price * i.qty)}</td></tr>`).join('');
      const addr = formatAddress(o.customer?.address);
      return send({
        to: o.customer.email,
        subject: `Commande n° ${num} confirmée — T2G.occasion`,
        attachments: invoicePdf && o.invoice ? [{ filename: `Facture-${o.invoice.number}.pdf`, content: invoicePdf, contentType: 'application/pdf' }] : undefined,
        text: `Bonjour ${first},\n\nMerci pour votre commande n° ${num} ! Votre paiement est bien reçu.${invoicePdf && o.invoice ? `\nVotre facture n° ${o.invoice.number} est jointe à cet e-mail.` : ''}\n\n${lines.join('\n')}\nLivraison : ${o.shipping ? euro(o.shipping) : 'offerte'}\nTotal payé : ${euro(o.total)}\n${addr ? `\nLivraison à : ${addr}\n` : ''}\nNous préparons votre colis et vous enverrons le numéro de suivi dès l'expédition (sous 48 h ouvrées).\nSuivi de vos commandes : ${baseUrl}/compte#commandes\n\nT2G.occasion`,
        html: layout({
          title: 'Commande confirmée',
          intro: p(`Bonjour ${esc(first)},`) + p(`Merci pour votre commande <b>n° ${num}</b> ! Votre paiement est bien reçu.`)
            + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0">${rows}
               <tr><td style="padding:8px 0;font-size:14px;color:#7d7d7d">Livraison</td><td align="right" style="padding:8px 0;font-size:14px;color:#7d7d7d">${o.shipping ? euro(o.shipping) : 'Offerte'}</td></tr>
               <tr><td style="padding:8px 0;font-size:18px">Total payé</td><td align="right" style="padding:8px 0;font-size:18px;white-space:nowrap">${euro(o.total)}</td></tr></table>`
            + (addr ? p(`<span style="color:#7d7d7d;font-size:13px">Livraison à :</span><br>${esc(addr)}`) : '')
            + p('Nous préparons votre colis et vous enverrons le numéro de suivi dès l\'expédition (sous 48 h ouvrées).')
            + (invoicePdf && o.invoice ? p(`<span style="color:#7d7d7d;font-size:13px">Votre facture n° ${esc(o.invoice.number)} est jointe à cet e-mail (PDF). Elle reste téléchargeable dans votre compte.</span>`) : ''),
          button: { url: `${baseUrl}/compte#commandes`, label: 'Suivre ma commande' },
        }),
      });
    },

    orderShipped(o, shipment) {
      const first = firstName(o.customer?.name);
      const num = o.id.slice(0, 8).toUpperCase();
      const carrier = shipment?.carrier || 'notre transporteur';
      const tn = shipment?.trackingNumber;
      const link = shipment?.trackingUrl;
      return send({
        to: o.customer.email,
        subject: `Votre commande n° ${num} est expédiée — T2G.occasion`,
        text: `Bonjour ${first},\n\nBonne nouvelle : votre commande n° ${num} vient d'être expédiée avec ${carrier}.\n${tn ? `Numéro de suivi : ${tn}\n` : ''}${link ? `Suivre mon colis : ${link}\n` : ''}\nContenu : ${o.items.map(i => i.title).join(', ')}\nVous retrouvez aussi le suivi dans votre compte : ${baseUrl}/compte#commandes\n\nBonne route,\nT2G.occasion`,
        html: layout({
          title: 'Colis expédié',
          intro: p(`Bonjour ${esc(first)},`) + p(`Bonne nouvelle : votre commande <b>n° ${num}</b> vient d'être expédiée avec <b>${esc(carrier)}</b>.`)
            + (tn ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 16px;background:#f5f5f5;width:100%"><tr><td style="padding:16px 20px"><span style="font-size:12px;color:#7d7d7d;text-transform:uppercase;letter-spacing:.5px">Numéro de suivi</span><br><span style="font-size:20px;letter-spacing:1px;font-family:Consolas,Menlo,monospace">${esc(tn)}</span></td></tr></table>` : '')
            + p(`<span style="color:#7d7d7d;font-size:13px">Contenu : ${esc(o.items.map(i => i.title).join(', '))}</span>`),
          button: link ? { url: link, label: 'Suivre mon colis' } : { url: `${baseUrl}/compte#commandes`, label: 'Voir ma commande' },
          after: p(`<span style="color:#7d7d7d;font-size:13px">Le suivi peut mettre quelques heures à s'activer chez le transporteur. Vous le retrouvez aussi dans <a href="${baseUrl}/compte#commandes" style="color:#202020">votre compte</a>.</span>`),
        }),
      });
    },

    newsletterWelcome(email, unsubscribeUrl) {
      return send({
        to: email,
        subject: 'Inscription confirmée : nouveaux arrivages T2G.occasion',
        text: `Bonjour,\n\nVotre inscription est confirmée : vous serez prévenu par e-mail dès que de nouvelles pièces seront mises en ligne sur T2G.occasion.\n\nEn attendant, le catalogue : ${baseUrl}/catalogue\n\nVous ne souhaitez plus recevoir ces e-mails ? Désinscription en un clic : ${unsubscribeUrl}\n\nT2G.occasion`,
        html: layout({
          title: 'Vous êtes inscrit !',
          intro: p('Bonjour,') + p('Votre inscription est confirmée : vous serez prévenu par e-mail dès que de nouvelles pièces seront mises en ligne sur T2G.occasion.'),
          button: { url: `${baseUrl}/catalogue`, label: 'Voir le catalogue' },
          after: p(`<span style="color:#7d7d7d;font-size:12px">Vous recevez cet e-mail car cette adresse a été inscrite aux nouveaux arrivages sur notre site. <a href="${esc(unsubscribeUrl)}" style="color:#7d7d7d">Se désinscrire</a></span>`),
        }),
      });
    },

    // Vente sur place : facture envoyée au client (si e-mail fourni)
    counterInvoice(o, pdf) {
      const first = firstName(o.customer?.name);
      const n = o.invoice.number;
      return send({
        to: o.customer.email,
        subject: `Votre facture ${n} — T2G.occasion`,
        attachments: [{ filename: `Facture-${n}.pdf`, content: pdf, contentType: 'application/pdf' }],
        text: `Bonjour ${first},\n\nMerci pour votre achat chez T2G.occasion. Vous trouverez votre facture n° ${n} (${euro(o.total)}) en pièce jointe.\n\nRetrouvez toutes nos pièces sur ${baseUrl}/catalogue\n\nT2G.occasion`,
        html: layout({
          title: 'Votre facture',
          intro: p(`Bonjour ${esc(first)},`) + p(`Merci pour votre achat chez T2G.occasion. Vous trouverez votre facture <b>n° ${esc(n)}</b> (${euro(o.total)}) en pièce jointe (PDF).`),
          button: { url: `${baseUrl}/catalogue`, label: 'Voir nos pièces' },
        }),
      });
    },

    // Envoi mensuel à la comptable : ZIP des factures et avoirs + journal des ventes
    accountantExport(to, month, zipBuf, entries, company = {}) {
      const label = new Date(month + '-15').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
      const nbF = entries.filter(e => e.kind === 'invoice').length, nbA = entries.length - nbF;
      const total = entries.reduce((s, e) => s + e.doc.totalTTC, 0);
      const who = company.name ? `${company.name}${company.tradeName && company.tradeName !== company.name ? ' (' + company.tradeName + ')' : ''}` : 'T2G';
      return send({
        to,
        subject: `${who} — factures de ${label}`,
        attachments: [{ filename: `factures-T2G-${month}.zip`, content: zipBuf, contentType: 'application/zip' }],
        text: `Bonjour,\n\nVeuillez trouver ci-joint les pièces de ${label} pour ${who} :\n- ${nbF} facture(s)\n- ${nbA} avoir(s)\n- le journal des ventes (fichier CSV, s'ouvre dans Excel)\nTotal net : ${euro(total)}\n\nCordialement,\n${who}`,
        html: layout({
          title: `Factures de ${label}`,
          intro: p('Bonjour,') + p(`Veuillez trouver ci-joint les pièces comptables de <b>${esc(label)}</b> pour ${esc(who)} :`)
            + `<ul style="margin:0 0 12px;padding-left:20px;font-size:15px;line-height:1.6"><li>${nbF} facture(s)</li><li>${nbA} avoir(s)</li><li>le journal des ventes (fichier CSV, s'ouvre dans Excel)</li></ul>`
            + p(`Total net du mois : <b>${euro(total)}</b>`) + p('Cordialement,<br>' + esc(who)),
        }),
      });
    },

    welcome(c) {
      const url = `${baseUrl}/compte`;
      return send({
        to: c.email,
        subject: 'Bienvenue chez T2G.occasion',
        text: `Bonjour ${c.firstName},\n\nVotre compte T2G.occasion est créé. Vous pouvez y suivre vos commandes et gérer vos informations :\n${url}\n\nÀ bientôt,\nT2G.occasion`,
        html: layout({
          title: 'Bienvenue !',
          intro: p(`Bonjour ${esc(c.firstName)},`) + p('Votre compte T2G.occasion est créé. Vous pouvez y suivre vos commandes, leur expédition et gérer vos informations.'),
          button: { url, label: 'Mon compte' },
        }),
      });
    },
  };
};
