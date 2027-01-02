# Bugs corrigés et garde-fous

Avant chaque mise en ligne, `deploy-cloudflare.ps1` lance `node outils/verifier.mjs`.
Si une erreur de programme apparaît, ou si l'un des bugs ci-dessous revient, **le déploiement est annulé**.

Règle : chaque nouveau bug corrigé reçoit une ligne ici **et** un garde-fou dans `verifier.mjs`.

| Date | Bug | Cause | Garde-fou |
|---|---|---|---|
| 13/11/2026 | Boutons du reversement sans effet | Identifiants en double dans la page | Identifiants uniques dans index.html ; tout `$("#x")` doit exister |
| 13/11/2026 | Comportements imprévisibles | Fonction définie deux fois (la 2e écrase la 1re) | Aucune fonction définie deux fois |
| 01/12/2026 | Versement de commission refusé à tort | Lecture automatique du reçu (OCR) peu fiable | Pas de lecture automatique (Tesseract interdit) |
| 31/12/2026 | Vente RUSH absente du stock frigo | Lecture limitée à 1 000 lignes (frigo_sorties = 1 015) | `fetchAll` et `rpcAll` lisent par pages ; RPC frigo jamais lues d'un coup ; grandes tables jamais lues sans pagination |
| 31/12/2026 | Doublons ou lignes sautées entre les pages | Tri non unique | `fetchAll` trie aussi par `id` |
| 31/12/2026 | Dotation de NYEKONAKPOE impossible | Seuil calculé sur le crédit gonflé par les frais de course | Seuil sur la valeur réelle du stock (`stockAchat`) |
| 31/12/2026 | Reçu affiché tout seul après chaque vente | Affichage automatique | Seulement par le bouton « Sortir le reçu » |
| 31/12/2026 | Chiffres de performance périmés | Cache pas vidé au rechargement | Signal `bgteam:donnees` et vidage de `perfCache` |
| 31/12/2026 | Remontée bloquée par le reçu, le code marchand ou le 72117777 | Contrôles bloquants dans la base | Aucun `raise exception` sur le reçu, le marchand, le dépôt ou l'expéditeur |
| 31/12/2026 | Remontée de la semaine en cours | — | Refusée aux CC dans le programme et dans la base |
| 31/12/2026 | Cadre « Remonter les fonds » sur ATILAMONOU alors que ZANGUERA est choisie | Il prenait toujours la boutique du CC | `remBoutique()` partout ; un CC ne déclare que pour sa boutique |
| 31/12/2026 | Autorisation de remontée inutile | Bouton visible même sans semaine terminée due | Bouton seulement s'il reste des semaines terminées à remonter |
| 31/12/2026 | Remontée en échec sur une base pas à jour | Colonne `excedent` absente | Excédent utilisé seulement si la base a la colonne ; compté dans ce qui couvre la semaine |
| 31/12/2026 | « Fonds de la semaine non remontés » toujours affiché alors que c'était réglé | Les alertes ne comptaient que l'argent rattaché à cette semaine précise, sans l'excédent | Toutes les alertes utilisent `resteAlerteSem` et `fgDuTermine`, qui déduisent l'excédent |
| 31/12/2026 | Edwige ne voyait pas les notifications de suivi (écart crédit, contrôle non fait, fonds non remontés, dotation sans course…) | Bloc réservé à l'admin | Bloc ouvert à `isAdmin() \|\| canGererCom()` ; remontées à valider filtrées par `canValiderRem` |
| 01/01/2027 | Admin bloqué au 1er Bet (« Demain, avant 15 h 30 ») | Mois futur (décembre 2027) possible, et le 1er du mois aucun jour n'était ouvert (jusqu'à hier seulement) | Admin et Edwige : jours jusqu'à aujourd'hui ; pas de mois futur ; mois passé proposé à tous du 1er au 3 |
| 02/01/2027 | Code mort accumulé (toCsv, fgCible, fgHierManquant, fgVenteLe, FRIGO_DEBUT, titreDe, especesAConfirmer, carte « Proposition de rachat ») | Fonctions remplacées mais jamais retirées | Supprimé ; toute fonction jamais appelée bloque le déploiement |
| 02/01/2027 | Notifications encombrées (14 boutons « Prévenir » sur une seule) | Un bouton par CC ayant le droit, dans chaque boutique | Un seul bouton « 📲 Prévenir ▾ » qui ouvre la liste : une ligne par boutique, CC de service seulement (2 au maximum) |
| — | Téléphones bloqués sur l'ancienne version | Repères de version modifiés | Repères anti-cache vérifiés |
| — | Fuite de secrets | Jeton ou clé dans le code | Pas de jeton `sbp_`, pas de `service_role`, dossier `prive` jamais suivi par git |

- **02/01/2027 — 1er Bet : GG d'une autre boutique affichés.** En passant d'AMOUTIEVE (contrôle fait) à MISSION DE TOVE (pas de contrôle), les champs GG Rapide / GG Zone gardaient les chiffres d'AMOUTIEVE. Correction : au changement de boutique ou de période, on affiche les GG de la boutique choisie ou des champs vides. Garde : « 1er Bet : les champs GG sont vidés… ».

- **02/01/2027 — Crédit : l'écart « recharge non déclarée ? » restait affiché.** Une recharge oubliée puis déclarée en retard était rangée après le dernier contrôle (heure de saisie), même une fois remise à sa vraie date par l'admin. Correction : quand les dates diffèrent, la date de la recharge fait foi. Garde : « Crédit : une recharge remise à sa vraie date efface l'écart ».
