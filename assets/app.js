/* Coupures — logique du site (bêta). Aucune donnée personnelle n'est envoyée nulle part. */
(function () {
  'use strict';
  var D = JSON.parse(document.getElementById('coupures-data').textContent);
  var BETA = (D.meta && D.meta.themes_beta) || D.themes;
  var THEMES = BETA.concat(D.themes.filter(function (t) { return BETA.indexOf(t) < 0; }));
  var VOTES = !!(D.meta && D.meta.votes);
  function enCollecte(t) { return BETA.indexOf(t) < 0; }
  var CANDS = D.candidats.filter(function (c) { return c.statut === 'retenu'; });
  var MES = D.mesures.filter(function (m) { return m.statut === 'publiée' || (D.meta.inclure_validees && m.statut === 'validée'); });
  var SRC = {}; D.sources.forEach(function (s) { SRC[s.source_id] = s; });
  var CBYID = {}; CANDS.forEach(function (c) { CBYID[c.id] = c; });

  /* ---------- utilitaires ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function slug(s) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function shuffle(a, r) { r = r || Math.random; a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function collage(word, seed) {
    /* chaque mot reste d'un bloc (pas de coupure « MAPPIN / G ») ; les mots très longs peuvent se couper */
    var i = 0;
    return '<span aria-hidden="true">' + word.split(' ').map(function (w) {
      var h = Array.from(w).map(function (ch) { var k = i++; return '<span class="rl r' + ((k * 5 + seed) % 8) + ' s' + ((k * 7 + seed) % 3) + '">' + esc(ch) + '</span>'; }).join('');
      i++;
      return '<span class="rw' + (Array.from(w).length > 11 ? ' long' : '') + '">' + h + '</span>';
    }).join('<span class="rl sp"> </span>') + '</span><span class="sr">' + esc(word) + '</span>';
  }
  function lire(k) { return store(k); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function blind() { return store('coupures_aveugle') === '1'; }
  function q(name) { return new URLSearchParams(location.search).get(name); }
  function initials(n) { return n.split(/[\s-]+/).filter(Boolean).map(function (p) { return p[0]; }).join('').slice(0, 3).toUpperCase(); }
  /* portrait : photo traitée en trame (outils/trame.py) si elle est créditée, sinon initiales sur la même trame */
  var PORT = D.portraits || {};
  function portrait(c, cls) {
    var p = c && PORT[c.id];
    if (p) return '<div class="portrait ' + (cls || '') + '"><img src="portraits/' + esc(p.fichier) + '" alt="Portrait de ' + esc(c.nom) + '" loading="lazy"></div>';
    return '<div class="portrait ini ' + (cls || '') + '" aria-hidden="true"><span>' + esc(c ? c.nom.split(/[\s-]+/).filter(function (w) { return /^[A-ZÀ-Ý]/.test(w); }).map(function (w) { return w[0]; }).join('').slice(0, 3) : '?') + '</span></div>';
  }
  function credit(c) {
    var p = PORT[c.id];
    if (!p) return '';
    return '<p class="mono small muted" style="margin:0">Photo : ' + esc(p.auteur) + ' — ' + (p.licence_url ? '<a href="' + esc(p.licence_url) + '" target="_blank" rel="noopener">' + esc(p.licence) + '</a>' : esc(p.licence)) +
      (p.source_url ? ' · <a href="' + esc(p.source_url) + '" target="_blank" rel="noopener">source ↗</a>' : '') + '. Image modifiée (trame identique pour tous les candidats), diffusée sous la même licence.</p>';
  }
  function themeBySlug(s) { for (var i = 0; i < THEMES.length; i++) if (slug(THEMES[i]) === s) return THEMES[i]; return null; }
  function mesuresTheme(t) { return MES.filter(function (m) { return m.theme_principal === t || (m.themes_secondaires || '').split(/\s*[;,]\s*/).indexOf(t) >= 0; }); }

  function secTag(m, t) { return t && m.theme_principal !== t ? '<span class="badge sec" title="Thème principal : ' + esc(m.theme_principal) + '">Thème principal : ' + esc(m.theme_principal) + '</span>' : ''; }
  function mention(m) { return m.mention ? '<p class="mention">' + esc(m.mention) + '</p>' : ''; }
  /* ---------- sources ---------- */
  /* lien direct : page du PDF citée dans page_section (« p. 16 ») */
  function lienExact(url, ou) {
    var m = /\.pdf($|[?#])/i.test(url) && /\bp\.\s*(\d+)/.exec(ou || '');
    return m ? url.split('#')[0] + '#page=' + m[1] : url;
  }
  function sourceCard(id, extra, cit, cache) {
    var s = SRC[id];
    if (cache) return '<p class="mono small muted srcmask" style="margin:0">Source masquée jusqu\'à la révélation du candidat : son titre trahirait la réponse.</p>';
    if (!s) return '<p class="empty">Source manquante : ' + esc(id) + ' — signalé à la rédaction.</p>';
    return '<details class="src"><summary>Source ▸</summary><div class="srccard">' +
      '<p class="mono" style="margin:0;font-size:12px;text-transform:uppercase;letter-spacing:.1em">' + esc(s.type) + '</p>' +
      '<p style="margin:0"><strong>« ' + esc(s.titre) + ' »</strong>' + (s.auteur_editeur ? ', ' + esc(s.auteur_editeur) : '') + (s.date_publication ? ', ' + esc(s.date_publication) : '') + (extra ? ' — ' + esc(extra) : '') + '.</p>' +
      ((cit || s.citation) ? '<blockquote class="cit">' + esc(cit || s.citation) + '</blockquote>' : '') +
      '<p class="mono" style="margin:0;font-size:12px;color:#4A463F">Consulté le ' + esc(s.consulte_le || '—') + '</p>' +
      '<div class="row" style="gap:4px 18px">' + (s.url ? '<a href="' + esc(lienExact(s.url, extra)) + '" target="_blank" rel="noopener">' + (lienExact(s.url, extra) !== s.url ? 'Ouvrir à la page exacte ↗' : 'Document original ↗') + '</a>' : '') + (/^https?:/.test(s.url_archive || '') ? '<a href="' + esc(s.url_archive) + '" target="_blank" rel="noopener">Copie archivée ↗</a>' : '') + '<a href="methode.html#signaler">Signaler une erreur</a></div>' +
      '</div></details>';
  }

  /* ---------- habillage commun ---------- */
  var NAV = [['mapping.html', 'Le mapping', 'mapping'], ['index.html#themes', 'Thèmes', 'themes'], ['candidats.html', 'Candidats', 'candidats'], ['comparer.html', 'Comparer', 'comparer'], ['calcul.html', 'Calculateur', 'calcul'], ['jeux.html', 'Jeux', 'jeux'], ['suivi.html', 'Suivi', 'suivi'], ['methode.html', 'Sources & méthode', 'methode']];
  function nav(cur, home) {
    return '<nav class="nav topnav" aria-label="Navigation principale"><div class="wrap">' +
      (home ? '<p class="mono small muted" style="margin:0">Mis à jour le ' + esc(D.meta.maj) + '</p>' : '<a class="logo" href="index.html" aria-label="Accueil — ' + esc(D.meta.nom) + '">' + collage(D.meta.nom, 3) + '</a>') +
      '<a class="mcta" href="mapping.html">Le mapping</a><button type="button" class="menubtn" aria-expanded="false" aria-controls="links-' + cur + '">Menu</button>' +
      '<div class="links" id="links-' + cur + '">' + NAV.map(function (n) { var cl = []; if (n[2] === 'mapping') cl.push('hl'); if (n[2] === cur) cl.push('cur'); return '<a href="' + n[0] + '"' + (n[2] === cur ? ' aria-current="page"' : '') + (cl.length ? ' class="' + cl.join(' ') + '"' : '') + '>' + n[1] + '</a>'; }).join('') + '</div></div></nav>';
  }
  function banner() { return '<div class="banner"><span class="bl">Bêta privée — contenu en cours de vérification, merci de ne pas diffuser. </span><span class="bs">Bêta privée · ne pas diffuser · </span>' + (D.meta.feedback_url ? '<a href="' + esc(D.meta.feedback_url) + '" target="_blank" rel="noopener"><strong>Donner mon avis</strong></a> · ' : '') + '<a href="methode.html#signaler">Signaler une erreur</a></div>'; }
  /* menu mobile */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.menubtn'); if (!b) return;
    var nv = b.closest('.topnav'), open = !nv.classList.contains('open');
    nv.classList.toggle('open', open); b.setAttribute('aria-expanded', open); b.textContent = open ? 'Fermer' : 'Menu';
  });
  /* bouton « haut de page », visible après deux écrans */
  (function () {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'totop'; b.textContent = '↑ Haut'; b.setAttribute('aria-label', 'Revenir en haut de la page');
    b.addEventListener('click', function () { scrollTo({ top: 0, behavior: 'smooth' }); });
    if (document.body) document.body.appendChild(b); else document.addEventListener('DOMContentLoaded', function () { document.body.appendChild(b); });
    addEventListener('scroll', function () { b.classList.toggle('on', scrollY > innerHeight * 1.5); }, { passive: true });
  })();
  function foot() {
    return '<footer class="foot"><div class="wrap"><p style="margin:0">Un projet éditorial indépendant de ' + esc(D.meta.auteurs) + (D.meta.contact ? ' · <a href="mailto:' + esc(D.meta.contact) + '">' + esc(D.meta.contact) + '</a>' : '') + '</p>' +
      '<p class="mono small row" style="margin:0;gap:18px"><a href="methode.html">Sources &amp; méthode</a><a href="suivi.html#corrections">Corrections</a><a href="methode.html#confidentialite">Confidentialité</a></p></div></footer>';
  }
  function candName(c, k) { return blind() ? 'Candidat masqué n° ' + (k + 1) : c.nom; }

  /* ---------- page : accueil ---------- */
  var MISSION = 'Coupures ne vous dit pas pour qui voter. Le site ne désigne aucun « candidat idéal », ne note et ne classe personne. Sa mission : vous donner les moyens de savoir précisément qui propose quoi, sources à l\'appui, pour que vous choisissiez en connaissance de cause.';
  function mission(cls) { return '<aside class="mission' + (cls ? ' ' + cls : '') + '" aria-label="Notre mission"><p class="mono small" style="margin:0;text-transform:uppercase;letter-spacing:.1em">Notre mission</p><p style="margin:0">' + MISSION + '</p></aside>'; }
  function pageIndex(root) {
    var sel = [];
    function chips() {
      return THEMES.map(function (t) { var on = sel.indexOf(t) >= 0; return '<button type="button" class="wchip' + (on ? ' on' : (sel.length >= 3 ? ' off' : '')) + '" aria-pressed="' + on + '" data-w="' + esc(t) + '">' + (on ? '✓ ' : '') + esc(t) + '</button>'; }).join('');
    }
    root.innerHTML = '<div class="pscroll"><section class="hero" aria-label="Ouverture">' +
      ['sky', 'far', 'city', 'elysee'].map(function (n, i) { return '<div class="layer l' + (4 - i) + '" aria-hidden="true"><img src="assets/paris-' + n + '.svg" alt=""></div>'; }).join('') +
      '<div class="layer lt"><div class="title">' +
      '<p class="mono" style="margin:0;font-size:13px;letter-spacing:.16em;text-transform:uppercase;background:#161513;color:#F3EFE4;padding:6px 12px">Présidentielle 2027</p>' +
      '<h1 style="margin:0;font-size:clamp(54px,8vw,118px);line-height:1.15;font-weight:400">' + collage(D.meta.nom, 3) + '</h1>' +
      '<p style="margin:0;max-width:620px;font-size:21px;line-height:1.4;font-style:italic;background:#FBF8F0;padding:8px 14px;box-shadow:1px 2px 0 rgba(22,21,19,.2)">Les programmes, les parcours' + (VOTES ? ', les votes' : ', la presse') + '. Découpés, sourcés, comparés.</p>' +
      '<p class="mono" style="margin:0;font-size:14px;background:#161513;color:#F1D54B;padding:6px 12px">Ni consigne de vote, ni classement : qui propose quoi, sources à l\'appui.</p>' +
      '<p class="mono act" style="margin:0;font-size:13px;background:#F1D54B;padding:2px 4px 2px 12px">1er tour : dim. 11 avril 2027 · 2nd tour : dim. 25 avril 2027 <a href="https://www.info.gouv.fr/actualite/presidentielle-2027-les-dates-officielles" target="_blank" rel="noopener" style="display:inline-flex;min-height:36px;align-items:center;padding:0 8px;background:#FFFDF7;text-decoration:none">Source ↗</a></p>' +
      '<div class="row act" style="justify-content:center"><a class="btn" href="mapping.html">Faire mon mapping — 3 min →</a><a class="btn ghost" href="#themes">Parcourir par thème</a></div>' +
      '</div></div>' +
      '<div class="layer" aria-hidden="true"><img src="assets/paris-front.svg" alt=""></div>' + nav(null, true) + '</section>' +
      '<div class="after"><svg class="tear" aria-hidden="true" viewBox="0 0 1440 24" preserveAspectRatio="none"><path d="M0,24 L0,12 L86,7 L176,6 L290,8 L400,6 L520,5 L650,8 L790,6 L910,7 L1040,6 L1170,5 L1300,8 L1440,7 L1440,24 Z" fill="#F3EFE4"></path></svg>' + banner() +
      '<div class="wrap" style="padding:40px 32px 0">' + mission('big') + '</div>' +
      '<section class="wrap stack" style="padding:40px 32px 72px" aria-labelledby="t-map"><p class="kicker">Le mapping · étape 1</p>' +
      '<h2 id="t-map" style="font-size:clamp(32px,4.4vw,58px);font-weight:600;max-width:1040px">Qu\'est-ce qui vous inquiète ' + collage('PERSONNELLEMENT', 1) + ' ?</h2>' +
      '<p class="lead">Pour vous et vos proches, choisissez jusqu\'à trois sujets. On vous demandera ensuite, séparément, ce qui vous inquiète pour le pays. Vous verrez ce que proposent tous les candidats, affichés dans un ordre aléatoire pour qu\'aucun ne soit avantagé par sa place.</p>' +
      '<div id="chips" class="row" role="group" aria-label="Sujets, trois au maximum">' + chips() + '</div>' +
      '<div class="row"><a id="go" class="btn" href="mapping.html">Commencer le mapping →</a><span id="cnt" class="mono small">0 / 3</span></div></section>' +
      '<section id="themes" class="section sand"><div class="wrap stack"><h2 class="big">Ou parcourez par thème</h2>' +
      '<div class="row"><button type="button" id="blind" class="srcbtn' + (blind() ? ' on' : '') + '" aria-pressed="' + blind() + '">' + (blind() ? '✓ Identité des candidats masquée' : 'Masquer l\'identité des candidats') + '</button><span class="mono small muted">Le réglage vaut pour tout le site.</span></div>' +
      '<div class="grid">' + THEMES.map(function (t, i) { var n = mesuresTheme(t).length; return '<a class="tile ' + ['ra', 'rb', 'rc'][i % 3] + '" href="theme.html?t=' + slug(t) + '"><span class="tape" aria-hidden="true"></span><span class="mono small muted">' + (i < 9 ? '0' : '') + (i + 1) + '</span><span style="font-size:24px;font-weight:600;line-height:1.15">' + esc(t) + '</span>' + (enCollecte(t) ? '<span class="mono small" style="background:#E9E2D0;padding:2px 6px;align-self:flex-start">Collecte en cours</span>' : '<span class="mono small muted">' + n + ' mesure' + (n > 1 ? 's' : '') + ' publiée' + (n > 1 ? 's' : '') + '</span>') + '</a>'; }).join('') + '</div></div></section>' +
      '<section class="section"><div class="wrap grid">' +
      '<div class="card"><p class="kicker">Les jeux</p><h2>Qui a dit ça ? Et quatre autres</h2><p style="margin:0">Défi du jour, vrai ou faux, duel… pour apprendre en jouant qui propose quoi.</p><a class="btn" href="jeux.html">Jouer →</a></div>' +
      '<div class="card"><p class="kicker">Le comparateur</p><h2>Deux ou trois candidats, un thème</h2><a class="btn" href="comparer.html">Comparer →</a></div>' +
      '<div class="card"><p class="kicker">Les candidats</p><h2>Qui figure sur le site, et pourquoi</h2><p style="margin:0">Tous les candidats déclarés, avec la règle appliquée à chacun.</p><a class="btn ghost" href="candidats.html">Voir la liste →</a></div>' +
      '<div class="card"><p class="kicker">Infos pratiques</p><h2>Pour voter</h2><p style="margin:0">Le scrutin a été avancé d\'une semaine (11 et 25 avril 2027). La date limite d\'inscription sur les listes électorales sera fixée par le décret de convocation des électeurs, attendu fin janvier 2027 : vérifiez-la sur service-public.fr.</p><p class="mono small" style="margin:0">Source : <a href="https://www.info.gouv.fr/actualite/presidentielle-2027-les-dates-officielles" target="_blank" rel="noopener">info.gouv.fr ↗</a> · <a href="https://www.elysee.fr/emmanuel-macron/2026/12/23/communique-de-presse-1" target="_blank" rel="noopener">communiqué de l\'Élysée du 23 décembre 2026 ↗</a></p><a class="btn ghost" href="https://www.service-public.gouv.fr/particuliers/vosdroits/F34852" target="_blank" rel="noopener">Vérifier mon inscription ↗</a></div>' +
      '</div></section>' + foot() + '</div></div>';
    function refresh() {
      document.getElementById('chips').innerHTML = chips();
      document.getElementById('cnt').textContent = sel.length + ' / 3';
      var go = document.getElementById('go');
      go.href = 'mapping.html' + (sel.length ? '?w=' + encodeURIComponent(sel.join('|')) : '');
      go.textContent = sel.length ? 'Voir ce que proposent les candidats →' : 'Commencer le mapping →';
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-w]');
      if (b) { var w = b.getAttribute('data-w'), i = sel.indexOf(w); if (i >= 0) sel.splice(i, 1); else if (sel.length < 3) sel.push(w); refresh(); }
      if (e.target.id === 'blind') { store('coupures_aveugle', blind() ? '0' : '1'); e.target.className = 'srcbtn' + (blind() ? ' on' : ''); e.target.setAttribute('aria-pressed', blind()); e.target.textContent = blind() ? '✓ Identité des candidats masquée' : 'Masquer l\'identité des candidats'; }
    });
  }

  /* règle de sélection : on affiche combien de mesures le programme contient sur le thème */
  function totalLigne(cid, t, n) {
    var r = (D.totaux || []).filter(function (x) { return x.candidat === cid && x.theme === t; })[0];
    if (!r || !r.nb_mesures_programme) return '';
    var tot = parseInt(r.nb_mesures_programme, 10);
    if (!tot || tot <= n) return '';
    return '<p class="mono small muted" style="margin:0 0 8px">' + n + ' mesure' + (n > 1 ? 's' : '') + ' affichée' + (n > 1 ? 's' : '') + ' sur ' + tot + ' dans le programme sur ce thème — <a href="methode.html#selection">comment nous choisissons</a></p>';
  }

  /* ---------- page : thème ---------- */
  function pageTheme(root) {
    var t = themeBySlug(q('t') || '') || THEMES[0];
    var order = shuffle(CANDS), guesses = {};
    function render() {
      var ms = mesuresTheme(t), b = blind();
      root.innerHTML = banner() + nav('themes') + '<header class="wrap stack" style="padding:44px 32px 30px"><p class="mono small muted" style="margin:0"><a href="index.html#themes">Thèmes</a> / ' + esc(t) + '</p>' +
        '<h1 style="font-size:clamp(40px,6vw,90px);font-weight:600">' + collage(t.split(/[ :]/)[0].toUpperCase(), 2) + '</h1><p class="lead">' + esc(t) + ' : ce que proposent les candidats' + (VOTES ? ', ce qu\'ils ont voté' : '') + (D.presse.length ? ', ce qu\'en écrit la presse' : '') + '.</p>' + (enCollecte(t) ? '<p class="card" style="margin:0;max-width:680px"><strong>Collecte en cours.</strong> Les mesures de ce thème sont en cours de vérification.</p>' : '') +
        '<div class="row"><button type="button" id="blind" class="srcbtn' + (b ? ' on' : '') + '" aria-pressed="' + b + '">' + (b ? '✓ Identités masquées — les afficher' : 'Masquer l\'identité des candidats') + '</button><a class="srcbtn" href="comparer.html?t=' + slug(t) + '" style="text-decoration:none">Comparer →</a><span class="mono small" style="background:#F1D54B;padding:6px 8px">Candidats affichés dans un ordre aléatoire, sans hiérarchie</span></div></header>' +
        (b ? '' : '<nav class="jump" aria-label="Aller à un candidat">' + order.map(function (c) { return '<a href="#c-' + esc(c.id) + '">' + esc(c.nom.split(' ').slice(-1)[0]) + '</a>'; }).join('') + '</nav>') +
        '<section class="wrap candlist" style="padding-bottom:64px">' + order.map(function (c, k) {
          var mine = ms.filter(function (m) { return m.candidat === c.id; });
          var guess = guesses[c.id], shown = !b || guess;
          var votes = D.votes.filter(function (v) { var s = D.scrutins.filter(function (x) { return x.scrutin_id === v.scrutin_id; })[0]; return v.candidat === c.id && s && s.theme === t; });
          var presse = D.presse.filter(function (p) { return p.candidat === c.id && p.theme === t; });
          return '<article class="cand" id="c-' + esc(c.id) + '" aria-label="' + esc(shown ? c.nom : candName(c, k)) + '"><div class="id">' +
            (shown ? portrait(c, 'sm') + '<h2 style="font-size:28px"><a href="candidat.html?c=' + esc(c.id) + '">' + esc(c.nom) + '</a></h2><p class="mono small muted" style="margin:0">' + esc(c.parti) + '</p>' + (b && guess && guess !== '__rev' ? '<p class="badge ' + (guess === c.id ? 'ok' : 'me') + '" style="margin:0">' + (guess === c.id ? 'Bien vu.' : 'Non : vous aviez répondu ' + esc(CBYID[guess].nom) + '.') + '</p>' : '')
              : '<div class="mono-badge" aria-hidden="true">?</div><h2 style="font-size:24px">' + esc(candName(c, k)) + '</h2><fieldset class="guessset"><legend style="font-weight:600;margin-bottom:6px">Qui a proposé ça ?</legend>' + CANDS.map(function (o) { return '<button type="button" class="opt mini" data-g="' + c.id + '" data-v="' + o.id + '">' + esc(o.nom) + '</button>'; }).join('') + '<button type="button" class="srcbtn" style="margin-top:6px" data-g="' + c.id + '" data-v="__rev">Révéler sans deviner</button></fieldset>') +
            '</div><div class="body"><h3 class="mono small" style="text-transform:uppercase;letter-spacing:.08em">Propositions</h3>' + totalLigne(c.id, t, mine.length) +
            (mine.length ? (function () { var f = function (m) {
              var ch = D.chiffrages.filter(function (x) { return x.id_mesure === m.id_mesure; });
              return '<div class="mesure"><h4 style="margin:0;font-size:20px">' + esc(m.intitule) + '</h4><p style="margin:0;color:#3A3833">' + esc(m.resume) + '</p>' + (shown ? mention(m) : '') +
                '<div class="row"><span class="badge pr-' + slug(m.precision || '') + '">Précision ' + esc(m.precision) + '</span><span class="badge ' + (m.chiffrage_candidat && m.chiffrage_candidat !== 'non chiffrée' ? 'num' : '') + '">' + esc(m.chiffrage_candidat || 'non chiffrée') + '</span><span class="badge ' + (m.simulable === 'oui' ? 'ok' : 'no') + '">' + (m.simulable === 'oui' ? 'Simulable' : 'Non simulable' + (m.simulable_motif ? ' : ' + esc(m.simulable_motif) : '')) + '</span>' + (m.origine === 'hors programme' ? '<span class="badge no">Hors programme</span>' : '') + secTag(m, t) + '</div>' +
                (ch.length ? '<p class="mono small" style="margin:0">Chiffrages indépendants : ' + ch.map(function (x) { return esc(x.organisme) + ' ' + esc(x.montant) + ' ' + esc(x.unite); }).join(' · ') + '</p>' : '') +
                sourceCard(m.source_id, m.page_section, m.citation, !shown) + '</div>';
            }; var pr = mine.filter(function (m) { return m.theme_principal === t; }), se = mine.filter(function (m) { return m.theme_principal !== t; });
            return pr.map(f).join('') + (se.length ? (pr.length ? '<details class="fold"><summary>' + se.length + ' proposition' + (se.length > 1 ? 's' : '') + ' classée' + (se.length > 1 ? 's' : '') + ' dans un thème voisin ▸</summary>' + se.map(f).join('') + '</details>' : se.map(f).join('')) : ''); })() : '<p class="empty">Pas de proposition relevée sur ce thème dans les documents publiés par le candidat à ce jour.</p>') +
            (shown ? (!VOTES ? '' : '<h3 class="mono small" style="text-transform:uppercase;letter-spacing:.08em;margin-top:14px">Votes sur ce thème</h3>' + (votes.length ? '<table class="t"><tbody>' + votes.map(function (v) { var s = D.scrutins.filter(function (x) { return x.scrutin_id === v.scrutin_id; })[0]; return '<tr><td>' + esc(s.intitule) + ' <span class="muted small">(' + esc(s.date) + ')</span></td><td><strong>' + esc(v.position) + '</strong></td><td><a href="' + esc(s.url) + '" target="_blank" rel="noopener">scrutin ↗</a></td></tr>'; }).join('') + '</tbody></table>' : '<p class="empty">Aucun scrutin retenu sur ce thème pour ce candidat.</p>')) +
              (presse.length ? '<h3 class="mono small" style="text-transform:uppercase;letter-spacing:.08em;margin-top:14px">Dans la presse</h3><ul style="margin:0;padding-left:18px">' + presse.map(function (p) { return '<li><strong>' + esc(p.journal) + '</strong> — <a href="' + esc(p.url) + '" target="_blank" rel="noopener">' + esc(p.titre_article) + '</a> <span class="muted small">' + esc(p.date) + '</span></li>'; }).join('') + '</ul>' : '') : (VOTES ? '<p class="mono small muted">Votes et presse affichés après révélation.</p>' : '')) +
            '</div></article>';
        }).join('') + '</section>' + foot();
    }
    root.addEventListener('click', function (e) {
      if (e.target.id === 'blind') { store('coupures_aveugle', blind() ? '0' : '1'); guesses = {}; render(); }
      var g = e.target.closest('[data-g]'); if (g) { guesses[g.getAttribute('data-g')] = g.getAttribute('data-v'); render(); }
    });
    render();
  }

  /* ---------- mapping ---------- */
  var QUESTIONS = [
    { id: 'age', label: 'Votre âge', multi: false, opts: ['18–24 ans', '25–34 ans', '35–49 ans', '50–64 ans', '65 ans et plus'] },
    { id: 'act', label: 'Votre situation professionnelle', multi: false, opts: ['Salarié du privé', 'Agent public', 'Indépendant, artisan, commerçant', "Chef d'entreprise avec salariés", 'Agriculteur', "Demandeur d'emploi", 'Étudiant ou apprenti', 'Retraité', 'Autre situation'] },
    { id: 'foyer', label: 'Vous vivez…', multi: false, opts: ['Personne seule', 'Couple', 'Parent isolé', 'Couple avec enfants', 'Autre'] },
    { id: 'enf', label: 'Vos enfants à charge', multi: true, opts: ['Enfants moins de 3 ans', 'Enfants 3 à 17 ans', 'Enfants étudiants'] },
    { id: 'aid', label: 'Aidez-vous régulièrement un proche âgé, malade ou handicapé ?', multi: false, opts: ['Proche aidant', 'Non'] },
    { id: 'log', label: 'Votre logement', multi: false, opts: ['Locataire du parc privé', 'Locataire du parc social', 'Propriétaire avec crédit', 'Propriétaire sans crédit', 'Hébergé'] },
    { id: 'terr', label: 'Vous habitez…', multi: false, opts: ['Grande ville', 'Ville moyenne ou petite', 'Commune périurbaine', 'Commune rurale', 'Outre-mer', 'Étranger'] },
    { id: 'auto', label: 'La voiture vous est indispensable au quotidien', multi: false, opts: ['Voiture indispensable', 'Non'] },
    { id: 'chauf', label: 'Votre chauffage', multi: false, opts: ['Chauffage électricité', 'Chauffage gaz', 'Chauffage fioul', 'Chauffage bois', 'Chauffage réseau de chaleur', 'Je ne sais pas'] },
    { id: 'med', label: 'Avez-vous un médecin traitant ?', multi: false, opts: ['Oui', 'Sans médecin traitant'] },
    { id: 'rev', label: 'Revenus mensuels nets du foyer (facultatif)', multi: false, opts: ['Revenus < 1 500 €', 'Revenus 1 500–2 500 €', 'Revenus 2 500–4 000 €', 'Revenus 4 000–6 000 €', 'Revenus > 6 000 €', 'Je préfère ne pas répondre'] },
    { id: 'pat', label: 'Épargne et patrimoine (facultatif)', multi: true, opts: ['Épargne réglementée', 'Assurance-vie', 'Bailleur', "Parts d'entreprise", 'Transmission ou héritage prévu'] }
  ];
  var PAGES = [['age', 'act'], ['foyer', 'enf', 'aid'], ['log', 'terr'], ['auto', 'chauf', 'med'], ['rev', 'pat']];
  function profileSet(ans) {
    var s = {};
    Object.keys(ans).forEach(function (k) { var v = ans[k]; (Array.isArray(v) ? v : [v]).forEach(function (x) { if (x) s[x] = true; }); });
    return s;
  }
  /* « A ET (B OU C) | D » : groupes séparés par |, termes par ET, alternatives par OU */
  function concerne(publics, prof) {
    if (!publics || /^(Tous|Aucun public direct)$/.test(publics.trim())) return false;
    return publics.split('|').some(function (g) {
      return g.split(/\s+ET\s+/).every(function (term) {
        return term.replace(/[()]/g, '').split(/\s+OU\s+/).some(function (cat) { return prof[cat.trim()]; });
      });
    });
  }
  function pageMapping(root) {
    var init = (q('w') || '').split('|').filter(function (w) { return THEMES.indexOf(w) >= 0; });
    var st = { step: init.length ? 2 : 0, perso: init, pays: [], ans: {}, blind: blind(), rev: {} };
    var LAST = 7;
    function chipList(key) {
      var sel = st[key];
      return THEMES.map(function (t) { var on = sel.indexOf(t) >= 0; return '<button type="button" class="wchip' + (on ? ' on' : (sel.length >= 3 ? ' off' : '')) + '" aria-pressed="' + on + '" data-k="' + key + '" data-w="' + esc(t) + '">' + (on ? '✓ ' : '') + esc(t) + '</button>'; }).join('');
    }
    function quiz() {
      var s = st.step, body = '';
      if (s === 0) body = '<h1 style="font-size:clamp(44px,6vw,80px);font-weight:600">' + collage('LE MAPPING', 4) + '</h1><p class="lead">Dites ce qui vous inquiète, décrivez votre situation : vous obtenez les propositions de tous les candidats qui touchent votre vie.</p>' + mission() + '<ul class="mono small" style="line-height:1.8"><li>Rien n\'est enregistré : tout se calcule dans votre navigateur.</li><li>Tous les candidats, affichés dans un ordre aléatoire. Pas de « match », pas de score.</li><li>Chaque proposition renvoie à sa source.</li></ul><button type="button" class="btn" data-a="next" style="align-self:flex-start">Commencer →</button>';
      else if (s === 1) body = '<p class="kicker">Question 1 sur 2</p><h1 style="font-size:clamp(28px,4vw,46px)">Qu\'est-ce qui vous inquiète ' + collage('PERSONNELLEMENT', 1) + ' ?</h1><p class="lead" style="margin:0">Pour vous et vos proches, dans votre vie de tous les jours.</p><p class="mono small">' + st.perso.length + ' / 3</p><div class="row">' + chipList('perso') + '</div>';
      else if (s === 2) body = '<p class="kicker">Question 2 sur 2</p><h1 style="font-size:clamp(28px,4vw,46px)">Qu\'est-ce qui vous inquiète ' + collage('POUR LE PAYS', 3) + ' ?</h1><p class="lead" style="margin:0">Une autre question : pas pour vous, pour la France dans son ensemble. Les sujets peuvent être les mêmes ou différents.</p>' + (st.perso.length ? '<p class="note" style="margin:0">Pour vous personnellement, vous avez choisi : <strong>' + st.perso.map(esc).join(', ') + '</strong>. <button type="button" class="linkbtn" data-a="back1">Modifier</button></p>' : '') + '<p class="mono small">Facultatif · ' + st.pays.length + ' / 3</p><div class="row">' + chipList('pays') + '</div>';
      else body = PAGES[s - 3].map(function (id) {
        var qq = QUESTIONS.filter(function (x) { return x.id === id; })[0], v = st.ans[id];
        return '<fieldset style="border:0;padding:0;margin:0 0 26px;display:flex;flex-direction:column;gap:10px"><legend style="font-size:22px;font-weight:600;margin-bottom:6px">' + esc(qq.label) + ' <span class="mono small muted" style="font-weight:400">' + (qq.multi ? '(plusieurs choix)' : '(un choix)') + '</span></legend><div class="optgrid">' +
          qq.opts.map(function (o) { var on = qq.multi ? (v || []).indexOf(o) >= 0 : v === o; return '<button type="button" class="opt' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-q="' + id + '" data-o="' + esc(o) + '">' + (on ? (qq.multi ? '☑ ' : '● ') : (qq.multi ? '☐ ' : '○ ')) + esc(o) + '</button>'; }).join('') + '</div></fieldset>';
      }).join('');
      var bar = s >= 1 ? '<div class="row" style="padding:12px 0;border-bottom:1.5px solid #161513"><span class="mono small">Étape ' + s + ' sur ' + LAST + '</span><div class="progress" aria-hidden="true">' + Array.from({ length: LAST }, function (_, i) { return '<span class="' + (i < s ? 'on' : '') + '"></span>'; }).join('') + '</div></div>' : '';
      var navb = s >= 1 ? '<div class="row" style="justify-content:space-between;border-top:1.5px solid #161513;padding-top:20px"><button type="button" class="btn ghost" data-a="prev">← Retour</button><div class="row">' + (s >= 2 ? '<button type="button" class="btn ghost" data-a="next">Passer</button>' : '') + '<button type="button" class="btn" data-a="next"' + (s === 1 && !st.perso.length ? ' disabled' : '') + '>' + (s === LAST ? 'Voir mes résultats →' : 'Continuer →') + '</button></div></div>' : '';
      return bar + '<div class="stack" style="padding:30px 0">' + body + '</div>' + navb;
    }
    function results() {
      var prof = profileSet(st.ans), themes = [];
      st.perso.concat(st.pays).forEach(function (t) { if (themes.indexOf(t) < 0) themes.push(t); });
      var others = {};
      MES.forEach(function (m) { if (concerne(m.publics_directs, prof) && themes.indexOf(m.theme_principal) < 0) others[m.theme_principal] = (others[m.theme_principal] || 0) + 1; });
      var order = st.order || (st.order = shuffle(CANDS));
      return '<div class="stack mapres" style="padding:30px 0"><h1 style="font-size:clamp(44px,6vw,80px);font-weight:600">' + collage('VOTRE CARTE', 2) + '</h1>' +
        '<div class="row"><button type="button" class="srcbtn" data-a="edit">Modifier mes réponses</button><button type="button" class="srcbtn' + (st.blind ? ' on' : '') + '" data-a="blind">' + (st.blind ? 'Afficher les noms' : 'Lire à l\'aveugle') + '</button></div>' +
        '<div class="note"><strong>Comment lire votre carte.</strong> Pour chaque sujet que vous avez choisi, vous trouvez les propositions de <em>tous</em> les candidats, telles qu\'ils les ont publiées, avec leur source. L\'étiquette « Vous concerne » signale les mesures qui visent directement une situation que vous avez décrite. Il n\'y a ni note, ni score, ni candidat recommandé : c\'est à vous de comparer et de juger.</div>' +
        '<p class="mono small" style="background:#F1D54B;padding:8px 10px;align-self:flex-start;margin:0">Ordre des candidats aléatoire, pour qu\'aucun ne soit avantagé par sa place. Vos réponses n\'ont pas quitté votre appareil.</p>' +
        themes.map(function (t) {
          return '<section class="stack mapsec"><h2 class="mapth">' + esc(t) + '</h2><div class="mapgrid">' + order.map(function (c, k) {
            var ms = mesuresTheme(t).filter(function (m) { return m.candidat === c.id; });
            return '<article class="mapcard p' + (k % 3 + 1) + '"><span class="tape" aria-hidden="true"></span>' + (st.blind && !st.rev[t + '|' + c.id] ? '<div class="row" style="justify-content:space-between"><p class="mono small" style="margin:0;text-transform:uppercase;letter-spacing:.08em">Proposition ' + (k + 1) + ' — candidat masqué</p><button type="button" class="srcbtn" data-a="rev" data-r="' + esc(t + '|' + c.id) + '">Révéler le candidat</button></div>' : '<p class="mono small" style="margin:0;text-transform:uppercase;letter-spacing:.08em">' + (st.blind ? '<span style="background:#F1D54B;padding:2px 6px">Révélé</span> ' : '') + esc(c.nom + ' · ' + c.parti) + '</p>') +
              (ms.length ? ms.map(function (m) { var me = concerne(m.publics_directs, prof); return '<div class="slip ' + (k % 2 ? 'tr' : 'tl') + '"><div class="row" style="justify-content:space-between"><h3 style="font-size:19px">' + esc(m.intitule) + '</h3>' + (me ? '<span class="badge me">Vous concerne</span>' : '') + '</div><p style="margin:0;color:#3A3833">' + esc(m.resume) + '</p>' + (st.blind && !st.rev[t + '|' + c.id] ? '' : mention(m)) + sourceCard(m.source_id, m.page_section, m.citation, st.blind && !st.rev[t + '|' + c.id]) + '</div>'; }).join('') : '<p class="empty">Pas de proposition relevée sur ce thème dans les documents publiés par le candidat à ce jour.</p>') + '</article>';
          }).join('') + '</div></section>';
        }).join('') +
        (Object.keys(others).length ? '<section class="card" style="background:#E9E2D0"><h2 style="font-size:26px">Ce qui vous concerne aussi, hors de vos choix</h2><ul style="margin:0;padding-left:18px">' + Object.keys(others).map(function (t) { return '<li><a href="theme.html?t=' + slug(t) + '">' + esc(t) + '</a> — ' + others[t] + ' mesure(s)</li>'; }).join('') + '</ul></section>' : '') +
        '<button type="button" class="btn ghost" data-a="restart" style="align-self:flex-start">Recommencer</button></div>';
    }
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var c = root.querySelector('[data-a=closemodal]'); if (c) c.click(); } });
    function modal() {
      return '<div class="modal-bg" id="mission-modal"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="mm-t"><span class="tape" aria-hidden="true"></span>' +
        '<h2 id="mm-t" style="font-size:34px;margin:0">' + collage('AVANT DE LIRE', 2) + '</h2>' +
        '<p style="margin:0;font-size:19px;line-height:1.5">Cette carte ne vous dit <strong>pas</strong> quel candidat vous correspond. Elle rassemble, pour les sujets que vous avez choisis, ce que propose <strong>chacun</strong> d\'eux, dans un ordre aléatoire et sans classement.</p>' +
        '<p style="margin:0;font-size:17px">' + MISSION + '</p>' +
        '<button type="button" class="btn" data-a="closemodal" style="align-self:flex-start">J\'ai compris, voir les propositions →</button></div></div>';
    }
    function render() {
      var res = st.step > LAST;
      if (res && !st.seenModal) st.showModal = true;
      root.innerHTML = banner() + nav('mapping') + '<main class="narrow' + (res ? ' wide' : '') + '">' + (res ? results() : quiz()) + '</main>' + foot() + (res && st.showModal ? modal() : '');
      window.scrollTo(0, 0);
      var b = root.querySelector('[data-a=closemodal]'); if (b) b.focus();
    }
    root.addEventListener('click', function (e) {
      var el = e.target.closest('button'); if (!el) return;
      var a = el.getAttribute('data-a');
      if (a === 'closemodal') { st.showModal = false; st.seenModal = true; var mm = root.querySelector('#mission-modal'); if (mm) mm.remove(); return; }
      if (a === 'rev') { var y = window.scrollY; st.rev[el.getAttribute('data-r')] = true; root.innerHTML = banner() + nav('mapping') + '<main class="narrow wide">' + results() + '</main>' + foot(); window.scrollTo(0, y); return; }
      if (a === 'next') st.step++; else if (a === 'back1') st.step = 1; else if (a === 'prev') st.step = Math.max(0, st.step - 1);
      else if (a === 'edit') { st.step = 3; st.order = null; st.seenModal = false; } else if (a === 'restart') st = { step: 0, perso: [], pays: [], ans: {}, blind: blind(), rev: {} };
      else if (a === 'blind') { st.blind = !st.blind; st.rev = {}; }
      else if (el.hasAttribute('data-k')) { var k = el.getAttribute('data-k'), w = el.getAttribute('data-w'), i = st[k].indexOf(w); if (i >= 0) st[k].splice(i, 1); else if (st[k].length < 3) st[k].push(w); }
      else if (el.hasAttribute('data-q')) {
        var id = el.getAttribute('data-q'), o = el.getAttribute('data-o'), qq = QUESTIONS.filter(function (x) { return x.id === id; })[0];
        if (qq.multi) { var cur = (st.ans[id] || []).slice(), j = cur.indexOf(o); if (j >= 0) cur.splice(j, 1); else cur.push(o); st.ans[id] = cur; } else st.ans[id] = st.ans[id] === o ? undefined : o;
      } else return;
      render();
    });
    render();
  }

  /* ---------- jeu ---------- */
  /* tirage reproductible (défi du jour) */
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function jour() { try { return new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function retourJeux() { return '<p class="mono small" style="margin:0"><a href="jeux.html">← Tous les jeux</a></p>'; }
  function pageQui(root, defi) {
    var st = { phase: 'intro', deck: [], i: 0, ans: [] }, JOUR = jour(), SEED = hash('coupures-' + JOUR);
    /* texte joué : extrait long relevé pour le jeu (citation_jeu, ~250 signes) sinon la citation exacte */
    function nu(t) { return (t || '').trim().replace(/^[«"“]\s*/, '').replace(/\s*[»"”]$/, ''); }
    /* limite dure : 250 signes, extrait long relevé pour le jeu sinon citation d'origine si elle tient dans la limite */
    function texte(m) { var j = nu(m.citation_jeu), c = nu(m.citation); return j && j.length <= 250 ? j : c && c.length <= 250 ? c : ''; }
    function rang(m) { var n = texte(m).length; return nu(m.citation_jeu) && n === nu(m.citation_jeu).length ? 0 : n >= 180 ? 1 : n >= 110 ? 2 : 3; }
    function deal() {
      var by = {}; MES.forEach(function (m) { if (CBYID[m.candidat] && texte(m)) (by[m.candidat] = by[m.candidat] || []).push(m); });
      var ids = Object.keys(by).filter(function (i) { return by[i].length >= 2; }); if (ids.length < 2) return [];
      var r = defi ? rng(SEED) : Math.random;
      var deck = []; ids.sort().forEach(function (i) {
        var pool = shuffle(by[i], r).sort(function (a, b) { return rang(a) - rang(b); });
        deck = deck.concat(pool.slice(0, 2));
      });
      deck = shuffle(deck, r);
      return defi ? deck.slice(0, 5) : deck;
    }
    function render() {
      var h = '';
      if (st.phase === 'intro') {
        var ok = deal().length >= 4;
        var deja = defi ? lire('coupures_defi_' + JOUR) : null;
        h = retourJeux() + (defi ? '<h1 style="font-size:clamp(44px,7vw,96px);font-weight:600">' + collage('LE DÉFI DU JOUR', 2) + '</h1><p class="lead">Cinq extraits, les mêmes pour tout le monde aujourd\'hui (' + JOUR.split('-').reverse().join('/') + '). Trouvez qui les a écrits, puis partagez votre grille. Nouveau défi chaque jour à minuit.</p>' + (deja ? '<p class="note" style="margin:0">Vous avez déjà joué aujourd\'hui : ' + esc(deja) + '. Vous pouvez rejouer, mais seule votre première grille est conservée sur cet appareil.</p>' : '')
          : '<h1 style="font-size:clamp(44px,7vw,96px);font-weight:600">' + collage('QUI A DIT ÇA ?', 1) + '</h1><p class="lead">Un extrait d\'un document publié par un candidat, sans son nom : à vous de trouver qui l\'a écrit. Deux extraits par candidat. Score ni enregistré ni interprété.</p>') +
          (ok ? '<button type="button" class="btn" data-a="start" style="align-self:flex-start">Commencer →</button>' : '<p class="empty">Le jeu ouvrira quand assez de propositions auront été vérifiées.</p>');
      } else if (st.phase === 'play') {
        var m = st.deck[st.i], a = st.ans[st.i], good = st.ans.filter(function (x, j) { return x === st.deck[j].candidat; }).length, c = CBYID[m.candidat];
        h = '<div class="row" style="justify-content:space-between"><span class="mono small">Extrait ' + (st.i + 1) + ' sur ' + st.deck.length + '</span><span class="mono small" style="background:#F1D54B;padding:6px 10px">' + good + ' bonne(s) réponse(s)</span></div>' +
          '<article class="card quote" style="transform:rotate(-.4deg);box-shadow:4px 5px 0 rgba(22,21,19,.2)"><p class="kicker">' + esc(m.theme_principal) + '</p><p class="qtext">« ' + esc(texte(m)) + ' »</p></article>' +
          (a ? '<div class="reveal"><div class="popin">' + portrait(c, 'sm') + '</div><div class="stack" style="gap:4px"><p style="margin:0;font-size:22px;font-weight:600">' + (a === m.candidat ? 'Bien vu : ' : 'Non : ') + esc(c.nom) + '.</p><p class="mono small muted" style="margin:0">' + esc(c.parti) + '</p><p style="margin:0">La proposition : <strong>' + esc(m.intitule) + '</strong></p></div></div>' : '') +
          '<div class="optgrid">' + shuffle(CANDS).map(function (o) { var cls = 'opt'; if (a) { if (o.id === m.candidat) cls += ' on'; else if (o.id === a) cls += ' bad'; } return '<button type="button" class="' + cls + '" data-c="' + o.id + '"' + (a ? ' disabled' : '') + '>' + esc(o.nom) + (a && o.id === a && a !== m.candidat ? ' — votre réponse' : '') + '</button>'; }).join('') + '</div>' +
          (a ? sourceCard(m.source_id, m.page_section, texte(m)) + '<button type="button" class="btn" data-a="next" style="align-self:flex-start">' + (st.i + 1 >= st.deck.length ? 'Récapitulatif →' : 'Suivante →') + '</button>' : '');
      } else {
        var g2 = st.ans.filter(function (x, j) { return x === st.deck[j].candidat; }).length;
        var grille = st.deck.map(function (m, j) { return st.ans[j] === m.candidat ? '🟩' : '🟥'; }).join('');
        h = retourJeux() + '<h1 style="font-size:clamp(34px,5vw,56px)">' + g2 + ' bonne(s) réponse(s) sur ' + st.deck.length + '</h1>' + (defi ? '<p style="font-size:34px;margin:0;letter-spacing:4px">' + grille + '</p><div class="row"><button type="button" class="btn" data-a="share">Partager ma grille</button><span id="shared" class="mono small" aria-live="polite"></span></div>' : '') + '<details class="recap"><summary>Revoir les ' + st.deck.length + ' extraits ▸</summary><table class="t"><tbody>' + st.deck.map(function (m, j) { return '<tr><td>' + (st.ans[j] === m.candidat ? '<span class="badge ok">Trouvé</span>' : '<span class="badge no">Manqué</span>') + '</td><td>' + esc(m.intitule) + '</td><td><strong>' + esc(CBYID[m.candidat].nom) + '</strong></td></tr>'; }).join('') + '</tbody></table></details><div class="row"><button type="button" class="btn" data-a="again">Rejouer</button><a class="btn ghost" href="index.html#themes">Parcourir par thème</a></div>';
      }
      root.innerHTML = banner() + nav('jeux') + '<main class="narrow stack" style="padding:40px 32px 72px">' + h + '</main>' + foot();
    }
    root.addEventListener('click', function (e) {
      var el = e.target.closest('button'); if (!el) return;
      var a = el.getAttribute('data-a');
      if (a === 'share') {
        var g = st.ans.filter(function (x, j) { return x === st.deck[j].candidat; }).length;
        var txt = 'COUPURES — Défi du ' + JOUR.split('-').reverse().join('/') + ' : ' + g + '/' + st.deck.length + '\n' + st.deck.map(function (m, j) { return st.ans[j] === m.candidat ? '🟩' : '🟥'; }).join('') + '\n' + location.href.split('?')[0] + '?g=defi';
        var ok = function () { var x = root.querySelector('#shared'); if (x) x.textContent = 'Copié dans le presse-papiers.'; };
        if (navigator.share) navigator.share({ text: txt }).catch(function () {});
        else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(ok, function () {});
        return;
      }
      if (a === 'start') st = { phase: 'play', deck: deal(), i: 0, ans: [] };
      else if (a === 'next') { if (st.i + 1 >= st.deck.length) st.phase = 'end'; else st.i++; scrollTo(0, 0); }
      else if (a === 'again') st = { phase: 'intro', deck: [], i: 0, ans: [] };
      else if (el.hasAttribute('data-c')) st.ans[st.i] = el.getAttribute('data-c');
      else return;
      render();
      if (st.phase === 'end' && a === 'next' && defi && !lire('coupures_defi_' + JOUR)) { var gg = st.ans.filter(function (x, j) { return x === st.deck[j].candidat; }).length; store('coupures_defi_' + JOUR, gg + '/' + st.deck.length + ' ' + st.deck.map(function (m, j) { return st.ans[j] === m.candidat ? '🟩' : '🟥'; }).join('')); }
      if (st.phase === 'end' && a === 'next') { var g = st.ans.filter(function (x, j) { return x === st.deck[j].candidat; }).length; if (g / st.deck.length >= .6) confettis(); }
    });
    render();
  }

  /* ---------- comparateur ---------- */
  function pageComparer(root) {
    var st = { t: themeBySlug(q('t') || '') || THEMES[0], sel: shuffle(CANDS).slice(0, 2).map(function (c) { return c.id; }) };
    function render() {
      root.innerHTML = banner() + nav('comparer') + '<header class="wrap stack" style="padding:44px 32px 24px"><h1 style="font-size:clamp(44px,7vw,96px);font-weight:600">' + collage('COMPARER', 5) + '</h1><p class="lead">Un thème, deux ou trois candidats, leurs propositions côte à côte.</p></header>' +
        '<section style="background:#E9E2D0;border-top:1.5px solid #161513;border-bottom:1.5px solid #161513"><div class="wrap stack" style="padding:18px 32px;gap:12px"><div class="row"><label class="mono small" for="th">Thème</label><div class="field"><select id="th">' + THEMES.map(function (t) { return '<option' + (t === st.t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></div></div>' +
        '<div class="row"><span class="mono small">Candidats (2 à 3) :</span>' + CANDS.map(function (c) { var on = st.sel.indexOf(c.id) >= 0; return '<button type="button" class="chip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-c="' + c.id + '">' + (on ? '✓ ' : '') + esc(c.nom) + '</button>'; }).join('') + '</div></div></section>' +
        '<section class="wrap" style="padding:36px 32px 64px"><div class="cmpgrid c' + st.sel.length + '">' + st.sel.map(function (id, k) {
          var c = CBYID[id], ms = mesuresTheme(st.t).filter(function (m) { return m.candidat === id; });
          return '<article class="cmpcol p' + (k + 1) + '"><span class="tape" aria-hidden="true"></span><header class="cmphead">' + portrait(c, 'sm') + '<div class="stack" style="gap:4px"><h2 style="font-size:26px"><a href="candidat.html?c=' + esc(c.id) + '">' + esc(c.nom) + '</a></h2><p class="mono small" style="margin:0">' + esc(c.parti) + '</p>' + blocTag(c, true) + '<span class="count">' + ms.length + ' proposition' + (ms.length > 1 ? 's' : '') + '</span></div></header>' +
            (ms.length ? ms.map(function (m, n) { return '<div class="slip ' + (n % 2 ? 'tr' : 'tl') + '"><h3 style="font-size:19px;line-height:1.25">' + esc(m.intitule) + '</h3><p style="margin:0;color:#3A3833">' + esc(m.resume) + '</p>' + mention(m) +
              '<div class="row" style="gap:6px"><span class="badge pr-' + slug(m.precision || '') + '">Précision ' + esc(m.precision) + '</span><span class="badge ' + (m.chiffrage_candidat && m.chiffrage_candidat !== 'non chiffrée' ? 'num' : 'no') + '">' + esc(m.chiffrage_candidat || 'non chiffrée') + '</span>' + secTag(m, st.t) + '</div>' +
              sourceCard(m.source_id, m.page_section, m.citation) + '</div>'; }).join('') : '<p class="empty">Pas de proposition relevée sur ce thème dans les documents publiés par le candidat à ce jour.</p>') + '</article>';
        }).join('') + '</div><p class="mono small muted">Les colonnes suivent l\'ordre de votre sélection.</p></section>' + foot();
    }
    root.addEventListener('click', function (e) { var el = e.target.closest('[data-c]'); if (!el) return; var id = el.getAttribute('data-c'), i = st.sel.indexOf(id); if (i >= 0) { if (st.sel.length > 2) st.sel.splice(i, 1); } else if (st.sel.length < 3) st.sel.push(id); render(); });
    root.addEventListener('change', function (e) { if (e.target.id === 'th') { st.t = e.target.value; render(); } });
    render();
  }

  /* ---------- suivi ---------- */
  function pageSuivi(root) {
    function tbl(rows, cols) { return rows.length ? '<div class="tablebox"><table class="t"><thead><tr>' + cols.map(function (c) { return '<th>' + c[1] + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + cols.map(function (c) { return '<td>' + esc(c[0] === 'candidat' ? (CBYID[r.candidat] || {}).nom || r.candidat : r[c[0]]) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' : '<p class="empty">Rien à signaler pour l\'instant.</p>'; }
    var mods = D.modifications.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var cors = D.corrections.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    root.innerHTML = banner() + nav('suivi') + '<main class="wrap stack" style="padding:44px 32px 72px"><h1 style="font-size:clamp(44px,7vw,96px);font-weight:600">' + collage('LE SUIVI', 6) + '</h1>' +
      '<h2 class="big" style="font-size:32px">Historique des programmes</h2>' + tbl(mods, [['date', 'Date'], ['candidat', 'Candidat'], ['type', 'Type'], ['avant', 'Avant'], ['apres', 'Après']]) +
      '<h2 id="corrections" class="big" style="font-size:32px;margin-top:26px">Journal des corrections</h2>' + tbl(cors, [['date', 'Date'], ['page', 'Page'], ['nature', 'Nature'], ['etait_ecrit', 'Était écrit'], ['est_ecrit', 'Est écrit'], ['signale_par', 'Signalé par']]) +
      '</main>' + foot();
  }

  /* ---------- candidats (niveau 1 : couverture complète ; niveau 2 : autres candidats déclarés) ---------- */
  /* ---------- repères politiques : blocs de clivage du ministère de l'Intérieur ---------- */
  var BLOCS = ['extrême gauche', 'gauche', 'divers', 'centre', 'droite', 'extrême droite'];
  var SRC_BLOCS = 'https://www.legifrance.gouv.fr/circulaire/id/45645';
  function blocTag(c, court) {
    if (!c.bloc_officiel) return court ? '' : '<span class="bloc none" title="Le mouvement du candidat n\'a pas de nuance propre dans la grille officielle">Pas de classement officiel</span>';
    var tg = court ? 'span' : 'a';
    return '<' + tg + ' class="bloc b' + BLOCS.indexOf(c.bloc_officiel) + '"' + (court ? '' : ' href="methode.html#reperes"') + ' title="Bloc « ' + esc(c.bloc_officiel) + ' » attribué à la nuance ' + esc(c.nuance_officielle) + ' par le ministère de l\'Intérieur (circulaire du 2 février 2026)' + (c.bloc_conteste ? ' — classement contesté par la formation' : '') + '">' + (court ? '' : 'Repère officiel : ') + esc(c.bloc_officiel) + (c.bloc_conteste ? ' *' : '') + '</' + tg + '>';
  }
  function reperes() {
    var cle = function (n) { return n.split(' ').slice(1).join(' ').replace(/^(de|d’|d') ?/i, ''); };
    var groupes = BLOCS.filter(function (b) { return CANDS.some(function (c) { return c.bloc_officiel === b; }); }).map(function (b) { return [b, CANDS.filter(function (c) { return c.bloc_officiel === b; })]; });
    var sans = CANDS.filter(function (c) { return !c.bloc_officiel; });
    function nom(c) { return '<a href="candidat.html?c=' + esc(c.id) + '">' + esc(c.nom) + '</a> <span class="mono small muted">' + esc(c.parti) + (c.bloc_conteste ? ' *' : '') + '</span>'; }
    function tri(a, b) { return cle(a.nom).localeCompare(cle(b.nom), 'fr'); }
    return '<section id="reperes-candidats" class="reperes stack"><h2 class="big" style="font-size:32px">Repères : qui se situe où ?</h2>' +
      '<p style="margin:0;max-width:820px;line-height:1.6">Pour situer les candidats, nous reprenons le seul classement officiel : les « blocs de clivage » du ministère de l\'Intérieur, qui regroupent les partis de l\'extrême gauche à l\'extrême droite pour présenter les résultats des élections. Nous n\'attribuons nous-mêmes aucune position. <a href="methode.html#reperes">Méthode et sources →</a></p>' +
      '<div class="blocrow">' + groupes.map(function (g) { return '<div class="blocbox b' + BLOCS.indexOf(g[0]) + '"><p class="mono small" style="margin:0;text-transform:uppercase;letter-spacing:.08em">' + esc(g[0]) + '</p><ul>' + g[1].sort(tri).map(function (c) { return '<li>' + nom(c) + '</li>'; }).join('') + '</ul></div>'; }).join('') + '</div>' +
      (sans.length ? '<div class="blocbox none"><p class="mono small" style="margin:0;text-transform:uppercase;letter-spacing:.08em">Pas de classement officiel</p><p class="small" style="margin:4px 0 0">Leur mouvement n\'a pas de nuance propre dans la grille du ministère.</p><ul>' + sans.sort(tri).map(function (c) { return '<li>' + nom(c) + '</li>'; }).join('') + '</ul></div>' : '') +
      '<p class="mono small muted" style="margin:0">* Classement contesté par la formation concernée. Les blocs sont présentés dans l\'ordre retenu par le ministère.</p></section>';
  }
  function pageCandidats(root) {
    function cle(n) { return (n || '').split(' ').slice(1).join(' ').replace(/^(de|d’|d') ?/i, ''); }
    function tri(a, b) { return cle(a.nom).localeCompare(cle(b.nom), 'fr'); }
    function dfr(d) { var p = (d || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : esc(d || ''); }
    function lien(u, t) { return /^https?:/.test(u || '') ? '<a href="' + esc(u) + '" target="_blank" rel="noopener" style="white-space:nowrap">' + t + ' ↗</a>' : esc(u || ''); }
    var n1 = CANDS.slice().sort(tri);
    var n2 = D.archives.filter(function (a) { return a.date_declaration && !/non d[ée]clar/i.test(a.raison_non_retenu || ''); }).sort(tri);
    var verif = D.archives.concat(D.candidats).map(function (r) { return r.date_verification || ''; }).sort().pop();
    root.innerHTML = banner() + nav('candidats') + '<main class="wrap stack" style="padding:44px 32px 72px"><h1 style="font-size:clamp(44px,7vw,96px);font-weight:600">' + collage('LES CANDIDATS', 5) + '</h1>' +
      '<p class="lead">Tous les candidats déclarés figurent sur cette page. Pendant la version d\'essai, seuls ceux qui remplissent la règle ci-dessous sont couverts en détail. Cette liste est provisoire : la liste officielle du Conseil constitutionnel s\'appliquera à tous.</p>' +
      '<h2 class="big" style="font-size:32px">Couverts en détail <span class="mono small muted">(' + n1.length + ')</span></h2>' +
      '<p class="mono small muted" style="margin:0">Par ordre alphabétique du nom.</p>' +
      '<div class="candgrid">' + n1.map(function (c) { return '<a class="candcard" href="candidat.html?c=' + esc(c.id) + '">' + portrait(c) + '<span class="nm">' + esc(c.nom) + '</span><span class="mono small muted">' + esc(c.parti) + '</span>' + blocTag(c, true) + '</a>'; }).join('') + '</div>' + reperes() +
      '<p style="margin:0;max-width:820px;line-height:1.6">' + esc(D.meta.regle) + '</p>' +
      '<details class="fold"><summary>Voir pourquoi chacun figure (critère et source) ▸</summary><div class="tablebox"><table class="t"><thead><tr><th>Candidat</th><th>Parti</th><th>Pourquoi il ou elle figure</th><th>Source</th></tr></thead><tbody>' +
      n1.map(function (c) { return '<tr><td><a class="candlink" href="candidat.html?c=' + esc(c.id) + '">' + portrait(c, 'xs') + '<strong>' + esc(c.nom) + '</strong></a></td><td>' + esc(c.parti) + '</td><td>' + esc(c.justification) + '</td><td>' + lien(c.source_critere, 'source') + '</td></tr>'; }).join('') + '</tbody></table></div></details>' +
      '<h2 id="autres" class="big" style="font-size:32px;margin-top:26px">Autres candidats déclarés <span class="mono small muted">(' + n2.length + ')</span></h2>' +
      '<p style="margin:0;max-width:820px;line-height:1.6">Ils ne remplissent pas la règle à ce jour : leurs propositions ne sont pas encore analysées sur le site. Leur situation est réexaminée à chaque mise à jour, selon la même règle.</p>' +
      (n2.length ? '<details class="fold"><summary>Voir les ' + n2.length + ' autres candidats déclarés ▸</summary><div class="tablebox"><table class="t"><thead><tr><th>Candidat</th><th>Parti</th><th>Déclaré le</th><th>Pourquoi pas en détail</th><th>Source</th></tr></thead><tbody>' +
      n2.map(function (a) { return '<tr><td><strong>' + esc(a.nom) + '</strong></td><td>' + esc(a.parti) + '</td><td class="mono small">' + dfr(a.date_declaration) + '</td><td>' + esc(a.raison_non_retenu) + '</td><td>' + lien(a.source, 'déclaration') + '</td></tr>'; }).join('') + '</tbody></table></div></details>' : '<p class="empty">Aucun pour l\'instant.</p>') +
      (verif ? '<p class="mono small muted" style="margin:0">Situation vérifiée le ' + dfr(verif) + '. Un oubli ou une erreur ? <a href="methode.html#signaler">Signalez-le</a>.</p>' : '') +
      '</main>' + foot();
  }

  /* ---------- fiche d'un candidat ---------- */
  function pageCandidat(root) {
    var c = CBYID[q('c') || ''];
    if (!c) { root.innerHTML = banner() + nav('candidats') + '<main class="wrap stack" style="padding:44px 32px 72px"><p class="empty">Candidat introuvable. <a href="candidats.html">Voir la liste des candidats →</a></p></main>' + foot(); return; }
    function dfr(d) { var p = (d || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : esc(d || ''); }
    var CRIT = { parlementaire: 'Parlementaire en exercice', parti: 'Soutenu par un parti comptant un parlementaire', sondages: 'Testé par au moins trois instituts de sondage' };
    var mes = MES.filter(function (m) { return m.candidat === c.id; });
    var parTheme = THEMES.map(function (t) { return [t, mes.filter(function (m) { return m.theme_principal === t; })]; });
    root.innerHTML = banner() + nav('candidats') + '<main class="wrap stack" style="padding:44px 32px 72px">' +
      '<p class="mono small muted" style="margin:0"><a href="candidats.html">Les candidats</a> / ' + esc(c.nom) + '</p>' +
      '<header class="candhead">' + portrait(c, 'lg') + '<div class="stack" style="gap:12px">' +
      '<h1 style="font-size:clamp(36px,5vw,64px);font-weight:600">' + esc(c.nom) + '</h1>' +
      '<p style="margin:0;font-size:20px">' + esc(c.parti) + '</p>' + '<p style="margin:0">' + blocTag(c) + '</p>' +
      '<dl class="facts"><dt>Candidature déclarée</dt><dd>' + dfr(c.date_declaration) + (/^https?:/.test(c.source_declaration || '') ? ' · <a href="' + esc(c.source_declaration) + '" target="_blank" rel="noopener">source ↗</a>' : '') + '</dd>' +
      '<dt>Pourquoi il ou elle figure</dt><dd>' + esc(CRIT[c.critere] || c.critere) + ' : ' + esc(c.justification) + (/^https?:/.test(c.source_critere || '') ? ' · <a href="' + esc(c.source_critere) + '" target="_blank" rel="noopener">source ↗</a>' : '') + '</dd>' +
      (c.date_verification ? '<dt>Vérifié le</dt><dd class="mono small">' + dfr(c.date_verification) + '</dd>' : '') + '</dl>' +
      credit(c) + '</div></header>' +
      '<h2 class="big" style="font-size:32px;margin-top:18px">Propositions par thème</h2>' +
      '<p style="margin:0;max-width:820px;line-height:1.6">Mêmes règles pour tous : deux mesures par thème au plus, d\'abord celles que le candidat met lui-même en avant. Une mesure qui concerne plusieurs thèmes est rangée ici sous son thème principal, et apparaît aussi, signalée comme telle, sur les pages des autres thèmes qu\'elle touche. <a href="methode.html#selection">Comment nous choisissons</a>.</p>' +
      '<p class="mono small muted onlymob" style="margin:0">Touchez un thème pour afficher les propositions.</p>' +
      parTheme.map(function (x) {
        var t = x[0], ms = x[1];
        var mob = window.matchMedia && matchMedia('(max-width:760px)').matches;
        return '<details class="card thsec"' + (mob ? '' : ' open') + '><summary><h3 style="font-size:24px;margin:0">' + esc(t) + '</h3><span class="mono small muted">' + (enCollecte(t) ? 'collecte en cours' : ms.length ? ms.length + ' proposition' + (ms.length > 1 ? 's' : '') : 'aucune proposition relevée') + '</span></summary><a class="mono small" href="theme.html?t=' + slug(t) + '">Tous les candidats sur ce thème →</a>' +
          (enCollecte(t) ? '<p class="mono small muted" style="margin:0">Collecte en cours.</p>' :
          ms.length ? totalLigne(c.id, t, ms.length) + ms.map(function (m) { return '<div class="mesure"><h4 style="margin:0;font-size:19px">' + esc(m.intitule) + '</h4><p style="margin:0;color:#3A3833">' + esc(m.resume) + '</p>' + mention(m) + '<div class="row"><span class="badge pr-' + slug(m.precision || '') + '">Précision ' + esc(m.precision) + '</span><span class="badge ' + (m.chiffrage_candidat && m.chiffrage_candidat !== 'non chiffrée' ? 'num' : '') + '">' + esc(m.chiffrage_candidat || 'non chiffrée') + '</span></div>' + sourceCard(m.source_id, m.page_section, m.citation) + '</div>'; }).join('')
          : '<p class="empty">Pas de proposition relevée sur ce thème dans les documents publiés par le candidat à ce jour.</p>') + '</details>';
      }).join('') +
      '</main>' + foot();
  }

  /* ---------- méthode ---------- */
  function pageMethode(root) {
    root.innerHTML = banner() + nav('methode') + '<main class="narrow stack" style="padding:44px 32px 72px"><h1 style="font-size:clamp(40px,6vw,80px);font-weight:600">' + collage('MÉTHODE', 3) + '</h1>' +
      '<h2 style="font-size:28px">Qui figure sur le site</h2><p style="margin:0;font-size:18px;line-height:1.6">' + esc(D.meta.regle) + '</p>' +
      '<div class="tablebox"><table class="t"><thead><tr><th>Candidat</th><th>Parti</th><th>Critère</th><th>Source</th></tr></thead><tbody>' + CANDS.map(function (c) { return '<tr><td>' + esc(c.nom) + '</td><td>' + esc(c.parti) + '</td><td>' + esc(c.justification) + '</td><td>' + (/^https?:/.test(c.source_critere) ? '<a href="' + esc(c.source_critere) + '" target="_blank" rel="noopener">source ↗</a>' : esc(c.source_critere)) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<p style="margin:0;font-size:17px">La liste complète, avec les autres candidats déclarés et la raison pour laquelle ils ne sont pas couverts en détail : <a href="candidats.html">Les candidats →</a></p>' +
      '<h2 id="reperes" style="font-size:28px">Repères politiques</h2><p style="margin:0;font-size:17px;line-height:1.6">Pour aider à situer les candidats, nous indiquons le « bloc de clivage » dans lequel le ministère de l\'Intérieur range leur parti : extrême gauche, gauche, divers, centre, droite ou extrême droite. Ce classement sert à l\'administration pour présenter les résultats des élections ; nous reprenons les blocs de la circulaire du 2 février 2026 (élections municipales), dont le découpage a été jugé sans erreur manifeste par le Conseil d\'État le 27 février 2026 : c\'est la dernière grille de blocs dont le contenu a été vérifié par le juge. Nous n\'attribuons nous-mêmes aucune position : un candidat dont le mouvement n\'a pas de nuance propre dans la grille est indiqué « Pas de classement officiel ». Quand une formation conteste son classement, nous le signalons (*). Ce repère ne dit rien du contenu des propositions, à lire sur chaque fiche.</p>' +
      '<p style="margin:0;font-size:17px">Sources : <a href="' + SRC_BLOCS + '" target="_blank" rel="noopener">circulaire du ministère de l\'Intérieur du 2 février 2026 ↗</a> · <a href="https://www.conseil-etat.fr/fr/arianeweb/CE/decision/2026-02-27/512694" target="_blank" rel="noopener">décision du Conseil d\'État n° 512694 du 27 février 2026 ↗</a></p>' +
      '<h2 style="font-size:28px">Comment nous travaillons</h2><ul style="margin:0;padding-left:20px;line-height:1.7;font-size:17px"><li>Chaque proposition renvoie à son document d\'origine, à la page près quand le document est paginé. Des copies archivées seront ajoutées pour parer à la disparition des pages.</li><li>Version d\'essai : l\'étiquetage de chaque mesure (thème, publics concernés, précision) est proposé par une intelligence artificielle, puis vérifié et corrigé mesure par mesure par un journaliste, sur la source d\'origine. Une seconde relecture par un autre journaliste suivra. Seules les mesures vérifiées sont publiées.</li><li id="selection"><strong>Quelles mesures nous affichons.</strong> Pendant la version d\'essai, deux par candidat et par thème, choisies selon la même règle pour tous : d\'abord celles que le candidat met lui-même en avant (dossier de presse, synthèse, « mesures phares », discours de présentation) ; à défaut, les premières du chapitre consacré au thème, dans l\'ordre du document. Quand le programme en contient davantage, nous l\'indiquons. Une mesure qui concerne plusieurs thèmes figure aussi sur la page de chacun d\'eux, avec la mention « Thème principal : … ».</li>' + (VOTES ? '<li>Les scrutins retenus sont choisis avant d\'examiner les votes, et sont les mêmes pour tous.</li>' : '<li>Version d\'essai : deux mesures par candidat et par thème, sur les 17 thèmes. Les votes des candidats parlementaires seront ajoutés ensuite, avec une mention explicite pour les candidats sans mandat.</li>') + '<li>Presse : Le Monde, Libération, Le Figaro, Les Échos, et les cellules de fact-checking. Liens et synthèses, jamais de reproduction.</li></ul>' +
      '<h2 id="confidentialite" style="font-size:28px">Confidentialité</h2><p style="margin:0;font-size:17px;line-height:1.6">Le mapping, le calculateur et les jeux fonctionnent entièrement dans votre navigateur : aucune réponse n\'est envoyée. Seuls le réglage « lecture à l\'aveugle » et votre grille du défi du jour sont mémorisés, sur votre appareil uniquement.</p>' +
      '<h2 id="signaler" style="font-size:28px">Signaler une erreur</h2><p style="margin:0;font-size:17px">' + (D.meta.contact ? 'Écrivez à <a href="mailto:' + esc(D.meta.contact) + '">' + esc(D.meta.contact) + '</a>' : 'Utilisez <a href="' + esc(D.meta.feedback_url) + '" target="_blank" rel="noopener">le formulaire de retour</a>') + ' en indiquant la page et le passage concernés.</p></main>' + foot();
  }


  /* ---------- calculateur ---------- */
  function pageCalcul(root) {
    var K = window.CoupuresCalcul;
    var p = { statut: 'prive', net: 0, smic: false, enseignant: false, an: 0, seul: false, enfants: 0, elec: 0, gaz: 0, km: 0, conso: 0, prix: 0, patrimoine: 0, heritiers: 0 };
    var SIM = MES.filter(function (m) { return m.simulable === 'oui' && CBYID[m.candidat]; });
    function num(v) { var x = parseFloat(String(v).replace(',', '.').replace(/\s/g, '')); return isFinite(x) && x > 0 ? x : 0; }
    function fld(id, lab, aide, val, type) { return '<label class="field">' + lab + (aide ? ' <span class="muted">' + aide + '</span>' : '') + '<input id="' + id + '" inputmode="decimal" type="text" value="' + (val || '') + '"' + (type ? ' placeholder="' + type + '"' : '') + '></label>'; }
    function chk(id, lab, on) { return '<label class="chkl"><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + '> ' + lab + '</label>'; }
    function form() {
      return '<form class="calcform stack" onsubmit="return false">' +
        '<fieldset><legend>Votre travail</legend>' +
        '<label class="field">Situation<select id="statut">' + [['prive', 'Salarié(e) du privé'], ['public', 'Agent public'], ['independant', 'Indépendant(e)'], ['retraite', 'Retraité(e)'], ['etudiant', 'Étudiant(e)'], ['autre', 'Sans emploi / autre']].map(function (o) { return '<option value="' + o[0] + '"' + (p.statut === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
        fld('net', 'Revenu net mensuel', '(avant impôt, en €)', p.net, 'ex. 1 900') + chk('smic', 'Je suis payé(e) au Smic, à temps plein', p.smic) + chk('enseignant', 'Je suis enseignant(e)', p.enseignant) + '</fieldset>' +
        '<fieldset><legend>Votre foyer</legend>' + fld('an', 'Année de naissance', '', p.an, 'ex. 1975') + chk('seul', 'Je vis seul(e)', p.seul) + fld('enfants', 'Enfants mineurs à charge', '', p.enfants, '0') + '</fieldset>' +
        '<fieldset><legend>Énergie</legend>' + fld('elec', 'Facture d\'électricité', '(€ par mois, TTC)', p.elec, 'ex. 90') + fld('gaz', 'Facture de gaz', '(€ par mois, TTC)', p.gaz, 'ex. 60') +
        fld('km', 'Kilomètres par an en voiture', '', p.km, 'ex. 12 000') + fld('conso', 'Consommation', '(litres aux 100 km)', p.conso, 'ex. 6,5') + fld('prix', 'Prix payé au litre', '(€)', p.prix, 'ex. 1,85') + '</fieldset>' +
        '<fieldset><legend>Transmission</legend>' + fld('patrimoine', 'Patrimoine à transmettre', '(€, tout compris)', p.patrimoine, 'ex. 300 000') + fld('heritiers', 'Nombre d\'enfants héritiers', '', p.heritiers, 'ex. 2') + '</fieldset>' +
        '<p class="mono small muted" style="margin:0">Laissez vide ce qui ne vous concerne pas. Rien n\'est envoyé ni enregistré : le calcul se fait dans votre navigateur.</p></form>';
    }
    function resultats() {
      var by = {}; SIM.forEach(function (m) { (by[m.candidat] = by[m.candidat] || []).push(m); });
      var nomFam = function (n) { return n.split(' ').slice(1).join(' ').replace(/^(de|d’|d') ?/i, ''); };
      var cs = CANDS.slice().sort(function (a, b) { return nomFam(a.nom).localeCompare(nomFam(b.nom), 'fr'); });
      var ageAct = p.an ? K.ageLegal(p.an, 6) : null;
      return '<div class="calcres stack">' + (ageAct ? '<p class="mono small" style="margin:0;background:#F1D54B;padding:8px 12px;align-self:flex-start">Âge légal actuel pour votre génération : ' + K.age(ageAct) + '</p>' : '') +
        cs.map(function (c, k) {
          var ms = by[c.id] || [];
          var faits = [], nc = [];
          ms.forEach(function (m) { var r = K.R[m.id_mesure] ? K.R[m.id_mesure](p) : { na: K.NON[m.id_mesure] || 'Paramètres non précisés par le candidat : mesure non simulée.' }; (r.na ? nc : faits).push([m, r]); });
          var ligne = function (x) { var m = x[0], r = x[1];
            var val;
            if (r.na) val = '<span class="badge no">Non calculé</span> <span class="muted">' + esc(r.na) + '</span>';
            else if (r.age) val = '<strong>' + esc(r.txt) + '</strong>';
            else val = '<strong class="' + (r.an > 0 ? 'gain' : '') + '">' + esc(r.txt) + '</strong>' + (r.brutAnnonce ? ' <span class="badge">montant versé</span>' : '') + (r.unique ? ' <span class="badge">une seule fois</span>' : '');
            return '<li class="calcrow"><p style="margin:0;font-weight:600">' + esc(m.intitule) + ' <span class="badge sec">' + esc(m.theme_principal) + '</span></p><p style="margin:0">' + val + '</p>' +
              (r.formule ? '<p class="mono small muted" style="margin:0">Calcul : ' + esc(r.formule) + '</p>' : '') + sourceCard(m.source_id, m.page_section, m.citation) + '</li>';
          };
          var rows = (faits.length ? '<ul class="calclist">' + faits.map(ligne).join('') + '</ul>' : '') +
            (nc.length ? '<details class="fold"><summary>' + nc.length + ' mesure' + (nc.length > 1 ? 's' : '') + ' non calculée' + (nc.length > 1 ? 's' : '') + ' pour votre situation ▸</summary><ul class="calclist">' + nc.map(ligne).join('') + '</ul></details>' : '');
          return '<article class="calccand p' + (k % 3 + 1) + '"><header class="cmphead">' + portrait(c, 'sm') + '<div><h2 style="font-size:24px;margin:0"><a href="candidat.html?c=' + esc(c.id) + '">' + esc(c.nom) + '</a></h2><p class="mono small" style="margin:0">' + esc(c.parti) + '</p></div></header>' +
            (rows ? rows : '<p class="empty">Aucune mesure chiffrable relevée à ce jour dans ses documents.</p>') + '</article>';
        }).join('') + '</div>';
    }
    function params() {
      return '<details class="src"><summary>Paramètres légaux utilisés</summary><ul style="margin:8px 0 0">' + Object.keys(K.PARAM).map(function (k) { var x = K.PARAM[k]; return '<li>' + esc(x.l) + ' — <a href="' + esc(x.src) + '" target="_blank" rel="noopener">source ↗</a></li>'; }).join('') +
        '<li>Barème des droits de succession en ligne directe (5 % à 45 %) et âge légal par génération — <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F14043" target="_blank" rel="noopener">source ↗</a></li></ul></details>';
    }
    function render(keepFocus) {
      var res = root.querySelector('#calc-res');
      if (res) { res.innerHTML = resultats(); return; }
      root.innerHTML = banner() + nav('calcul') + '<header class="wrap" style="padding:40px 32px 8px"><h1 style="font-size:clamp(40px,6vw,80px);font-weight:600;margin:0">' + collage('LE CALCULATEUR', 2) + '</h1>' +
        '<p class="lead">Ce que changeraient pour vous les mesures chiffrables des candidats, <strong>si elles étaient appliquées telles qu\'annoncées</strong>. Les candidats sont présentés par ordre alphabétique, sans classement ni total.</p>' +
        '<div class="note">Estimation simplifiée : chaque mesure est calculée seule, sans ses effets sur les impôts, les prestations ou les prix. Une mesure dont le candidat ne donne pas les paramètres n\'est pas calculée. Le calcul complet de l\'impôt et des prestations (moteur OpenFisca) viendra dans une prochaine version.</div>' + params() + '</header>' +
        '<section class="wrap calcgrid" style="padding:16px 32px 64px">' + form() + '<div id="calc-res">' + resultats() + '</div></section>' + foot();
    }
    root.addEventListener('input', function (e) {
      var t = e.target; if (!t.id) return;
      if (t.type === 'checkbox') p[t.id] = t.checked;
      else if (t.tagName === 'SELECT') p[t.id] = t.value;
      else p[t.id] = num(t.value);
      if (t.id === 'net' && p.net && p.net <= K.PARAM.smicNet.v + 1 && !p.smic) { p.smic = true; var c = root.querySelector('#smic'); if (c) c.checked = true; }
      render();
    });
    root.addEventListener('change', function (e) { if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox') { var ev = new Event('input', { bubbles: true }); e.target.dispatchEvent(ev); } });
    render();
  }

  /* ---------- page des jeux ---------- */
  var JEUX = [
    ['qui', 'Qui a dit ça ?', 'Un extrait sans nom : trouvez le candidat qui l\'a écrit.', 'Deux extraits par candidat'],
    ['defi', 'Le défi du jour', 'Cinq extraits, les mêmes pour tous aujourd\'hui. Partagez votre grille.', '5 questions · 2 minutes'],
    ['vf', 'Vrai ou faux ?', 'Une proposition attribuée à un candidat : l\'attribution est-elle juste ?', '10 affirmations'],
    ['qpq', 'Qui propose quoi ?', 'Une idée, plusieurs candidats : cochez tous ceux qui la portent.', '6 idées'],
    ['duel', 'Le duel', 'Deux candidats, un thème, quatre propositions : rendez à chacun les siennes.', '3 manches']
  ];
  function pageJeux(root) {
    root.innerHTML = banner() + nav('jeux') + '<main class="wrap stack" style="padding:44px 32px 72px"><h1 style="font-size:clamp(44px,7vw,96px);font-weight:600">' + collage('LES JEUX', 6) + '</h1>' +
      '<p class="lead">Pour apprendre en jouant qui propose quoi. Toutes les réponses renvoient aux documents publiés par les candidats. Aucun score n\'est enregistré ni interprété.</p>' +
      '<div class="grid">' + JEUX.map(function (j, i) { return '<a class="tile gametile ' + ['ra', 'rb', 'rc'][i % 3] + ' p' + (i % 3 + 1) + '" href="jeu.html?g=' + j[0] + '"><span class="tape" aria-hidden="true"></span><span class="mono small muted">' + (i < 9 ? '0' : '') + (i + 1) + '</span><span style="font-size:28px;font-weight:600;line-height:1.1">' + esc(j[1]) + '</span><span>' + esc(j[2]) + '</span><span class="mono small" style="background:#F1D54B;padding:2px 6px;align-self:flex-start">' + esc(j[3]) + '</span></a>'; }).join('') + '</div></main>' + foot();
  }
  function pageJeu(root) {
    var g = q('g') || 'qui';
    if (g === 'defi') return pageQui(root, true);
    if (g === 'vf') return pageVF(root);
    if (g === 'qpq') return pageQPQ(root);
    if (g === 'duel') return pageDuel(root);
    return pageQui(root, false);
  }
  function cadre(root, h) { root.innerHTML = banner() + nav('jeux') + '<main class="narrow stack" style="padding:40px 32px 72px">' + retourJeux() + h + '</main>' + foot(); }
  function revCand(c, ok, txt) { return '<div class="reveal"><div class="popin">' + portrait(c, 'sm') + '</div><div class="stack" style="gap:4px"><p style="margin:0;font-size:22px;font-weight:600">' + txt + '</p><p class="mono small muted" style="margin:0">' + esc(c.nom) + ' · ' + esc(c.parti) + '</p></div></div>'; }
  function fin(root, titre, bons, total, lignes, again) {
    cadre(root, '<h1 style="font-size:clamp(34px,5vw,56px)">' + bons + ' bonne(s) réponse(s) sur ' + total + '</h1><details class="recap"><summary>Revoir les réponses ▸</summary><table class="t"><tbody>' + lignes + '</tbody></table></details><div class="row"><button type="button" class="btn" data-a="' + again + '">Rejouer</button><a class="btn ghost" href="jeux.html">Autres jeux</a></div>');
    if (bons / total >= .6) confettis();
  }
  function confettis() {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var cv = document.createElement('canvas'); cv.className = 'confetti'; cv.setAttribute('aria-hidden', 'true'); document.body.appendChild(cv);
    var W = cv.width = innerWidth, H = cv.height = innerHeight, x = cv.getContext('2d');
    var COL = ['#F1D54B', '#D8432E', '#2F5DA8', '#161513', '#FBF8F0', '#3E8E5A'];
    var P = []; for (var k = 0; k < 160; k++) P.push({ x: W / 2 + (Math.random() - .5) * W * .3, y: H * .35, vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4, w: 6 + Math.random() * 8, h: 4 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: COL[k % COL.length] });
    var t0 = performance.now();
    (function f(t) {
      x.clearRect(0, 0, W, H);
      P.forEach(function (p) { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.strokeStyle = 'rgba(22,21,19,.5)'; x.lineWidth = .6; x.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore(); });
      if (t - t0 < 3800) requestAnimationFrame(f); else cv.remove();
    })(t0);
  }

  /* idées portées par plusieurs candidats : liste vérifiée à la main, mesure par mesure (DECISIONS.md, 21/12/2026) */
  var IDEES = [
    ['Porter le Smic à un montant chiffré', ['DLF-012', 'GLU-006', 'MEL-013', 'ROU-003']],
    ['Revenir sur le report de l\'âge légal à 64 ans (réforme de 2023)', ['ROU-004', 'MEL-033', 'GLU-030']],
    ['Instaurer un référendum d\'initiative citoyenne (RIC)', ['MEL-017', 'VIL-016', 'RUF-016', 'POL-014']],
    ['Baisser de 40 centimes par litre le prix ou les taxes des carburants', ['DLF-010', 'ZEM-010']],
    ['Augmenter le salaire des enseignants d\'un pourcentage ou sur une durée précise', ['PHI-021', 'GLU-019', 'VIL-019', 'LIS-016']],
    ['Baisser ou supprimer la TVA sur des produits de première nécessité', ['DLF-028', 'LEP-017']],
    ['Inscrire une « règle d\'or » budgétaire adoptée par référendum', ['PHI-010', 'LEP-006']],
    ['Alourdir l\'imposition des plus grosses successions', ['RUF-002', 'VIL-022', 'POL-023']]
  ];
  var MBYID = {}; MES.forEach(function (m) { MBYID[m.id_mesure] = m; });
  function idees() { return IDEES.map(function (x) { var ms = x[1].map(function (i) { return MBYID[i]; }).filter(function (m) { return m && CBYID[m.candidat]; }); return { t: x[0], ms: ms }; }).filter(function (x) { return x.ms.length >= 2; }); }

  function pageVF(root) {
    var st;
    var DANS = {}; idees().forEach(function (x) { x.ms.forEach(function (m) { DANS[m.id_mesure] = true; }); });
    var STOP = /^(les?|la|des?|du|une?|pour|par|avec|dans|sur|aux?|et|ou|plus|tous|toutes|chaque|leur|son|ses|en)$/i;
    function mots(m) { return (m.intitule + ' ' + m.resume).toLowerCase().split(/[^a-zà-ÿ0-9]+/).filter(function (w) { return w.length >= 5 && !STOP.test(w); }); }
    function proche(m, cid) { var a = mots(m); return MES.some(function (o) { return o.candidat === cid && o.theme_principal === m.theme_principal && mots(o).filter(function (w) { return a.indexOf(w) >= 0; }).length >= 2; }); }
    function deal() {
      var pool = shuffle(MES.filter(function (m) { return CBYID[m.candidat] && !DANS[m.id_mesure]; })), deck = [], vus = {};
      for (var i = 0; i < pool.length && deck.length < 10; i++) {
        var m = pool[i]; if (vus[m.candidat] >= 1) continue;
        var vrai = Math.random() < .5, cid = m.candidat;
        if (!vrai) { var autres = shuffle(CANDS.filter(function (c) { return c.id !== m.candidat && !proche(m, c.id); })); if (!autres.length) continue; cid = autres[0].id; }
        vus[m.candidat] = (vus[m.candidat] || 0) + 1; deck.push({ m: m, cid: cid, vrai: vrai });
      }
      return deck;
    }
    function render() {
      if (st.phase === 'intro') return cadre(root, '<h1 style="font-size:clamp(44px,7vw,96px);font-weight:600">' + collage('VRAI OU FAUX ?', 3) + '</h1><p class="lead">Dix propositions, chacune attribuée à un candidat. Une fois sur deux environ, l\'attribution est fausse : la proposition est celle d\'un autre. À vous de trancher.</p><p class="note" style="margin:0">Les affirmations fausses sont fabriquées par le jeu et signalées comme telles à la réponse. Elles ne doivent pas être citées hors du jeu.</p><button type="button" class="btn" data-a="start" style="align-self:flex-start">Commencer →</button>');
      if (st.phase === 'end') return fin(root, 'vf', st.ans.filter(function (a, j) { return a === st.deck[j].vrai; }).length, st.deck.length, st.deck.map(function (d, j) { return '<tr><td>' + (st.ans[j] === d.vrai ? '<span class="badge ok">Trouvé</span>' : '<span class="badge no">Manqué</span>') + '</td><td>' + esc(d.m.intitule) + '</td><td><strong>' + esc(CBYID[d.m.candidat].nom) + '</strong></td></tr>'; }).join(''), 'start');
      var d = st.deck[st.i], a = st.ans[st.i], c = CBYID[d.cid], vraiC = CBYID[d.m.candidat];
      cadre(root, '<div class="row" style="justify-content:space-between"><span class="mono small">Affirmation ' + (st.i + 1) + ' sur ' + st.deck.length + '</span><span class="mono small" style="background:#F1D54B;padding:6px 10px">' + st.ans.filter(function (x, j) { return x === st.deck[j].vrai; }).length + ' bonne(s) réponse(s)</span></div>' +
        '<article class="card quote" style="transform:rotate(.4deg);box-shadow:4px 5px 0 rgba(22,21,19,.2)"><p class="kicker">' + esc(d.m.theme_principal) + '</p><p class="qtext"><strong>' + esc(c.nom) + '</strong> propose : ' + esc(d.m.intitule) + '.</p><p class="mono small muted" style="margin:0">' + esc(d.m.resume) + '</p></article>' +
        (a === undefined ? '<div class="row"><button type="button" class="btn vfbtn" data-v="1">Vrai</button><button type="button" class="btn vfbtn ghost" data-v="0">Faux</button></div>'
          : revCand(vraiC, a === d.vrai, (a === d.vrai ? 'Bien vu : ' : 'Raté : ') + (d.vrai ? 'c\'est vrai.' : 'c\'est faux, la proposition est de ' + esc(vraiC.nom) + '.')) + sourceCard(d.m.source_id, d.m.page_section, d.m.citation) + '<button type="button" class="btn" data-a="next" style="align-self:flex-start">' + (st.i + 1 >= st.deck.length ? 'Récapitulatif →' : 'Suivante →') + '</button>'));
    }
    root.addEventListener('click', function (e) {
      var el = e.target.closest('button'); if (!el) return; var a = el.getAttribute('data-a');
      if (a === 'start') st = { phase: 'play', deck: deal(), i: 0, ans: [] };
      else if (a === 'next') { if (st.i + 1 >= st.deck.length) st.phase = 'end'; else st.i++; scrollTo(0, 0); }
      else if (el.hasAttribute('data-v') && st.ans[st.i] === undefined) st.ans[st.i] = el.getAttribute('data-v') === '1';
      else return;
      render();
    });
    st = { phase: 'intro' }; render();
  }

  function pageQPQ(root) {
    var st, L = idees();
    function bonnes(j) { var x = st.deck[j], ok = x.ms.map(function (m) { return m.candidat; }), sel = st.sel[j] || []; return ok.length === sel.length && ok.every(function (c) { return sel.indexOf(c) >= 0; }); }
    function render() {
      if (st.phase === 'intro') return cadre(root, '<h1 style="font-size:clamp(44px,7vw,96px);font-weight:600">' + collage('QUI PROPOSE QUOI ?', 4) + '</h1><p class="lead">Une même idée se retrouve souvent chez plusieurs candidats. Pour chaque idée, cochez tous ceux qui la portent, puis validez.</p><p class="note" style="margin:0">Les réponses portent sur les propositions relevées sur COUPURES à ce jour. Un candidat non retenu peut défendre une idée voisine ailleurs ; signalez-le-nous si c\'est le cas.</p>' + (L.length >= 3 ? '<button type="button" class="btn" data-a="start" style="align-self:flex-start">Commencer →</button>' : '<p class="empty">Le jeu ouvrira quand assez de propositions auront été vérifiées.</p>'));
      if (st.phase === 'end') { var n = 0; st.deck.forEach(function (x, j) { if (bonnes(j)) n++; }); return fin(root, 'qpq', n, st.deck.length, st.deck.map(function (x, j) { return '<tr><td>' + (bonnes(j) ? '<span class="badge ok">Trouvé</span>' : '<span class="badge no">Manqué</span>') + '</td><td>' + esc(x.t) + '</td><td><strong>' + x.ms.map(function (m) { return esc(CBYID[m.candidat].nom); }).join(', ') + '</strong></td></tr>'; }).join(''), 'start'); }
      var x = st.deck[st.i], sel = st.sel[st.i] || [], done = st.done[st.i], ok = x.ms.map(function (m) { return m.candidat; });
      cadre(root, '<div class="row" style="justify-content:space-between"><span class="mono small">Idée ' + (st.i + 1) + ' sur ' + st.deck.length + '</span><span class="mono small">' + sel.length + ' candidat(s) coché(s)</span></div>' +
        '<article class="card quote" style="transform:rotate(-.3deg);box-shadow:4px 5px 0 rgba(22,21,19,.2)"><p class="kicker">Qui propose de…</p><p class="qtext"><strong>' + esc(x.t) + '</strong> ?</p></article>' +
        '<div class="optgrid">' + st.order.map(function (c) { var on = sel.indexOf(c.id) >= 0, cls = 'opt'; if (done) cls += ok.indexOf(c.id) >= 0 ? ' on' : (on ? ' bad' : ''); else if (on) cls += ' pick'; return '<button type="button" class="' + cls + '" data-c="' + c.id + '" aria-pressed="' + on + '"' + (done ? ' disabled' : '') + '>' + (on ? '✓ ' : '') + esc(c.nom) + '</button>'; }).join('') + '</div>' +
        (done ? '<div class="stack"><p style="margin:0;font-size:22px;font-weight:600">' + (bonnes(st.i) ? 'Exact.' : 'Pas tout à fait.') + ' ' + ok.length + ' candidats la portent :</p><div class="qpqgrid">' + x.ms.map(function (m) { var c = CBYID[m.candidat]; return '<div class="qpqcard"><div class="popin">' + portrait(c, 'xs') + '</div><div class="stack" style="gap:4px"><strong>' + esc(c.nom) + '</strong><span>' + esc(m.intitule) + '</span>' + sourceCard(m.source_id, m.page_section, m.citation) + '</div></div>'; }).join('') + '</div></div><button type="button" class="btn" data-a="next" style="align-self:flex-start">' + (st.i + 1 >= st.deck.length ? 'Récapitulatif →' : 'Idée suivante →') + '</button>'
          : '<button type="button" class="btn" data-a="valid" style="align-self:flex-start"' + (sel.length ? '' : ' disabled') + '>Valider</button>'));
    }
    root.addEventListener('click', function (e) {
      var el = e.target.closest('button'); if (!el) return; var a = el.getAttribute('data-a');
      if (a === 'start') st = { phase: 'play', deck: shuffle(L).slice(0, 6), i: 0, sel: [], done: [], order: shuffle(CANDS) };
      else if (a === 'valid') st.done[st.i] = true;
      else if (a === 'next') { if (st.i + 1 >= st.deck.length) st.phase = 'end'; else { st.i++; st.order = shuffle(CANDS); } scrollTo(0, 0); }
      else if (el.hasAttribute('data-c')) { var s2 = st.sel[st.i] = st.sel[st.i] || [], id = el.getAttribute('data-c'), k = s2.indexOf(id); if (k >= 0) s2.splice(k, 1); else s2.push(id); }
      else return;
      render();
    });
    st = { phase: 'intro' }; render();
  }

  function pageDuel(root) {
    var st;
    function manche() {
      for (var essai = 0; essai < 60; essai++) {
        var pair = shuffle(CANDS).slice(0, 2), th = shuffle(THEMES);
        for (var k = 0; k < th.length; k++) {
          var a = MES.filter(function (m) { return m.candidat === pair[0].id && m.theme_principal === th[k]; }), b = MES.filter(function (m) { return m.candidat === pair[1].id && m.theme_principal === th[k]; });
          if (a.length >= 2 && b.length >= 2) return { pair: pair, t: th[k], cartes: shuffle(shuffle(a).slice(0, 2).concat(shuffle(b).slice(0, 2))), rep: {} };
        }
      }
      return null;
    }
    function points() { var n = 0; st.m.forEach(function (x) { x.cartes.forEach(function (c) { if (x.rep[c.id_mesure] === c.candidat) n++; }); }); return n; }
    function render() {
      if (st.phase === 'intro') return cadre(root, '<h1 style="font-size:clamp(44px,7vw,96px);font-weight:600">' + collage('LE DUEL', 5) + '</h1><p class="lead">Deux candidats tirés au hasard, un thème, quatre propositions mélangées : rendez à chacun les siennes. Trois manches.</p><button type="button" class="btn" data-a="start" style="align-self:flex-start">Commencer →</button>');
      if (st.phase === 'end') return fin(root, 'duel', points(), st.m.length * 4, st.m.map(function (x) { return x.cartes.map(function (c) { return '<tr><td>' + (x.rep[c.id_mesure] === c.candidat ? '<span class="badge ok">Trouvé</span>' : '<span class="badge no">Manqué</span>') + '</td><td>' + esc(c.intitule) + '</td><td><strong>' + esc(CBYID[c.candidat].nom) + '</strong></td></tr>'; }).join(''); }).join(''), 'start');
      var x = st.m[st.i], done = st.done, nrep = Object.keys(x.rep).length;
      cadre(root, '<div class="row" style="justify-content:space-between"><span class="mono small">Manche ' + (st.i + 1) + ' sur ' + st.m.length + ' · ' + esc(x.t) + '</span><span class="mono small" style="background:#F1D54B;padding:6px 10px">' + points() + ' point(s)</span></div>' +
        '<div class="duelhead">' + x.pair.map(function (c, k) { return '<div class="duelside p' + (k + 1) + '">' + portrait(c, 'sm') + '<div><strong style="font-size:20px">' + esc(c.nom) + '</strong><p class="mono small" style="margin:0">' + esc(c.parti) + '</p></div></div>'; }).join('<span class="vs" aria-hidden="true">VS</span>') + '</div>' +
        x.cartes.map(function (m) { var r = x.rep[m.id_mesure]; return '<article class="card duelcard' + (done ? (r === m.candidat ? ' good' : ' wrong') : '') + '"><p style="margin:0;font-weight:600;font-size:19px">' + esc(m.intitule) + '</p><div class="row">' + x.pair.map(function (c) { var cls = 'opt mini'; if (r === c.id) cls += done ? (c.id === m.candidat ? ' on' : ' bad') : ' pick'; else if (done && c.id === m.candidat) cls += ' on'; return '<button type="button" class="' + cls + '" data-m="' + esc(m.id_mesure) + '" data-c="' + c.id + '"' + (done ? ' disabled' : '') + '>' + esc(c.nom.split(' ').slice(-1)[0]) + '</button>'; }).join('') + '</div>' + (done ? sourceCard(m.source_id, m.page_section, m.citation) : '') + '</article>'; }).join('') +
        (done ? '<button type="button" class="btn" data-a="next" style="align-self:flex-start">' + (st.i + 1 >= st.m.length ? 'Récapitulatif →' : 'Manche suivante →') + '</button>' : '<button type="button" class="btn" data-a="valid" style="align-self:flex-start"' + (nrep === 4 ? '' : ' disabled') + '>Valider (' + nrep + '/4)</button>'));
    }
    root.addEventListener('click', function (e) {
      var el = e.target.closest('button'); if (!el) return; var a = el.getAttribute('data-a');
      if (a === 'start') { var ms = []; for (var k = 0; k < 3; k++) { var x = manche(); if (x) ms.push(x); } st = { phase: 'play', m: ms, i: 0, done: false }; }
      else if (a === 'valid') st.done = true;
      else if (a === 'next') { if (st.i + 1 >= st.m.length) st.phase = 'end'; else { st.i++; st.done = false; } scrollTo(0, 0); }
      else if (el.hasAttribute('data-m')) st.m[st.i].rep[el.getAttribute('data-m')] = el.getAttribute('data-c');
      else return;
      render();
    });
    st = { phase: 'intro' }; render();
  }

  var root = document.getElementById('app');
  var pages = { index: pageIndex, theme: pageTheme, mapping: pageMapping, jeu: pageJeu, jeux: pageJeux, comparer: pageComparer, suivi: pageSuivi, methode: pageMethode, candidats: pageCandidats, candidat: pageCandidat, calcul: pageCalcul };
  pages[document.body.getAttribute('data-page')](root);
  window.Coupures = { concerne: concerne, profileSet: profileSet };
})();
