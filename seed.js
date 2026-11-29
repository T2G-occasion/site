// Catalogue d'exemple chargé au premier démarrage (supprimable depuis le back-office)
const crypto = require('crypto');

module.exports = function seed() {
  const raw = [
    ['Disque de frein avant Brembo', 'Yamaha', 'MT-07', 2014, 2020, 'Freinage', 'Très bon état', 89, 2, 'frein', 'Disque 282 mm, épaisseur mesurée 4,6 mm (min. 4,0). Aucun voile constaté.', 18500],
    ['Silencieux d\'échappement origine', 'Yamaha', 'MT-09', 2017, 2020, 'Échappement', 'Bon état', 149, 1, 'echappement', 'Silencieux d\'origine avec catalyseur. Légères rayures sur la coque, chicanes intactes.', 22000],
    ['Réservoir d\'essence', 'Honda', 'CB650R', 2019, 2023, 'Réservoir', 'Très bon état', 320, 1, 'reservoir', 'Réservoir noir graphite, intérieur sans rouille, aucune bosse. Livré avec bouchon et clé.', 9800],
    ['Optique de phare LED', 'Kawasaki', 'Z900', 2017, 2019, 'Éclairage', 'Comme neuf', 260, 1, 'phare', 'Bloc optique LED complet, pattes de fixation intactes, testé fonctionnel avant dépose.', 6400],
    ['Jante arrière 17"', 'Suzuki', 'GSX-S 750', 2017, 2021, 'Roues & Jantes', 'Bon état', 210, 1, 'jante', 'Jante 5.50x17 contrôlée sur banc : aucun voile. Quelques éclats de peinture.', 31000],
    ['Bloc moteur complet', 'Honda', 'CBR600RR', 2007, 2012, 'Moteur', 'Très bon état', 1290, 1, 'moteur', 'Moteur testé en fonctionnement avant dépose, compressions relevées et conformes. Vendu avec faisceau.', 27500],
    ['Rétroviseurs (paire)', 'Ducati', 'Monster 821', 2014, 2020, 'Accessoires', 'Bon état', 75, 3, 'retro', 'Paire de rétroviseurs d\'origine, glaces sans fissure, rotules fermes.', 15000],
    ['Selle pilote', 'BMW', 'R 1200 GS', 2013, 2018, 'Selle', 'Très bon état', 180, 1, 'selle', 'Selle pilote réglable, mousse ferme, revêtement sans déchirure.', 42000],
    ['Fourche complète', 'KTM', '390 Duke', 2017, 2023, 'Suspension', 'Bon état', 390, 1, 'fourche', 'Fourche WP inversée avec tés. Tubes sans rayure ni fuite, révisée (huile + joints).', 12500],
    ['Levier de frein + maître-cylindre', 'Triumph', 'Street Triple 765', 2017, 2023, 'Commandes', 'Très bon état', 135, 2, 'levier', 'Maître-cylindre radial Brembo avec levier réglable, bocal d\'origine.', 8000],
    ['Flanc de carénage gauche', 'Kawasaki', 'Ninja 650', 2017, 2019, 'Carénage', 'Bon état', 95, 1, 'carenage', 'Flanc vert d\'origine, pattes intactes, micro-rayures.', 14000],
    ['Disque de frein arrière', 'Kawasaki', 'Z900', 2017, 2023, 'Freinage', 'Comme neuf', 55, 4, 'frein', 'Disque arrière 250 mm à 4,9 mm. Quasi neuf.', 3000],
    ['Ligne d\'échappement complète', 'Honda', 'CB500F', 2016, 2018, 'Échappement', 'Très bon état', 230, 1, 'echappement', 'Collecteur + silencieux d\'origine, homologués. Aucune fuite.', 19000],
    ['Feu avant rond', 'Triumph', 'Bonneville T120', 2016, 2022, 'Éclairage', 'Très bon état', 199, 1, 'phare', 'Phare rond LED avec cerclage chromé, fonctionnement vérifié.', 11000],
    ['Jante avant 19"', 'BMW', 'R 1200 GS', 2013, 2018, 'Roues & Jantes', 'Bon état', 340, 1, 'jante', 'Jante coulée 3.00x19, roulements neufs montés.', 42000],
    ['Réservoir d\'essence', 'Yamaha', 'MT-07', 2014, 2017, 'Réservoir', 'À restaurer', 120, 1, 'reservoir', 'Petite bosse côté droit, intérieur sain. Idéal préparation ou peinture.', 33000],
    ['Selle biplace', 'Yamaha', 'XSR 700', 2016, 2021, 'Selle', 'Bon état', 110, 1, 'selle', 'Selle façon vintage d\'origine, coutures intactes.', 21000],
    ['Tés de fourche + guidon', 'Suzuki', 'SV650', 2016, 2023, 'Suspension', 'Très bon état', 160, 1, 'fourche', 'Té supérieur et inférieur avec colonne, guidon d\'origine.', 17500],
    ['Culasse', 'Ducati', 'Monster 821', 2014, 2017, 'Moteur', 'Bon état', 450, 1, 'moteur', 'Culasse verticale, soupapes contrôlées, jeu conforme.', 24000],
    ['Commodo droit', 'KTM', '790 Duke', 2018, 2023, 'Commandes', 'Comme neuf', 70, 2, 'levier', 'Commodo de démarreur / coupe-circuit, tous les boutons fonctionnent.', 4000],
  ];
  const now = Date.now();
  const parts = raw.map((r, i) => ({
    id: crypto.randomBytes(6).toString('hex'),
    ref: 'T2G-' + String(i + 1).padStart(4, '0'),
    title: r[0], brand: r[1], model: r[2], yearFrom: r[3], yearTo: r[4],
    category: r[5], condition: r[6], price: r[7] * 100, stock: r[8],
    images: [`/img/parts/${r[9]}.svg`],
    description: r[10], mileage: r[11], compat: '',
    status: 'active',
    createdAt: new Date(now - i * 36e5 * 7).toISOString(),
  }));
  return { parts, orders: [], seq: parts.length };
};
