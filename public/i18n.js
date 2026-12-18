'use strict';
// Textes de l'interface en français et en turc.
const TEXTES = {
  fr: {
    sousTitre: 'Commandes de matériel', codeSaisi: 'Code saisi', effacer: 'Effacer', supprimerChiffre: 'Supprimer le dernier chiffre',
    codeIncorrect: (n) => `Code incorrect · ${n} essai${n > 1 ? 's' : ''} restant${n > 1 ? 's' : ''}`,
    tropEssais: (m, s) => `Trop d’essais. Réessayez dans ${m} min ${s} s`,
    quitter: 'Quitter', cuisine: 'Cuisine', patron: 'Patron',
    demander: 'Demander', suivi: 'Suivi', rechercher: 'Rechercher un article…',
    aucunArticle: 'Aucun article trouvé', demanderAjout: 'Demandez au patron de l’ajouter à la liste.',
    moins: 'Moins', plus: 'Plus', quantiteDe: (n) => `Quantité de ${n}`, uniteDe: (n) => `Unité de ${n}`,
    envoyer: (n) => `Envoyer la demande · ${n} article${n > 1 ? 's' : ''}`,
    recap: 'Récapitulatif', verifier: 'Vérifiez avant d’envoyer au patron.', modifier: 'Modifier', confirmer: 'Confirmer l’envoi',
    envoye: 'Demande envoyée au patron ✓',
    aucuneDemande: 'Aucune demande en cours', aucuneDemandeTexte: 'Les demandes envoyées apparaissent ici avec leur statut.',
    statut: { attente: 'En attente', valide: 'Validé', refuse: 'Refusé', achete: 'Acheté' },
    aValider: 'À valider', aAcheter: 'À acheter', historique: 'Historique', articles: 'Articles',
    rienValider: 'Rien à valider', rienValiderTexte: 'Les nouvelles demandes de la cuisine arrivent ici.',
    demandeLe: (q) => `Demandé ${q}`, refuser: (n) => `Refuser ${n}`, valider: (n) => `Valider ${n}`,
    toutValider: (n) => `Tout valider · ${n}`,
    listeVide: 'Liste de courses vide', listeVideTexte: 'Validez des demandes pour les retrouver ici.',
    regroupees: (n) => `${n} demandes regroupées`, toucherAchete: 'Toucher quand c’est acheté',
    acheteAujourdhui: 'Acheté aujourd’hui', annuler: 'Annuler',
    periode: 'Période', periodes: { 7: '7 derniers jours', 30: '30 derniers jours', 90: '3 derniers mois', 365: '12 derniers mois' },
    bilan: (a, r) => `${a} acheté${a > 1 ? 's' : ''} · ${r} refusé${r > 1 ? 's' : ''}`,
    rienPeriode: 'Rien sur cette période', demandeQuand: (q) => `demandé ${q}`, retablir: 'Rétablir',
    ajouterArticle: 'Ajouter un article', nomFr: 'Nom en français', nomTr: 'Nom en turc (facultatif)', exemple: 'Ex : Piment', exempleTr: 'Ex : Biber',
    categorie: 'Catégorie', nouvelleCategorie: '+ Nouvelle catégorie…', nomCategorie: 'Nom de la nouvelle catégorie',
    uniteDefaut: 'Unité par défaut', ajouterListe: 'Ajouter à la liste', indiquerCategorie: 'Indiquez une catégorie',
    articleAjoute: 'Article ajouté ✓', retirer: 'Retirer', confirmerRetrait: (n) => `Retirer « ${n} » de la liste de la cuisine ?`,
    articleRetire: 'Article retiré', aujourdhui: 'Aujourd’hui', hier: 'Hier', erreur: 'Erreur',
  },
  tr: {
    sousTitre: 'Malzeme siparişleri', codeSaisi: 'Girilen kod', effacer: 'Temizle', supprimerChiffre: 'Son rakamı sil',
    codeIncorrect: (n) => `Yanlış kod · ${n} deneme hakkı kaldı`,
    tropEssais: (m, s) => `Çok fazla deneme. ${m} dk ${s} sn sonra tekrar deneyin`,
    quitter: 'Çıkış', cuisine: 'Mutfak', patron: 'Patron',
    demander: 'Sipariş ver', suivi: 'Takip', rechercher: 'Ürün ara…',
    aucunArticle: 'Ürün bulunamadı', demanderAjout: 'Patrondan listeye eklemesini isteyin.',
    moins: 'Azalt', plus: 'Artır', quantiteDe: (n) => `${n} miktarı`, uniteDe: (n) => `${n} birimi`,
    envoyer: (n) => `Siparişi gönder · ${n} ürün`,
    recap: 'Özet', verifier: 'Patrona göndermeden önce kontrol edin.', modifier: 'Düzenle', confirmer: 'Gönderimi onayla',
    envoye: 'Sipariş patrona gönderildi ✓',
    aucuneDemande: 'Devam eden sipariş yok', aucuneDemandeTexte: 'Gönderilen siparişler durumlarıyla birlikte burada görünür.',
    statut: { attente: 'Beklemede', valide: 'Onaylandı', refuse: 'Reddedildi', achete: 'Alındı' },
    aValider: 'Onay', aAcheter: 'Alınacaklar', historique: 'Geçmiş', articles: 'Ürünler',
    rienValider: 'Onaylanacak sipariş yok', rienValiderTexte: 'Mutfaktan gelen yeni siparişler burada görünür.',
    demandeLe: (q) => `İstendi: ${q}`, refuser: (n) => `${n} reddet`, valider: (n) => `${n} onayla`,
    toutValider: (n) => `Tümünü onayla · ${n}`,
    listeVide: 'Alışveriş listesi boş', listeVideTexte: 'Burada görmek için siparişleri onaylayın.',
    regroupees: (n) => `${n} sipariş birleştirildi`, toucherAchete: 'Alınınca dokunun',
    acheteAujourdhui: 'Bugün alınanlar', annuler: 'Geri al',
    periode: 'Dönem', periodes: { 7: 'Son 7 gün', 30: 'Son 30 gün', 90: 'Son 3 ay', 365: 'Son 12 ay' },
    bilan: (a, r) => `${a} alındı · ${r} reddedildi`,
    rienPeriode: 'Bu dönemde kayıt yok', demandeQuand: (q) => `istendi: ${q}`, retablir: 'Geri getir',
    ajouterArticle: 'Ürün ekle', nomFr: 'Fransızca adı', nomTr: 'Türkçe adı (isteğe bağlı)', exemple: 'Örn: Piment', exempleTr: 'Örn: Biber',
    categorie: 'Kategori', nouvelleCategorie: '+ Yeni kategori…', nomCategorie: 'Yeni kategori adı',
    uniteDefaut: 'Varsayılan birim', ajouterListe: 'Listeye ekle', indiquerCategorie: 'Bir kategori girin',
    articleAjoute: 'Ürün eklendi ✓', retirer: 'Kaldır', confirmerRetrait: (n) => `“${n}” mutfak listesinden kaldırılsın mı?`,
    articleRetire: 'Ürün kaldırıldı', aujourdhui: 'Bugün', hier: 'Dün', erreur: 'Hata',
  },
};

// Catégories, unités et messages du serveur (stockés en français) traduits en turc.
const CATEGORIES_TR = {
  'Fruits & légumes': 'Meyve & Sebze', 'Épicerie': 'Kuru gıda', 'Crèmerie & glaces': 'Süt ürünleri & Dondurma',
  'Boissons': 'İçecekler', 'Emballages & cuisine': 'Ambalaj & Mutfak', 'Hygiène & papier': 'Hijyen & Kâğıt',
  'Produits d’entretien': 'Temizlik ürünleri',
};
const UNITES_TR = {
  kg: 'kg', g: 'g', litre: 'litre', 'pièce': 'adet', botte: 'demet', cagette: 'kasa', carton: 'koli', paquet: 'paket',
  sac: 'çuval', 'boîte': 'kutu', pot: 'kap', bac: 'kova', plaquette: 'kalıp', bouteille: 'şişe', bidon: 'bidon',
  pack: 'koli (paket)', rouleau: 'rulo',
};
const ERREURS_TR = {
  'Session expirée': 'Oturum sona erdi', 'Erreur serveur': 'Sunucu hatası', 'Réservé au patron': 'Sadece patron yapabilir',
  'Nom, catégorie et unité requis': 'Ad, kategori ve birim gerekli', 'Ligne invalide': 'Geçersiz satır',
  'Aucun article': 'Ürün yok', 'Changement impossible': 'Bu değişiklik yapılamaz', 'Requête invalide': 'Geçersiz istek',
  'Demande introuvable': 'Sipariş bulunamadı', 'Non connecté': 'Giriş yapılmadı', 'Erreur': 'Hata',
};

let langue = localStorage.getItem('ortam-langue') || (navigator.language || '').slice(0, 2);
if (!TEXTES[langue]) langue = 'fr';
const t = (cle, ...args) => { const v = TEXTES[langue][cle]; return typeof v === 'function' ? v(...args) : v; };
const tCategorie = (c) => (langue === 'tr' && CATEGORIES_TR[c]) || c;
const tUnite = (u) => (langue === 'tr' && UNITES_TR[u]) || u;
const tNom = (x) => (langue === 'tr' && x.nom_tr) || x.nom;
const tErreur = (m) => (langue === 'tr' && ERREURS_TR[m]) || m;
const locale = () => (langue === 'tr' ? 'tr-TR' : 'fr-FR');
function changerLangue(l) {
  langue = l; localStorage.setItem('ortam-langue', l);
  document.documentElement.lang = l;
}
document.documentElement.lang = langue;
