/* Coupures — calculateur (bêta). Tout est calculé dans le navigateur ; rien n'est envoyé ni conservé.
   Chaque règle traduit UNE mesure publiée, « appliquée telle qu'annoncée ». Paramètres légaux : voir PARAM. */
(function () {
  'use strict';

  /* Paramètres légaux en vigueur, avec leur source (affichés sur la page). */
  var PARAM = {
    smicBrut: { v: 1867.02, l: 'Smic mensuel brut (temps plein) depuis le 1er juin 2026', src: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F2300' },
    smicNet: { v: 1477.93, l: 'Smic mensuel net estimé depuis le 1er juin 2026', src: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F2300' },
    csg: { v: 0.092, l: 'Taux de CSG sur les revenus d\'activité (9,2 %, sur 98,25 % du brut)', src: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F2971' },
    tva: { v: 0.20, l: 'TVA à 20 % sur toute la facture d\'électricité et de gaz depuis le 1er août 2025 (abonnement compris), et sur les carburants', src: 'https://www.energie-info.fr/fiche_pratique/cspe-ticgn-cta-tva-toutes-les-taxes-sur-ma-facture/' },
    abat: { v: 100000, l: 'Abattement en ligne directe, par enfant et par parent (100 000 €)', src: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F35794' }
  };
  /* Barème des droits de succession en ligne directe (art. 777 du CGI). */
  var BAREME = [[8072, .05], [12109, .10], [15932, .15], [552324, .20], [902838, .30], [1805677, .40], [Infinity, .45]];
  /* Âge légal actuel selon la date de naissance (service-public.gouv.fr, fiche F14043, vérifiée le 14/08/2026). */
  function ageLegal(an, mois) {
    if (an < 1961 || (an === 1961 && mois < 9)) return [62, 0];
    if (an === 1961) return [62, 3];
    if (an === 1962) return [62, 6];
    if (an < 1965 || (an === 1965 && mois <= 3)) return [62, 9];
    if (an === 1965) return [63, 0];
    if (an === 1966) return [63, 3];
    if (an === 1967) return [63, 6];
    if (an === 1968) return [63, 9];
    return [64, 0];
  }
  var RATIO = PARAM.smicNet.v / PARAM.smicBrut.v; /* rapport net / brut au Smic, utilisé pour estimer un brut */

  function droits(part, abat, bareme) {
    var base = Math.max(0, part - abat), d = 0, bas = 0;
    for (var i = 0; i < bareme.length && base > bas; i++) { var haut = bareme[i][0]; d += (Math.min(base, haut) - bas) * bareme[i][1]; bas = haut; }
    return d;
  }
  function eur(x) { return (Math.round(x)).toLocaleString('fr-FR') + ' €'; }
  function age(a) { return a[0] + ' ans' + (a[1] ? ' et ' + a[1] + ' mois' : ''); }
  function litres(p) { return p.km && p.conso ? p.km * p.conso / 100 : 0; }
  function salarie(p) { return p.statut === 'prive' || p.statut === 'public'; }
  function brut(p) { return p.net / RATIO; }

  /* Règles : r(p) renvoie { an: gain annuel en €, txt, formule } ou { age, txt, formule } ou { na: raison } */
  var R = {};
  function smic(cible, net) {
    return function (p) {
      if (!salarie(p)) return { na: 'Concerne les salariés.' };
      if (!p.smic) return { na: 'Concerne les salariés payés au Smic (cochez la case si c\'est votre cas).' };
      var g = net ? cible - PARAM.smicNet.v : (cible - PARAM.smicBrut.v) * RATIO;
      return { an: g * 12, txt: '+' + eur(g) + ' nets par mois', formule: net ? cible + ' € nets − Smic net actuel (' + eur(PARAM.smicNet.v) + ')' : '(' + cible + ' € − ' + eur(PARAM.smicBrut.v) + ' brut) × rapport net/brut au Smic' };
    };
  }
  R['MEL-013'] = smic(1700, true);
  R['GLU-006'] = smic(1600, true);
  R['DLF-012'] = smic(1600, true);
  R['ROU-003'] = smic(2200, false);
  function csg(p) {
    if (!salarie(p) || !p.net) return { na: 'Calculé pour les salariés et agents publics (indiquez votre salaire net).' };
    var g = brut(p) * 0.9825 * PARAM.csg.v;
    return { an: g * 12, txt: '+' + eur(g) + ' nets par mois', formule: 'brut estimé (' + eur(brut(p)) + ') × 98,25 % × 9,2 %' };
  }
  R['ZEM-009'] = csg;
  R['ATT-001'] = function (p) {
    var r = csg(p); if (r.na) return r;
    var g = Math.min(r.an / 12, 270);
    return { an: g * 12, txt: '+' + eur(g) + ' nets par mois', formule: r.formule + (r.an / 12 > 270 ? ', plafonné à 270 € (montant maximal annoncé)' : '') };
  };
  R['POL-006'] = function (p) {
    if (!salarie(p) || !p.net) return { na: 'Concerne les salariés (indiquez votre salaire net).' };
    if (brut(p) > 4500) return { an: 0, txt: 'Pas de hausse : salaire estimé au-delà de 4 500 € brut', formule: 'brut estimé ' + eur(brut(p)) };
    return { an: 3000, txt: '+250 € nets par mois', formule: 'montant fixe annoncé, jusqu\'à 4 500 € brut' };
  };
  R['PHI-021'] = function (p) { return p.enseignant && p.net ? { an: p.net * 0.20 * 12, txt: '+' + eur(p.net * 0.20) + ' nets par mois au terme du quinquennat', formule: 'salaire net × 20 % (hausse moyenne annoncée)' } : { na: 'Concerne les enseignants.' }; };
  R['VIL-019'] = function (p) { return p.enseignant && p.net ? { an: p.net * 0.10 * 12, txt: 'au moins +' + eur(p.net * 0.10) + ' nets par mois', formule: 'salaire net × 10 % (minimum annoncé)' } : { na: 'Concerne les métiers pédagogiques.' }; };
  R['LEP-020'] = function (p) { return p.statut === 'etudiant' ? { an: 105, txt: '105 € par an', formule: 'suppression de la CVEC (montant annoncé)' } : { na: 'Concerne les étudiants.' }; };
  R['MEL-025'] = function (p) {
    if (!p.seul) return { na: 'Montant annoncé pour une personne seule uniquement.' };
    var rev = p.net || 0;
    return rev < 1337 ? { an: (1337 - rev) * 12, txt: '+' + eur(1337 - rev) + ' par mois', formule: '1 337 € − vos revenus mensuels (' + eur(rev) + ')' } : { an: 0, txt: 'Pas de complément : revenus au-dessus de 1 337 €', formule: 'seuil annoncé : 1 337 € pour une personne seule' };
  };
  R['RET-011'] = function (p) {
    if (!p.enfants) return { na: 'Concerne les familles avec enfants mineurs.' };
    var n = p.enfants, m = 240 * n;
    return { an: m * 12, brutAnnonce: true, txt: eur(m) + ' par mois versés', formule: '240 € × ' + n + ' enfant(s). Montant versé, pas un gain net : la mesure remplace des prestations existantes qui ne sont pas détaillées.' };
  };
  R['RET-020'] = function (p) {
    if ((p.enfants || 0) < 3) return { na: 'Concerne les familles de trois enfants mineurs ou plus.' };
    return { an: 240 * 12, brutAnnonce: true, txt: '+240 € par mois pour le 3e enfant', formule: '480 € au lieu de 240 € pour le troisième enfant (montant versé)' };
  };
  /* énergie */
  R['LEP-001'] = function (p) {
    var f = (p.elec || 0) + (p.gaz || 0), c = p.prix ? litres(p) * p.prix : 0, k = 1 - 1.055 / 1.20;
    if (!f && !c) return { na: 'Indiquez vos factures d\'énergie ou votre consommation de carburant.' };
    var g = f * 12 * k + c * k;
    return { an: g, txt: eur(g) + ' par an', formule: '(factures annuelles + dépense de carburant) × (1 − 1,055 / 1,20), soit −12,1 % sur les montants TTC' };
  };
  R['DLF-011'] = function (p) { return p.gaz ? { an: p.gaz * 12 * 0.20, txt: eur(p.gaz * 12 * 0.20) + ' par an', formule: 'facture de gaz annuelle × 20 %' } : { na: 'Indiquez votre facture de gaz.' }; };
  R['ROU-005'] = function (p) {
    var f = (p.elec || 0) + (p.gaz || 0);
    return f ? { an: f * 12 * 0.30, txt: eur(f * 12 * 0.30) + ' par an', formule: '(électricité + gaz) annuels × 30 % (baisse annoncée)' } : { na: 'Indiquez vos factures d\'électricité ou de gaz.' };
  };
  function quarante(p) { var l = litres(p); return l ? { an: l * 0.40, txt: eur(l * 0.40) + ' par an', formule: Math.round(l) + ' litres par an × 0,40 €' } : { na: 'Indiquez vos kilomètres et votre consommation.' }; }
  R['DLF-010'] = quarante;
  R['ZEM-010'] = quarante;
  R['ROU-002'] = function (p) {
    var l = litres(p);
    if (!l) return { na: 'Indiquez vos kilomètres et votre consommation.' };
    if (!p.prix) return { na: 'Indiquez le prix que vous payez au litre.' };
    var g = l * Math.max(0, p.prix - 1.60);
    return { an: g, txt: eur(g) + ' par an', formule: Math.round(l) + ' litres × (' + p.prix.toFixed(2).replace('.', ',') + ' € − 1,60 €)' };
  };
  /* retraites : âge, pas d'euros */
  function depart(a, lib) { return function (p) { if (!p.an) return { na: 'Indiquez votre année de naissance.' }; return { age: a, txt: lib + ' ' + age(a), formule: 'âge actuel pour votre génération : ' + age(ageLegal(p.an, p.mois || 6)) }; }; }
  R['ROU-004'] = depart([60, 0], 'Départ à taux plein possible à');
  R['GLU-030'] = depart([62, 0], 'Âge légal ramené à');
  R['RET-034'] = depart([63, 0], 'Départ possible dès');
  R['PHI-033'] = depart([65, 0], 'Âge légal porté à');
  R['LIS-009'] = depart([65, 0], 'Âge légal porté à');
  R['RET-035'] = function (p) { return { age: [65, 0], txt: 'Taux plein automatique à 65 ans (67 ans aujourd\'hui)', formule: 'âge d\'annulation de la décote : 65 ans au lieu de 67' }; };
  /* successions */
  function succ(fn, form) {
    return function (p) {
      if (!p.patrimoine || !p.heritiers) return { na: 'Indiquez un patrimoine à transmettre et le nombre d\'enfants.' };
      var part = p.patrimoine / p.heritiers, avant = droits(part, PARAM.abat.v, BAREME) * p.heritiers, apres = fn(part, p) * p.heritiers;
      return { an: avant - apres, unique: true, txt: (avant - apres >= 0 ? eur(avant - apres) + ' de droits en moins' : eur(apres - avant) + ' de droits en plus') + ' pour vos enfants', formule: 'droits actuels ' + eur(avant) + ' → ' + eur(apres) + ' (' + form + ')' };
    };
  }
  R['RUF-002'] = succ(function (part) { return droits(part, 200000, BAREME.slice(0, 6).concat([[6000000, .45], [Infinity, .50]])); }, 'abattement de 200 000 €, taux de 50 % au-delà de 6 M€ ; assurance-vie et pacte Dutreil non pris en compte');
  R['VIL-022'] = function (p) {
    if (!p.patrimoine || !p.heritiers) return { na: 'Indiquez un patrimoine à transmettre et le nombre d\'enfants.' };
    var avant = droits(p.patrimoine / p.heritiers, PARAM.abat.v, BAREME) * p.heritiers, x = p.patrimoine;
    var apres = x <= 1e6 ? 0 : (Math.min(x, 5e6) - 1e6) * 0.50 + Math.max(0, x - 5e6) * 0.60;
    return { an: avant - apres, unique: true, txt: (avant - apres >= 0 ? eur(avant - apres) + ' de droits en moins' : eur(apres - avant) + ' de droits en plus') + ' pour vos enfants', formule: 'droits actuels ' + eur(avant) + ' → ' + eur(apres) + ' (exonération jusqu\'à 1 M€, 50 % de 1 à 5 M€, 60 % au-delà, appliqués à la succession entière : hypothèse, le seuil n\'est pas précisé par héritier)' };
  };

  /* Mesures simulables sans règle : raison affichée. */
  var NON = {
    'PHI-019': 'Montant par enfant ou par famille non précisé.',
    'RET-021': 'Répartition de la baisse selon le salaire non précisée.',
    'RET-028': 'Nécessite le calcul complet de l\'impôt sur le revenu (prévu avec le moteur fiscal).',
    'LEP-004': 'Nécessite le calcul complet de l\'impôt sur le revenu (prévu avec le moteur fiscal).',
    'RET-036': 'Dépend de l\'annualisation du temps de travail, non précisée.',
    'PHI-035': 'Dépend de l\'accord d\'entreprise.',
    'GLU-028': 'Seuil de revenus et montant de l\'aide non précisés.',
    'DLF-016': 'Dépend de l\'inflation future.'
  };

  window.CoupuresCalcul = { R: R, NON: NON, PARAM: PARAM, ageLegal: ageLegal, age: age, eur: eur };
})();
