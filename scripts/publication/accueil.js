/* Cloudflare sert les fichiers de _site/ tels quels ; seule l'adresse « / » passe ici, pour donner index.html. */
export default {
  fetch(requete, env) {
    const u = new URL(requete.url);
    if (u.pathname === "/") u.pathname = "/index.html";
    return env.ASSETS.fetch(new Request(u, requete));
  }
};
