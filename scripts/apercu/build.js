// Fabrique une version « aperçu » du site, sans serveur, publiable comme page statique
// (ex. artefact claude.ai) pour montrer une modification avant la mise en ligne.
//
//   npm run apercu            → génère le dossier apercu/ (ignoré par git)
//   node scripts/apercu/build.js /chemin/de/sortie
//
// Ce qui change par rapport au vrai site :
//  - l'API du serveur est simulée dans le navigateur (mock-api.js) : articles d'exemple,
//    panier, paiement simulé, comptes, espace gérant (gerant / demo) — données gardées dans ce navigateur ;
//  - les chemins deviennent relatifs (« /catalogue » → « catalogue.html ») ;
//  - les paramètres d'adresse passent après « #? » (certains hébergeurs d'aperçu refusent les « ? ») ;
//  - GSAP et Lenis sont chargés depuis un CDN au lieu de node_modules.
// Aucun e-mail ni paiement réel n'est possible dans l'aperçu.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const SRC = path.join(ROOT, 'public');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'apercu'));
if (OUT === ROOT || OUT === SRC || SRC.startsWith(OUT + path.sep)) {
  console.error('Dossier de sortie refusé (il contiendrait le projet) :', OUT);
  process.exit(1);
}

const copy = (a, b) => { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(a, b); };
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

// 1. Copie des fichiers publics (sans les photos envoyées sur le vrai site)
const list = walk(SRC).filter(f => !f.includes(`${path.sep}uploads${path.sep}`));
for (const f of list) copy(f, path.join(OUT, path.relative(SRC, f)));

// 2. Données d'exemple + API simulée
const seed = require(path.join(ROOT, 'seed.js'))();
seed.parts.forEach(p => (p.images = p.images.map(i => i.replace(/^\//, ''))));
fs.writeFileSync(path.join(OUT, 'js', 'seed-data.js'), 'window.T2G_SEED=' + JSON.stringify(seed) + ';');
copy(path.join(__dirname, 'mock-api.js'), path.join(OUT, 'js', 'mock-api.js'));

// 3. Réécriture des liens (toutes les pages .html de public/ sont prises en compte automatiquement)
const pages = list.filter(f => f.endsWith('.html')).map(f => path.basename(f, '.html')).filter(n => n !== 'index' && n !== '404').join('|');
const PAGE_LINK = new RegExp(`(["'\`(])\\/(${pages})(?=[?#"'\`])`, 'g');
const QUERY = new RegExp(`\\b(${pages}|index)\\.html\\?`, 'g');

for (const rel of list.map(f => path.relative(SRC, f)).filter(f => /\.(html|js)$/.test(f))) {
  const p = path.join(OUT, rel);
  let s = fs.readFileSync(p, 'utf8');
  if (rel.endsWith('.html')) {
    s = s.replace(/\s*<link rel="stylesheet" href="\/vendor\/lenis\/lenis.css">/, '');
    s = s.replace('/vendor/gsap/gsap.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js');
    s = s.replace('/vendor/gsap/ScrollTrigger.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js');
    s = s.replace('/vendor/lenis/lenis.min.js', 'https://cdn.jsdelivr.net/npm/lenis@1.1.13/dist/lenis.min.js');
    s = s.replace('<script src="/js/app.js"></script>', '<script src="js/seed-data.js"></script>\n  <script src="js/mock-api.js"></script>\n  <script src="js/app.js"></script>');
    if (rel === 'index.html') s = s.replace(/<title>[^<]*<\/title>/, '<title>T2G.occasion</title>');
  }
  s = s.replace(/(href|src)="\/(css|js|img)\//g, '$1="$2/');
  s = s.replace(PAGE_LINK, '$1$2.html');
  s = s.replace(/(["'`])\/#/g, '$1index.html#');
  s = s.replace(/\['\/', 'Accueil'\]/g, "['index.html', 'Accueil']");
  s = s.replace(/(["'`])\/img\//g, '$1img/');
  // Paramètres après « #? » : jamais envoyés à l'hébergeur, relus côté navigateur
  s = s.replace(QUERY, '$1.html#?');
  s = s.replace(/\(qs\.toString\(\) \? '\?' \+ qs : ''\)/g, "(qs.toString() ? '#?' + qs : '')");
  s = s.replace(/new URLSearchParams\(location\.search\)/g, "new URLSearchParams(location.search || location.hash.replace(/^#\\?/, '?'))");
  // Retours à l'accueil « / » (logo, déconnexion, suppression de compte) → index.html
  s = s.replace(/href="\/"/g, 'href="index.html"');
  s = s.replace(/location\.(href = |replace\()'\/'/g, "location.$1'index.html'");
  fs.writeFileSync(p, s);
}

// 4. Contrôle : aucun lien ne doit encore pointer vers un chemin absolu du serveur
const leftovers = walk(OUT).filter(f => /\.(html|js)$/.test(f) && !f.endsWith('seed-data.js')).flatMap(f =>
  (fs.readFileSync(f, 'utf8').match(/(?:href|src)="\/(?!\/)[^"]*"|location\.(?:href = |replace\()'\/[^']*'/g) || []).map(m => `${path.relative(OUT, f)} : ${m}`));
if (leftovers.length) console.warn('⚠  Liens absolus restants (ne marcheront pas dans l\'aperçu) :\n  ' + leftovers.join('\n  '));

console.log(`Aperçu généré dans ${OUT} (${list.length + 2} fichiers). Page principale : index.html`);
