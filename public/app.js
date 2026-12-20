'use strict';
// Ortam — interface cuisine et patron (sans framework). Les textes viennent de i18n.js.

// ---------- Outils ----------
function h(tag, attrs, ...enfants) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const e of enfants.flat()) if (e != null && e !== false) el.append(e instanceof Node ? e : String(e));
  return el;
}
const app = document.getElementById('app');
const $toast = document.getElementById('toast');
let minuteurToast;
function toast(msg, erreur) {
  $toast.textContent = erreur ? tErreur(msg) : msg; $toast.className = erreur ? 'erreur' : ''; $toast.hidden = false;
  clearTimeout(minuteurToast); minuteurToast = setTimeout(() => { $toast.hidden = true; }, 2600);
}
async function appel(methode, url, corps) {
  const r = await fetch(url, { method: methode, credentials: 'same-origin',
    headers: corps ? { 'Content-Type': 'application/json' } : {}, body: corps ? JSON.stringify(corps) : undefined });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && url !== '/api/connexion') { ecranConnexion(); throw new Error('Session expirée'); }
  if (!r.ok) { const e = new Error(data.erreur || 'Erreur'); e.data = data; e.status = r.status; throw e; }
  return data;
}
const fmtQte = (q) => Number(q).toLocaleString(locale(), { maximumFractionDigits: 2 });
const fmtQteUnite = (q, u) => `${fmtQte(q)} ${tUnite(u)}`;
const fmtHeure = (iso) => new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
const estAujourdhui = (iso) => new Date(iso).toDateString() === new Date().toDateString();
function fmtJour(iso) {
  const d = new Date(iso);
  if (estAujourdhui(iso)) return t('aujourdhui');
  if (d.toDateString() === new Date(Date.now() - 864e5).toDateString()) return t('hier');
  return d.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
}
const quand = (iso) => (estAujourdhui(iso) ? '' : fmtJour(iso) + ' · ') + fmtHeure(iso);
const titreCategorie = (c, suite = '') => h('div', { class: 'categorie' }, `${iconeCategorie(c)}  ${tCategorie(c)}${suite}`);
const ORDRE_CATEGORIES = Object.keys(CATEGORIES);
function parCategorie(liste) {
  const m = new Map();
  for (const x of liste) { if (!m.has(x.categorie)) m.set(x.categorie, []); m.get(x.categorie).push(x); }
  const rang = (c) => { const i = ORDRE_CATEGORIES.indexOf(c); return i < 0 ? 999 : i; };
  return new Map([...m].sort((x, y) => rang(x[0]) - rang(y[0])));
}
let rafraichir = null;
let ecranActuel = () => ecranConnexion();
setInterval(() => { if (rafraichir && document.visibilityState === 'visible' && !document.querySelector('.voile')) rafraichir(); }, 20000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && rafraichir) rafraichir(); });

function boutonLangue() {
  const autre = langue === 'fr' ? 'tr' : 'fr';
  return h('button', { type: 'button', class: 'btn-langue', 'aria-label': autre === 'tr' ? 'Türkçe' : 'Français',
    onclick: () => { changerLangue(autre); ecranActuel(); } },
    h('span', { class: langue === 'fr' ? 'actif' : '' }, 'FR'), h('span', { class: langue === 'tr' ? 'actif' : '' }, 'TR'));
}

// ---------- Connexion ----------
function ecranConnexion() {
  rafraichir = null; ecranActuel = ecranConnexion;
  let code = '';
  let bloque = 0, minuteur;
  const points = h('div', { class: 'points', 'aria-label': t('codeSaisi') }, Array.from({ length: 6 }, () => h('span')));
  const message = h('div', { class: 'message' });
  const touches = [];
  const maj = () => points.querySelectorAll('span').forEach((s, i) => s.classList.toggle('plein', i < code.length));
  const verrouiller = (secondes) => {
    bloque = Date.now() + secondes * 1000;
    touches.forEach((b) => { b.disabled = true; });
    clearInterval(minuteur);
    const tic = () => {
      const r = Math.ceil((bloque - Date.now()) / 1000);
      if (r <= 0 || !message.isConnected) { clearInterval(minuteur); touches.forEach((b) => { b.disabled = false; }); message.textContent = ''; return; }
      message.textContent = t('tropEssais', Math.floor(r / 60), String(r % 60).padStart(2, '0'));
    };
    tic(); minuteur = setInterval(tic, 1000);
  };
  async function envoyer() {
    try {
      const { role } = await appel('POST', '/api/connexion', { pin: code });
      clearInterval(minuteur);
      role === 'patron' ? ecranPatron() : ecranCuisine();
    } catch (e) {
      code = ''; maj();
      points.classList.remove('secoue'); void points.offsetWidth; points.classList.add('secoue');
      if (e.data && e.data.attente) verrouiller(e.data.attente);
      else message.textContent = e.data && e.data.restants != null ? t('codeIncorrect', e.data.restants) : tErreur(e.message);
    }
  }
  const taper = (c) => {
    if (Date.now() < bloque || code.length >= 6) return;
    code += c; maj(); message.textContent = '';
    if (code.length === 6) envoyer();
  };
  const effacer = () => { code = code.slice(0, -1); maj(); };
  for (const c of ['1', '2', '3', '4', '5', '6', '7', '8', '9']) touches.push(h('button', { type: 'button', onclick: () => taper(c) }, c));
  touches.push(h('button', { type: 'button', class: 'texte', onclick: () => { code = ''; maj(); } }, t('effacer')));
  touches.push(h('button', { type: 'button', onclick: () => taper('0') }, '0'));
  touches.push(h('button', { type: 'button', class: 'texte', 'aria-label': t('supprimerChiffre'), onclick: effacer }, '⌫'));
  app.replaceChildren(h('section', { class: 'connexion' },
    h('div', { class: 'langue-coin' }, boutonLangue()),
    h('div', { class: 'marque' }, h('h1', {}, 'ORTAM'), h('p', {}, t('sousTitre'))),
    points, message, h('div', { class: 'clavier' }, touches)));
  document.onkeydown = (e) => {
    if (!document.querySelector('.connexion')) { document.onkeydown = null; return; }
    if (/^\d$/.test(e.key)) taper(e.key); else if (e.key === 'Backspace') effacer();
  };
}

async function deconnexion() {
  $toast.hidden = true;
  await appel('POST', '/api/deconnexion').catch(() => {});
  ecranConnexion();
}

function cadre(titre, onglets, actif, choisir) {
  const contenu = h('div', { class: 'contenu' });
  const barre = h('nav', { class: 'onglets' }, onglets.map((o) =>
    h('button', { type: 'button', class: o.id === actif ? 'actif' : '', onclick: () => choisir(o.id) },
      o.titre, o.nombre ? h('span', { class: 'pastille' }, o.nombre) : null)));
  app.replaceChildren(
    h('header', { class: 'entete' },
      h('div', { class: 'entete-haut' }, h('h1', {}, 'Ortam', h('small', {}, titre)),
        h('div', { class: 'entete-droite' }, boutonLangue(),
          h('button', { type: 'button', class: 'btn-sortir', onclick: deconnexion }, t('quitter')))),
      barre),
    contenu);
  return contenu;
}

// ---------- Cuisine ----------
const panier = new Map(); // article_id -> { quantite, unite }
let catalogue = { articles: [], unites: [] };
let ongletCuisine = 'demander';
let filtre = '';

async function ecranCuisine(onglet = ongletCuisine) {
  ongletCuisine = onglet; ecranActuel = () => ecranCuisine();
  try { catalogue = await appel('GET', '/api/articles'); } catch (e) { return toast(e.message, true); }
  let demandes = [];
  try { demandes = (await appel('GET', '/api/demandes')).demandes; } catch {}
  const enCours = demandes.filter((d) => d.statut === 'attente' || d.statut === 'valide').length;
  const contenu = cadre(t('cuisine'), [
    { id: 'demander', titre: t('demander') },
    { id: 'suivi', titre: t('suivi'), nombre: enCours },
  ], onglet, (o) => ecranCuisine(o));
  if (onglet === 'demander') { rafraichir = null; vueDemander(contenu); }
  else { rafraichir = () => ecranCuisine('suivi'); vueSuivi(contenu, demandes); }
}

let categorieOuverte = null;

function vueDemander(contenu) {
  const zone = h('div');
  const bas = h('div', { class: 'bas' });
  const recherche = h('input', { class: 'recherche', type: 'search', placeholder: '🔍  ' + t('rechercher'), value: filtre,
    oninput: (e) => { filtre = e.target.value; dessiner(); } });
  const categories = [...parCategorie(catalogue.articles)];

  // Quantité : − / + et la valeur, que l'on peut aussi taper directement.
  function stepper(a, apres) {
    const choix = panier.get(a.id);
    const changer = (q) => {
      q = Math.round(q * 100) / 100;
      if (!(q > 0)) panier.delete(a.id); else panier.set(a.id, { quantite: Math.min(q, 9999), unite: a.unite });
      apres();
    };
    if (!choix) {
      return h('button', { type: 'button', class: 'btn-ajouter', 'aria-label': `${t('plus')} ${tNom(a)}`, onclick: () => changer(1) }, '+');
    }
    return h('div', { class: 'stepper' },
      h('button', { type: 'button', 'aria-label': t('moins'), onclick: () => changer(choix.quantite - 1) }, '−'),
      h('label', { class: 'valeur' },
        h('input', { type: 'number', inputMode: 'decimal', min: '0', step: 'any', value: choix.quantite, 'aria-label': t('quantiteDe', tNom(a)),
          onfocus: (e) => e.target.select(),
          onchange: (e) => changer(Number(String(e.target.value).replace(',', '.'))) }),
        h('small', {}, tUnite(a.unite))),
      h('button', { type: 'button', 'aria-label': t('plus'), onclick: () => changer(choix.quantite + 1) }, '+'));
  }

  function ligneArticle(a, apres = dessiner, avecCategorie = false) {
    return h('div', { class: 'ligne article' + (panier.has(a.id) ? ' choisie' : '') },
      h('div', { class: 'nom' }, h('strong', {}, tNom(a)),
        avecCategorie ? h('span', {}, `${iconeCategorie(a.categorie)} ${tCategorie(a.categorie)}`)
          : panier.has(a.id) ? null : h('span', {}, tUnite(a.unite))),
      stepper(a, apres));
  }

  function dessiner() {
    recherche.classList.toggle('cache', !!categorieOuverte && !filtre);
    const f = filtre.trim().toLocaleLowerCase(locale());
    if (f) {
      // Recherche : tous les articles qui correspondent, toutes catégories confondues.
      const trouves = catalogue.articles.filter((a) =>
        [a.nom, a.nom_tr, a.categorie, tCategorie(a.categorie)].some((x) => x && x.toLocaleLowerCase(locale()).includes(f)));
      zone.replaceChildren(trouves.length
        ? h('div', { class: 'groupe' }, trouves.map((a) => ligneArticle(a, dessiner, true)))
        : h('div', { class: 'vide' }, h('strong', {}, t('aucunArticle')), t('demanderAjout')));
    } else if (categorieOuverte) {
      const arts = catalogue.articles.filter((a) => a.categorie === categorieOuverte);
      zone.replaceChildren(
        h('button', { type: 'button', class: 'btn-retour', onclick: retourCategories }, '← ' + t('retour')),
        h('h2', { class: 'titre-categorie' }, h('span', { class: 'icone' }, iconeCategorie(categorieOuverte)), tCategorie(categorieOuverte)),
        h('div', { class: 'groupe' }, arts.map((a) => ligneArticle(a))));
    } else {
      // Accueil : une tuile par catégorie.
      zone.replaceChildren(h('div', { class: 'tuiles' }, categories.map(([cat, arts]) => {
        const n = arts.filter((a) => panier.has(a.id)).length;
        return h('button', { type: 'button', class: 'tuile' + (n ? ' active' : ''), onclick: () => ouvrirCategorie(cat) },
          h('span', { class: 'icone' }, iconeCategorie(cat)),
          h('strong', {}, tCategorie(cat)),
          h('small', {}, n ? t('choisis', n) : t('nbArticles', arts.length)));
      })));
    }
    if (categorieOuverte && !catalogue.articles.some((a) => a.categorie === categorieOuverte)) categorieOuverte = null;
    const n = panier.size;
    const boutons = [];
    if (categorieOuverte && !f) boutons.push(h('button', { type: 'button', class: 'btn-secondaire btn-retour-bas', onclick: retourCategories }, '← ' + t('retourCourt')));
    if (n) boutons.push(h('button', { type: 'button', class: 'btn-principal', onclick: recap }, t('voirCommande', n)));
    bas.replaceChildren(boutons.length ? h('div', { class: 'bas-boutons' }, boutons) : '');
  }

  // Le bouton retour du téléphone (ou du navigateur) ramène aussi aux catégories.
  function ouvrirCategorie(cat) {
    categorieOuverte = cat;
    history.pushState({ ortam: 'categorie' }, '');
    dessiner(); window.scrollTo(0, 0);
  }
  function retourCategories() {
    if (history.state && history.state.ortam === 'categorie') { history.back(); return; }
    categorieOuverte = null; dessiner(); window.scrollTo(0, 0);
  }
  window.onpopstate = () => {
    if (!categorieOuverte || !zone.isConnected) return;
    categorieOuverte = null; dessiner(); window.scrollTo(0, 0);
  };

  function recap() {
    const voile = h('div', { class: 'voile', onclick: (e) => { if (e.target === voile) fermer(); } });
    const feuille = h('div', { class: 'feuille', role: 'dialog', 'aria-label': t('recap') });
    const fermer = () => { voile.remove(); dessiner(); };
    const ok = h('button', { type: 'button', class: 'btn-principal', onclick: async () => {
      ok.disabled = true;
      try {
        await appel('POST', '/api/demandes', { lignes: [...panier].map(([id, c]) => ({ article_id: id, quantite: c.quantite, unite: c.unite })) });
        panier.clear(); filtre = ''; categorieOuverte = null; voile.remove();
        toast(t('envoye'));
        ecranCuisine('suivi');
      } catch (e) { ok.disabled = false; toast(e.message, true); }
    } }, t('confirmer'));
    function remplir() {
      const lignes = [...panier.keys()].map((id) => catalogue.articles.find((x) => x.id === id)).filter(Boolean);
      if (!lignes.length) { fermer(); return; }
      feuille.replaceChildren(
        h('h2', {}, t('recap')), h('p', {}, t('verifier')),
        h('div', { class: 'groupe' }, lignes.map((a) => ligneArticle(a, remplir, true))),
        h('div', { class: 'boutons' }, h('button', { type: 'button', class: 'btn-secondaire', onclick: fermer }, t('modifier')), ok));
    }
    remplir();
    voile.append(feuille);
    document.body.append(voile);
  }

  contenu.append(recherche, zone);
  app.append(bas);
  dessiner();
}

function vueSuivi(contenu, demandes) {
  if (!demandes.length) {
    contenu.append(h('div', { class: 'vide' }, h('strong', {}, t('aucuneDemande')), t('aucuneDemandeTexte')));
    return;
  }
  const jours = new Map();
  for (const d of demandes) { const j = fmtJour(d.cree_le); if (!jours.has(j)) jours.set(j, []); jours.get(j).push(d); }
  for (const [j, ds] of jours) {
    contenu.append(h('div', { class: 'categorie' }, j), h('div', { class: 'groupe' }, ds.map((d) => h('div', { class: 'ligne' },
      h('div', { class: 'nom' }, h('strong', {}, tNom(d)), h('span', {}, `${fmtQteUnite(d.quantite, d.unite)} · ${fmtHeure(d.cree_le)}`)),
      h('span', { class: `badge ${d.statut}` }, t('statut')[d.statut])))));
  }
}

// ---------- Patron ----------
let ongletPatron = 'valider';
let joursHistorique = 30;

async function ecranPatron(onglet = ongletPatron) {
  ongletPatron = onglet; ecranActuel = () => ecranPatron();
  let encours;
  try { encours = (await appel('GET', '/api/demandes')).demandes; } catch (e) { return toast(e.message, true); }
  const aValider = encours.filter((d) => d.statut === 'attente');
  const aAcheter = encours.filter((d) => d.statut === 'valide');
  const contenu = cadre(t('patron'), [
    { id: 'valider', titre: t('aValider'), nombre: aValider.length },
    { id: 'acheter', titre: t('aAcheter'), nombre: aAcheter.length },
    { id: 'historique', titre: t('historique') },
    { id: 'articles', titre: t('articles') },
  ], onglet, (o) => ecranPatron(o));
  rafraichir = onglet === 'articles' ? null : () => ecranPatron(onglet);
  if (onglet === 'valider') vueValider(contenu, aValider);
  else if (onglet === 'acheter') vueAcheter(contenu, aAcheter, encours.filter((d) => d.statut === 'achete'));
  else if (onglet === 'historique') await vueHistorique(contenu);
  else await vueArticles(contenu);
}

async function statut(ids, s) {
  try { for (const id of ids) await appel('POST', `/api/demandes/${id}/statut`, { statut: s }); }
  catch (e) { toast(e.message, true); }
  ecranPatron();
}

function vueValider(contenu, demandes) {
  if (!demandes.length) {
    contenu.append(h('div', { class: 'vide' }, h('strong', {}, t('rienValider')), t('rienValiderTexte')));
    return;
  }
  for (const [cat, ds] of parCategorie(demandes)) {
    contenu.append(titreCategorie(cat), h('div', { class: 'groupe' }, ds.map((d) => h('div', { class: 'ligne' },
      h('div', { class: 'nom' }, h('strong', {}, `${tNom(d)} — ${fmtQteUnite(d.quantite, d.unite)}`), h('span', {}, t('demandeLe', quand(d.cree_le)))),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn-rond non', 'aria-label': t('refuser', tNom(d)), onclick: () => statut([d.id], 'refuse') }, '✕'),
        h('button', { type: 'button', class: 'btn-rond oui', 'aria-label': t('valider', tNom(d)), onclick: () => statut([d.id], 'valide') }, '✓'))))));
  }
  app.append(h('div', { class: 'bas' }, h('button', { type: 'button', class: 'btn-principal',
    onclick: () => statut(demandes.map((d) => d.id), 'valide') }, t('toutValider', demandes.length))));
}

function vueAcheter(contenu, demandes, dejaAchetes) {
  // Regroupe les demandes identiques (même article, même unité) en une seule ligne de courses.
  const regrouper = (liste) => {
    const m = new Map();
    for (const d of liste) {
      const k = `${d.nom}|${d.unite}`;
      if (!m.has(k)) m.set(k, { nom: d.nom, nom_tr: d.nom_tr, categorie: d.categorie, unite: d.unite, quantite: 0, ids: [] });
      const g = m.get(k); g.quantite += d.quantite; g.ids.push(d.id);
    }
    return [...m.values()];
  };
  const achetesAujourdhui = dejaAchetes.filter((d) => estAujourdhui(d.achete_le));
  if (!demandes.length && !achetesAujourdhui.length) {
    contenu.append(h('div', { class: 'vide' }, h('strong', {}, t('listeVide')), t('listeVideTexte')));
    return;
  }
  if (demandes.length) contenu.append(h('p', { class: 'consigne' }, t('toucherAchete')));
  for (const [cat, gs] of parCategorie(regrouper(demandes))) {
    contenu.append(titreCategorie(cat), h('div', { class: 'groupe' }, gs.map((g) =>
      h('button', { type: 'button', class: 'ligne', onclick: () => statut(g.ids, 'achete') },
        h('span', { class: 'case', 'aria-hidden': 'true' }),
        h('div', { class: 'nom' }, h('strong', {}, tNom(g)), g.ids.length > 1 ? h('span', {}, t('regroupees', g.ids.length)) : null),
        h('strong', {}, fmtQteUnite(g.quantite, g.unite))))));
  }
  if (achetesAujourdhui.length) {
    contenu.append(h('div', { class: 'categorie' }, t('acheteAujourdhui')), h('div', { class: 'groupe' }, regrouper(achetesAujourdhui).map((g) =>
      h('div', { class: 'ligne cochee' },
        h('span', { class: 'case', 'aria-hidden': 'true' }, '✓'),
        h('div', { class: 'nom' }, h('strong', {}, tNom(g)), h('span', {}, fmtQteUnite(g.quantite, g.unite))),
        h('button', { type: 'button', class: 'btn-lien', onclick: () => statut(g.ids, 'valide') }, t('annuler'))))));
  }
}

async function vueHistorique(contenu) {
  const choix = h('select', { 'aria-label': t('periode'), onchange: (e) => { joursHistorique = Number(e.target.value); ecranPatron('historique'); } },
    [7, 30, 90, 365].map((v) => h('option', { value: v, selected: v === joursHistorique }, t('periodes')[v])));
  const { demandes } = await appel('GET', `/api/demandes?vue=historique&jours=${joursHistorique}`);
  const achetes = demandes.filter((d) => d.statut === 'achete').length;
  contenu.append(h('div', { class: 'barre-outils' }, h('span', {}, t('bilan', achetes, demandes.length - achetes)), choix));
  if (!demandes.length) { contenu.append(h('div', { class: 'vide' }, h('strong', {}, t('rienPeriode')))); return; }
  const jours = new Map();
  for (const d of demandes) { const j = fmtJour(d.achete_le || d.traite_le); if (!jours.has(j)) jours.set(j, []); jours.get(j).push(d); }
  for (const [j, ds] of jours) {
    contenu.append(h('div', { class: 'categorie' }, j), h('div', { class: 'groupe' }, ds.map((d) => h('div', { class: 'ligne' },
      h('div', { class: 'nom' }, h('strong', {}, tNom(d)), h('span', {}, `${fmtQteUnite(d.quantite, d.unite)} · ${t('demandeQuand', quand(d.cree_le))}`)),
      h('span', { class: `badge ${d.statut}` }, t('statut')[d.statut]),
      d.statut === 'refuse' ? h('button', { type: 'button', class: 'btn-lien', onclick: () => statut([d.id], 'attente') }, t('retablir')) : null))));
  }
}

async function vueArticles(contenu) {
  const { articles, unites } = await appel('GET', '/api/articles');
  const categories = [...parCategorie(articles).keys()];
  for (const c of ORDRE_CATEGORIES) if (!categories.includes(c)) categories.push(c);

  // Fenêtre d'ajout ou de modification d'un article (a = null pour un nouvel article).
  function fenetre(a) {
    const voile = h('div', { class: 'voile', onclick: (e) => { if (e.target === voile) voile.remove(); } });
    const nom = h('input', { required: true, maxLength: 80, placeholder: t('exemple'), value: a ? a.nom : '' });
    const nomTr = h('input', { maxLength: 80, placeholder: t('exempleTr'), value: a ? a.nom_tr || '' : '' });
    const nouvelleCat = h('input', { maxLength: 60, placeholder: t('nomCategorie'), class: 'cache' });
    const cat = h('select', { onchange: () => nouvelleCat.classList.toggle('cache', cat.value !== '__nouvelle') },
      categories.map((c) => h('option', { value: c, selected: a && a.categorie === c }, `${iconeCategorie(c)} ${tCategorie(c)}`)),
      h('option', { value: '__nouvelle' }, t('nouvelleCategorie')));
    const unite = h('select', {}, unites.map((u) => h('option', { value: u, selected: u === (a ? a.unite : 'pièce') }, tUnite(u))));
    const ok = h('button', { type: 'submit', class: 'btn-principal' }, a ? t('enregistrer') : t('ajouterListe'));
    const form = h('form', { class: 'formulaire', onsubmit: async (e) => {
      e.preventDefault();
      const categorie = cat.value === '__nouvelle' ? nouvelleCat.value.trim() : cat.value;
      if (!categorie) return toast(t('indiquerCategorie'), true);
      const corps = { nom: nom.value.trim(), nom_tr: nomTr.value.trim(), categorie, unite: unite.value };
      ok.disabled = true;
      try {
        if (a) await appel('PATCH', `/api/articles/${a.id}`, corps); else await appel('POST', '/api/articles', corps);
        voile.remove(); toast(a ? t('articleModifie') : t('articleAjoute')); ecranPatron('articles');
      } catch (err) { ok.disabled = false; toast(err.message, true); }
    } },
    h('label', {}, t('nomFr'), nom),
    h('label', {}, t('nomTr'), nomTr),
    h('label', {}, t('categorie'), cat, nouvelleCat),
    h('label', {}, t('uniteDefaut'), unite, a ? h('small', { class: 'aide' }, t('uniteNote')) : null),
    h('div', { class: 'boutons' }, h('button', { type: 'button', class: 'btn-secondaire', onclick: () => voile.remove() }, t('annulerBtn')), ok),
    a ? h('button', { type: 'button', class: 'btn-lien btn-retirer', onclick: async () => {
      if (!confirm(t('confirmerRetrait', tNom(a)))) return;
      try { await appel('DELETE', `/api/articles/${a.id}`); voile.remove(); toast(t('articleRetire')); ecranPatron('articles'); }
      catch (err) { toast(err.message, true); }
    } }, t('retirerListe')) : null);
    voile.append(h('div', { class: 'feuille', role: 'dialog', 'aria-label': a ? t('modifierArticle') : t('nouvelArticle') },
      h('h2', {}, a ? t('modifierArticle') : t('nouvelArticle')), form));
    document.body.append(voile);
    if (!a) nom.focus();
  }

  contenu.append(
    h('button', { type: 'button', class: 'btn-ajout-article', onclick: () => fenetre(null) }, t('ajouterBtn')),
    h('p', { class: 'consigne' }, t('toucherModifier')));
  for (const [c, arts] of parCategorie(articles)) {
    contenu.append(titreCategorie(c, ` · ${arts.length}`), h('div', { class: 'groupe' }, arts.map((a) =>
      h('button', { type: 'button', class: 'ligne', onclick: () => fenetre(a) },
        h('div', { class: 'nom' }, h('strong', {}, tNom(a)),
          h('span', {}, [langue === 'tr' ? a.nom : a.nom_tr, tUnite(a.unite)].filter((x) => x && x !== tNom(a)).join(' · '))),
        h('span', { class: 'modifier-lien' }, t('modifierCourt'), ' ›')))));
  }
}

// ---------- Démarrage ----------
appel('GET', '/api/moi').then(({ role }) => (role === 'patron' ? ecranPatron() : ecranCuisine())).catch(() => ecranConnexion());
