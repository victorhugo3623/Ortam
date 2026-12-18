// Liste de départ du matériel Ortam : [nom en français, unité par défaut, nom en turc].
// Elle est copiée dans la base au premier lancement ; ensuite le patron peut ajouter ou retirer des articles.
module.exports = [
  { categorie: 'Fruits & légumes', articles: [
    ['Oignon', 'kg', 'Soğan'], ['Patate', 'kg', 'Patates'], ['Citron', 'kg', 'Limon'], ['Ail', 'kg', 'Sarımsak'],
    ['Aubergine', 'kg', 'Patlıcan'], ['Salade verte', 'pièce', 'Yeşil salata'], ['Persil', 'botte', 'Maydanoz'],
    ['Tomate', 'kg', 'Domates'], ['Orange', 'kg', 'Portakal'], ['Chou rouge', 'pièce', 'Kırmızı lahana'],
    ['Batavia', 'pièce', 'Batavia marul'], ['Iceberg', 'pièce', 'Iceberg marul'], ['Carotte', 'kg', 'Havuç'],
  ]},
  { categorie: 'Épicerie', articles: [
    ['Maïs', 'boîte', 'Mısır'], ['Pois chiches', 'boîte', 'Nohut'], ['Farine', 'sac', 'Un'],
    ['Huile de tournesol', 'bidon', 'Ayçiçek yağı'], ['Huile d’olive', 'bidon', 'Zeytinyağı'], ['Vinaigre', 'bouteille', 'Sirke'],
    ['Panko', 'paquet', 'Panko'], ['Sel', 'paquet', 'Tuz'], ['Sucre', 'paquet', 'Şeker'], ['Noix', 'kg', 'Ceviz'],
    ['Pistache', 'kg', 'Antep fıstığı'], ['Pistache en poudre', 'kg', 'Toz Antep fıstığı'], ['Sirop', 'bouteille', 'Şurup'],
    ['Café en grains', 'kg', 'Çekirdek kahve'],
  ]},
  { categorie: 'Crèmerie & glaces', articles: [
    ['Yaourt', 'pot', 'Yoğurt'], ['Beurre', 'plaquette', 'Tereyağı'], ['Lait', 'litre', 'Süt'],
    ['Crème liquide', 'litre', 'Sıvı krema'], ['Glace vanille', 'bac', 'Vanilyalı dondurma'],
    ['Glace chocolat', 'bac', 'Çikolatalı dondurma'], ['Glace fraise', 'bac', 'Çilekli dondurma'],
  ]},
  { categorie: 'Boissons', articles: [
    ['Boissons', 'pack', 'İçecek'],
  ]},
  { categorie: 'Emballages & cuisine', articles: [
    ['Emballages à emporter', 'paquet', 'Paket servis ambalajı'], ['Pots K', 'paquet', 'K kap'], ['Pots M', 'paquet', 'M kap'],
    ['Film alimentaire', 'rouleau', 'Streç film'], ['Aluminium', 'rouleau', 'Alüminyum folyo'], ['Gants', 'boîte', 'Eldiven'],
    ['Sleepy', 'paquet', 'Sleepy'],
  ]},
  { categorie: 'Hygiène & papier', articles: [
    ['Papier WC', 'paquet', 'Tuvalet kâğıdı'], ['Essuie-mains cuisine', 'paquet', 'Mutfak kâğıt havlusu'],
    ['Essuie-mains toilettes', 'paquet', 'Tuvalet kâğıt havlusu'],
    ['Sacs poubelle noirs 160 L', 'rouleau', 'Siyah çöp poşeti 160 L'], ['Sacs poubelle noirs 50 L', 'rouleau', 'Siyah çöp poşeti 50 L'],
    ['Sacs poubelle bio 120 L', 'rouleau', 'Organik çöp poşeti 120 L'], ['Sacs poubelle bio 30 L', 'rouleau', 'Organik çöp poşeti 30 L'],
  ]},
  { categorie: 'Produits d’entretien', articles: [
    ['Liquide vaisselle', 'bidon', 'Bulaşık deterjanı'], ['Produit machine à verres', 'bidon', 'Bardak makinesi deterjanı'],
    ['Pastilles machine', 'boîte', 'Makine tableti'], ['Nettoyant inox', 'bouteille', 'Paslanmaz çelik temizleyici'],
    ['Dégraissant', 'bidon', 'Yağ çözücü'], ['Nettoyant vitres', 'bouteille', 'Cam temizleyici'],
  ]},
];
