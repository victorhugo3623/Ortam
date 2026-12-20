// Liste de départ du matériel Ortam, rangée par catégorie : [nom en français, unité par défaut, nom en turc].
// Copiée dans la base au premier lancement ; ensuite le patron peut ajouter ou retirer des articles.
// Les icônes et les traductions des catégories sont dans public/i18n.js.
module.exports = [
  { categorie: 'Légumes', articles: [
    ['Oignon', 'kg', 'Soğan'], ['Patate', 'kg', 'Patates'], ['Tomate', 'kg', 'Domates'], ['Ail', 'kg', 'Sarımsak'],
    ['Aubergine', 'kg', 'Patlıcan'], ['Carotte', 'kg', 'Havuç'], ['Persil', 'botte', 'Maydanoz'],
    ['Salade verte', 'pièce', 'Yeşil salata'], ['Batavia', 'pièce', 'Batavia marul'], ['Iceberg', 'pièce', 'Iceberg marul'],
    ['Chou rouge', 'pièce', 'Kırmızı lahana'],
  ]},
  { categorie: 'Fruits', articles: [
    ['Citron', 'kg', 'Limon'], ['Orange', 'kg', 'Portakal'],
  ]},
  { categorie: 'Produits laitiers', articles: [
    ['Yaourt', 'pot', 'Yoğurt'], ['Lait', 'litre', 'Süt'], ['Crème liquide', 'litre', 'Sıvı krema'], ['Beurre', 'plaquette', 'Tereyağı'],
  ]},
  { categorie: 'Glaces', articles: [
    ['Glace vanille', 'bac', 'Vanilyalı dondurma'], ['Glace chocolat', 'bac', 'Çikolatalı dondurma'], ['Glace fraise', 'bac', 'Çilekli dondurma'],
  ]},
  { categorie: 'Épicerie', articles: [
    ['Farine', 'sac', 'Un'], ['Sel', 'paquet', 'Tuz'], ['Sucre', 'paquet', 'Şeker'], ['Panko', 'paquet', 'Panko'],
    ['Pois chiches', 'boîte', 'Nohut'], ['Maïs', 'boîte', 'Mısır'], ['Huile de tournesol', 'bidon', 'Ayçiçek yağı'],
    ['Huile d’olive', 'bidon', 'Zeytinyağı'], ['Vinaigre', 'bouteille', 'Sirke'],
  ]},
  { categorie: 'Fruits secs', articles: [
    ['Noix', 'kg', 'Ceviz'], ['Pistache', 'kg', 'Antep fıstığı'], ['Pistache en poudre', 'kg', 'Toz Antep fıstığı'],
  ]},
  { categorie: 'Boissons & café', articles: [
    ['Boissons', 'pack', 'İçecek'], ['Café en grains', 'kg', 'Çekirdek kahve'], ['Sirop', 'bouteille', 'Şurup'],
  ]},
  { categorie: 'Emballages', articles: [
    ['Emballages à emporter', 'paquet', 'Paket servis ambalajı'], ['Pots K', 'paquet', 'K kap'], ['Pots M', 'paquet', 'M kap'],
    ['Film alimentaire', 'rouleau', 'Streç film'], ['Aluminium', 'rouleau', 'Alüminyum folyo'], ['Sleepy', 'paquet', 'Sleepy'],
  ]},
  { categorie: 'Hygiène & papier', articles: [
    ['Gants', 'boîte', 'Eldiven'], ['Papier WC', 'paquet', 'Tuvalet kâğıdı'],
    ['Essuie-mains cuisine', 'paquet', 'Mutfak kâğıt havlusu'], ['Essuie-mains toilettes', 'paquet', 'Tuvalet kâğıt havlusu'],
    ['Sacs poubelle noirs 160 L', 'rouleau', 'Siyah çöp poşeti 160 L'], ['Sacs poubelle noirs 50 L', 'rouleau', 'Siyah çöp poşeti 50 L'],
    ['Sacs poubelle bio 120 L', 'rouleau', 'Organik çöp poşeti 120 L'], ['Sacs poubelle bio 30 L', 'rouleau', 'Organik çöp poşeti 30 L'],
  ]},
  { categorie: 'Entretien', articles: [
    ['Liquide vaisselle', 'bidon', 'Bulaşık deterjanı'], ['Produit machine à verres', 'bidon', 'Bardak makinesi deterjanı'],
    ['Pastilles machine', 'boîte', 'Makine tableti'], ['Dégraissant', 'bidon', 'Yağ çözücü'],
    ['Nettoyant inox', 'bouteille', 'Paslanmaz çelik temizleyici'], ['Nettoyant vitres', 'bouteille', 'Cam temizleyici'],
  ]},
];
