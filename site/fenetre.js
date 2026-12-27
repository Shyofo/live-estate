/* « Découvrez la vue avant de visiter » : le film se charge à l'approche, joue seulement à l'écran. Un clic sur l'image l'arrête ou le relance. Le bouton « Lire la vidéo » ne paraît que si elle ne peut pas partir seule (moins d'animations, économie de données, lecture bloquée). */
const film = document.querySelector('.film'), video = film.querySelector('video'), bouton = film.querySelector('button');
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
let voulu = !calme, visible = false;
if (matchMedia('(max-width: 559px)').matches) video.poster = 'fenetre-haut.webp';
const suivre = () => { if (voulu && visible) video.play().catch(e => { if (e.name === 'NotAllowedError') { voulu = false; bouton.hidden = false; } }); else video.pause(); };
for (const e of [bouton, video]) e.addEventListener('click', () => { voulu = !voulu; bouton.hidden = true; suivre(); });
/* Vidéo illisible : l'image reste, sans bouton inutile. */
video.addEventListener('error', () => setTimeout(() => { if (video.networkState === 3) bouton.remove(); }), true); // 3 : aucune source ne convient (une source écartée par sa largeur signale aussi une erreur)
bouton.hidden = !calme;
if (!calme) new IntersectionObserver((l, o) => { if (l.at(-1).isIntersecting) { o.disconnect(); video.preload = 'auto'; /* la première image du film prend la place de l'affiche avant d'arriver à l'écran */ video.addEventListener('loadeddata', () => { if (!video.currentTime) video.currentTime = .01; }, { once: true }); } }, { rootMargin: '900px' }).observe(film);
new IntersectionObserver(l => { visible = l.at(-1).intersectionRatio >= .34; suivre(); }, { threshold: [0, .35] }).observe(film);
