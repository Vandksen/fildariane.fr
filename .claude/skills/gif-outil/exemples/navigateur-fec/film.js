// Film continu du Navigateur de comptabilité : états capturés un à un, curseur animé ajouté au montage (montage.py).
const {chromium}=require("playwright"),fs=require("fs"),{execFileSync}=require("child_process");
const URLS=process.argv[2]||"http://127.0.0.1:8772/",S=process.argv[3]||__dirname+"/im",FAB=require(process.argv[4]||__dirname+"/../../../../../minotaure-demo.js");
const W=1100,H=616,Z=1000/W;let nb=0,x=700,y=330,etape=0,touche="",frames=[],bandes=[];
const NOM="SAS MIRABELLE ENTREPRISE";
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:W,height:H},deviceScaleFactor:Z,locale:"fr-FR",serviceWorkers:"block",acceptDownloads:true,permissions:["clipboard-read","clipboard-write"],reducedMotion:"reduce"});
await c.route(u=>!String(u).startsWith("http://127.0.0.1"),r=>r.abort());
await c.addInitScript(()=>{try{sessionStorage["fil-ariane-chargement-vu"]="1";localStorage["fil-ariane-chrome-jamais"]="1";localStorage["mini-outils-avis"]=JSON.stringify({"navigateur-fec.html":{reponse:"",le:"2026-01-01"}});}catch(e){}Element.prototype.requestFullscreen=undefined;});
const p=await c.newPage(),err=[];p.on("pageerror",e=>err.push(e.message));
await p.goto(URLS+"navigateur-fec.html");await p.waitForTimeout(900);const r=p.getByRole("button",{name:"Refuser"});if(await r.count())await r.first().click();
await p.addStyleTag({content:"#message-bref{visibility:hidden!important} *{caret-color:transparent!important} ::-webkit-scrollbar{width:9px}"});
const cap=async(q=p)=>{const f="s"+String(++nb).padStart(3,"0")+".png";await q.screenshot({path:S+"/"+f});return f};
let img;const pose=(ms,o={})=>frames.push({img,x:x*Z,y:y*Z,bande:etape+"|"+touche,ms,...o});
const etat=async(ms,att=60)=>{await p.waitForTimeout(att);img=await cap();pose(ms)};
const dit=(t,s)=>{etape=bandes.push([t,s||""])-1;touche=""};
const va=async(sel,o={})=>{const e=typeof sel==="string"?p.locator(sel).first():sel;const r=await e.boundingBox();const X=r.x+Math.min(r.width*(o.fx||.5),o.max||9999),Y=r.y+r.height*(o.fy||.55),n=Math.max(8,Math.min(16,Math.round(Math.hypot(X-x,Y-y)/38))),a=x,d=y;
 for(let i=1;i<=n;i++){const t=i/n,k=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;x=a+(X-a)*k;y=d+(Y-d)*k;pose(40)}await p.mouse.move(X,Y);await etat(o.pause||160)};
const clic=async(ms=500,att=180)=>{pose(60,{clic:1});pose(60,{clic:2});await p.mouse.down();await p.mouse.up();await p.waitForTimeout(att);img=await cap();pose(60,{clic:3});pose(ms)};
const tape=async(t,ms=110)=>{for(const l of t){await p.keyboard.type(l);await etat(ms,170)}};
const appuie=async(k,nom,ms=500,att=200)=>{touche=nom;pose(140);await p.keyboard.press(k);await etat(ms,att);touche="";};
const glisse=async(sel,d,n=8)=>{const a=await p.locator(sel).evaluate(e=>e.scrollTop);for(let i=1;i<=n;i++){const t=i/n;await p.locator(sel).evaluate((e,v)=>e.scrollTop=v,a+d*(1-Math.pow(1-t,2)));await etat(60,15)}};
// Classeur obtenu : le vrai fichier téléchargé, relu et montré comme un tableur.
const classeur=async(dl,ms)=>{const f=S+"/classeur.xlsx";await dl.saveAs(f);const l=JSON.parse(execFileSync("python3",["-I",__dirname+"/lit.py",f],{maxBuffer:1e8}).toString());const q=await c.newPage();const nc=Math.max(...l.map(r=>r.length)),e=t=>String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;");
 await q.setContent(`<style>*{box-sizing:border-box}body{margin:0;background:#fff;font:13px Arial,"Liberation Sans",sans-serif;color:#222}header{background:#1D6F42;color:#fff;padding:9px 14px;font-size:14px;font-weight:700}table{border-collapse:collapse;width:100%}td,th{border:1px solid #D9D9D9;height:23px;padding:2px 7px;white-space:nowrap;overflow:hidden}th{background:#F1F1F1;color:#555;font-weight:400;width:36px;text-align:center}.n{text-align:right}.g{font-weight:700}.t{background:#E7E6E6;font-weight:700}.r{color:#d00}</style><header>${e(dl.suggestedFilename())}</header><table><tr><th></th>${Array.from({length:nc},(_,i)=>`<th style="width:auto">${String.fromCharCode(65+i)}</th>`).join("")}</tr>${l.slice(0,24).map((r,i)=>`<tr><th>${i+1}</th>${i<2?`<td colspan=${nc} class="${i?"":"g"}">${e((r[0]||[""])[0])}</td>`:Array.from({length:nc},(_,k)=>{const v=r[k]||["",0,0];return `<td class="${v[1]?"n ":""}${v[2]?"g ":""}${i===3?"t ":""}${v[1]&&/^-/.test(v[0])?"r":""}">${e(v[0])}</td>`}).join("")}</tr>`).join("")}</table>`);
 await q.setViewportSize({width:W,height:H});img=await cap(q);await q.close();const vx=x,vy=y;pose(ms,{sans:1});await p.waitForTimeout(100);img=await cap();x=vx;y=vy};

dit("Glissez vos FEC, ou une sauvegarde .cds, dans le menu","Ouvrir");await etat(900);x=640;y=300;
{const z=await p.locator("#compta-ouvrir").boundingBox(),a=x,d=y,X=z.x+z.width/2,Y=z.y+z.height/2;for(let i=1;i<=18;i++){const t=i/18,k=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;x=a+(X-a)*k;y=d+(Y-d)*k;pose(45,{fichier:1})}}
// Factures et règlements de fin d'année non réglés ; N-1 : montants propres à chaque facture, TVA recalculée.
const ouvre=o=>{const ote=["V120","V122","V124","R47","R48"],q=new Set();o.E.forEach(e=>{if(ote.includes(e.p))e.l.forEach(l=>l.x&&q.add(l.x))});const g=o.E.filter(e=>!ote.includes(e.p));o.E.length=0;g.forEach(e=>{e.l.forEach(l=>{if(q.has(l.x)){l.x="";l.dl=""}});o.E.push(e)})};
const autre=o=>{ouvre(o);const cle={};o.E.forEach((e,k)=>{const tiers=e.l.find(l=>l.a);if(!tiers||e.j==="AN")return;const c=tiers.x||e.p,f=cle[c]||(cle[c]=.8+(k*37%23)/100);const g=e.l.find(l=>l.a),reste=e.l.filter(l=>l!==g);let d=0;reste.forEach(l=>{l.d=Math.round(l.d*f);l.k=Math.round(l.k*f);d+=l.d-l.k});if(d>0)g.k=d,g.d=0;else g.d=-d,g.k=0});
 // Le règlement reprend le montant exact de la facture
 const du={};o.E.forEach(e=>{if(e.j==="BQ")return;const g=e.l.find(l=>l.x);if(g)du[g.x]=g.d+g.k});o.E.forEach(e=>{if(e.j!=="BQ")return;const g=e.l.find(l=>l.x);if(g&&du[g.x])e.l.forEach(l=>{if(l.d)l.d=du[g.x];else l.k=du[g.x]})});
 const mois={};o.E.forEach(e=>{const m=e.d.slice(4,6);if(/^CA3/.test(e.p)||e.j==="AN")return;const s=mois[m]||(mois[m]={c:0,d:0,i:0});e.l.forEach(l=>{if(l.c==="445710")s.c+=l.k-l.d;if(l.c==="445660")s.d+=l.d-l.k;if(l.c==="445620")s.i+=l.d-l.k})});
 let prec=null;for(let m=1;m<=12;m++){const mm=String(m).padStart(2,"0"),s=mois[mm],e=o.E.find(e=>e.p==="CA3-"+mm),v=o.E.find(e=>e.p==="TVA"+mm);if(prec!==null)v.l.forEach(l=>{if(l.d)l.d=prec;else l.k=prec});e.l.forEach(l=>{if(l.c==="445710")l.d=s.c;if(l.c==="445660")l.k=s.d;if(l.c==="445620")l.k=s.i;if(l.c==="445510"){const n=s.c-s.d-s.i;l.k=Math.max(0,n);l.d=Math.max(0,-n)}});prec=Math.max(0,s.c-s.d-s.i)}};
await p.setInputFiles("#compta-fichier",[[2026,ouvre],[2025,autre]].map(q=>({name:`900000001FEC${q[0]}1231.txt`,mimeType:"text/plain",buffer:Buffer.from(FAB(...q))})));
await p.waitForFunction(()=>/^Depuis/.test((document.querySelector("#compta-ici p")||{}).textContent||""));await p.waitForTimeout(500);await p.evaluate(n=>{document.querySelector("#dossier").value=n},NOM);await etat(1100);
dit("Touche F : le Navigateur prend toute la fenêtre","Naviguer");await p.evaluate(()=>document.activeElement.blur());await appuie("f","F",500,300);
await p.evaluate(()=>document.querySelector(".nav-fec").scrollIntoView());await etat(700);
dit("La balance : débiteur en bleu, créditeur en rouge","Lire");await va("#balance tr.ligne:nth-child(2)",{fx:.6});pose(700);await glisse("#cadreBalance",330,10);pose(700);
dit("Un cycle, et le détail par fournisseur","Naviguer");await va('#cycles [data-cycle="C"]');await clic(900);await va(".detail-tiers");await clic(500);await clic(700);
dit("Filtrez par libellé, par numéro ou par nom","Filtrer");await va('#cycles [data-cycle=""]');await clic(300);await va("#filtreBalance",{fx:.4});await clic(200);await tape("telecom");pose(900);
await p.fill("#filtreBalance","");await etat(250,200);await tape("44",200);pose(1000);
dit("Les mots courants aussi : ventes, charges externes, salariés","Filtrer");for(const[m,v,d]of[["ventes",120,1100],["charges externes",70,1300],["salariés",100,1200]]){await p.fill("#filtreBalance","");await etat(220,200);await tape(m,v);pose(d)}
dit("Un fournisseur, par son nom","Filtrer");await p.fill("#filtreBalance","");await etat(200,200);await tape("papeterie",90);pose(500);
dit("Flèche, puis Entrée : le grand livre s'ouvre","Naviguer");await appuie("ArrowDown","↓",450);await appuie("Enter","Entrée",1100,300);
dit("Le grand livre se filtre aussi : ici, un montant","Filtrer");await va("#filtreGl",{fx:.5});await clic(200);await tape("103",160);pose(1000);await appuie("Escape","Échap",350,250);
dit("Un clic sur une ligne montre l'écriture complète","Naviguer");await va("#grandLivre tr.ligne:nth-child(3) td.lib",{fx:.5});await clic(1100,250);
dit("La contrepartie s'ouvre, et vous revenez d'un clic","Naviguer");await va(p.locator("#ecriture .lien-compte").first());await clic(1200,300);await va("#revenir");await clic(500,350);
dit("F7 et F8 : d'un compte à l'autre. Flèches : d'un exercice à l'autre","Naviguer");await p.evaluate(()=>document.activeElement.blur());
await appuie("Escape","Échap",200,250);if(await p.isHidden("#vueBalance"))await appuie("Escape","Échap",300,250);await p.fill("#filtreBalance","");await p.waitForTimeout(250);
await p.locator('#balance tr[data-compte="606400"]').evaluate(e=>e.scrollIntoView({block:"center"}));await etat(200);await va('#balance tr[data-compte="606400"] .lib',{fx:.3});await clic(350,250);if(!await p.isHidden("#vueBalance"))await appuie("Enter","Entrée",600,300);
for(let i=0;i<3;i++)await appuie("F8","F8",430,200);await appuie("ArrowLeft","←",800,300);await appuie("ArrowRight","→",600,300);
dit("Cherchez un compte par son numéro ou son libellé","Chercher");await va("#compteVoulu",{fx:.5});await clic(200);await tape("banq",130);pose(600);await appuie("Enter","Entrée",900,300);
dit("Exportez le grand livre en Excel","Exporter");await va("#ouvreActions");await clic(400);await va("#excelGl");{const d=p.waitForEvent("download");await clic(200);dit("Le classeur obtenu : toutes les lignes, montants en nombres","Exporter");await classeur(await d,2400)}
dit("La balance s'exporte aussi, filtrée ou entière","Exporter");await p.evaluate(()=>document.activeElement.blur());await appuie("Escape","Échap",400,300);if(await p.isHidden("#vueBalance"))await appuie("Escape","Échap",400,300);
await va('#cycles [data-cycle=""]');await clic(300);await va("#filtreBalance",{fx:.4});await clic(150);await tape("ventes",120);pose(400);await va('[data-excel="balance"]');{const d=p.waitForEvent("download");await clic(200);await classeur(await d,2300)}
dit("À vous : ouvrez votre comptabilité dans le menu","Navigateur de comptabilité");await p.fill("#filtreBalance","");await p.locator("#cadreBalance").evaluate(e=>e.scrollTop=0);await etat(1800,300);
// Bandeaux
const q=await c.newPage();await q.goto(URLS+"404.html").catch(()=>{});await q.setViewportSize({width:1100,height:66});const vus=[...new Set(frames.map(f=>f.bande))];
for(const v of vus){const i=v.indexOf("|"),k=+v.slice(0,i),t=v.slice(i+1);await q.setContent(`<link rel=stylesheet href="${URLS}commun.css"><body style="margin:0;display:block;background:#101A44"><div style="height:66px;display:flex;align-items:center;gap:16px;padding:0 20px;background:#101A44;color:#fff;font-family:'Inter Tight',Arial,sans-serif;position:relative"><div style="position:absolute;top:0;left:0;height:4px;width:${(k+1)/bandes.length*100}%;background:#FFC000"></div><b style="flex:none;background:#FFC000;color:#101A44;border-radius:7px;padding:6px 11px;font-size:16px">${bandes[k][1]}</b><span style="font-size:21px;font-weight:600;flex:1">${bandes[k][0].replace(/ ([;:!?»])/g,"&nbsp;$1").replace(/« /g,"«&nbsp;")}</span>${t?`<kbd style="font:700 19px Arial;background:#fff;color:#101A44;border:0;border-radius:8px;padding:7px 14px;box-shadow:0 3px 0 #9DB0FF">${t}</kbd>`:""}</div>`,{waitUntil:"load"});await q.evaluate(()=>document.fonts.ready);await q.screenshot({path:S+"/b"+vus.indexOf(v)+".png"})}
frames.forEach(f=>f.bande="b"+vus.indexOf(f.bande)+".png");fs.writeFileSync(S+"/frames.json",JSON.stringify(frames));console.log(frames.length,"images",nb,"états",frames.reduce((s,f)=>s+f.ms,0)/1000,"s","erreurs",err);await b.close()})().catch(e=>{console.log("STOP",e.message.slice(0,600));process.exit(1)});
