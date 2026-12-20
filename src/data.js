// Données d'exemple : annonces, agences et ville sont fictives.
export const QUARTIERS = {
  vieille: { nom: 'Vieille ville', texte: 'Des immeubles en pierre serrés autour du clocher.' },
  port: { nom: 'Le Port', texte: 'La rive sud, ses quais plantés et un grand parc derrière les façades.' },
  gare: { nom: 'La Gare', texte: 'Des résidences récentes avec balcons, à côté des quais de train.' },
  coteaux: { nom: 'Les Coteaux', texte: 'Des maisons avec jardin sur la pente, au-dessus des toits.' }
};
const A = { q: 'Agence des Quais', m: 'Cabinet Morel', c: 'Clocher Immobilier', r: 'Rive Sud Habitat', p: 'Particulier' };
// at : point visé sur la maquette. face : orientation de la façade. part : moitié d'étage (0 = étage entier).
export const LISTINGS = [
  { id: 'quai-lanternes', deal: 'vente', type: 'Appartement', nom: 'Trois pièces face au fleuve', rue: 'Quai des Lanternes', q: 'vieille', rooms: 3, m2: 68, price: 289000, floor: 3, at: [-28, 2], face: 'S', part: 1, src: [[A.q, 289000], [A.m, 294500], [A.c, 289000]], extra: 'Parquet, cave, sans ascenseur' },
  { id: 'rue-tisserands', deal: 'location', type: 'Appartement', nom: 'Deux pièces sous le clocher', rue: 'Rue des Tisserands', q: 'vieille', rooms: 2, m2: 41, price: 640, floor: 2, at: [34, -8], face: 'O', part: 1, src: [[A.c, 640], [A.q, 655]], extra: 'Cuisine équipée, cave' },
  { id: 'rue-fontaine', deal: 'vente', type: 'Appartement', nom: 'Studio rénové', rue: 'Rue de la Fontaine', q: 'vieille', rooms: 1, m2: 27, price: 118000, floor: 3, at: [-82, -44], face: 'S', part: -1, src: [[A.m, 118000]], extra: 'Double vitrage, cave' },
  { id: 'rue-marche', deal: 'location', type: 'Appartement', nom: 'Quatre pièces traversant', rue: 'Rue du Marché', q: 'vieille', rooms: 4, m2: 92, price: 1180, floor: 2, at: [-8, -22], face: 'E', part: 0, src: [[A.q, 1180], [A.c, 1180]], extra: 'Deux chambres sur cour, cheminée' },
  { id: 'quai-moulin', deal: 'location', type: 'Appartement', nom: 'Studio sur le quai', rue: 'Quai du Moulin', q: 'vieille', rooms: 1, m2: 24, price: 430, floor: 2, at: [-122, -8], face: 'S', part: 1, src: [[A.c, 430]], extra: 'Meublé, eau comprise' },
  { id: 'quai-sud', deal: 'vente', type: 'Appartement', nom: 'Cinq pièces sur les quais', rue: 'Quai Sud', q: 'port', rooms: 5, m2: 118, price: 462000, floor: 2, at: [4, 62], face: 'N', part: 0, src: [[A.r, 462000], [A.m, 469000]], extra: 'Parquet, deux salles de bains' },
  { id: 'rue-cordiers', deal: 'location', type: 'Appartement', nom: 'Deux pièces près du pont', rue: 'Rue des Cordiers', q: 'port', rooms: 2, m2: 46, price: 690, floor: 2, at: [-48, 66], face: 'O', part: 1, src: [[A.r, 690], [A.q, 690]], extra: 'Local à vélos, gardien' },
  { id: 'rue-chantier', deal: 'vente', type: 'Appartement', nom: 'Trois pièces sur cour', rue: 'Rue du Chantier', q: 'port', rooms: 3, m2: 63, price: 236000, floor: 3, at: [40, 100], face: 'N', part: -1, src: [[A.r, 236000]], extra: 'Ascenseur, parking' },
  { id: 'quai-bateliers', deal: 'location', type: 'Appartement', nom: 'Trois pièces avec balcon', rue: 'Quai des Bateliers', q: 'port', rooms: 3, m2: 66, price: 910, floor: 3, at: [90, 70], face: 'N', part: 1, src: [[A.r, 910], [A.m, 925]], extra: 'Ascenseur, balcon' },
  { id: 'place-gare', deal: 'vente', type: 'Appartement', nom: 'Deux pièces avec balcon', rue: 'Place de la Gare', q: 'gare', rooms: 2, m2: 44, price: 187000, floor: 5, at: [78, -8], face: 'S', part: 1, src: [[A.m, 187000], [A.q, 187000]], extra: 'Ascenseur, balcon, parking' },
  { id: 'allee-rails', deal: 'location', type: 'Appartement', nom: 'Trois pièces au quatrième', rue: 'Allée des Rails', q: 'gare', rooms: 3, m2: 65, price: 880, floor: 4, at: [128, -14], face: 'S', part: 0, src: [[A.m, 880], [A.r, 895]], extra: 'Ascenseur, balcon' },
  { id: 'rue-voyageurs', deal: 'location', type: 'Appartement', nom: 'Studio meublé', rue: 'Rue des Voyageurs', q: 'gare', rooms: 1, m2: 22, price: 450, floor: 3, at: [100, -14], face: 'S', part: -1, src: [[A.m, 450]], extra: 'Meublé, laverie' },
  { id: 'chemin-vignes', deal: 'vente', type: 'Maison', nom: 'Maison avec vue sur la ville', rue: 'Chemin des Vignes', q: 'coteaux', rooms: 6, m2: 142, price: 548000, floor: 1, at: [-40, -98], face: 'S', part: 0, src: [[A.c, 548000], [A.m, 555000], [A.q, 548000]], extra: 'Jardin de 480 m², garage' },
  { id: 'montee-cedres', deal: 'vente', type: 'Maison', nom: 'Maison de quatre pièces', rue: 'Montée des Cèdres', q: 'coteaux', rooms: 4, m2: 96, price: 372000, floor: 1, at: [24, -92], face: 'S', part: 0, src: [[A.m, 372000]], extra: 'Jardin de 310 m², atelier' },
  { id: 'chemin-sources', deal: 'location', type: 'Maison', nom: 'Maison familiale à louer', rue: 'Chemin des Sources', q: 'coteaux', rooms: 5, m2: 110, price: 1390, floor: 1, at: [-112, -96], face: 'S', part: 0, src: [[A.c, 1390], [A.q, 1420]], extra: 'Jardin de 260 m², garage' },
  { id: 'montee-belvedere', deal: 'location', type: 'Maison', nom: 'Petite maison en haut', rue: 'Montée du Belvédère', q: 'coteaux', rooms: 3, m2: 72, price: 980, floor: 1, at: [84, -104], face: 'S', part: 0, src: [[A.p, 980]], extra: 'Terrasse, jardin de 140 m²' }
];
export const byId = id => LISTINGS.find(l => l.id === id);
export const euro = n => Math.round(n).toLocaleString('fr-FR') + ' €';
export const prix = l => euro(l.price) + (l.deal === 'location' ? ' par mois' : '');
export const etage = l => l.type === 'Maison' ? 'Maison' : l.floor === 1 ? '1er étage' : l.floor + 'e étage';
export const pieces = l => l.rooms === 1 ? '1 pièce' : l.rooms + ' pièces';
export const filtre = f => LISTINGS.filter(l =>
  (!f.deal || l.deal === f.deal) && (!f.type || l.type === f.type) && (!f.q || l.q === f.q) &&
  l.rooms >= (f.rooms || 1) && (!f.max || l.price <= f.max));
export const heures = h => { const m = Math.round(h * 60); return Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''); };
