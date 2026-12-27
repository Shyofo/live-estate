// La sélection « Sur la carte en ce moment » de l'accueil.
import { vitrine } from '../lib/accueil.mjs';
import { repondre } from '../lib/reponse.mjs';
export const GET = () => repondre(vitrine);
