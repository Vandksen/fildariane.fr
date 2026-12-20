// Contrôle des pages dans le navigateur, pour la routine (/routine-mini-outils), étape 12.
// À coller tel quel dans l'outil javascript_tool du navigateur intégré, sur une page du site servi
// en local (http://127.0.0.1:8765/…), suivi de : await controleNavigateur([ "fnp.html", … ])
// La liste des pages est celle de controle.json (champ « pages »), produit par controle-outils.js.
//
// Chaque page est chargée dans un cadre invisible de même origine, avec un espion posé avant tout
// script : erreurs JavaScript, promesses rejetées et console.error sont relevés. Les outils
// s'ouvrent déjà remplis de leur exemple : le calcul de départ est donc exercé au chargement.
// Limite connue : dans le cadre, location.href vaut « about:srcdoc ». Une erreur « Failed to
// construct 'URL' » vient de là (reglement-pcg.html) : revoir la page par une vraie navigation.
async function controleNavigateur(pages) {
  var attendre = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var espion = "<script>window.__err=[];" +
    "addEventListener('error',function(e){__err.push('erreur : '+(e.message||(e.target&&(e.target.src||e.target.href))||'ressource'))},true);" +
    "addEventListener('unhandledrejection',function(e){__err.push('promesse : '+(e.reason&&e.reason.message||e.reason))});" +
    "(function(){var ce=console.error;console.error=function(){__err.push('console : '+[].map.call(arguments,String).join(' '));ce.apply(console,arguments)}})();<\/script>";
  var res = [];
  for (var i = 0; i < pages.length; i++) {
    var p = pages[i], rep = await fetch(p, { cache: "no-store" });
    if (!rep.ok) { res.push({ page: p, statut: rep.status, erreurs: ["page non servie (HTTP " + rep.status + ")"] }); continue; }
    var html = await rep.text();
    var f = document.createElement("iframe");
    f.style.cssText = "position:fixed;left:0;top:0;width:1280px;height:900px;opacity:0;pointer-events:none";
    f.srcdoc = html.replace(/<head>/i, '<head><base href="' + location.origin + "/" + p + '">' + espion);
    document.body.appendChild(f);
    await new Promise(function (r) { f.onload = r; setTimeout(r, 8000); });
    await attendre(1500);
    var d = f.contentDocument, w = f.contentWindow;
    res.push({
      page: p,
      titre: ((d.querySelector("h1") || {}).textContent || "(pas de titre h1)").trim().slice(0, 60),
      texte: d.body ? d.body.innerText.length : 0,
      // Le message du service worker (refusé hors https) n'est pas un défaut de la page.
      erreurs: (w.__err || []).filter(function (e) { return !/service ?worker|fetching the script/i.test(e); })
    });
    f.remove();
  }
  return res;
}
