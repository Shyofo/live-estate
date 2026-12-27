// Les prix du moment, rangés par projet et par type : de quoi écrire « Voir 334 biens » sur le bouton de recherche.
import { prix } from '../lib/accueil.mjs';
import { repondre } from '../lib/reponse.mjs';
export const GET = () => repondre(d => prix(d));
