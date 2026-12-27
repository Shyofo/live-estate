#!/bin/sh
# Remet à jour les annonces de la métropole (gratuit). À lancer depuis metropole/annonces, serveur local allumé.
# Première fois : environ 35 minutes. Ensuite, seules les fiches nouvelles, modifiées ou lues il y a plus de 5 jours sont relues.
node plans.mjs && node collecte.mjs && node -e "fetch('http://127.0.0.1:5330/api/biens').then(r=>r.text()).then(t=>require('fs').writeFileSync('donnees/jour.json',t))" && node placer.mjs donnees/jour.json
