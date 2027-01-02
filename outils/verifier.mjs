// Contrôle avant chaque déploiement (lancé par deploy-cloudflare.ps1) : la mise en ligne est REFUSÉE
// si une erreur de programme apparaît ou si un bug déjà corrigé revient.
// Chaque garde-fou porte le nom du bug qu'il empêche de revenir (voir outils/BUGS-CORRIGES.md).
// Lancer à la main : node outils/verifier.mjs
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const lire = (f) => fs.readFileSync(path.join(racine, f), "utf8").split("\r").join("");
const app = lire("js/app.js"), html = lire("index.html"), sw = lire("sw.js"), schema = lire("supabase/schema.sql");
const erreurs = [];
let nb = 0;
function garde(nom, ok, detail) { nb++; if (!ok) erreurs.push("✗ " + nom + (detail ? "\n    → " + detail : "")); }
// Bloc de code entre deux repères (texte exact)
function bloc(debut, fin) { const i = app.indexOf(debut); if (i < 0) return null; const j = app.indexOf(fin, i + debut.length); return j < 0 ? null : app.slice(i, j); }
// Dernière définition d'une fonction SQL dans le schéma (c'est celle qui est en place dans la base)
function derniereFonctionSql(nom) { const i = schema.lastIndexOf("function public." + nom + "("); if (i < 0) return null; const j = schema.indexOf("end $$", i); return schema.slice(i, j); }

// ---------- 1. Erreurs de syntaxe ----------
const fichiersJs = ["js/app.js", "sw.js", "js/config.js"];
if (fs.existsSync(path.join(racine, "plateformes"))) for (const d of fs.readdirSync(path.join(racine, "plateformes"))) {
  const c = path.join("plateformes", d, "config.js"); if (fs.existsSync(path.join(racine, c))) fichiersJs.push(c);
}
for (const f of fichiersJs) {
  if (!fs.existsSync(path.join(racine, f))) continue;
  try { execFileSync(process.execPath, ["--check", path.join(racine, f)], { stdio: "pipe" }); garde("Syntaxe " + f, true); }
  catch (e) { garde("Syntaxe " + f, false, String(e.stderr || e.message).split("\n").slice(0, 4).join(" ")); }
}

// ---------- 2. Éléments de la page ----------
// Identifiants en double dans la page (bug du 13/11/2026 : ids dupliqués du reversement)
const idsPage = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const doublons = [...new Set(idsPage.filter((x, i) => idsPage.indexOf(x) !== i))];
garde("Identifiants uniques dans index.html", !doublons.length, "en double : " + doublons.join(", "));
// Chaque $("#x") du programme doit exister dans la page ou être créé par le programme
const idsCrees = new Set([...idsPage, ...[...app.matchAll(/id=\\?["']([\w-]+)\\?["']/g)].map((m) => m[1]), ...[...app.matchAll(/\.id\s*=\s*["']([\w-]+)["']/g)].map((m) => m[1])]);
const idsUtilises = new Set([...app.matchAll(/\$\("#([\w-]+)"\)/g), ...app.matchAll(/getElementById\("([\w-]+)"\)/g)].map((m) => m[1]));
// (un usage protégé « $("#x") && … » ou « if ($("#x")) » est volontaire : élément facultatif)
const protege = (x) => app.includes('$("#' + x + '") &&') || app.includes('if ($("#' + x + '"))');
const absents = [...idsUtilises].filter((x) => !idsCrees.has(x) && !protege(x));
garde("Tous les éléments utilisés par le programme existent", !absents.length, "introuvables : " + absents.join(", "));

// ---------- 3. Fonctions définies deux fois (la 2e écrase la 1re sans prévenir) ----------
const fonctionsHaut = [...app.matchAll(/^ {2}(?:async )?function (\w+)\(/gm)].map((m) => m[1]);
const fDoublons = [...new Set(fonctionsHaut.filter((x, i) => fonctionsHaut.indexOf(x) !== i))];
garde("Aucune fonction définie deux fois", !fDoublons.length, fDoublons.join(", "));

// Fonctions jamais appelées (code mort, nettoyé le 02/01/2027) : on n'en laisse plus s'accumuler
const declarees = new Set([...app.matchAll(/(?:^|\n)\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g), ...app.matchAll(/(?:^|\n)\s*(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/g)].map((m) => m[1]));
const jamais = [...declarees].filter((n) => {
  const e = n.replace(/\$/g, "\\$"), re = new RegExp("(?:\\.\\.\\.|(?<![\\w$.]))" + e + "(?![\\w$])", "g");
  return (app.match(re) || []).length + (html.match(re) || []).length <= 1;
});
garde("Aucune fonction jamais appelée (code mort)", !jamais.length, jamais.join(", "));

// ---------- 4. Sécurité ----------
garde("Aucun jeton Supabase personnel dans le code", !/sbp_[a-z0-9]{20,}/i.test(app + html + sw));
garde("Aucune clé service_role dans le code", !/service_role/i.test(app + lire("js/config.js")));
try {
  const suivis = execFileSync("git", ["ls-files"], { cwd: racine, stdio: "pipe" }).toString();
  garde("Dossier privé jamais suivi par git", !/(^|\/)prive\//m.test(suivis) && !/sbtoken/i.test(suivis));
} catch (e) { /* git absent : on ignore */ }

// ---------- 5. Garde-fous des bugs déjà corrigés ----------
// Mise à jour : la version doit pouvoir être inscrite par le déploiement (sinon ancien programme gardé en cache)
garde("Version anti-cache : repères présents", app.includes('"__APP_VERSION__"') && sw.includes('const CACHE = "bgteam-v1";') && html.includes('src="js/app.js"') && html.includes('href="css/style.css"'),
  "deploy-cloudflare.ps1 remplace ces repères ; s'ils changent, les téléphones gardent l'ancienne version");

// Bug stock frigo du 31/12/2026 : lecture limitée à 1 000 lignes → ventes oubliées dans le stock
const fa = bloc("async function fetchAll(", "\n  }\n");
garde("Lecture des tables par pages de 1 000 (fetchAll)", !!fa && fa.includes(".range(") && /\.order\("id"/.test(fa), "fetchAll doit lire par pages (.range) avec un tri unique (.order(\"id\"))");
const ra = bloc("async function rpcAll(", "\n  }\n");
garde("Lecture des fonctions (RPC) par pages (rpcAll)", !!ra && ra.includes(".range("));
for (const rpc of ["frigo_sorties", "frigo_stock_lignes"]) {
  garde("RPC " + rpc + " toujours lue par pages", !new RegExp('sb\\.rpc\\("' + rpc + '"').test(app), 'utiliser rpcAll("' + rpc + '", …) et jamais sb.rpc("' + rpc + '") seul');
}
const grandesTables = ["sales", "remontees", "fg_sorties", "fg_courses", "credit_ventes", "credit_achats", "charges", "bet_surplus"];
const lecturesDirectes = [...app.matchAll(/sb\.from\("(\w+)"\)\.select\([^)]*\)\s*;/g)].map((m) => m[1]).filter((t) => grandesTables.includes(t));
garde("Aucune grande table lue d'un coup sans pagination", !lecturesDirectes.length, lecturesDirectes.join(", "));

// Caisse du 31/12/2026 : le reçu ne doit plus s'afficher tout seul après une vente
const finVente = bloc('toast("Vente enregistrée — ticket N° "', "let derniereVente = null;");
garde("Reçu de caisse : pas d'affichage automatique après la vente", !!finVente && !finVente.includes("afficherRecuCaisse(") && finVente.includes("data-recu-dernier"));

// Reçus : simple justificatif, plus de lecture automatique (versements 01/12, remontées 31/12)
garde("Pas de lecture automatique des reçus (OCR)", !/tesseract/i.test(app));
const trigRem = derniereFonctionSql("remontees_before_insert") || "";
garde("Base : le reçu / numéro marchand / 72117777 ne bloquent pas la remontée", !!trigRem && !/raise exception[^;]*(re[çc]u|marchand|d[ée]p[ôo]t|exp[ée]diteur)/i.test(trigRem));
garde("Base : la semaine en cours reste refusée aux CC", trigRem.includes("La semaine en cours se remonte le lundi suivant"));
garde("Programme : la semaine en cours reste refusée aux CC", app.includes('if (!admin && $("#rm-semaine").value >= mondayOf(today()))'));

// Remonter les fonds du 31/12/2026 : le cadre doit suivre la boutique choisie dans le filtre
const save = bloc('$("#rm-save").addEventListener("click"', "\n  });\n");
const info = bloc("function majRmInfo(", "\n  function journalOf(");
garde("Remonter les fonds : boutique = celle du filtre (remBoutique)", !!save && !!info && save.includes("remBoutique()") && info.includes("remBoutique()") && /function remonteeVerrouillee\(\)[^\n]*remBoutique\(\)/.test(app));
garde("Remonter les fonds : un CC ne déclare que pour sa boutique", !!save && save.includes("bq !== myBoutiqueCode()"));
// Autorisation un autre jour : seulement s'il reste des semaines TERMINÉES à remonter
garde("Autorisation de remontée : seulement pour les semaines terminées", !!info && /montrer = [^\n]*duA > 0\.5/.test(info) && /fgSemainesDues\(bq\) \{[^\n]*x\.w < lc/.test(app));
// Excédent : ne jamais l'envoyer si la base n'a pas la colonne (sinon la remontée échoue)
garde("Excédent : utilisé seulement si la base est à jour", /function excedentDispo\(bq\) \{\s*if \(!db\.remExcOk\) return 0;/.test(app));
garde("Excédent : compté dans ce qui couvre la semaine", /function resteRemSemaine\(bq, w\)[^\n]*couvertRem\(/.test(app));

// Notification « Fonds non remontés » restée affichée alors que c'était réglé (31/12/2026) :
// toutes les alertes doivent compter l'excédent utilisé et l'excédent disponible
garde("Alertes de fonds : même calcul que le cadre « Remonter les fonds »", !/non remontés[^\n]*sumMontant\(remonteesOf|sumMontant\(remonteesOf\([^\n]*non remontés/.test(app) &&
  (app.match(/resteAlerteSem\(/g) || []).length >= 3 && /function fgDuTermine\(bq\)[^\n]*excedentDispo\(bq\)/.test(app));
garde("Bandeau « Fonds à remonter » du CC : même calcul (fgDuTermine)", /const total = fgDuTermine\(bq\);/.test(app) && (app.match(/resteARemonter\(/g) || []).length <= 4,
  "un nouvel usage de resteARemonter(…) calcule sans l'excédent : passer par fgDuTermine / fgSemainesDues / resteAlerteSem");
garde("Pas de « reste à remonter » calculé sans l'excédent utilisé", (app.match(/sumMontant\(remonteesOf\(/g) || []).length <= 1, "utiliser couvertRem(…) ou resteRemSemaine(…)");

// Edwige (gestionnaire) doit voir les mêmes notifications de suivi que l'admin (31/12/2026)
garde("Notifications de suivi visibles par l'admin ET Edwige", /Administrateur ET Edwige[^\n]*\n[^\n]*\n\s*if \(me && \(isAdmin\(\) \|\| canGererCom\(\)\)\) \{\s*const remAV = [^\n]*canValiderRem\(/.test(app));

// Boutons « 📲 Prévenir » (WhatsApp) sur les notifications de suivi (31/12/2026)
garde("Notifications de suivi : bouton WhatsApp « Prévenir » sur chacune", (app.match(/boutonsPrevenir\(/g) || []).length >= 6 && /function lienWhatsApp\(tel, message\)/.test(app));

// 1er Bet du 01/01/2027 : l'admin bloqué (« Demain, avant 15 h 30 ») sur un mois futur ou le 1er du mois
garde("1er Bet : admin et Edwige contrôlent à tout moment (jours jusqu'à aujourd'hui)", /if \(isAdmin\(\) \|\| peutObjBet\(\)\) \{\s*const m = [^\n]*< today\(\) \? lastDayOfMonth\(m \+ "-01"\) : today\(\);/.test(app));
garde("1er Bet : pas de mois futur, mois passé proposé à tous du 1er au 3", app.includes('$("#bet-mois").max = today().slice(0, 7);') && app.includes('if (pOuverte && !betMoisChoisi) $("#bet-mois").value = pOuverte.slice(0, 7);'));

// Écran de démarrage selon l'événement (02/01/2027) : présent, versionné au déploiement, mis en cache hors ligne
garde("Écran de démarrage présent et à jour", fs.existsSync(path.join(racine, "js/splash.js")) && html.includes('<script src="js/splash.js"></script>') && html.includes('id="splash"') &&
  lire("deploy-cloudflare.ps1").includes("js/splash.js?v=") && sw.includes('"js/splash.js"'));
try { execFileSync(process.execPath, ["--check", path.join(racine, "js/splash.js")], { stdio: "pipe" }); garde("Syntaxe js/splash.js", true); }
catch (e) { garde("Syntaxe js/splash.js", false, String(e.stderr || e.message).split("\n")[0]); }
// L'écran de démarrage ne doit jamais bloquer l'application : il se retire tout seul (8 s au maximum)
// Demande du 02/01/2027 : fond de l'écran de démarrage = couleur du menu (bleu nuit), quel que soit l'événement
garde("Écran de démarrage : fond bleu nuit du menu conservé", !/--sp1|--sp2/.test(lire("js/splash.js")) && /\.splash \{[^}]*#0b1230 0%, #151a46 60%, #1d1b4f 100%/.test(lire("css/style.css")));
// Demande du 02/01/2027 : animation propre à BGTeam (carreaux qui s'assemblent, métiers), jamais les formes tournantes façon Mixx ; logo « BG » + « Team » à côté = BGTeam
garde("Écran de démarrage : animation propre à BGTeam", !/splash-vagues|splash-tourne/.test(lire("css/style.css") + html) && /splash-carreau/.test(lire("css/style.css")) && html.includes('class="splash-metiers"') && html.includes('id="splash-nom">Team<') && html.includes('class="splash-marque"'));
garde("Écran de démarrage : fermeture automatique garantie", /ecoule > 8000/.test(lire("js/splash.js")));

// Notifications encombrées (02/01/2027) : un seul bouton « Prévenir » par notification, CC de service seulement
garde("Prévenir : un seul bouton par notification, CC de service", app.includes("data-prev-ouvrir") && /function ccAPrevenir\(bq, droit\)[\s\S]{0,400}enServiceMaintenant\(c\.code\)[\s\S]{0,120}\.slice\(0, 2\)/.test(app));

// Notifications rangées derrière la cloche 🔔 avec le nombre (02/01/2027) : menu (ordinateur) + barre du haut (téléphone)
garde("Cloche des notifications avec le nombre", (html.match(/class="cloche" data-cloche/g) || []).length === 2 && html.includes('id="app-alert" class="app-alert panneau-notif hidden') &&
  /const nb = \(h\.match\(\/class="alert-line\/g\)/.test(app) && /el\.classList\.toggle\("hidden", !nb \|\| !clocheOuverte\)/.test(app));

// Carte « À surveiller » (cartes par boutique) retirée du tableau de bord le 02/01/2027 : tout passe par la cloche
garde("Carte « À surveiller » retirée (admin et Edwige)", !/suiviBoutiques|id="tb-alerts"|id="dc-suivi"/.test(app + html));

// 02/01/2027 : les GG d'AMOUTIEVE restaient affichés sur MISSION (pas encore de contrôle) après changement de boutique
garde("1er Bet : les champs GG sont vidés quand la boutique choisie n'a pas de contrôle", app.includes('$("#bet-rapide").value = dj ? dj.rapide : ""'));

// 02/01/2027 : badge « Contrôle fait / non fait » dans 1er Bet
garde("1er Bet : badge contrôle fait / non fait", html.includes('id="bet-etat"') && app.includes('"⚠ Contrôle non fait"') && app.includes('"✅ Contrôle fait"'));

// 02/01/2027 : contrôle déjà fait => bouton « Modifier le contrôle »
garde("1er Bet : bouton Modifier le contrôle quand il est déjà fait", app.includes('"✏ Modifier le contrôle"'));

// 02/01/2027 : recharge oubliée déclarée en retard puis remise à sa vraie date => l'écart doit disparaître (la date fait foi)
garde("Crédit : une recharge remise à sa vraie date efface l'écart (la date fait foi)", app.includes('if (x.date !== r.date) return x.date > r.date;'));

// 02/01/2027 : « ✓ Effacer l'écart » (admin) — l'alerte disparaît sans modifier les chiffres
garde("Crédit : écart effaçable par l'admin sans toucher aux chiffres", app.includes('!ecartsIgnores().includes(bq + "|" + op + "|" + l[i].date)') && app.includes('data-ecart-ok') && !app.includes("regulariser_recharge"));

// 02/01/2027 : le jour du surplus affiché par défaut = la dernière date déclarée de la boutique
garde("1er Bet : surplus du jour positionné sur la dernière date déclarée", app.includes('selR.value = jours.find((d) => db.betRem.some((r) => r.boutique === bq && r.date === d)) || jours[0]'));

// 02/01/2027 : les versements de commission sont affichés dans Fonds & dépenses → Crédit (plus dans l'historique du Crédit)
garde("Fonds : versements de commission dans la zone Crédit", /<div id="fd-credit-zone"[^>]*>\s*<!--[^>]*-->\s*<div class="card" id="cv-hist">/.test(html) && !html.includes('data-hist="versements"'));

// 02/01/2027 : rapprochement — semaine choisie => total de la semaine
garde("Fonds : total de la semaine quand une semaine est choisie dans le rapprochement", app.includes('(qSem ? "TOTAL DE LA SEMAINE" : "TOTAL DU MOIS")'));

// 02/01/2027 : la fenêtre photo se ferme en cliquant dans le vide
garde("Photo : fermeture en cliquant en dehors", app.includes('$("#photo-dialog").addEventListener("click"'));

// 02/01/2027 : Edwige voit les contrôles du crédit restant de toutes les boutiques et peut les supprimer (✕), pas les modifier
garde("Crédit : Edwige supprime un contrôle mal déclaré (toutes boutiques)", app.includes("controlesRows(codesCtl, moisH, admin, ctlCom)") && app.includes("(admin || delOk ? ") && /credit_soldes_delete on public\.credit_soldes for delete to authenticated using \(public\.is_admin\(\) or public\.can_gerer_commissions\(\)\)/.test(fs.readFileSync(path.join(racine, "supabase/schema.sql"), "utf8")));

// 02/01/2027 : suppression d'un contrôle par Edwige = code de l'année en cours
garde("Crédit : code année en cours avant suppression d'un contrôle (hors admin)", app.includes('if (r.pin !== today().slice(0, 4))') && !app.includes('bgteam-ctl:'));

// 02/01/2027 : ZANGUERA affichait 3 F de commission à reverser (arrondis) => les restes < 25 F sont ignorés
garde("Commission : petits restes (< 25 F) ignorés", app.includes("const SEUIL_RESTE_COM = 25;") && app.includes("if (petitReste > 0 && petitReste < SEUIL_RESTE_COM) recu += petitReste;"));

// 02/01/2027 : courbes vente rapide + mise zone par mois (tableau de bord 1er Bet)
garde("Tableau de bord 1er Bet : courbes vente rapide et mise zone", app.includes('drawChart("ch-bet-vte", { type: "line"') && app.includes('serieK(A, "mz")'));

// 02/01/2027 : courbes balance rapide + balance zone (GG Zone)
garde("Tableau de bord 1er Bet : courbes balance rapide et GG Zone", app.includes('drawChart("ch-bet-bal", { type: "line"') && app.includes("serieZ(A)"));

// Rubrique « 1er Bet » du tableau de bord (02/01/2027) : balance et vente par mois / boutique, comparaison des exercices ; réservée à admin, Nic, Edwige
garde("Tableau de bord : rubrique 1er Bet (balance réservée à admin / Nic / Edwige)", html.includes('id="dash-bet"') && /function renderDashBet\(\) \{\s*if \(!peutObjBet\(\)\) return;/.test(app) && /dashBetPage = on && peutObjBet\(\)/.test(app));

// Frigo du 31/12/2026 : seuil de dotation sur la VALEUR RÉELLE du stock (pas le crédit gonflé par les frais de course)
garde("Frigo : seuil de dotation sur la valeur réelle du stock", /seuilAtteint: [^\n]*stockAchat <= db\.settings\.frigoSeuil/.test(app));

// Données rechargées : les tableaux en cache doivent être vidés (sinon chiffres périmés)
garde("Rechargement : signal « bgteam:donnees » envoyé", app.includes('dispatchEvent(new Event("bgteam:donnees"))'));
garde("Rechargement : cache des performances vidé", /addEventListener\("bgteam:donnees", \(\) => Object\.keys\(perfCache\)/.test(app));

// ---------- Résultat ----------
if (erreurs.length) {
  console.log("\n⛔ CONTRÔLE AVANT DÉPLOIEMENT : " + erreurs.length + " problème(s) sur " + nb + " contrôles\n\n" + erreurs.join("\n") + "\n");
  process.exit(1);
}
console.log("✅ Contrôle avant déploiement : " + nb + " contrôles réussis.");
