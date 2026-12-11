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
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function collage(word, seed) {
    return '<span aria-hidden="true">' + Array.from(word).map(function (ch, i) {
      if (ch === ' ') return '<span class="rl sp"> </span>';
      return '<span class="rl r' + ((i * 5 + seed) % 8) + ' s' + ((i * 7 + seed) % 3) + '">' + esc(ch) + '</span>';
    }).join('') + '</span><span class="sr">' + esc(word) + '</span>';
  }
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

  /* ---------- sources ---------- */
  /* lien direct : page du PDF citée dans page_section (« p. 16 ») */
  function lienExact(url, ou) {
    var m = /\.pdf($|[?#])/i.test(url) && /\bp\.\s*(\d+)/.exec(ou || '');
    return m ? url.split('#')[0] + '#page=' + m[1] : url;
  }
  function sourceCard(id, extra) {
    var s = SRC[id];
    if (!s) return '<p class="empty">Source manquante : ' + esc(id) + ' — signalé à la rédaction.</p>';
    return '<details class="src"><summary>Source ▸</summary><div class="srccard">' +
      '<p class="mono" style="margin:0;font-size:12px;text-transform:uppercase;letter-spacing:.1em">' + esc(s.type) + '</p>' +
      '<p style="margin:0"><strong>« ' + esc(s.titre) + ' »</strong>' + (s.auteur_editeur ? ', ' + esc(s.auteur_editeur) : '') + (s.date_publication ? ', ' + esc(s.date_publication) : '') + (extra ? ' — ' + esc(extra) : '') + '.</p>' +
      (s.citation ? '<p style="margin:0;font-style:italic">' + esc(s.citation) + '</p>' : '') +
      '<p class="mono" style="margin:0;font-size:12px;color:#4A463F">Consulté le ' + esc(s.consulte_le || '—') + '</p>' +
      '<div class="row" style="gap:4px 18px">' + (s.url ? '<a href="' + esc(lienExact(s.url, extra)) + '" target="_blank" rel="noopener">' + (lienExact(s.url, extra) !== s.url ? 'Ouvrir à la page exacte ↗' : 'Document original ↗') + '</a>' : '') + (/^https?:/.test(s.url_archive || '') ? '<a href="' + esc(s.url_archive) + '" target="_blank" rel="noopener">Copie archivée ↗</a>' : '') + '<a href="methode.html#signaler">Signaler une erreur</a></div>' +
      '</div></details>';
  }

  /* ---------- habillage commun ---------- */
  var NAV = [['mapping.html', 'Le mapping', 'mapping'], ['index.html#themes', 'Thèmes', 'themes'], ['candidats.html', 'Candidats', 'candidats'], ['comparer.html', 'Comparer', 'comparer'], ['jeu.html', 'Qui a dit ça ?', 'jeu'], ['suivi.html', 'Suivi', 'suivi'], ['methode.html', 'Sources & méthode', 'methode']];
  function nav(cur, home) {
    return '<nav class="nav topnav" aria-label="Navigation principale"><div class="wrap">' +
      (home ? '<p class="mono small muted" style="margin:0">Mis à jour le ' + esc(D.meta.maj) + '</p>' : '<a class="logo" href="index.html" aria-label="Accueil — ' + esc(D.meta.nom) + '">' + collage(D.meta.nom, 3) + '</a>') +
      '<div class="links">' + NAV.map(function (n) { var cl = []; if (n[2] === 'mapping') cl.push('hl'); if (n[2] === cur) cl.push('cur'); return '<a href="' + n[0] + '"' + (n[2] === cur ? ' aria-current="page"' : '') + (cl.length ? ' class="' + cl.join(' ') + '"' : '') + '>' + n[1] + '</a>'; }).join('') + '</div></div></nav>';
  }
  function banner() { return '<div class="banner">Bêta privée — contenu en cours de vérification, merci de ne pas diffuser. ' + (D.meta.feedback_url ? '<a href="' + esc(D.meta.feedback_url) + '" target="_blank" rel="noopener"><strong>Donner mon avis</strong></a> · ' : '') + '<a href="methode.html#signaler">Signaler une erreur</a></div>'; }
  function foot() {
    return '<footer class="foot"><div class="wrap"><p style="margin:0">Un projet éditorial indépendant. ' + esc(D.meta.auteurs) + '</p>' +
      '<p class="mono small row" style="margin:0;gap:18px"><a href="methode.html">Sources &amp; méthode</a><a href="suivi.html#corrections">Corrections</a><a href="methode.html#confidentialite">Confidentialité</a></p></div></footer>';
  }
  function candName(c, k) { return blind() ? 'Candidat masqué n° ' + (k + 1) : c.nom; }

  /* ---------- page : accueil ---------- */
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
      '<p class="mono act" style="margin:0;font-size:13px;background:#F1D54B;padding:2px 4px 2px 12px">1er tour : dim. 18 avril 2027 · 2nd tour : dim. 2 mai 2027 <a href="https://www.service-public.gouv.fr/particuliers/actualites/A15053" target="_blank" rel="noopener" style="display:inline-flex;min-height:36px;align-items:center;padding:0 8px;background:#FFFDF7;text-decoration:none">Source ↗</a></p>' +
      '<div class="row act" style="justify-content:center"><a class="btn" href="mapping.html">Faire mon mapping — 3 min →</a><a class="btn ghost" href="#themes">Parcourir par thème</a></div>' +
      '</div></div>' +
      '<div class="layer" aria-hidden="true"><img src="assets/paris-front.svg" alt=""></div>' + nav(null, true) + '</section>' +
      '<div class="after"><svg class="tear" aria-hidden="true" viewBox="0 0 1440 24" preserveAspectRatio="none"><path d="M0,24 L0,12 L86,7 L176,6 L290,8 L400,6 L520,5 L650,8 L790,6 L910,7 L1040,6 L1170,5 L1300,8 L1440,7 L1440,24 Z" fill="#F3EFE4"></path></svg>' + banner() +
      '<section class="wrap stack" style="padding:56px 32px 72px" aria-labelledby="t-map"><p class="kicker">Le mapping · étape 1</p>' +
      '<h2 id="t-map" style="font-size:clamp(32px,4.4vw,58px);font-weight:600;max-width:1040px">Quel sujet vous ' + collage('INQUIÈTE', 1) + ' à l\'approche de l\'élection ?</h2>' +
      '<p class="lead">Choisissez jusqu\'à trois sujets : vous verrez ce que proposent tous les candidats, dans un ordre tiré au sort.</p>' +
      '<div id="chips" class="row" role="group" aria-label="Sujets, trois au maximum">' + chips() + '</div>' +
      '<div class="row"><a id="go" class="btn" href="mapping.html">Commencer le mapping →</a><span id="cnt" class="mono small">0 / 3</span></div></section>' +
      '<section id="themes" class="section sand"><div class="wrap stack"><h2 class="big">Ou parcourez par thème</h2>' +
      '<div class="row"><button type="button" id="blind" class="srcbtn' + (blind() ? ' on' : '') + '" aria-pressed="' + blind() + '">' + (blind() ? '✓ Identité des candidats masquée' : 'Masquer l\'identité des candidats') + '</button><span class="mono small muted">Le réglage vaut pour tout le site.</span></div>' +
      '<div class="grid">' + THEMES.map(function (t, i) { var n = mesuresTheme(t).length; return '<a class="tile ' + ['ra', 'rb', 'rc'][i % 3] + '" href="theme.html?t=' + slug(t) + '"><span class="tape" aria-hidden="true"></span><span class="mono small muted">' + (i < 9 ? '0' : '') + (i + 1) + '</span><span style="font-size:24px;font-weight:600;line-height:1.15">' + esc(t) + '</span>' + (enCollecte(t) ? '<span class="mono small" style="background:#E9E2D0;padding:2px 6px;align-self:flex-start">Collecte en cours</span>' : '<span class="mono small muted">' + n + ' mesure' + (n > 1 ? 's' : '') + ' publiée' + (n > 1 ? 's' : '') + '</span>') + '</a>'; }).join('') + '</div></div></section>' +
      '<section class="section"><div class="wrap grid">' +
      '<div class="card"><p class="kicker">Le jeu</p><h2>Qui a dit ça ?</h2><p style="margin:0">Une proposition sans nom : trouvez qui la porte.</p><a class="btn" href="jeu.html">Jouer →</a></div>' +
      '<div class="card"><p class="kicker">Le comparateur</p><h2>Deux ou trois candidats, un thème</h2><a class="btn" href="comparer.html">Comparer →</a></div>' +
      '<div class="card"><p class="kicker">Les candidats</p><h2>Qui figure sur le site, et pourquoi</h2><p style="margin:0">Tous les candidats déclarés, avec la règle appliquée à chacun.</p><a class="btn ghost" href="candidats.html">Voir la liste →</a></div>' +
      '<div class="card"><p class="kicker">Infos pratiques</p><h2>Pour voter</h2><p style="margin:0">Inscription sur les listes électorales jusqu\'au vendredi 12 mars 2027.</p><p class="mono small" style="margin:0">Source : <a href="https://www.info.gouv.fr/actualite/tout-ce-qu-il-faut-savoir-sur-l-election-presidentielle" target="_blank" rel="noopener">info.gouv.fr ↗</a></p><a class="btn ghost" href="https://www.service-public.gouv.fr/particuliers/vosdroits/F34852" target="_blank" rel="noopener">Vérifier mon inscription ↗</a></div>' +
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
        '<h1 style="font-size:clamp(40px,6vw,90px);font-weight:600">' + collage(t.split(/[ :]/)[0].toUpperCase(), 2) + '</h1><p class="lead">' + esc(t) + ' : ce que proposent les candidats' + (VOTES ? ', ce qu\'ils ont voté' : '') + ', ce qu\'en écrit la presse.</p>' + (enCollecte(t) ? '<p class="card" style="margin:0;max-width:680px"><strong>Collecte en cours.</strong> Les mesures de ce thème sont en cours de vérification.</p>' : '') +
        '<div class="row"><button type="button" id="blind" class="srcbtn' + (b ? ' on' : '') + '" aria-pressed="' + b + '">' + (b ? '✓ Identités masquées — les afficher' : 'Masquer l\'identité des candidats') + '</button><a class="srcbtn" href="comparer.html?t=' + slug(t) + '" style="text-decoration:none">Comparer →</a><span class="mono small" style="background:#F1D54B;padding:6px 8px">Ordre tiré au sort à chaque visite</span></div></header>' +
        '<section class="wrap stack" style="padding-bottom:64px">' + order.map(function (c, k) {
          var mine = ms.filter(function (m) { return m.candidat === c.id; });
          var guess = guesses[c.id], shown = !b || guess;
          var votes = D.votes.filter(function (v) { var s = D.scrutins.filter(function (x) { return x.scrutin_id === v.scrutin_id; })[0]; return v.candidat === c.id && s && s.theme === t; });
          var presse = D.presse.filter(function (p) { return p.candidat === c.id && p.theme === t; });
          return '<article class="cand" aria-label="' + esc(shown ? c.nom : candName(c, k)) + '"><div class="id">' +
            (shown ? portrait(c, 'sm') + '<h2 style="font-size:28px"><a href="candidat.html?c=' + esc(c.id) + '">' + esc(c.nom) + '</a></h2><p class="mono small muted" style="margin:0">' + esc(c.parti) + '</p>' + (b && guess ? '<p class="badge ' + (guess === c.id ? 'ok' : 'me') + '" style="margin:0">' + (guess === c.id ? 'Bien vu.' : 'Non : vous aviez répondu ' + esc(CBYID[guess].nom) + '.') + '</p>' : '')
              : '<div class="mono-badge" aria-hidden="true">?</div><h2 style="font-size:24px">' + esc(candName(c, k)) + '</h2><fieldset style="border:0;padding:0;margin:0;display:flex;flex-direction:column;gap:6px"><legend style="font-weight:600;margin-bottom:6px">Qui a proposé ça ?</legend>' + CANDS.map(function (o) { return '<button type="button" class="opt" style="min-height:44px;font-size:15px" data-g="' + c.id + '" data-v="' + o.id + '">' + esc(o.nom) + '</button>'; }).join('') + '</fieldset>') +
            '</div><div class="body"><h3 class="mono small" style="text-transform:uppercase;letter-spacing:.08em">Propositions</h3>' + totalLigne(c.id, t, mine.length) +
            (mine.length ? mine.map(function (m) {
              var ch = D.chiffrages.filter(function (x) { return x.id_mesure === m.id_mesure; });
              return '<div class="mesure"><h4 style="margin:0;font-size:20px">' + esc(m.intitule) + '</h4><p style="margin:0;color:#3A3833">' + esc(m.resume) + '</p>' +
                '<div class="row"><span class="badge">Précision ' + esc(m.precision) + '</span><span class="badge">' + esc(m.chiffrage_candidat || 'non chiffrée') + '</span><span class="badge ' + (m.simulable === 'oui' ? 'ok' : 'no') + '">' + (m.simulable === 'oui' ? 'Simulable' : 'Non simulable' + (m.simulable_motif ? ' : ' + esc(m.simulable_motif) : '')) + '</span>' + (m.origine === 'hors programme' ? '<span class="badge no">Hors programme</span>' : '') + '</div>' +
                (ch.length ? '<p class="mono small" style="margin:0">Chiffrages indépendants : ' + ch.map(function (x) { return esc(x.organisme) + ' ' + esc(x.montant) + ' ' + esc(x.unite); }).join(' · ') + '</p>' : '') +
                sourceCard(m.source_id, m.page_section) + '</div>';
            }).join('') : '<p class="empty">Pas de proposition relevée sur ce thème dans les documents publiés par le candidat à ce jour.</p>') +
            (shown ? (!VOTES ? '' : '<h3 class="mono small" style="text-transform:uppercase;letter-spacing:.08em;margin-top:14px">Votes sur ce thème</h3>' + (votes.length ? '<table class="t"><tbody>' + votes.map(function (v) { var s = D.scrutins.filter(function (x) { return x.scrutin_id === v.scrutin_id; })[0]; return '<tr><td>' + esc(s.intitule) + ' <span class="muted small">(' + esc(s.date) + ')</span></td><td><strong>' + esc(v.position) + '</strong></td><td><a href="' + esc(s.url) + '" target="_blank" rel="noopener">scrutin ↗</a></td></tr>'; }).join('') + '</tbody></table>' : '<p class="empty">Aucun scrutin retenu sur ce thème pour ce candidat.</p>')) +
              '<h3 class="mono small" style="text-transform:uppercase;letter-spacing:.08em;margin-top:14px">Dans la presse</h3>' + (presse.length ? '<ul style="margin:0;padding-left:18px">' + presse.map(function (p) { return '<li><strong>' + esc(p.journal) + '</strong> — <a href="' + esc(p.url) + '" target="_blank" rel="noopener">' + esc(p.titre_article) + '</a> <span class="muted small">' + esc(p.date) + '</span></li>'; }).join('') + '</ul>' : '<p class="empty">Pas encore d\'article retenu.</p>') : '<p class="mono small muted">' + (VOTES ? 'Votes et presse' : 'Presse') + ' affichés après révélation.</p>') +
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
    var st = { step: init.length ? 2 : 0, perso: init, pays: [], ans: {}, blind: blind() };
    var LAST = 7;
    function chipList(key) {
      var sel = st[key];
      return THEMES.map(function (t) { var on = sel.indexOf(t) >= 0; return '<button type="button" class="wchip' + (on ? ' on' : (sel.length >= 3 ? ' off' : '')) + '" aria-pressed="' + on + '" data-k="' + key + '" data-w="' + esc(t) + '">' + (on ? '✓ ' : '') + esc(t) + '</button>'; }).join('');
    }
    function quiz() {
      var s = st.step, body = '';
      if (s === 0) body = '<h1 style="font-size:clamp(44px,6vw,80px);font-weight:600">' + collage('LE MAPPING', 4) + '</h1><p class="lead">Dites ce qui vous inquiète, décrivez votre situation : vous obtenez les propositions de tous les candidats qui touchent votre vie.</p><ul class="mono small" style="line-height:1.8"><li>Rien n\'est enregistré : tout se calcule dans votre navigateur.</li><li>Tous les candidats, dans un ordre tiré au sort. Pas de « match ».</li><li>Chaque proposition renvoie à sa source.</li></ul><button type="button" class="btn" data-a="next" style="align-self:flex-start">Commencer →</button>';
      else if (s === 1) body = '<h1 style="font-size:clamp(28px,4vw,46px)">Qu\'est-ce qui vous inquiète <em>pour vous et vos proches</em> ?</h1><p class="mono small">' + st.perso.length + ' / 3</p><div class="row">' + chipList('perso') + '</div>';
      else if (s === 2) body = '<h1 style="font-size:clamp(28px,4vw,46px)">Et <em>pour le pays</em> ?</h1><p class="mono small">Facultatif · ' + st.pays.length + ' / 3</p><div class="row">' + chipList('pays') + '</div>';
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
      var order = shuffle(CANDS);
      return '<div class="stack" style="padding:30px 0"><h1 style="font-size:clamp(44px,6vw,80px);font-weight:600">' + collage('VOTRE CARTE', 2) + '</h1>' +
        '<div class="row"><button type="button" class="srcbtn" data-a="edit">Modifier mes réponses</button><button type="button" class="srcbtn' + (st.blind ? ' on' : '') + '" data-a="blind">' + (st.blind ? 'Afficher les noms' : 'Lire à l\'aveugle') + '</button></div>' +
        '<p class="mono small" style="background:#F1D54B;padding:8px 10px;align-self:flex-start;margin:0">Vos réponses n\'ont pas quitté votre appareil. Ordre des candidats tiré au sort.</p>' +
        themes.map(function (t) {
          return '<section class="stack" style="gap:12px"><h2 style="font-size:30px;border-bottom:3px solid #161513;padding-bottom:6px">' + esc(t) + '</h2>' + order.map(function (c, k) {
            var ms = mesuresTheme(t).filter(function (m) { return m.candidat === c.id; });
            return '<article class="card"><p class="mono small" style="margin:0;text-transform:uppercase;letter-spacing:.08em">' + esc(st.blind ? 'Proposition ' + (k + 1) + ' — candidat masqué' : c.nom + ' · ' + c.parti) + '</p>' +
              (ms.length ? ms.map(function (m) { var me = concerne(m.publics_directs, prof); return '<div class="mesure"><div class="row" style="justify-content:space-between"><h3 style="font-size:19px">' + esc(m.intitule) + '</h3>' + (me ? '<span class="badge me">Vous concerne</span>' : '') + '</div><p style="margin:0;color:#3A3833">' + esc(m.resume) + '</p>' + sourceCard(m.source_id, m.page_section) + '</div>'; }).join('') : '<p class="empty">Pas de proposition relevée sur ce thème dans les documents publiés par le candidat à ce jour.</p>') + '</article>';
          }).join('') + '</section>';
        }).join('') +
        (Object.keys(others).length ? '<section class="card" style="background:#E9E2D0"><h2 style="font-size:26px">Ce qui vous concerne aussi, hors de vos choix</h2><ul style="margin:0;padding-left:18px">' + Object.keys(others).map(function (t) { return '<li><a href="theme.html?t=' + slug(t) + '">' + esc(t) + '</a> — ' + others[t] + ' mesure(s)</li>'; }).join('') + '</ul></section>' : '') +
        '<button type="button" class="btn ghost" data-a="restart" style="align-self:flex-start">Recommencer</button></div>';
    }
    function render() { root.innerHTML = banner() + nav('mapping') + '<main class="narrow">' + (st.step > LAST ? results() : quiz()) + '</main>' + foot(); window.scrollTo(0, 0); }
    root.addEventListener('click', function (e) {
      var el = e.target.closest('button'); if (!el) return;
      var a = el.getAttribute('data-a');
      if (a === 'next') st.step++; else if (a === 'prev') st.step = Math.max(0, st.step - 1);
      else if (a === 'edit') st.step = 3; else if (a === 'restart') st = { step: 0, perso: [], pays: [], ans: {}, blind: blind() };
      else if (a === 'blind') st.blind = !st.blind;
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
  function pageJeu(root) {
    var st = { phase: 'intro', deck: [], i: 0, ans: [] };
    function deal() {
      var by = {}; MES.forEach(function (m) { if (CBYID[m.candidat]) (by[m.candidat] = by[m.candidat] || []).push(m); });
      var ids = Object.keys(by); if (ids.length < 2) return [];
      var k = Math.min(2, Math.min.apply(null, ids.map(function (i) { return by[i].length; })));
      var deck = []; ids.forEach(function (i) { deck = deck.concat(shuffle(by[i]).slice(0, k)); });
      return shuffle(deck);
    }
    function render() {
      var h = '';
      if (st.phase === 'intro') {
        var ok = deal().length >= 4;
        h = '<h1 style="font-size:clamp(44px,7vw,96px);font-weight:600">' + collage('QUI A DIT ÇA ?', 1) + '</h1><p class="lead">Une proposition sans nom : choisissez le candidat qui la porte. Autant de propositions par candidat. Score ni enregistré ni interprété.</p>' +
          (ok ? '<button type="button" class="btn" data-a="start" style="align-self:flex-start">Commencer →</button>' : '<p class="empty">Le jeu ouvrira quand assez de propositions auront été vérifiées.</p>');
      } else if (st.phase === 'play') {
        var m = st.deck[st.i], a = st.ans[st.i], good = st.ans.filter(function (x, j) { return x === st.deck[j].candidat; }).length;
        h = '<div class="row" style="justify-content:space-between"><span class="mono small">Proposition ' + (st.i + 1) + ' sur ' + st.deck.length + '</span><span class="mono small" style="background:#F1D54B;padding:6px 10px">' + good + ' bonne(s) réponse(s)</span></div>' +
          '<article class="card" style="transform:rotate(-.4deg);box-shadow:4px 5px 0 rgba(22,21,19,.2)"><p class="kicker">' + esc(m.theme_principal) + '</p><p style="margin:0;font-size:clamp(22px,3vw,32px);font-weight:600;line-height:1.3">« ' + esc(m.intitule) + ' »</p></article>' +
          '<div class="optgrid">' + shuffle(CANDS).map(function (c) { var cls = 'opt'; if (a) { if (c.id === m.candidat) cls += ' on'; } return '<button type="button" class="' + cls + '" data-c="' + c.id + '"' + (a ? ' disabled' : '') + '>' + esc(c.nom) + (a && c.id === a && a !== m.candidat ? ' — votre réponse' : '') + '</button>'; }).join('') + '</div>' +
          (a ? '<div class="srccard"><p style="margin:0;font-size:20px;font-weight:600">' + (a === m.candidat ? 'Bien vu.' : 'Non : c\'était ' + esc(CBYID[m.candidat].nom) + '.') + '</p>' + sourceCard(m.source_id, m.page_section) + '</div><button type="button" class="btn" data-a="next" style="align-self:flex-start">' + (st.i + 1 >= st.deck.length ? 'Récapitulatif →' : 'Suivante →') + '</button>' : '');
      } else {
        var g2 = st.ans.filter(function (x, j) { return x === st.deck[j].candidat; }).length;
        h = '<h1 style="font-size:clamp(34px,5vw,56px)">' + g2 + ' bonne(s) réponse(s) sur ' + st.deck.length + '</h1><table class="t"><tbody>' + st.deck.map(function (m, j) { return '<tr><td>' + (st.ans[j] === m.candidat ? '<span class="badge ok">Trouvé</span>' : '<span class="badge no">Manqué</span>') + '</td><td>« ' + esc(m.intitule) + ' »</td><td><strong>' + esc(CBYID[m.candidat].nom) + '</strong></td></tr>'; }).join('') + '</tbody></table><div class="row"><button type="button" class="btn" data-a="again">Rejouer</button><a class="btn ghost" href="mapping.html">Faire mon mapping</a></div>';
      }
      root.innerHTML = banner() + nav('jeu') + '<main class="narrow stack" style="padding:40px 32px 72px">' + h + '</main>' + foot();
    }
    root.addEventListener('click', function (e) {
      var el = e.target.closest('button'); if (!el) return;
      var a = el.getAttribute('data-a');
      if (a === 'start') st = { phase: 'play', deck: deal(), i: 0, ans: [] };
      else if (a === 'next') { if (st.i + 1 >= st.deck.length) st.phase = 'end'; else st.i++; }
      else if (a === 'again') st = { phase: 'intro', deck: [], i: 0, ans: [] };
      else if (el.hasAttribute('data-c')) st.ans[st.i] = el.getAttribute('data-c');
      else return;
      render();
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
        '<section class="wrap" style="padding:30px 32px 64px"><div class="cmpgrid c' + st.sel.length + '">' + st.sel.map(function (id) {
          var c = CBYID[id], ms = mesuresTheme(st.t).filter(function (m) { return m.candidat === id; });
          return '<article class="card"><h2 style="font-size:24px">' + esc(c.nom) + '</h2><p class="mono small muted" style="margin:0">' + esc(c.parti) + '</p>' + (ms.length ? ms.map(function (m) { return '<div class="mesure"><h3 style="font-size:18px">' + esc(m.intitule) + '</h3><p style="margin:0">' + esc(m.resume) + '</p><p class="mono small" style="margin:0">' + esc(m.chiffrage_candidat || 'non chiffrée') + '</p>' + sourceCard(m.source_id, m.page_section) + '</div>'; }).join('') : '<p class="empty">Pas de proposition relevée sur ce thème dans les documents publiés par le candidat à ce jour.</p>') + '</article>';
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
  function pageCandidats(root) {
    function cle(n) { var p = (n || '').split(' '); return p[p.length - 1]; }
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
      '<div class="candgrid">' + n1.map(function (c) { return '<a class="candcard" href="candidat.html?c=' + esc(c.id) + '">' + portrait(c) + '<span class="nm">' + esc(c.nom) + '</span><span class="mono small muted">' + esc(c.parti) + '</span></a>'; }).join('') + '</div>' +
      '<p style="margin:0;max-width:820px;line-height:1.6">' + esc(D.meta.regle) + '</p>' +
      '<div class="tablebox"><table class="t"><thead><tr><th>Candidat</th><th>Parti</th><th>Pourquoi il ou elle figure</th><th>Source</th></tr></thead><tbody>' +
      n1.map(function (c) { return '<tr><td><a class="candlink" href="candidat.html?c=' + esc(c.id) + '">' + portrait(c, 'xs') + '<strong>' + esc(c.nom) + '</strong></a></td><td>' + esc(c.parti) + '</td><td>' + esc(c.justification) + '</td><td>' + lien(c.source_critere, 'source') + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<h2 id="autres" class="big" style="font-size:32px;margin-top:26px">Autres candidats déclarés <span class="mono small muted">(' + n2.length + ')</span></h2>' +
      '<p style="margin:0;max-width:820px;line-height:1.6">Ils ne remplissent pas la règle à ce jour : leurs propositions ne sont pas encore analysées sur le site. Leur situation est réexaminée à chaque mise à jour, selon la même règle.</p>' +
      (n2.length ? '<div class="tablebox"><table class="t"><thead><tr><th>Candidat</th><th>Parti</th><th>Déclaré le</th><th>Pourquoi pas en détail</th><th>Source</th></tr></thead><tbody>' +
      n2.map(function (a) { return '<tr><td><strong>' + esc(a.nom) + '</strong></td><td>' + esc(a.parti) + '</td><td class="mono small">' + dfr(a.date_declaration) + '</td><td>' + esc(a.raison_non_retenu) + '</td><td>' + lien(a.source, 'déclaration') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="empty">Aucun pour l\'instant.</p>') +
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
      '<p style="margin:0;font-size:20px">' + esc(c.parti) + '</p>' +
      '<dl class="facts"><dt>Candidature déclarée</dt><dd>' + dfr(c.date_declaration) + (/^https?:/.test(c.source_declaration || '') ? ' · <a href="' + esc(c.source_declaration) + '" target="_blank" rel="noopener">source ↗</a>' : '') + '</dd>' +
      '<dt>Pourquoi il ou elle figure</dt><dd>' + esc(CRIT[c.critere] || c.critere) + ' : ' + esc(c.justification) + (/^https?:/.test(c.source_critere || '') ? ' · <a href="' + esc(c.source_critere) + '" target="_blank" rel="noopener">source ↗</a>' : '') + '</dd>' +
      (c.date_verification ? '<dt>Vérifié le</dt><dd class="mono small">' + dfr(c.date_verification) + '</dd>' : '') + '</dl>' +
      credit(c) + '</div></header>' +
      '<h2 class="big" style="font-size:32px;margin-top:18px">Propositions par thème</h2>' +
      '<p style="margin:0;max-width:820px;line-height:1.6">Mêmes règles pour tous : au plus cinq mesures par thème, d\'abord celles que le candidat met lui-même en avant. <a href="methode.html#selection">Comment nous choisissons</a>.</p>' +
      parTheme.map(function (x) {
        var t = x[0], ms = x[1];
        return '<section class="card" aria-label="' + esc(t) + '"><div class="row" style="justify-content:space-between"><h3 style="font-size:24px">' + esc(t) + '</h3><a class="mono small" href="theme.html?t=' + slug(t) + '">Tous les candidats sur ce thème →</a></div>' +
          (enCollecte(t) ? '<p class="mono small muted" style="margin:0">Collecte en cours.</p>' :
          ms.length ? totalLigne(c.id, t, ms.length) + ms.map(function (m) { return '<div class="mesure"><h4 style="margin:0;font-size:19px">' + esc(m.intitule) + '</h4><p style="margin:0;color:#3A3833">' + esc(m.resume) + '</p><div class="row"><span class="badge">Précision ' + esc(m.precision) + '</span><span class="badge">' + esc(m.chiffrage_candidat || 'non chiffrée') + '</span></div>' + sourceCard(m.source_id, m.page_section) + '</div>'; }).join('')
          : '<p class="empty">Pas de proposition relevée sur ce thème dans les documents publiés par le candidat à ce jour.</p>') + '</section>';
      }).join('') +
      '</main>' + foot();
  }

  /* ---------- méthode ---------- */
  function pageMethode(root) {
    root.innerHTML = banner() + nav('methode') + '<main class="narrow stack" style="padding:44px 32px 72px"><h1 style="font-size:clamp(40px,6vw,80px);font-weight:600">' + collage('MÉTHODE', 3) + '</h1>' +
      '<h2 style="font-size:28px">Qui figure sur le site</h2><p style="margin:0;font-size:18px;line-height:1.6">' + esc(D.meta.regle) + '</p>' +
      '<div class="tablebox"><table class="t"><thead><tr><th>Candidat</th><th>Parti</th><th>Critère</th><th>Source</th></tr></thead><tbody>' + CANDS.map(function (c) { return '<tr><td>' + esc(c.nom) + '</td><td>' + esc(c.parti) + '</td><td>' + esc(c.justification) + '</td><td>' + (/^https?:/.test(c.source_critere) ? '<a href="' + esc(c.source_critere) + '" target="_blank" rel="noopener">source ↗</a>' : esc(c.source_critere)) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<p style="margin:0;font-size:17px">La liste complète, avec les autres candidats déclarés et la raison pour laquelle ils ne sont pas couverts en détail : <a href="candidats.html">Les candidats →</a></p>' +
      '<h2 style="font-size:28px">Comment nous travaillons</h2><ul style="margin:0;padding-left:20px;line-height:1.7;font-size:17px"><li>Chaque proposition renvoie à son document d\'origine, à la page près, avec une copie archivée.</li><li>Version d\'essai : l\'étiquetage de chaque mesure (thème, publics concernés, précision) est proposé par une intelligence artificielle, puis vérifié et corrigé mesure par mesure par un journaliste, sur la source d\'origine. Une seconde relecture par un autre journaliste suivra. Seules les mesures vérifiées sont publiées.</li><li id="selection"><strong>Quelles mesures nous affichons.</strong> Pendant la version d\'essai, deux par candidat et par thème, choisies selon la même règle pour tous : d\'abord celles que le candidat met lui-même en avant (dossier de presse, synthèse, « mesures phares », discours de présentation) ; à défaut, les premières du chapitre consacré au thème, dans l\'ordre du document. Quand le programme en contient davantage, nous l\'indiquons.</li>' + (VOTES ? '<li>Les scrutins retenus sont choisis avant d\'examiner les votes, et sont les mêmes pour tous.</li>' : '<li>Version d\'essai : deux mesures par candidat et par thème, sur les 17 thèmes. Les votes des candidats parlementaires seront ajoutés ensuite, avec une mention explicite pour les candidats sans mandat.</li>') + '<li>Presse : Le Monde, Libération, Le Figaro, Les Échos, et les cellules de fact-checking. Liens et synthèses, jamais de reproduction.</li></ul>' +
      '<h2 id="confidentialite" style="font-size:28px">Confidentialité</h2><p style="margin:0;font-size:17px;line-height:1.6">Le mapping et le jeu fonctionnent entièrement dans votre navigateur : aucune réponse n\'est envoyée ni conservée. Seul le réglage « lecture à l\'aveugle » est mémorisé sur votre appareil.</p>' +
      '<h2 id="signaler" style="font-size:28px">Signaler une erreur</h2><p style="margin:0;font-size:17px">Écrivez à <a href="mailto:' + esc(D.meta.contact) + '">' + esc(D.meta.contact) + '</a> en indiquant la page et le passage concernés.</p></main>' + foot();
  }

  var root = document.getElementById('app');
  var pages = { index: pageIndex, theme: pageTheme, mapping: pageMapping, jeu: pageJeu, comparer: pageComparer, suivi: pageSuivi, methode: pageMethode, candidats: pageCandidats, candidat: pageCandidat };
  pages[document.body.getAttribute('data-page')](root);
  window.Coupures = { concerne: concerne, profileSet: profileSet };
})();
