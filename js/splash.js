// Écran de démarrage : logo au centre, fond et décor selon l'événement du moment
// (jours fériés du Togo en priorité, puis grandes fêtes mondiales). Aperçu d'un thème : ?fete=noel, ?fete=tabaski…
(function () {
  var el = document.getElementById("splash");
  if (!el) return;
  var debut = Date.now();

  // ---- Dates mobiles ----
  // Pâques (calcul grégorien) → Vendredi saint, lundi de Pâques, Ascension, Pentecôte
  function paques(an) {
    var a = an % 19, b = Math.floor(an / 100), c = an % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(an, mois - 1, jour);
  }
  // Calendrier musulman (Umm al-Qura, calculé par le navigateur) : Ramadan, Aïd el-Fitr, Tabaski
  // (la date réelle au Togo dépend de l'observation de la lune : les périodes couvrent ±1 jour)
  function islamique(d) {
    try {
      var p = new Intl.DateTimeFormat("fr-FR-u-ca-islamic-umalqura", { day: "numeric", month: "numeric" }).formatToParts(d), r = {};
      p.forEach(function (x) { if (x.type === "month" || x.type === "day") r[x.type] = parseInt(x.value, 10); });
      return r.month && r.day ? { m: r.month, j: r.day } : null;
    } catch (e) { return null; }
  }
  var jourMs = 86400000;
  function ecart(d, ref) { return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - ref) / jourMs); }

  // ---- Thèmes ----
  var T = {
    nouvelan: { titre: function (d) { return "Bonne et heureuse année " + (d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear()); }, fond: ["#0b1437", "#24105a"], accent: "#ffcf3f", deco: ["🎆", "✨", "🥂", "🎉"], part: "confetti" },
    noel: { titre: "Joyeux Noël", fond: ["#0b2a6b", "#123c8c"], accent: "#ffd43b", deco: ["🎄", "❄️", "🎁", "⭐"], part: "neige" },
    valentin: { titre: "Joyeuse Saint-Valentin", fond: ["#7a0c2e", "#c2185b"], accent: "#ffe1ea", deco: ["❤️", "🌹", "💝", "💕"], part: "coeurs" },
    femme: { titre: "Journée internationale des droits des femmes", fond: ["#3c1361", "#7b2cbf"], accent: "#ffd6f5", deco: ["💐", "🌸", "🌷", "✨"], part: "etoiles" },
    ramadan: { titre: "Ramadan Moubarak", fond: ["#06323a", "#0b5563"], accent: "#f4c95d", deco: ["🌙", "⭐", "🏮", "✨"], part: "etoiles" },
    aid: { titre: "Bonne fête de Ramadan — Aïd Moubarak", fond: ["#0b4d2c", "#13804a"], accent: "#f4d35e", deco: ["🌙", "🕌", "✨", "⭐"], part: "etoiles" },
    tabaski: { titre: "Bonne fête de Tabaski", fond: ["#0b4d2c", "#1b7a43"], accent: "#f4d35e", deco: ["🐑", "🌙", "🕌", "✨"], part: "etoiles" },
    paques: { titre: "Joyeuses Pâques", fond: ["#1d6b3a", "#5fae4e"], accent: "#fff3a3", deco: ["🐣", "🌷", "🥚", "🕊️"], part: "petales" },
    ascension: { titre: "Bonne fête de l'Ascension", fond: ["#1b4f8a", "#4b8fd6"], accent: "#ffffff", deco: ["🕊️", "☁️", "✨", "🌤️"], part: "etoiles" },
    pentecote: { titre: "Bonne fête de Pentecôte", fond: ["#8a1c1c", "#d9480f"], accent: "#ffe8a3", deco: ["🕊️", "🔥", "✨", "🌟"], part: "etoiles" },
    independance: { titre: "Bonne fête de l'indépendance — 27 avril", fond: ["#006a4e", "#0a8a5f"], accent: "#ffce00", deco: ["⭐", "🎉", "🥁", "✨"], part: "confetti", drapeau: true },
    travail: { titre: "Bonne fête du travail — 1er mai", fond: ["#123a63", "#1f6fb2"], accent: "#ffd43b", deco: ["🛠️", "⚙️", "💪🏾", "🌻"], part: "etoiles" },
    martyrs: { titre: "21 juin — Journée des martyrs", fond: ["#1f2933", "#3e4c59"], accent: "#ffce00", deco: ["🕯️", "🌹", "🕊️", "⭐"], part: null, drapeau: true },
    assomption: { titre: "Bonne fête de l'Assomption", fond: ["#1b3f8a", "#5b8def"], accent: "#ffffff", deco: ["✨", "🌟", "🕊️", "💙"], part: "etoiles" },
    toussaint: { titre: "Toussaint — 1er novembre", fond: ["#3b2f2f", "#6b4f3a"], accent: "#ffd8a8", deco: ["🕯️", "🌼", "🍂", "✨"], part: "feuilles" },
    standard: { titre: "", fond: ["#0b1230", "#1d1b4f"], accent: "#ff9f1c", deco: [], part: "etoiles" }
  };

  function choisir(d) {
    var m = d.getMonth() + 1, j = d.getDate(), md = m * 100 + j, p = paques(d.getFullYear()), dp = ecart(d, p), isl = islamique(d);
    if (md >= 1229 || md <= 107) return "nouvelan";
    if (md >= 1201) return "noel";
    if (isl && isl.m === 12 && isl.j >= 9 && isl.j <= 12) return "tabaski";
    if (isl && isl.m === 10 && isl.j <= 3) return "aid";
    if (md >= 420 && md <= 428) return "independance";
    if (md >= 429 && md <= 501) return "travail";
    if (dp >= -2 && dp <= 1) return "paques";
    if (dp === 39 || dp === 38) return "ascension";
    if (dp === 49 || dp === 50) return "pentecote";
    if (md >= 620 && md <= 621) return "martyrs";
    if (md >= 814 && md <= 815) return "assomption";
    if (md === 1031 || md === 1101) return "toussaint";
    if (md >= 210 && md <= 214) return "valentin";
    if (md >= 306 && md <= 308) return "femme";
    if (isl && isl.m === 9) return "ramadan";
    return "standard";
  }

  var force = (location.search.match(/[?&]fete=([a-z]+)/) || [])[1];
  var cle = force && T[force] ? force : choisir(new Date()), t = T[cle];
  el.className = "splash splash-" + cle;
  // Fond toujours aux couleurs du menu de l'application (bleu nuit) : seuls le décor, l'animation et le message changent
  el.style.setProperty("--spa", t.accent);
  var titre = typeof t.titre === "function" ? t.titre(new Date()) : t.titre;
  var evt = document.getElementById("splash-evt"); if (evt) evt.textContent = titre;
  if (t.drapeau) el.insertAdjacentHTML("afterbegin", '<div class="splash-drapeau" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><b>★</b></div>');
  // Décor : un symbole dans chaque coin
  var coins = ["hg", "hd", "bg", "bd"], h = "";
  t.deco.forEach(function (s, i) { h += '<span class="splash-coin splash-' + coins[i % 4] + '">' + s + "</span>"; });
  // Particules (neige, confettis, étoiles…) — rien si l'appareil demande moins d'animations
  var calme = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (t.part && !calme) {
    var couleurs = ["#ffcf3f", "#ff6b6b", "#4dabf7", "#69db7c", "#ffffff", "#f783ac"];
    for (var n = 0; n < 28; n++) {
      var x = Math.random() * 100, del = (Math.random() * 4).toFixed(2), dur = (4 + Math.random() * 4).toFixed(2), taille = (4 + Math.random() * 8).toFixed(0);
      var style = "left:" + x.toFixed(1) + "%;animation-delay:-" + del + "s;animation-duration:" + dur + "s;width:" + taille + "px;height:" + taille + "px;";
      if (t.part === "confetti") style += "background:" + couleurs[n % couleurs.length] + ";";
      h += '<i class="splash-p splash-p-' + t.part + '" style="' + style + '"></i>';
    }
  }
  var deco = document.getElementById("splash-deco"); if (deco) deco.innerHTML = h;

  // Nom écrit lettre par lettre À CÔTÉ du logo : le logo porte déjà « BG », on n'écrit que la suite (« Team ») → l'ensemble forme « BGTeam »
  // (si le nom ne commence pas par les lettres du logo, ex. SK / SYLKOM, il est écrit en entier)
  var nomAffiche = "";
  function ecrireNom(nom) {
    nomAffiche = nom;
    var logo = (document.getElementById("splash-logo").textContent || "").trim(), txt = nom, h = "";
    if (logo && nom.toUpperCase().indexOf(logo.toUpperCase()) === 0 && nom.length > logo.length) txt = nom.slice(logo.length).replace(/^\s+/, "");
    for (var i = 0; i < txt.length; i++) {
      h += '<span style="animation-delay:' + (1.15 + i * 0.07).toFixed(2) + 's">' + (txt.charAt(i) === " " ? "&nbsp;" : txt.charAt(i).replace(/[<>&"]/g, "")) + "</span>";
    }
    document.getElementById("splash-nom").innerHTML = h;
  }
  ecrireNom("BGTeam");

  // Nom et logo de la plateforme (BGTeam, SYLKOM…) : lus dans la configuration dès qu'elle est chargée
  document.addEventListener("DOMContentLoaded", function () {
    var c = window.APP_CONFIG || {};
    if (c.logo) document.getElementById("splash-logo").textContent = c.logo;
    if (c.nom && c.nom !== nomAffiche) ecrireNom(c.nom);
  });

  // Disparition : après au moins 2,4 s (le temps de voir l'animation du logo), dès que le chargement est fini (ou en touchant l'écran) ; 8 s au maximum
  var fini = false;
  function fermer() {
    if (fini) return; fini = true;
    el.classList.add("splash-sortie");
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 600);
  }
  el.addEventListener("click", fermer);
  var tic = setInterval(function () {
    var ecoule = Date.now() - debut, ld = document.getElementById("loading-screen"), msg = document.getElementById("loading-msg");
    var charge = !ld || ld.classList.contains("hidden"), erreur = msg && msg.querySelector("button");
    if ((ecoule > 2400 && (charge || erreur)) || ecoule > 8000) { clearInterval(tic); fermer(); }
  }, 150);
})();
