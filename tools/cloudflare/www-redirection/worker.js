// Redirection permanente de www.zintaservices.com vers zintaservices.com (une seule adresse pour le site).
// L'ancienne page www.zintaservices.com/djaty (téléchargement gratuit du Suivi financier) mène désormais
// à la fiche du logiciel, vendu 5 000 FCFA.
// Publication : cd tools/cloudflare/www-redirection && npx --yes wrangler@4 deploy
export default {
  fetch(request) {
    const url = new URL(request.url);
    const chemin = url.pathname.replace(/\/+$/, '').toLowerCase() === '/djaty'
      ? '/logiciels/#suivi-financier'
      : url.pathname + url.search;
    return Response.redirect('https://zintaservices.com' + chemin, 301);
  },
};
