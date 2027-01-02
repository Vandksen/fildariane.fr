// Contrôles du moteur de comparaison de la rémunération du dirigeant.
// À lancer depuis la racine du dépôt : node scripts/controle-remuneration.js
// 1. Des égalités qui doivent toujours tenir (rien ne se perd entre la société, les caisses, l'État et le dirigeant).
// 2. Quelques montants recalculés à la main.
// 3. Les quatre hypothèses de la présentation Maison Herez (2023), affichées en regard pour comparer
//    les ordres de grandeur : les barèmes ont changé depuis, les montants ne peuvent pas être identiques.
"use strict";
var M = require("../remuneration-moteur.js");
// Les montants recalculés à la main ci-dessous l'ont été avec l'impôt sur les revenus de 2025 : ce barème est remis ici. Le barème en
// service (revenus de 2026) et le jeu 2027 sont vérifiés en fin de fichier.
var EN_SERVICE = { ir: M.BAREMES.ir, decote: M.BAREMES.decote, quotient: M.BAREMES.quotient };
M.BAREMES.ir = [[1160000, 0], [2957900, 1100], [8457700, 3000], [18191700, 4100], [Infinity, 4500]];
M.BAREMES.decote = { seul: 89700, couple: 148300, taux: 4525 };
M.BAREMES.quotient = { plafond: 180700 };
var echecs = 0;
function verifie(nom, obtenu, attendu) {
  var bon = obtenu === attendu;
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + obtenu + ", attendu " + attendu));
}
function euros(c) { return Math.round(c / 100).toLocaleString("fr-FR"); }
function hypotheses(enveloppe, imposition) {
  return { enveloppe: enveloppe * 100, base: 0, parts: 100, couple: false, autres: 0, imposition: imposition || "pfu", isReduit: false };
}

// --- 1. Égalités ---
[80000, 200000, 500000, 2000000].forEach(function (e) {
  ["sas", "sarl"].forEach(function (forme) {
    [0, 37, 100].forEach(function (part) {
      var p = hypotheses(e), s = M.scenario(forme, part, p);
      verifie(forme + " " + e + " € à " + part + " % : net + cotisations + IS + PS + IR = enveloppe",
              s.net + s.cotisations + s.is + s.ps + s.ir, p.enveloppe);
    });
  });
});
var b = M.bulletinPourCout(8000000);
verifie("SAS : le brut trouvé coûte 80 000 € à un centime près", 8000000 - b.cout <= 1 && b.cout <= 8000000, true);

// --- 2. Montants recalculés à la main ---
verifie("Assiette TNS de 80 000 € : 74 %", M.assietteTNS(8000000), 5920000);
verifie("Assiette TNS de 300 000 € : abattement plafonné à 130 % du PASS", M.assietteTNS(30000000), 30000000 - 6247800);
var c = M.cotisationsTNS(5920000);
verifie("Retraite de base sur 59 200 € : 17,87 % du PASS + 0,72 % au-delà", c.retraiteBase, 858832 + 8021);
verifie("Retraite complémentaire sur 59 200 € : 8,10 % du PASS + 9,10 % au-delà", c.retraiteCompl, 389286 + 101374);
verifie("Allocations familiales à 125 % du PASS : taux de 1,55 %", M.cotisationsTNS(6007500).af, 93116);
verifie("Maladie à 3 PASS : 8,50 %", M.cotisationsTNS(14418000).maladie, 1225530);
verifie("Impôt sur le revenu, 50 000 € imposables, 1 part", M.impotRevenu(5000000, 100), 810399);
verifie("Impôt sur les sociétés, 100 000 € au taux réduit", M.impotSocietes(10000000, true), 637500 + 1437500);
// Revenu de référence 375 000 € : minimum de 20 % = 75 000 €, déjà payés 48 000 + 3 750 €, reste 23 250 €.
// (La valeur attendue avant décembre 2026 oubliait cette contribution différentielle.)
verifie("Tout dividendes SAS, 500 000 € : PFU, prélèvements sociaux et contributions sur les hauts revenus",
        M.scenario("sas", 0, hypotheses(500000)).net, 37500000 - 4800000 - 6975000 - 375000 - 2325000);

var sansSeuil = M.scenario("sarl", 0, hypotheses(80000)), sousSeuil = hypotheses(80000);
sousSeuil.base = 100000000;   // 10 % de 1 000 000 € : tout le dividende reste sous le seuil
verifie("SARL tout en dividendes : cotisations liées aux dividendes = total moins les minimales",
        sansSeuil.cotisationsDividendes, sansSeuil.cotisations - M.cotisationsTNS(0).total);
verifie("SARL, dividendes sous le seuil de 10 % : aucune cotisation liée aux dividendes", M.scenario("sarl", 0, sousSeuil).cotisationsDividendes, 0);
verifie("SAS : aucune cotisation liée aux dividendes", M.scenario("sas", 0, hypotheses(80000)).cotisationsDividendes, 0);

var pf = M.scenario("sarl", 40, hypotheses(80000, "pfu")), ba = M.scenario("sarl", 40, hypotheses(80000, "bareme"));
verifie("« mieux » retient le moins élevé du forfait et du barème", M.scenario("sarl", 40, hypotheses(80000, "mieux")).ir, Math.min(pf.ir, ba.ir));

// --- 2 bis. Décote, quotient familial, droits acquis, réserve et revenu visé ---
verifie("Décote, personne seule : impôt de 1 000 € ramené à 1 000 − (897 − 452,50)", M.impotRevenu(1160000 + 909091, 100), 100000 - (89700 - 45250));
verifie("Pas de décote au-delà de 1 982 € d'impôt", M.impotRevenu(5000000, 100), 810399);
// Décote limitée à l'impôt : la formule (affichée dans la piste) et le montant retenu sont tous deux rendus.
var dl = M.impotDetail(1160000 + 137982, 100);
verifie("Décote limitée : impôt au barème de 151,78 €", dl.brut, 15178);
verifie("Décote limitée : formule 897 − 151,78 × 45,25 % = 828,32", dl.decoteFormule, 82832);
verifie("Décote limitée : montant retenu 151,78, impôt nul", dl.decote === 15178 && dl.impot === 0, true);
var dn = M.impotDetail(1160000 + 909091, 100);
verifie("Décote non limitée : la formule est le montant retenu", dn.decoteFormule, dn.decote);
var qf = M.impotDetail(10000000, 300, true);
verifie("Quotient familial plafonné : 2 demi-parts, avantage limité à 3 614 €", qf.impot, qf.sansDemiParts - 361400);
var salarie = M.repartition("sas", M.bulletin(4806000).cout, hypotheses(200000), 0);
verifie("SAS, salaire brut au plafond : 4 trimestres", salarie.droits.trimestres, 4);
verifie("SAS, salaire brut au plafond : pension de base 48 060 × 50 % × 4 / 172", salarie.droits.pensionBase, Math.round(4806000 * 0.5 * 4 / 172));
verifie("SAS, salaire brut au plafond : points 48 060 × 6,20 % / 20,1877", Math.round(salarie.droits.points * 100), Math.round(297972 / 20.1877));
verifie("SAS, salaire brut de 7 211 € : 3 trimestres", M.repartition("sas", M.bulletin(721100).cout, hypotheses(200000), 0).droits.trimestres, 3);
verifie("SARL sans rémunération ni dividende soumis : la cotisation minimale valide 3 trimestres", M.repartition("sarl", 0, sousSeuil, 0).droits.trimestres, 3);
verifie("SARL, indemnité journalière au plafond : 48 060 / 730", M.repartition("sarl", 10000000, hypotheses(200000), 0).droits.ij, 6584);
[["sas", 3000000], ["sarl", 5000000]].forEach(function (x) {
  var p = hypotheses(80000), s = M.repartition(x[0], x[1], p, 1000000);
  verifie(x[0] + " avec 10 000 € laissés dans la société : net + cotisations + IS + PS + IR + réserve = enveloppe",
          s.net + s.cotisations + s.is + s.ps + s.ir + s.reserve, p.enveloppe);
});
var vise = hypotheses(80000, "mieux"); vise.cible = 3600000;
var etudeVisee = M.etude(vise);
["sas", "sarl"].forEach(function (f) {
  M.STRATEGIES.forEach(function (st) {
    var s = etudeVisee[f].scenarios[st.cle];
    verifie(f + ", 36 000 € visés, « " + st.nom + " » : cible atteinte, au centime si un dividende est versé",
            s.atteint && (s.net === 3600000 || (s.dividende === 0 && s.net > 3600000) || s.net - 3600000 < 100), true);
  });
  verifie(f + ", 36 000 € visés : le moindre coût laisse au moins autant que les deux autres scénarios, en valeur nette, à 100 € près",
          etudeVisee[f].scenarios.net.reserveNette + 10000 >= Math.max(etudeVisee[f].scenarios.trimestres.reserveNette, etudeVisee[f].scenarios.plafond.reserveNette), true);
  M.STRATEGIES.forEach(function (st) {
    var s = etudeVisee[f].scenarios[st.cle];
    verifie(f + ", « " + st.nom + " » : valeur nette de la réserve = revenu si tout est distribué − revenu retenu, et inférieure à la réserve",
            s.reserveNette === s.netToutDistribue - s.net && s.reserveNette <= s.reserve, true);
  });
  verifie(f + " : « quatre trimestres » valide 4 trimestres", etudeVisee[f].scenarios.trimestres.droits.trimestres, 4);
  verifie(f + " : « jusqu'au plafond » atteint le plafond", etudeVisee[f].scenarios.plafond.droits.auPlafond, true);
});
var libre = M.etude(hypotheses(80000, "mieux"));
["sas", "sarl"].forEach(function (f) {
  var max = 0;
  libre[f].points.forEach(function (s) { max = Math.max(max, s.net); });
  verifie(f + " : « maximum de net » fait au moins aussi bien que tous les points de la courbe, à 100 € près", libre[f].scenarios.net.net >= max - 10000, true);
});

// --- 2 ter. Corrections du second audit ---
// Deux stratégies qui retiennent le même point gardent chacune leur nom.
var petit = M.etude({ enveloppe: 2000000, base: 100000, parts: 100, couple: false, autres: 0, imposition: "mieux", isReduit: true, tauxAccidents: 100 });
verifie("SARL 20 000 € : « maximum de net » et « quatre trimestres » sont deux objets distincts", petit.sarl.scenarios.net !== petit.sarl.scenarios.trimestres, true);
verifie("SARL 20 000 € : chaque scénario garde son nom", petit.sarl.scenarios.net.nom + " / " + petit.sarl.scenarios.trimestres.nom, "Maximum de net / Quatre trimestres");
// Réserve classée en valeur nette : SASU 120 000 €, couple, 3 parts, 4 000 € par mois visés.
var sasu = { enveloppe: 12000000, base: 0, parts: 300, couple: true, autres: 0, imposition: "mieux", isReduit: true, tauxAccidents: 100, cible: 4800000 };
var es = M.etude(sasu);
verifie("SASU 120 000 €, 4 000 € visés : la SARL garde plus en brut, la SAS plus en valeur nette",
        es.sarl.scenarios.net.reserve > es.sas.scenarios.net.reserve && es.sas.scenarios.net.reserveNette > es.sarl.scenarios.net.reserveNette, true);
// Cotisations sur dividendes prises en charge par la société : rien ne se perd, et l'optimum bouge à peine.
[[6000000, 100000], [25000000, 6000000]].forEach(function (x) {
  var p = { enveloppe: x[0], base: x[1], parts: 100, couple: false, autres: 0, imposition: "mieux", isReduit: true };
  var q = {}; for (var k in p) q[k] = p[k]; q.cotisDivSociete = true;
  var s = M.repartition("sarl", Math.round(x[0] * 0.6), q, 0);
  verifie("SARL " + euros(x[0]) + " €, prise en charge par la société : net + cotisations + IS + PS + IR = enveloppe", s.net + s.cotisations + s.is + s.ps + s.ir, x[0]);
  verifie("SARL " + euros(x[0]) + " €, prise en charge : elle couvre les cotisations au-delà de celles de la rémunération décidée, à 1 € près",
          Math.abs(s.priseEnCharge - (s.cotisations - M.cotisationsTNS(M.assietteTNS(s.cout - s.priseEnCharge)).total)) <= 100, true);
  var ecart = M.etude(p).sarl.scenarios.net.net - M.etude(q).sarl.scenarios.net.net;
  verifie("SARL " + euros(x[0]) + " € : prise en charge ou non, l'optimum diffère de moins de 100 € (c'est un complément de rémunération)", Math.abs(ecart) < 10000, true);
});
// Prévoyance des cadres facultative ; CSG sur la contribution patronale de prévoyance.
var avec = M.bulletin(4806000), sans = M.bulletin(4806000, undefined, true);
verifie("SAS au plafond : la prévoyance coûte 1,50 % du PASS à la société", avec.patronales - sans.patronales, 72090);
verifie("SAS au plafond : CSG et CRDS sur la contribution de prévoyance, 9,70 %", avec.csg - sans.csg, 6993);
// Scénario dominé et seuil de 100 €.
var grand = M.etude({ enveloppe: 25000000, base: 6000000, parts: 100, couple: false, autres: 0, imposition: "mieux", isReduit: true, tauxAccidents: 100 });
verifie("SARL 250 000 € : « jusqu'au plafond » est dominé", grand.sarl.scenarios.plafond.domineePar, "net");
var eurl = M.etude({ enveloppe: 6000000, base: 100000, parts: 100, couple: false, autres: 0, imposition: "mieux", isReduit: true, tauxAccidents: 100 });
verifie("SAS 60 000 € : le maximum de net retient tout en dividendes, l'optimum exact rapportant moins de 100 €",
        eurl.sas.scenarios.net.cout === 0 && eurl.sas.scenarios.net.ecartOptimum < 10000, true);

// Suivi de la tranche marginale.
var t1 = M.trancheDetail(2604242, 100);
verifie("Tranche : 26 042,42 € pour 1 part, tranche à 11 %, 3 536,58 € avant 30 %", [t1.taux, t1.marge, t1.suivant].join("/"), "1100/353658/3000");
var t2 = M.trancheDetail(6000000, 250);
verifie("Tranche : 60 000 € pour 2,5 parts, fin de la tranche à 11 % à 29 579 € × 2,5", t2.haut + "/" + t2.marge, "7394750/1394750");
verifie("Tranche : 300 000 €, dernière tranche, pas de marge", [M.trancheDetail(30000000, 100).taux, M.trancheDetail(30000000, 100).marge].join("/"), "4500/");
verifie("Tranche : revenu pile à la borne, reste dans la tranche avec une marge nulle", M.trancheDetail(2957900, 100).taux + "/" + M.trancheDetail(2957900, 100).marge, "1100/0");
var rt = M.repartition("sas", 4000000, { enveloppe: 8000000, base: 0, parts: 100, couple: false, autres: 0, imposition: "mieux", isReduit: true, tauxAccidents: 100 }, 0);
verifie("Répartition : la tranche suivie est celle du taux marginal", rt.tranche.taux, rt.tmi);

// Tranche avec quotient familial plafonné : elle doit être la pente réelle de l'impôt, de part et d'autre de chaque borne.
var tp = M.trancheDetail(10000000, 400, true);
verifie("Tranche : couple, 4 parts, 100 000 €, quotient plafonné, 30 %", tp.taux + "/" + tp.plafonne, "3000/true");
verifie("Tranche : 1 000 € de plus coûtent bien 300 €", M.impotRevenu(10100000, 400, true) - M.impotRevenu(10000000, 400, true), 30000);
[[150, false], [250, false], [250, true], [300, true], [400, true], [600, true], [2000, true], [2000, false]].forEach(function (x) {
  var faux = 0, r;
  for (r = 5000000; r < 300000000; r += 1234567) {
    var t = M.trancheDetail(r, x[0], x[1]), d0 = M.impotDetail(r, x[0], x[1]);
    if (d0.decote || (t.marge !== null && t.marge < 100000)) continue;
    if (Math.abs(M.impotRevenu(r + 100000, x[0], x[1]) - d0.impot - t.taux * 10) > 2) faux++;
    if (t.suivant !== null && t.suivant <= t.taux) faux++;
  }
  verifie("Tranche : " + x[0] / 100 + " parts" + (x[1] ? ", couple" : "") + ", le taux est la pente réelle de l'impôt", faux, 0);
});

// Contributions sur les hauts revenus. Exemple du BOFiP (BOI-IR-CDHR-10, § 380), sans l'enfant à charge
// (1 500 € de majoration, non saisi dans l'outil) : 31 074 + 1 500 €.
verifie("Contribution différentielle : exemple du BOFiP", M.differentielle(74000000, 9460100, 832500, true).montant, 3107400 + 150000);
verifie("Contribution différentielle : rien au seuil de 250 000 €", M.differentielle(25000000, 0, 0, false).montant, 0);
verifie("Contribution différentielle : décote à 300 000 €, 82,5 % de 50 000 €", M.differentielle(30000000, 3840000, 150000, false).montant, 4125000 - 3840000 - 150000);
var pc = { enveloppe: 50000000, base: 0, parts: 100, couple: false, autres: 0, imposition: "mieux", isReduit: true, tauxAccidents: 100 };
var tb = M.repartition("sas", 0, Object.assign({}, pc, { imposition: "bareme" }), 0);
verifie("Dividendes au barème : CSG déductible retirée du revenu fiscal de référence, (379 250 − 25 789 − 250 000) × 3 %", tb.cehr, 310383);
verifie("Dividendes au forfait : contribution différentielle de 23 428,50 €", M.repartition("sas", 0, Object.assign({}, pc, { imposition: "pfu" }), 0).cdhr, 2342850);

// SARL, prise en charge par la société : les points sont recalculés à partir de la rémunération décidée.
[[4500000, 3000000], [8000000, 0], [15000000, 0]].forEach(function (x) {
  var q = { enveloppe: x[0], base: 1000000, parts: 100, couple: false, autres: x[1], imposition: "mieux", isReduit: true, cotisDivSociete: true };
  var an = M.analyse("sarl", q), net = an.scenarios.net, max = 0, plafond = null, c, s;
  for (c = 0; c <= x[0]; c += 10000) {
    s = M.repartition("sarl", c, q, 0);
    max = Math.max(max, s.net);
    if (!plafond && s.droits.auPlafond) plafond = s;
  }
  verifie("SARL " + euros(x[0]) + " € : le maximum de net est à moins de 100 € du balayage", net.net > max - 10000 - 100, true);
  if (net.optimum) verifie("SARL " + euros(x[0]) + " € : l'écart annoncé avec l'optimum est celui des montants affichés", net.optimum.net - net.net, net.ecartOptimum);
  else verifie("SARL " + euros(x[0]) + " € : l'optimum est celui du balayage, à 1 € près", net.net >= max - 100, true);
  if (plafond) verifie("SARL " + euros(x[0]) + " € : « jusqu'au plafond » est le plus petit coût, à 10 € près", an.scenarios.plafond.cout <= plafond.cout + 1000, true);
});

// Plan d'épargne retraite individuel.
verifie("PER, président : plancher de 10 % du PASS 2025", M.plafondPER("sas", 1000000), 471000);
verifie("PER, président : 10 % de 60 000 €", M.plafondPER("sas", 6000000), 600000);
verifie("PER, président : plafonné à 10 % de 8 PASS 2025", M.plafondPER("sas", 50000000), 3768000);
verifie("PER, gérant : 10 % de 60 000 € + 15 % de (60 000 € − 48 060 €)", M.plafondPER("sarl", 6000000), 600000 + 179100);
verifie("PER, gérant : plancher de 10 % du PASS 2026", M.plafondPER("sarl", 1000000), 480600);
verifie("PER, gérant : plafonné à 8 PASS (10 % de 8 PASS + 15 % de 7 PASS)", M.plafondPER("sarl", 100000000), 3844800 + 5046300);
var pPer = { enveloppe: 12000000, base: 0, parts: 100, couple: false, autres: 0, imposition: "mieux", isReduit: true, tauxAccidents: 100, per: 300000 };
["sas", "sarl"].forEach(function (forme) {
  var sp = M.repartition(forme, 7000000, pPer, 0), s0 = M.repartition(forme, 7000000, Object.assign({}, pPer, { per: 0 }), 0);
  verifie("PER " + forme + " : net + cotisations + IS + PS + IR + versement = enveloppe", sp.net + sp.cotisations + sp.is + sp.ps + sp.ir + sp.per.versement, pPer.enveloppe);
  verifie("PER " + forme + " : 3 000 € versés, déductibles en entier, l'impôt baisse de l'économie annoncée", [sp.per.deductible, s0.ir - sp.ir].join("/"), [300000, sp.per.economie].join("/"));
  // Gérant (art. 154 bis) : le versement réduit aussi la déduction de 10 %, le revenu imposable ne baisse que de 90 % du versement.
  verifie("PER " + forme + " : baisse du revenu imposable", s0.imposable - sp.imposable, sp.bareme === s0.bareme ? (forme === "sarl" ? 270000 : 300000) : s0.imposable - sp.imposable);
  var t = sp.per.versTranche;
  if (t && t.dansPlafond) {
    var sT = M.repartition(forme, 7000000, Object.assign({}, pPer, { per: t.total }), 0);
    verifie("PER " + forme + " : le versement suggéré ramène à la tranche à " + t.taux / 100 + " %", sT.tranche.taux, t.taux);
  }
});
// Suggestion dans le plafond : président à 150 000 € de salaire, tranche à 30 % près de son début.
var pHaut = { enveloppe: 20000000, base: 0, parts: 100, couple: false, autres: 0, imposition: "mieux", isReduit: true, tauxAccidents: 100, per: 0 };
var sh = M.repartition("sas", 6000000, pHaut, 0), vt = sh.per.versTranche;
verifie("PER : une suggestion existe pour quitter la tranche à " + sh.tranche.taux / 100 + " %", !!vt, true);
if (vt) {
  var sh2 = M.repartition("sas", 6000000, Object.assign({}, pHaut, { per: vt.total }), 0);
  verifie("PER : le versement suggéré (" + euros(vt.total) + " €) fait passer à la tranche annoncée", sh2.tranche.taux, vt.taux);
  verifie("PER : l'économie annoncée est celle du calcul complet", sh.ir - sh2.ir, vt.economie);
}
var pGros = Object.assign({}, pPer, { per: 10000000 }), sg = M.repartition("sas", 7000000, pGros, 0);
verifie("PER : au-delà du plafond, le versement n'est déductible qu'à hauteur du plafond", sg.per.deductible, sg.per.plafond);

// Gérant à 90 000 € de rémunération, 6 000 € versés : retrait avant la déduction de 10 % (BOI-RSA-GER-20, § 10 et 220).
var pGer = { enveloppe: 9000000, base: 1000000, parts: 100, couple: false, autres: 0, imposition: "pfu", isReduit: true, per: 600000 };
var sGer = M.repartition("sarl", 9000000, pGer, 0);
verifie("PER, gérant : plafond / économie / revenu imposable / impôt", [sGer.per.plafond, sGer.per.economie, sGer.imposable, sGer.ir].join("/"), "708796/162000/5178784/864034");
var tGer = sGer.per.versTranche, sGer2 = M.repartition("sarl", 9000000, Object.assign({}, pGer, { per: 0 }), 0), tGer2 = sGer2.per.versTranche;
[[sGer, tGer], [sGer2, tGer2]].forEach(function (x) {
  // Déduction inchangée au plafond près : on revérifie le versement suggéré à la main (90 % du versement ramène au début de la tranche).
  verifie("PER, gérant : versement suggéré = plus petit versement qui ramène au début de la tranche",
          Math.abs(Math.round((x[0].imposableRemuneration - x[1].total) * 0.9) - x[0].tranche.bas) <= 1, true);
});
// Autres revenus de 250 000 € : (250 000 + 51 787,84 − 250 000) × 3 % = 1 553,64 € ; avec les 6 000 € réintégrés, 1 715,64 €.
verifie("PER, gérant : contribution exceptionnelle sans réintégration du versement", M.repartition("sarl", 9000000, Object.assign({}, pGer, { autres: 25000000 }), 0).cehr, 155364);
verifie("PER, gérant : même versement total suggéré avec ou sans versement déjà fait", tGer.total, tGer2.total);
// Contribution sur les hauts revenus : le versement du gérant (art. 154 bis) réduit le revenu de référence, celui du président non.
var pHr = { enveloppe: 80000000, base: 0, parts: 100, couple: false, autres: 0, imposition: "pfu", isReduit: false, tauxAccidents: 100, per: 1000000 };
["sarl", "sas"].forEach(function (forme) {
  var avec = M.repartition(forme, 80000000, pHr, 0), sans = M.repartition(forme, 80000000, Object.assign({}, pHr, { per: 0 }), 0);
  verifie("PER " + forme + " : baisse du revenu de référence", sans.cdhrDetail.reference - avec.cdhrDetail.reference, forme === "sarl" ? 1000000 : 0);
});

// Président, coût demandé entre 66 852,42 € (brut de 48 060,00 €) et 66 953,36 € (brut de 48 060,01 €, contribution
// d'équilibre technique due sur tout le salaire) : aucun brut n'a ce coût, le reste va au bénéfice et non aux cotisations.
var pCet = { enveloppe: 8000000, base: 0, parts: 100, couple: false, autres: 0, imposition: "mieux", isReduit: true, tauxAccidents: 100 };
[6685242, 6690242, 6695335].forEach(function (cout) {
  var s = M.repartition("sas", cout, pCet, 0);
  verifie("SAS, coût demandé " + cout / 100 + " € : brut / part patronale / cotisations / coût / bénéfice",
          [s.brut, s.detail.patronales, s.cotisations, s.cout, s.is + s.dividende].join("/"), "4806000/1879242/2888971/6685242/1314758");
  verifie("SAS, coût demandé " + cout / 100 + " € : net + cotisations + IS + PS + IR = enveloppe", s.net + s.cotisations + s.is + s.ps + s.ir, pCet.enveloppe);
});
verifie("SAS, premier coût au-dessus du plafond : brut de 48 060,01 €", M.repartition("sas", 6695336, pCet, 0).brut, 4806001);
var ecartMax = 0;
for (var coutTest = 0; coutTest <= 60000000; coutTest += 98765) {
  var sTest = M.repartition("sas", coutTest, Object.assign({}, pCet, { enveloppe: 60000000 }), 0);
  ecartMax = Math.max(ecartMax, sTest.detail.patronales - sTest.detail.lignes.reduce(function (t, x) { return t + x.patronale; }, 0));
}
verifie("SAS : la part patronale ne s'écarte des lignes du bulletin que de l'arrondi (17 centimes au plus)", ecartMax <= 17, true);
verifie("SAS 900 000 €, PER 20 000 €, « jusqu'au plafond » : cotisations d'un brut de 48 060 €",
        M.analyse("sas", Object.assign({}, pCet, { enveloppe: 90000000, per: 2000000 })).scenarios.plafond.cotisations, 2888971);

// Indemnité journalière du président : elle part du salaire mensuel arrondi au centime, comme sa piste de calcul.
[[2441488, 203457, 3344], [2442944, 203579, 3347]].forEach(function (c) {
  var d = M.droits({ forme: "sas", brut: c[0], assiette: 0 });
  verifie("SAS, brut " + c[0] / 100 + " € : salaire mensuel retenu / indemnité journalière", d.salaireIj + "/" + d.ij, c[1] + "/" + c[2]);
});

// --- Barème en service : revenus de 2026, puis année 2027 estimée ---
Object.assign(M.BAREMES, EN_SERVICE);
verifie("Impôt, revenus de 2026, 50 000 €, 1 part : 18 375 × 11 % + 19 770 × 30 %", M.impotRevenu(5000000, 100), 202125 + 593100);
verifie("Impôt, revenus de 2026 : rien jusqu'à 11 855 €", M.impotRevenu(1185500, 100), 0);
verifie("Décote, revenus de 2026 : impôt de 1 000 € ramené à 1 000 − (915 − 452,50)", M.impotRevenu(1185500 + 909091, 100), 100000 - (91500 - 45250));
verifie("Décote du couple, revenus de 2026", M.BAREMES.decote.couple, 151300);
var avant27 = M.scenario("sarl", 100, hypotheses(100000)).net;
verifie("Année 2027 : la page reçoit la réserve à afficher", /estimation/i.test(M.choisitAnnee(2027)), true);
verifie("Année 2027 : maladie patronale de 12,93 %, puis 13 % au retour en 2026", [M.BAREMES.salarie.lignes[0][2], M.choisitAnnee(2026), M.BAREMES.salarie.lignes[0][2], M.choisitAnnee(2027) ? 1 : 0].join("/"), "1293//1300/1");
verifie("Année 2027 : plafond, plafond d'avant, Smic", [M.BAREMES.annee, M.BAREMES.pass, M.BAREMES.per.passPrecedent, M.BAREMES.smic].join("/"), "2027/4890000/4806000/1251");
var s27 = M.scenario("sarl", 100, hypotheses(100000));
verifie("Année 2027 : net + cotisations + IS + PS + IR = enveloppe", s27.net + s27.cotisations + s27.is + s27.ps + s27.ir, 10000000);
verifie("Retour à 2026 : aucune réserve, mêmes montants", M.choisitAnnee("") + M.scenario("sarl", 100, hypotheses(100000)).net, String(avant27));

// --- 3. Hypothèses de la présentation (1 part, pas d'autre revenu, impôt sur les sociétés à 25 %,
// dividendes imposés au plus favorable du forfait et du barème) ---
var REFERENCE = {   // revenu disponible puis cotisation retraite, valeurs 2023 de la présentation
  80000: [[39400, 16000], [45300, 0], [46000, 12000], [43000, 11000]],
  200000: [[86800, 39700], [105000, 0], [104200, 20100], [101900, 17200]],
  500000: [[183700, 95700], [258750, 0], [232100, 23600], [266107, 23100]],
  2000000: [[731400, 123900], [1002500, 0], [842500, 31300], [1071300, 28900]]
};
console.log("\nCoût entreprise | mode | disponible 2026 (présentation 2023) | retraite 2026 (présentation 2023)");
Object.keys(REFERENCE).forEach(function (e) {
  var etude = M.etude(hypotheses(Number(e), "mieux"));
  etude.modes.forEach(function (m, i) {
    console.log([euros(e * 100), m.nom, euros(m.s.net) + " (" + REFERENCE[e][i][0].toLocaleString("fr-FR") + ")",
                 euros(m.s.retraite) + " (" + REFERENCE[e][i][1].toLocaleString("fr-FR") + ")"].join(" | "));
  });
  ["sas", "sarl"].forEach(function (f) {
    console.log("  " + f.toUpperCase() + " : " + M.STRATEGIES.map(function (st) {
      var s = etude[f].scenarios[st.cle];
      return st.nom + " " + s.part.toFixed(1) + " % -> " + euros(s.net) + " (" + s.droits.trimestres + " trim., pension " + euros(s.droits.pension) + ")";
    }).join(" ; "));
  });
});

console.log(echecs ? "\n" + echecs + " contrôle(s) en échec" : "\nTous les contrôles passent");
process.exit(echecs ? 1 : 0);
