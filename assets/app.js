/* Team Builder — Warhammer 40k Intervention. Site statique, lecture seule. */
(() => {
'use strict';
const D = window.DATA;
// Version de l'application (à incrémenter à chaque mise en ligne notable), affichée dans le pied de page.
const APP_VERSION = '1.20.0';
const IMG = 'output_img/';
// image compressée (output_img/*.webp), sinon PNG d'origine (output_img/*.png), sinon message
const webp = f => IMG + f.replace(/ /g, '_').replace(/\.png$/, '.webp');
window.imgFallback = (el, f, fail) => {
  if (!el.dataset.fb) { el.dataset.fb = 1; el.src = IMG + encodeURIComponent(f); return; }
  if (fail === 'remove') el.remove();
  else el.outerHTML = `<div class="${fail} imgfail">Image absente : ${esc(f)}<br>Téléverse-la dans output_img/.</div>`;
};
const imgTag = (f, alt, cls, fail, extra = '') =>
  `<img class="${cls}" ${extra} src="${webp(f)}" alt="${esc(alt)}" onerror="imgFallback(this,'${f.replace(/'/g, "\\'")}','${fail}')">`;
const MAX_PTS = 30;
const EXTRA_COST = [0, 2, 6, 14];           // coût cumulé des ordres de base au-delà de 2 : 3e carte 2 pts, 4e 4 pts, 5e 8 pts (5 au maximum)
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s ?? '').replace(/<[^>]+>/g, '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/’/g, "'").toLowerCase().trim();
const stripTags = s => String(s ?? '').replace(/<[^>]+>/g, '').replace(/@\[nom\]/g, 'cet agent');

const AG = new Map(D.agents.map(a => [a.id, a]));
// Renvois entre colonnes du tableur dans les textes : « @[capa 3 nom] » → nom de la 3e capacité de la même face
// (« Voie de l'Errance »…). « @[nom] » (nom de l'agent) est remplacé à l'affichage.
for (const a of D.agents) for (const face of [a.sain, a.estropie]) for (const c of face.capas) {
  c.texte = String(c.texte ?? '').replace(/@\[\s*capa\s*(\d+)\s*nom\s*\]/gi, (m, n) => {
    const ref = face.capas[n - 1] || a.sain.capas[n - 1];
    return ref ? '<b>' + String(ref.nom).replace(/<[^>]+>/g, '').replace(/^Leader\s*-\s*/i, '') + '</b>' : m;
  });
}
// Exemplaires autorisés : « Vous pouvez inclure jusqu'à N … » (Troupes, Créature Subalterne…), sinon 1.
for (const a of D.agents) {
  const m = a.sain.capas.map(c => String(c.texte).replace(/<[^>]+>/g, '')).join('\n').match(/inclure jusqu.{1,3}(\d+)/i);
  a.max = m ? +m[1] : 1;
}
// Mots-clés de règles (livret, « MOTS-CLÉS » et « DÉTAILS DE CAPACITÉS »). re : motif cherché dans le texte normalisé
// des capacités ; X : valeur relevée après le mot-clé.
const RULES = [
  ['Ambidextrie', /ambidextr/, 'Relance des échecs.'],
  ['Blessures dévastatrices', /blessures? deva?stat?r?i?ces?/, "Lorsque vous êtes attaquant, pour chaque 6 lors de votre jet d'attaque initial, lancez un dé supplémentaire pour cette attaque."],
  ['Brutal', /\bbrutale?s?\b/, "Lors d'une attaque avec ce mot-clé, l'agent qui la subit ne peut bloquer qu'avec des résultats de 5+."],
  ['Dé de miracle', /\bdes? de miracle/, "Quand vous obtenez un Dé de miracle, lancez un D6 et ajoutez-le, avec son résultat, à votre réserve de Dés de miracle. Une fois par activation, avant un jet de combat, de tir ou de défense, vous pouvez dépenser un Dé de miracle de votre réserve : un dé du jet prend sa valeur au lieu d'être lancé."],
  ['Équilibré', /equilibre(?:s)?\s*(\d)?/, "Équilibré X : lorsque cet agent attaque, vous pouvez relancer X de vos dés d'attaque.", true],
  ['Étourdissant', /etourdissant/, "Combat : après un combat, si l'attaquant a obtenu au moins une réussite et que le défenseur n'en a obtenu aucune, le défenseur devient étourdi.\nTir : après un tir, si la cible n'a obtenu aucune réussite à son jet de défense, elle devient étourdie.\nÉtourdi : l'agent reçoit un marqueur (un seul à la fois). Lors de sa prochaine activation, il n'a qu'une action au lieu de deux, puis le marqueur est retiré."],
  ['Évasif', /evasif\s*(\d)?/, "Évasif X : une fois par tournant, lors d'un jet de défense de cet agent, vous pouvez relancer X de ses dés de défense.", true],
  ['Explosion', /explosion/, "Choisissez une case visible : chaque agent adjacent à cette case, allié comme ennemi, y compris l'agent actif, subit 1 blessure, sans jet de défense."],
  ['Hasardeux', /hasardeux/, "Chaque 1 obtenu par l'attaquant lors de son jet d'attaque lui inflige 1 blessure."],
  ['Indirecte', /indirecte/, 'Peut cibler une case vide et ignore le couvert.'],
  ['Létalité', /letalite/, "Lors d'une attaque au corps à corps de cet agent, pour chaque tranche de 2 blessures subies par l'agent adverse, infligez 1 blessure supplémentaire."],
  ['Lourd', /\blourd\b/, "Cet agent ne peut pas tirer lors de la même activation où il a fait 2 mouvements ou plus."],
  ['Mercenaire', /(?!)/, "Cet agent peut être inclus dans une équipe de n'importe quelle faction. Il reste visible quelle que soit la faction filtrée."],
  ['Pénétration d’armure', /penetration d.?armure\s*(\d)?/, "Pénétration d'armure X : lorsque cet agent effectue une attaque, la cible fait son jet opposé avec X dés en moins.", true],
  ['Perçant', /percant\s*(\d)?/, "Perçant 1 : lors d'un tir de cet agent préparé, avant que la cible ne lance son jet de défense, vous pouvez défausser une réussite pour lui infliger 1 blessure.\nPerçant 2 : même chose en défaussant deux réussites pour infliger 3 blessures.", true],
  ['Pistolet', /\bpistolet\s*(?:\(|:|$|\n)/m, 'Peut être utilisé même si le porteur est engagé.'],
  ['Portée', /portee\s*(\d+)/, "Portée X : la compétence de l'agent peut cibler jusqu'à X cases.", true],
  ['Précision', /precision/, "Lorsque cet agent tire, si la cible devait retenir automatiquement un ou plusieurs dés de défense comme réussis, ces dés sont relancés à la place."],
  ['Tir rapide', /tir rapide\s*(\d)?/, "Tir rapide X : ajoutez X dés d'attaque si l'agent ciblé est à portée 6 de cet agent.", true],
  ['Vol', /\bvol\b/, "L'agent peut se déplacer en ignorant les agents adverses, leur zone d'engagement et les terrains légers. Il doit finir son déplacement sur une case libre valide."]
];
for (const a of D.agents) {
  const txt = [...a.sain.capas, ...a.estropie.capas].map(c => norm(c.texte)).join('\n');
  a.regles = new Map();
  for (const [k, re, , hasX] of RULES) {
    const g = new RegExp(re.source, re.flags.includes('m') ? 'gm' : 'g');
    let m, xs = new Set(), hit = false;
    while ((m = g.exec(txt))) { hit = true; if (hasX && m[1]) xs.add(+m[1]); }
    if (hit) a.regles.set(k, [...xs].sort((x, y) => x - y));
  }
  if (a.mercenaire) a.regles.set('Mercenaire', []);   // règle portée par le nom de capacité, pas par son texte
}
const inTeam = id => team.agents.filter(i => i === id).length;
// libellé et état du bouton d'ajout
function addBtn(a, cls, first) {
  const n = inTeam(a.id), full = n >= a.max;
  const lbl = full ? (a.max > 1 ? `Maximum atteint (${n}/${a.max})` : 'Déjà ajouté') : n ? `Ajouter (${n}/${a.max})` : first;
  return `<button class="${cls}" data-add="${a.id}"${full ? ' disabled aria-disabled="true"' : ''}${a.max > 1 && !full ? ` title="Jusqu'à ${a.max} exemplaires"` : ''}>${lbl}</button>`;
}
const OR = new Map(D.ordres.map(o => [o.id, o]));
D.teams.forEach((t, i) => t.idx = i);

// teams préconstruites qui utilisent chaque agent / ordre
const agentTeams = new Map(), ordreTeams = new Map();
for (const t of D.teams) {
  for (const id of new Set([...t.agents, ...t.alternatifs])) (agentTeams.get(id) || agentTeams.set(id, []).get(id)).push(t.nom);
  for (const id of [...t.ordres, ...(t.ordresAlt || [])]) (ordreTeams.get(id) || ordreTeams.set(id, []).get(id)).push(t.nom);
}
// index de recherche
for (const a of D.agents) a._q = norm([a.nom, a.faction, a.mots.join(' '), ...a.sain.capas.map(c => c.nom + ' ' + c.texte), ...a.estropie.capas.map(c => c.texte)].join(' '));
for (const o of D.ordres) {
  o._q = norm([o.tactique, o.commandement, o.descTac, o.descCom].join(' '));
  o._kw = [...new Set([...(o.descTac + o.descCom).matchAll(/<b>([^<]+)<\/b>/g)].map(m => norm(m[1]).replace(/s$/, '')))];
}
// Synergies : mots-clés d'agent cités (en gras) dans le texte d'un ordre ou dans les capacités d'un agent.
const kwKey = m => norm(m).replace(/s$/, '');
const ALLKW = new Map();                       // clé normalisée → libellé
for (const a of D.agents) for (const m of a.mots) if (!ALLKW.has(kwKey(m))) ALLKW.set(kwKey(m), m);
const KW_RE = [...ALLKW.keys()].sort((x, y) => y.length - x.length).map(k => [k, new RegExp('(^|[^a-z])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + 's?($|[^a-z])')]);
function refsIn(html) {
  const found = new Set();
  for (const [, b] of String(html).matchAll(/<b>([\s\S]*?)<\/b>/g)) { const t = norm(b); for (const [k, re] of KW_RE) if (re.test(t)) found.add(k); }
  return [...found];
}
for (const o of D.ordres) o.refs = refsIn(o.descTac + o.descCom);
for (const a of D.agents) a.refs = refsIn([...a.sain.capas, ...a.estropie.capas].map(c => c.texte).join(' '));
// [{ k, label, n }] : n = agents de l'équipe qui portent ce mot-clé
const synInfo = x => x.refs.map(k => {
  const who = team.agents.filter(i => AG.get(i).mots.some(m => kwKey(m) === k)).map(i => AG.get(i).nom);
  return { k, label: ALLKW.get(k), n: who.length, who };
});
const hasSyn = x => team.agents.length > 0 && synInfo(x).some(r => r.n > 0);
function synHtml(x) {
  const r = synInfo(x); if (!r.length) return '';
  const tot = team.agents.length;
  return `<div class="synline"><b>Synergie :</b> ${r.map(({ label, n, who }) => n ? `<span class="syn-on" tabindex="0" data-tip="${esc(who.join('\n'))}" aria-label="${esc(label)} : ${esc(who.join(', '))}">${esc(label)} (${n}/${tot})</span>` : `<span class="syn-off">${esc(label)}</span>`).join(', ')}</div>`;
}
// étoile aux pointes arrondies, placée dans le bouton « Détails »
const STAR = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3.1-5.4 3.1 1.2-6-4.5-4.2 6.1-.7z" fill="currentColor" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/></svg>';
const synBadge = x => hasSyn(x) ? `<span class="synbadge" title="Synergie avec ton équipe : ${esc(synInfo(x).filter(r => r.n).map(r => r.label).join(', '))}">${STAR}<span class="vh"> (synergie avec ton équipe)</span></span>` : '';
for (const t of D.teams) t._q = norm([t.nom, t.desc, ...t.agents.map(i => AG.get(i).nom), ...t.ordres.map(i => OR.get(i).tactique + ' ' + OR.get(i).commandement)].join(' '));

/* ------------------------------------------------------------------ texte riche du tableur */
const ICONS = {
  damage: ['✹', 'dégât'], shoot: ['⌖', 'tir'], combat: ['⚔', 'combat'], move: ['»', 'mouvement'], range: ['↔', 'portée'],
  baston: ['✊', 'combat (mêlée)'], shield: ['⛨', 'défense'], objo: ['★', 'point de victoire'], dice: ['⚂', 'dé', 'dice'],
  mission: ['✦', 'action de mission'], hp: ['♥', 'point de vie'], '6_side': ['6', 'résultat de 6', 'd6'], '1_side': ['1', 'résultat de 1', 'd6'],
  ready: ['✓', 'se préparer'], bait_token: ['◎', 'jeton appât'], ready_token: ['✓', 'jeton prêt']
};
// Face estropiée : les phrases absentes de la même capacité sur la carte saine sont balisées <add> (affichées en vert).
function markAdded(txt, saneTxt) {
  if (saneTxt == null || txt === saneTxt) return txt;
  const key = x => norm(x).replace(/\s+/g, ' ');
  const known = new Set(String(saneTxt).split(/(?<=[.!?])\s+|\n/).map(key).filter(Boolean));
  return String(txt).split(/((?<=[.!?])\s+|\n)/).map(part => /^\s*$/.test(part) || known.has(key(part)) ? part : `<add>${part}</add>`).join('');
}
function rich(s, nom) {
  if (!s) return '';
  s = String(s).replace(/<<img/g, '<img').replace(/@\[nom\]/g, nom || 'cet agent');
  let out = '', last = 0, stack = [];
  const re = /<(\/?)(b|i|fc|fs|br|img|add)(=[^>]*)?>/g;
  let m;
  while ((m = re.exec(s))) {
    out += esc(s.slice(last, m.index)).replace(/\n/g, '<br>');
    last = re.lastIndex;
    const [, close, tag, arg] = m;
    if (tag === 'br') { out += '<br>'; continue; }
    if (tag === 'img') {
      const k = (arg || '').slice(1).split(';')[0].replace(/^.*\//, '').replace(/(_text)?\.png$/, '');
      const ic = ICONS[k] || ['◆', k];
      out += `<span class="ic ${ic[2] || k}" title="${esc(ic[1])}" aria-label="${esc(ic[1])}">${ic[0]}</span>`;
      continue;
    }
    if (close) { if (stack.length) out += stack.pop(); continue; }
    if (tag === 'b') { out += '<b>'; stack.push('</b>'); }
    else if (tag === 'i') { out += '<i>'; stack.push('</i>'); }
    else if (tag === 'fc') { const c = (arg || '').slice(1).replace(/[^0-9a-f]/gi, ''); out += `<span style="color:#${c}">`; stack.push('</span>'); }
    else if (tag === 'fs') { out += '<span class="fs">'; stack.push('</span>'); }
    else if (tag === 'add') { out += '<span class="added" title="Ajouté sur la carte estropiée">'; stack.push('</span>'); }
  }
  out += esc(s.slice(last)).replace(/\n/g, '<br>');
  while (stack.length) out += stack.pop();
  return out;
}

/* ------------------------------------------------------------------ équipe */
const freeClosed = new Set();   // accordéons d'ordres gratuits refermés par l'utilisateur
let team = { nom: 'Mon équipe', agents: [], leader: -1, ordres: [] };

const teamFaction = () => { const a = team.agents.map(i => AG.get(i)).find(a => !a.mercenaire); return a ? a.faction : null; };
// Ordres gratuits accordés par les capacités : « … sélectionner gratuitement (au maximum) N cartes (d'ordre) X. »
// Une capacité « Leader - … » ne compte que si l'agent est le leader de l'équipe.
const NUM = { un: 1, une: 1, deux: 2, trois: 3 };
for (const a of D.agents) a.gratuits = a.sain.capas.flatMap(c => {
  const m = norm(c.texte).match(/gratuitement (?:au maximum )?(\d+|une?|deux|trois) cartes? (?:d.ordre )?([^.\n]+?)\s*(?:\.|\n|$)/);
  return m ? [{ n: +m[1] || NUM[m[1]] || 1, cat: m[2].trim(), leader: /^leader/.test(norm(c.nom)), capa: stripTags(c.nom).replace(/^Leader\s*-\s*/i, '') }] : [];
});
const prettyType = t => t.split(':').pop().trim().toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, sp, c) => sp + c.toUpperCase()).replace(/ (De|Du|Des) /g, m => m.toLowerCase()).replace(/^Equipement$/, 'Équipement');
for (const o of D.ordres) {
  o._type = norm([o.typeTac, o.typeCom].join(' '));
  // catégories pour le filtre : types spéciaux des deux moitiés, sinon « Classique »
  const sp = [o.typeTac, o.typeCom].filter(t => t && !/^(tactique de bataille|commandement)$/.test(norm(t))).map(prettyType);
  o.cats = sp.length ? [...new Set(sp)] : ['Classique'];
}
// Pour chaque carte de l'équipe : null (payante) ou le libellé de la catégorie qui la rend gratuite.
// Catégorie gratuite → { n : cartes offertes, label } d'après les agents de l'équipe, et pour chaque carte la catégorie qui la couvre.
const catLabel = cat => { const o = D.ordres.find(o => o._type.includes(cat)); return prettyType(o ? [o.typeTac, o.typeCom].filter(Boolean).find(t => norm(t).includes(cat)) : cat); };
function freeInfo() {
  const alloc = new Map();
  team.agents.forEach((id, i) => AG.get(id).gratuits.forEach(g => {
    if (g.leader && i !== team.leader) return;
    const c = alloc.get(g.cat) || { n: 0, label: catLabel(g.cat) };
    c.n += g.n; alloc.set(g.cat, c);
  }));
  const used = new Map();
  const cover = team.ordres.map(id => {
    const o = OR.get(id), cat = [...alloc.keys()].find(c => (used.get(c) || 0) < alloc.get(c).n && o._type.includes(c));
    if (cat) used.set(cat, (used.get(cat) || 0) + 1);
    return cat || null;
  });
  return { alloc, cover };
}
const freeOrdres = () => { const { alloc, cover } = freeInfo(); return cover.map(c => c && alloc.get(c).label); };
const paidCount = () => freeOrdres().filter(f => !f).length;
const extraCount = () => Math.max(0, paidCount() - 2);
const ordreCost = () => EXTRA_COST[Math.min(extraCount(), 3)] + (extraCount() > 3 ? 99 : 0);
const agentPts = () => team.agents.reduce((s, i) => s + (AG.get(i).pts || 0), 0);
const totalPts = () => agentPts() + (extraCount() > 3 ? 8 : ordreCost());
const remaining = () => MAX_PTS - totalPts();

function checks() {
  const r = [];
  const tot = totalPts();
  if (tot > MAX_PTS) r.push(['e', `Total de ${tot} pts : ${tot - MAX_PTS} de trop (30 pts maximum, ordres supplémentaires compris).`]);
  const fac = new Set(team.agents.map(i => AG.get(i)).filter(a => !a.mercenaire).map(a => a.faction));
  if (fac.size > 1) r.push(['e', `Agents de factions différentes (${[...fac].join(', ')}) : une équipe n'a qu'une faction, sauf agents à règle Mercenaire.`]);
  if (paidCount() < 2) r.push(['e', `Au moins 2 cartes d'ordre de base (${paidCount()}/2)${paidCount() < team.ordres.length ? ', en plus des cartes gratuites' : ''}.`]);
  if (extraCount() > 3) r.push(['e', `${paidCount()} cartes d'ordre de base : 5 au maximum (les cartes gratuites ne comptent pas).`]);
  const dup = (key, label) => {
    const c = {}; team.ordres.forEach(i => { const k = norm(OR.get(i)[key]); c[k] = (c[k] || 0) + 1; });
    const d = Object.entries(c).filter(([, n]) => n > 1).map(([k]) => team.ordres.map(i => OR.get(i)[key]).find(x => norm(x) === k));
    if (d.length) r.push(['e', `Deux cartes avec le même nom de ${label} : ${d.join(', ')}.`]);
  };
  dup('tactique', 'tactique de bataille'); dup('commandement', 'commandement');
  if (!team.agents.length) r.push(['w', 'Ajoute des agents depuis la liste.']);
  const cnt = {}; team.agents.forEach(i => cnt[i] = (cnt[i] || 0) + 1);
  const over = Object.entries(cnt).filter(([i, n]) => n > AG.get(+i).max).map(([i, n]) => `${AG.get(+i).nom} ×${n} (max ${AG.get(+i).max})`);
  if (over.length) r.push(['e', `Trop d'exemplaires : ${over.join(', ')}.`]);
  if (team.agents.length && team.leader < 0) r.push(['w', 'Aucun leader désigné (clique sur ☆).']);
  else if (team.leader >= 0 && !AG.get(team.agents[team.leader]).leader) r.push(['w', `${AG.get(team.agents[team.leader]).nom} n'a pas de capacité Leader : il peut être leader, sans bonus.`]);
  const nv = [...new Set(team.agents)].filter(i => !AG.get(i).valide).map(i => AG.get(i).nom);
  if (nv.length) r.push(['w', `Équilibrage pas encore validé : ${nv.join(', ')}.`]);
  if (!r.some(x => x[0] === 'e') && team.agents.length) r.push(['o', 'Équipe légale.']);
  return r;
}

function addAgent(id) {
  if (inTeam(id) >= AG.get(id).max) { say(`${AG.get(id).nom} : maximum atteint.`); return false; }
  const facBefore = teamFaction();
  team.agents.push(id);
  if (team.leader < 0) { const i = team.agents.findIndex(x => AG.get(x).leader); team.leader = i; }
  // premier agent non Mercenaire : la faction de l'équipe devient le filtre de faction des agents
  const facAfter = teamFaction();
  if (!facBefore && facAfter) { F.agents.faction = new Set([facAfter]); if (tab === 'agents') renderFilters(); }
  changed(`${AG.get(id).nom} ajouté.` + (AG.get(id).valide ? '' : ' Attention : son équilibrage n\'est pas encore validé.'));
}
function removeAgent(idx) {
  const nm = AG.get(team.agents[idx]).nom;
  team.agents.splice(idx, 1);
  if (team.leader === idx) team.leader = -1; else if (team.leader > idx) team.leader--;
  changed(`${nm} retiré.`);
}
function toggleOrdre(id) {
  const i = team.ordres.indexOf(id);
  if (i >= 0) team.ordres.splice(i, 1); else team.ordres.push(id);
  changed();
}
function loadTeam(t, withAlt) {
  if ((team.agents.length || team.ordres.length) && !confirm(`Remplacer l'équipe actuelle par « ${t.nom} » ?`)) return false;
  team = { nom: t.nom, agents: [...t.agents, ...(withAlt ? t.alternatifs : [])], leader: -1, ordres: [...t.ordres, ...(withAlt ? t.ordresAlt || [] : [])] };
  team.leader = Math.max(0, team.agents.findIndex(x => AG.get(x).leader));
  // la faction de la team chargée devient le filtre de faction des agents
  const fac = teamFaction();
  if (fac) { F.agents.faction = new Set([fac]); if (tab === 'agents') renderFilters(); }
  changed(`« ${t.nom} » chargée.`);
}

/* ------------------------------------------------------------------ partage via l'adresse */
const b64e = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64d = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
// Application installée (écran d'accueil) : l'équipe est aussi enregistrée dans le téléphone et retrouvée à la réouverture.
const isApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const STORE_KEY = 'intervention.team';
const store = { get() { try { return localStorage.getItem(STORE_KEY) || ''; } catch (e) { return ''; } },
  set(v) { try { v ? localStorage.setItem(STORE_KEY, v) : localStorage.removeItem(STORE_KEY); } catch (e) { /* stockage indisponible */ } } };
function writeHash() {
  const h = team.agents.length || team.ordres.length || team.nom !== 'Mon équipe'
    ? '#e=' + b64e(JSON.stringify({ n: team.nom, a: team.agents, l: team.leader, o: team.ordres })) : ' ';
  history.replaceState(null, '', h === ' ' ? location.pathname + location.search : h);
  if (isApp()) store.set(h === ' ' ? '' : h);
}
function readHash() {
  const m = location.hash.match(/#e=([\w-]+)/);
  if (!m) return;
  try {
    const j = JSON.parse(b64d(m[1]));
    team = { nom: String(j.n || 'Mon équipe').slice(0, 60), agents: (j.a || []).filter(i => AG.has(i)), leader: -1, ordres: (j.o || []).filter(i => OR.has(i)) };
    team.leader = Number.isInteger(j.l) && j.l < team.agents.length ? j.l : -1;
  } catch (e) { /* lien invalide : on ignore */ }
}

/* ------------------------------------------------------------------ filtres */
const F = {
  agents: { q: '', regles: new Set(), faction: new Set(), ptsMin: '', ptsMax: '', mots: new Set(), socle: new Set(), team: '', valide: true, leader: false, compat: false, sort: 'faction' },
  ordres: { q: '', cats: new Set(), timing: new Set(), syn: false, used: false, inteam: false, sort: 'ordre' },
  teams: { q: '', faction: new Set(), sort: 'nom' }
};
let tab = 'agents', view = 'carte';
const SORTS = {
  agents: [['faction', 'Faction puis nom'], ['nom', 'Nom'], ['ptsA', 'Points croissants'], ['ptsD', 'Points décroissants'], ['pv', 'Points de vie'], ['mv', 'Mouvement']],
  ordres: [['ordre', 'Ordre du tableur'], ['tac', 'Tactique (A→Z)'], ['com', 'Commandement (A→Z)']],
  teams: [['nom', 'Nom'], ['ordre', 'Ordre du tableur'], ['nb', "Nombre d'agents"]]
};

function count(arr, key) { const c = new Map(); arr.forEach(x => [].concat(key(x)).forEach(k => k != null && String(k).trim() && k !== '?' && c.set(k, (c.get(k) || 0) + 1))); return c; }
// Icônes de faction (assets/factions/*.webp), retrouvées par nom normalisé : « Nécron » → necron, « T'au » → tau…
const FACTION_ICONS = ['chaos', 'eldar', 'imperium', 'necron', 'ork', 'tau', 'tyranide'];
const factionIcon = f => { const k = norm(f).replace(/[^a-z]/g, '').replace(/s$/, ''); return FACTION_ICONS.includes(k) ? `assets/factions/${k}.webp` : null; };
function factionGroup(title, set, counts, opts = {}) {
  const keys = [...counts.keys()].sort((a, b) => String(a).localeCompare(String(b), 'fr'));
  return `<div class="fgroup" data-set="${title}" data-single><h3>${esc(opts.label || title)}<small>une à la fois</small></h3>
    <div class="fchips">${keys.map(k => { const ic = factionIcon(k), on = set.has(String(k)), n = counts.get(k);
      return `<button class="chip fchip${ic ? '' : ' txt'}" data-k="${esc(k)}" aria-pressed="${on}" title="${esc(k)} : ${n}">${ic ? `<img src="${ic}" alt="">` : ''}<span class="${ic ? 'vh' : 'fl'}">${esc(k)}</span><span class="n" aria-label="${n} résultat${n > 1 ? 's' : ''}">${n}</span></button>`; }).join('')}</div></div>`;
}
function chipGroup(title, set, counts, opts = {}) {
  if (opts.icons) return factionGroup(title, set, counts, opts);
  const keys = [...counts.keys()].sort(opts.sort || ((a, b) => String(a).localeCompare(String(b), 'fr')));
  const more = keys.length > 18;
  return `<div class="fgroup" data-set="${title}"><h3>${esc(opts.label || title)}${opts.hint ? `<small>${esc(opts.hint)}</small>` : ''}</h3>
    <div class="chips${more ? ' more' : ''}">${keys.map(k => `<button class="chip" data-k="${esc(k)}" aria-pressed="${set.has(String(k))}">${esc(opts.fmt ? opts.fmt(k) : k)}<span class="n">${counts.get(k)}</span></button>`).join('')}</div>
    ${more ? `<button class="link" data-more>Voir tout (${keys.length})</button>` : ''}</div>`;
}
// Le slider ne propose que les coûts existants (4, 5, 6, 8, 10, 15…) : ses positions sont des indices dans PTS_VALUES.
const PTS_VALUES = [...new Set(D.agents.map(a => a.pts).filter(Number.isFinite))].sort((a, b) => a - b);
const PTS_RANGE = () => [PTS_VALUES[0], PTS_VALUES[PTS_VALUES.length - 1]];
const ptsBounds = f => { const [mn, mx] = PTS_RANGE(); const lo = f.ptsMin === '' ? mn : +f.ptsMin, hi = f.ptsMax === '' ? mx : +f.ptsMax; return [lo, hi, mn, mx]; };
const ptsLabel = (lo, hi, mn, mx) => lo === mn && hi === mx ? 'Tous' : lo === hi ? `${lo} pts` : `${lo} – ${hi} pts`;
const ptsPc = v => PTS_VALUES.length < 2 ? 0 : PTS_VALUES.indexOf(v) / (PTS_VALUES.length - 1) * 100;
function ptsSlider(f) {
  const [lo, hi, mn, mx] = ptsBounds(f), last = PTS_VALUES.length - 1;
  return `<div class="fgroup" id="ptsGroup"><h3>Coût<small id="ptsLbl">${ptsLabel(lo, hi, mn, mx)}</small></h3>
    <div class="range" style="--lo:${ptsPc(lo)}%;--hi:${ptsPc(hi)}%">
      <input type="range" data-pts="ptsMin" min="0" max="${last}" step="1" value="${PTS_VALUES.indexOf(lo)}" aria-label="Coût minimum" aria-valuetext="${lo} pts">
      <input type="range" data-pts="ptsMax" min="0" max="${last}" step="1" value="${PTS_VALUES.indexOf(hi)}" aria-label="Coût maximum" aria-valuetext="${hi} pts">
    </div>
    <div class="range-ticks">${PTS_VALUES.map((v, k) => `<span style="left:${k / last * 100}%">${v}</span>`).join('')}</div></div>`;
}
const chk = (k, label, on) => `<label class="chk"><input type="checkbox" data-chk="${k}" ${on ? 'checked' : ''}>${esc(label)}</label>`;

const GROUPS = {
  agents: [['faction', 'Faction', a => a.faction, { icons: true }], null, ['mots', 'Mots-clés', a => a.mots.filter(m => m !== a.faction), { hint: 'tous requis' }], ['socle', 'Socle', a => a.socle], ['regles', 'Règles spéciales', a => [...a.regles.keys()], { hint: 'au moins une' }]],
  ordres: [['cats', 'Type de carte', o => o.cats], ['timing', 'Moment de jeu', o => [o.timingTac, o.timingCom].map(stripTags)]],
  teams: [['faction', 'Faction', t => teamFactions(t), { icons: true }]]
};
// Compte de chaque tag parmi les éléments qui passent les autres filtres ; un tag à 0 disparaît, sauf s'il est sélectionné.
function groupCounts(key, fn) {
  const set = F[tab][key], c = count(ITEMS().filter(matcher(key === 'mots' ? null : key)), fn);
  set.forEach(k => { if (!c.has(k)) c.set(k, 0); });
  return c;
}
const groupHtml = ([key, label, fn, o = {}]) => chipGroup(key, F[tab][key], groupCounts(key, fn), { label, ...o });
function refreshChips() {
  const ae = document.activeElement, fk = ae?.classList?.contains('chip') ? [ae.closest('[data-set]').dataset.set, ae.dataset.k] : null;
  GROUPS[tab].filter(Boolean).forEach(g => {
    const el = $(`#filterBody [data-set="${g[0]}"]`); if (!el) return;
    const open = el.querySelector('.chips.open'), t = document.createElement('div');
    t.innerHTML = groupHtml(g);
    const n = t.firstElementChild;
    if (open && n.querySelector('.chips.more')) { n.querySelector('.chips').classList.add('open'); n.querySelector('[data-more]').textContent = 'Réduire'; }
    el.replaceWith(n);
  });
  if (fk) [...document.querySelectorAll(`#filterBody [data-set="${fk[0]}"] .chip`)].find(c => c.dataset.k === fk[1])?.focus();
}

function renderFilters() {
  const f = F[tab], b = $('#filterBody');
  $('#q').value = f.q;
  if (tab === 'agents') {
    b.innerHTML =
      GROUPS.agents.map(g => g ? groupHtml(g) : ptsSlider(f)).join('') +
      `<div class="fgroup"><h3>Team préconstruite</h3><select data-sel="team"><option value="">Toutes</option>${D.teams.map(t => `<option value="${t.idx}" ${String(t.idx) === f.team ? 'selected' : ''}>${esc(t.nom)}</option>`).join('')}</select></div>` +
      `<div class="fgroup"><h3>Options</h3>${chk('valide', 'Équilibrage validé', f.valide)}${chk('leader', 'Avec capacité Leader', f.leader)}${chk('compat', 'Compatible avec mon équipe (faction et points restants)', f.compat)}</div>`;
  } else if (tab === 'ordres') {
    b.innerHTML =
      GROUPS.ordres.map(groupHtml).join('') +
      `<div class="fgroup"><h3>Options</h3>${chk('syn', 'En synergie avec mes agents (mots-clés cités)', f.syn)}${chk('used', 'Utilisée par une team préconstruite', f.used)}${chk('inteam', 'Déjà dans mon équipe', f.inteam)}</div>`;
  } else {
    b.innerHTML = groupHtml(GROUPS.teams[0]);
  }
  $('#sort').innerHTML = SORTS[tab].map(([k, l]) => `<option value="${k}" ${f.sort === k ? 'selected' : ''}>${l}</option>`).join('');
  $('#viewSeg').hidden = tab !== 'agents';   // Cartes / Fiches : seulement pour les agents (les teams sont toujours en cartes)
}

$('#filterBody').addEventListener('click', e => {
  const c = e.target.closest('.chip');
  if (c) {
    const g = c.closest('[data-set]'), set = F[tab][g.dataset.set], k = c.dataset.k;
    if (set.has(k)) set.delete(k); else { if (g.hasAttribute('data-single')) set.clear(); set.add(k); }   // faction : une seule active, reste jusqu'au prochain clic
    c.setAttribute('aria-pressed', set.has(k));
    renderList(); return;
  }
  const m = e.target.closest('[data-more]');
  if (m) { const ch = m.previousElementSibling; ch.classList.toggle('open'); m.textContent = ch.classList.contains('open') ? 'Réduire' : `Voir tout (${ch.children.length})`; }
});
$('#filterBody').addEventListener('input', e => {
  const k = e.target.dataset.pts;
  if (!k) return;
  const f = F[tab], g = e.target.closest('.range'), [a, b] = g.querySelectorAll('input');
  let li = +a.value, hiI = +b.value;
  if (li > hiI) { if (k === 'ptsMin') a.value = li = hiI; else b.value = hiI = li; }
  const lo = PTS_VALUES[li], hi = PTS_VALUES[hiI], [mn, mx] = PTS_RANGE();
  f.ptsMin = lo === mn ? '' : lo; f.ptsMax = hi === mx ? '' : hi;
  a.setAttribute('aria-valuetext', lo + ' pts'); b.setAttribute('aria-valuetext', hi + ' pts');
  g.style.setProperty('--lo', ptsPc(lo) + '%'); g.style.setProperty('--hi', ptsPc(hi) + '%');
  a.style.zIndex = hi === lo && hi === mx ? 3 : '';   // poignée min attrapable quand elle est collée au maximum
  $('#ptsLbl').textContent = ptsLabel(lo, hi, mn, mx);
  renderList();
});
$('#filterBody').addEventListener('change', e => {
  if (e.target.dataset.pts) return;
  if (e.target.dataset.chk) F[tab][e.target.dataset.chk] = e.target.checked;
  if (e.target.dataset.sel) F[tab][e.target.dataset.sel] = e.target.value;
  renderList();
});
// Mobile : recherche, onglets, tri et affichage forment un seul bloc collant en haut de l'écran.
const mobileMQ = matchMedia('(max-width:760px)');
function placeTabs() {
  const tabs = $('.tabs'), box = $('#filters .box');
  if (mobileMQ.matches) { if (tabs.parentElement !== box) box.insertBefore(tabs, $('#filterBody')); }
  else if (tabs.parentElement !== $('#center')) $('#center').insertBefore(tabs, $('#list'));
}
mobileMQ.addEventListener('change', () => { placeTabs(); if (!mobileMQ.matches) teamSheet(false); });
placeTabs();
// Mobile : « Mon équipe » s'ouvre en panneau par-dessus la liste, sans perdre la position de défilement.
function teamSheet(open) {
  document.body.classList.toggle('sheet-open', open);
  $('#team').classList.toggle('sheet', open);
  $('#fab').setAttribute('aria-expanded', open);
  if (open) $('#teamClose').focus(); else $('#fab').focus({ preventScroll: true });
}
$('#fab').addEventListener('click', e => { if (!mobileMQ.matches) return; e.preventDefault(); teamSheet(!$('#team').classList.contains('sheet')); });
$('#teamClose').addEventListener('click', () => teamSheet(false));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#team').classList.contains('sheet') && !$('#dlg').open) teamSheet(false); });

$('#ftog').addEventListener('click', e => { const b = $('#filters .box'); b.classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', b.classList.contains('open')); });
$('#q').addEventListener('input', e => { F[tab].q = e.target.value; renderList(); });
$('#sort').addEventListener('change', e => { F[tab].sort = e.target.value; renderList(); });
$('#reset').addEventListener('click', () => {
  const f = F[tab];
  for (const k in f) if (f[k] instanceof Set) f[k].clear(); else if (typeof f[k] === 'boolean') f[k] = tab === 'agents' && k === 'valide'; else if (k !== 'sort') f[k] = '';
  renderFilters(); renderList();
});

/* ------------------------------------------------------------------ listes */
const teamKw = () => new Set(team.agents.flatMap(i => AG.get(i).mots.map(m => norm(m).replace(/s$/, ''))));
const synergy = (o) => synInfo(o).filter(r => r.n).map(r => r.label);

// Prédicat de filtrage. `skip` ignore un groupe de tags (pour compter ses valeurs comme des facettes).
function matcher(skip) {
  const f = F[tab], q = norm(f.q).split(/\s+/).filter(Boolean);
  const qok = x => q.every(w => x._q.includes(w));
  if (tab === 'agents') {
    const fac = teamFaction(), rem = remaining(), tm = f.team !== '' ? D.teams[+f.team] : null, [lo, hi] = ptsBounds(f);
    return a => qok(a)
      && (skip === 'faction' || !f.faction.size || f.faction.has(a.faction) || a.mercenaire)   // mercenaires : jouables dans toutes les factions
      && a.pts >= lo && a.pts <= hi
      && [...f.mots].every(m => a.mots.includes(m))
      && (skip === 'socle' || !f.socle.size || f.socle.has(a.socle))
      && (skip === 'regles' || !f.regles.size || [...f.regles].some(k => a.regles.has(k)))
      && (!f.valide || a.valide) && (!f.leader || a.leader)
      && (!tm || tm.agents.includes(a.id) || tm.alternatifs.includes(a.id))
      && (!f.compat || ((!fac || a.mercenaire || a.faction === fac) && a.pts <= rem));
  }
  if (tab === 'ordres') {
    const kw = teamKw();
    return o => qok(o)
      && (skip === 'cats' || !f.cats.size || o.cats.some(c => f.cats.has(c)))
      && (skip === 'timing' || !f.timing.size || f.timing.has(stripTags(o.timingTac)) || f.timing.has(stripTags(o.timingCom)))
      && (!f.syn || synergy(o).length) && (!f.used || ordreTeams.has(o.id)) && (!f.inteam || team.ordres.includes(o.id));
  }
  return t => qok(t) && (skip === 'faction' || !f.faction.size || teamFactions(t).some(x => f.faction.has(x)));
}
const ITEMS = () => ({ agents: D.agents, ordres: D.ordres, teams: D.teams })[tab];

function filtered() {
  const f = F[tab], r = ITEMS().filter(matcher());
  if (tab === 'agents') {
    const s = { nom: (a, b) => a.nom.localeCompare(b.nom, 'fr'), faction: (a, b) => a.faction.localeCompare(b.faction, 'fr') || a.nom.localeCompare(b.nom, 'fr'),
      ptsA: (a, b) => a.pts - b.pts || a.nom.localeCompare(b.nom, 'fr'), ptsD: (a, b) => b.pts - a.pts || a.nom.localeCompare(b.nom, 'fr'),
      pv: (a, b) => (b.sain.pv || 0) - (a.sain.pv || 0), mv: (a, b) => (b.sain.mv || 0) - (a.sain.mv || 0) }[f.sort];
    return s ? r.sort(s) : r;
  }
  if (tab === 'ordres') {
    if (f.sort === 'tac') r.sort((a, b) => a.tactique.localeCompare(b.tactique, 'fr'));
    if (f.sort === 'com') r.sort((a, b) => a.commandement.localeCompare(b.commandement, 'fr'));
    return r;
  }
  if (f.sort === 'nom') r.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  if (f.sort === 'nb') r.sort((a, b) => b.agents.length - a.agents.length);
  return r;
}

// Statistiques ; avec `ref` (profil sain), chaque valeur de la carte estropiée est colorée : vert si meilleure, rouge si moins bonne.
const numOf = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; };
function cmpCls(v, r, higherBetter) {
  if (r == null) return '';
  const a = numOf(v), b = numOf(r);
  if (a == null || b == null || a === b) return '';
  return (a > b) === higherBetter ? 'up' : 'down';
}
const part = (v, r, hb) => { const c = cmpCls(v, r, hb); return `<b${c ? ` class="${c}" title="${c === 'up' ? 'Meilleur' : 'Moins bon'} que la carte saine (${esc(r)})"` : ''}>${esc(v)}</b>`; };
function statsHtml(p, ref) {
  const R = ref || {};
  const st = (lbl, title, inner) => `<span class="st" title="${esc(title)}">${lbl} ${inner}</span>`;
  const has = v => v != null && v !== '-' && v !== '';
  return (has(p.pv) ? st('♥', 'Points de vie', part(p.pv, ref && R.pv, true)) : '') +
    (has(p.nc) ? st('⚔', 'Combat : dés × seuil', part(p.nc, ref && R.nc, true) + '×' + part(p.vc, ref && R.vc, false)) : '') +
    (has(p.nt) ? st('⌖', 'Tir : dés × seuil', part(p.nt, ref && R.nt, true) + '×' + part(p.vt, ref && R.vt, false)) : '') +
    (has(p.vd) ? st('⛨', 'Défense', part(p.vd, ref && R.vd, false)) : '') +
    (has(p.mv) ? st('»', 'Mouvement', part(p.mv, ref && R.mv, true)) : '');
}
function agentCard(a) {
  const n = team.agents.filter(i => i === a.id).length;
  const fac = teamFaction(), off = fac && !a.mercenaire && a.faction !== fac;
  const head = `<button class="hd" data-open="${a.id}"><span class="nm">${esc(a.nom)}</span><span class="pts">${a.pts}<small> pts</small></span></button>`;
  const body = view === 'carte'
    ? `<button class="cardimg-btn" data-open="${a.id}" style="all:unset;cursor:zoom-in;display:block">${imgTag(a.sain.img, 'Carte de ' + a.nom, 'cardimg', 'cardimg', 'loading="lazy"')}</button>`
    : `<div class="bd"><div class="kw">${esc(a.mots.join(' · '))}</div><div class="stats">${statsHtml(a.sain)}</div>
       <ul class="caps">${a.sain.capas.map(c => `<li class="${c.icone === 'leader' ? 'ld' : ''}"><span class="t">${esc(stripTags(c.nom))}</span></li>`).join('')}</ul>
       <div class="badges">${a.valide ? '' : '<span class="bdg nv">équilibrage non validé</span>'}${a.mercenaire ? '<span class="bdg merc">Mercenaire</span>' : ''}<span class="bdg">socle ${esc(a.socle)}</span></div></div>`;
  const ld = team.leader >= 0 && team.agents[team.leader] === a.id;
  return `<article class="ag${n ? ' in' : ''}${n >= a.max ? ' full' : ''}${ld ? ' isleader' : ''}">${view === 'carte' ? '' : head}${body}<div class="ft">
    <button data-open="${a.id}">Détails${n >= a.max ? '' : synBadge(a)}</button>
    ${addBtn(a, 'add', 'Ajouter')}</div></article>`;
}
// Couleur du bandeau d'une moitié de carte d'ordre (classe CSS)
function halfKind(o, cls) {
  const t = norm(cls === 'tac' ? o.typeTac : o.typeCom), d = norm(cls === 'tac' ? o.descTac : o.descCom);
  if (/benediction/.test(t)) return 'benediction';
  if (/ordre imperial/.test(t)) return 'imperial';
  if (o.cats.includes('Lames de Khaine')) return /\bvengeur/.test(d) ? 'vengeur' : /\bbanshee/.test(d) ? 'banshee' : /\bscorpion/.test(d) ? 'scorpion' : '';
  if (o.cats.includes('Classique')) return 'cl-' + cls;
  // moitié « Commandement » ou « Tactique de bataille » d'une carte spéciale (ex. Bénédiction de Martyr) : couleurs classiques
  return /^commandement$/.test(t) ? 'cl-com' : /^tactique de bataille$/.test(t) ? 'cl-tac' : '';
}
const halfType = (o, cls) => { const t = cls === 'tac' ? o.typeTac : o.typeCom; return t ? prettyType(t) : cls === 'tac' ? 'Tactique de bataille' : 'Commandement'; };
function ordreHalves(o) {
  const half = (cls, nom, tm, d) => `<div class="half ${cls} ${halfKind(o, cls)}"><div class="ban"><small>${esc(halfType(o, cls))}</small>${esc(nom)}</div><div class="tm">Activation : ${rich(tm) || '—'}</div><div class="txt">${rich(d)}</div></div>`;
  return half('tac', o.tactique, o.timingTac, o.descTac) + half('com', o.commandement, o.timingCom, o.descCom);
}
function ordreCard(o, kw) {
  const inT = team.ordres.includes(o.id), syn = synergy(o), used = ordreTeams.get(o.id);
  return `<article class="or${inT ? ' in' : ''}${o.cats.includes('Classique') ? ' classique' : ''}" data-card="${o.id}">${ordreHalves(o)}
    <div class="oteams small mute">${used ? esc(used.join(', ')) : ''}</div>
    <div class="ft"><button class="det" data-openo="${o.id}">Détails${synBadge(o)}</button><button class="add ${inT ? '' : 'pri'}" data-ordre="${o.id}">${inT ? 'Retirer' : 'Ajouter'}</button></div></article>`;
}
// Détail d'une carte d'ordre (depuis la colonne de l'équipe)
function openOrdre(id) {
  const o = OR.get(id), inT = team.ordres.includes(id), used = ordreTeams.get(id), syn = synergy(o), nav = navBtns('ordres', id);
  $('#dlgBody').innerHTML = `<div class="dlgo"><div class="head"><div class="htitle"><h2>${esc(o.tactique)} // ${esc(o.commandement)}</h2>${nav.pos}</div><button class="x" data-close aria-label="Fermer">✕</button></div>
    <article class="or${o.cats.includes('Classique') ? ' classique' : ''}">${ordreHalves(o)}</article>
    <p class="small mute">Type : ${esc(o.cats.join(', '))}${used ? ' · Teams préconstruites : ' + esc(used.join(', ')) : ''}</p>${synHtml(o)}
    <div class="row"><button class="${inT ? '' : 'pri'}" data-ordre="${id}" data-close>${inT ? "Retirer de l'équipe" : "Ajouter à l'équipe"}</button></div></div>`;
  $('#dlg').classList.add('narrow');
  $('#dlgBody').insertAdjacentHTML('beforeend', nav.arrows);
  if (!$('#dlg').open) $('#dlg').showModal();
  placeNav();
}
// Bannières d'illustration des teams préconstruites (remplacent l'image de la carte de liste, qui doublonne la description)
const TEAM_BANNERS = {
  'rangers skitarii': 'rangers_skitarii', 'incursion sicarienne': 'incursion_sicarienne',
  'garde du libre marchand': 'garde_libre_marchand', 'chevaliers gris': 'chevaliers_gris',
  'le regiment des tranchees': 'regiment_tranchees', 'suite funeraire necron': 'suite_funeraire',
  'cercle hierotek': 'cercle_hierotek', 'unite speciale kasrkin': 'kasrkin',
  'bande de bouzilleurs': 'bouzilleurs_a', 'kroots': 'kroots',
  'ce not butin !': 'ce_not_butin', 'suivre la piste': 'suivre_piste',
  "l'innocence n'existe pas": 'innocence_existe_pas',
  'bravoure et miracles': 'bravoure_miracles',
  'lames de khaine': 'lames_khaine', "les rescapes de l'enfer": 'rescapes_enfer', "les serres de l'empereur": 'serres_empereur'
};
// Faction(s) d'une team préconstruite : celles de ses agents hors Mercenaires (repli sur tous si elle n'a que des Mercenaires)
function teamFactions(t) {
  const own = t.agents.map(i => AG.get(i)).filter(a => !a.mercenaire);
  return [...new Set((own.length ? own : t.agents.map(i => AG.get(i))).map(a => a.faction))];
}
function teamCard(t) {
  const pts = t.agents.reduce((s, i) => s + AG.get(i).pts, 0);
  // même présentation que la colonne de l'équipe : une boîte par agent (×N si plusieurs), étoile Leader, points au bout
  const leadId = t.agents.find(i => AG.get(i).leader);
  const group = ids => ids.reduce((g, i) => { const r = g.find(r => r.id === i); r ? r.n++ : g.push({ id: i, n: 1 }); return g; }, []);
  const li = ({ id, n }, alt) => { const a = AG.get(id), L = !alt && id === leadId;
    return `<li class="${alt ? 'alt' : ''}${L ? ' isleader' : ''}"><span class="lead" aria-hidden="true"${a.leader ? ` title="${L ? 'Leader' : 'Capacité Leader'}"` : ''}>${a.leader ? (L ? '★' : '☆') : ''}</span><span class="n" data-open="${id}" tabindex="0" role="button">${esc(a.nom)}${n > 1 ? ` <span class="mult">×${n}</span>` : ''}${alt ? ' <span class="alttag">alternatif</span>' : ''}</span><span class="p">${a.pts * n} pts</span></li>`; };
  const bn = TEAM_BANNERS[norm(t.nom)];
  const img = bn ? `<img class="teambanner" src="assets/teams/${bn}.webp" alt="" loading="lazy">`
    : '<div class="teambanner pending" role="img" aria-label="Illustration en attente"><span>Image en attente</span></div>';
  const ics = teamFactions(t).map(f => [f, factionIcon(f)]).filter(x => x[1])
    .map(([f, ic]) => `<img class="tmfac" src="${ic}" alt="${esc(f)}" title="${esc(f)}">`).join('');
  return `<article class="tm-card">${img}<h3>${ics}<span>${esc(t.nom)}</span></h3><p class="desc">${esc(stripTags(t.desc))}</p>
    <div class="small mute">${t.agents.length} agents · ${pts} pts d'agents</div>
    <ul class="tlist tmlist">${group(t.agents).map(g => li(g)).join('')}${group(t.alternatifs).map(g => li(g, 1)).join('')}${t.libres.map(l => `<li class="alt"><span class="lead"></span><span class="n">${esc(l)}</span></li>`).join('')}</ul>
    <div class="tm-ords"><b>Ordres</b>${t.ordres.length ? `<ul>${[...t.ordres.map(i => [i, 0]), ...(t.ordresAlt || []).map(i => [i, 1])].map(([i, alt]) => { const o = OR.get(i);
      return `<li${alt ? ' class="alt" title="Ordre alternatif : chargé avec « Charger avec les alternatifs »"' : ''}><button class="on" data-openo="${i}" title="Voir la carte"><span class="oh tac ${halfKind(o, 'tac')}">${esc(o.tactique)}</span><span class="oh com ${halfKind(o, 'com')}">${esc(o.commandement)}</span></button></li>`; }).join('')}</ul>` : ' —'}</div>
    <div class="ft"><button class="pri" data-load="${t.idx}">Charger</button>${t.alternatifs.length || (t.ordresAlt || []).length ? `<button data-loadalt="${t.idx}">Charger avec les alternatifs</button>` : ''}</div></article>`;
}

function renderList() {
  const r = filtered(), L = $('#list');
  refreshChips();
  L.className = 'grid' + ((view === 'carte' && tab === 'agents') || tab === 'teams' ? ' cards' : '') + (tab === 'ordres' ? ' ordres' : '');
  const kw = teamKw();
  L.innerHTML = r.map(x => tab === 'agents' ? agentCard(x) : tab === 'ordres' ? ordreCard(x, kw) : teamCard(x)).join('');
  $('#empty').hidden = r.length > 0;
  const tot = { agents: D.agents.length, ordres: D.ordres.length, teams: D.teams.length };
  $('#cA').textContent = tab === 'agents' ? `${r.length}/${tot.agents}` : tot.agents;
  $('#cO').textContent = tab === 'ordres' ? `${r.length}/${tot.ordres}` : tot.ordres;
  $('#cT').textContent = tab === 'teams' ? `${r.length}/${tot.teams}` : tot.teams;
}

/* ------------------------------------------------------------------ animation d'ajout : la carte vole jusqu'à l'équipe */
function flyToTeam(from, img, a, target) {
  const li = target || (a && a.id != null && $(`#tAgents li[data-id="${a.id}"]`)) || $('#tAgents').lastElementChild;
  const visible = el => { if (!el) return null; const r = el.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight ? r : null; };
  const to = visible(li) || visible($('#fab'));
  if (li) { li.classList.remove('just'); void li.offsetWidth; li.classList.add('just'); }
  if (!to || !from.width || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const g = document.createElement('div');
  g.className = 'flyer';
  g.innerHTML = img ? `<img src="${img}" alt="">` : `<span>${esc(a.nom)}</span>`;
  if (!img && from.height > 220) { g.style.top = (from.top + from.height / 2 - 60) + 'px'; g.style.height = '120px'; from = { left: from.left, top: from.top + from.height / 2 - 60, width: from.width, height: 120 }; }
  Object.assign(g.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px' });
  document.body.append(g);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const sc = Math.max(.08, Math.min(to.width / from.width, to.height / from.height));
  g.animate([
    { transform: 'translate(0,0) scale(1) rotate(0)', opacity: 1, offset: 0 },
    { transform: `translate(${dx * .35}px,${dy * .35 - 80}px) scale(.7) rotate(-6deg)`, opacity: 1, offset: .35 },
    { transform: `translate(${dx}px,${dy}px) scale(${sc}) rotate(0)`, opacity: .2 }
  ], { duration: 650, easing: 'cubic-bezier(.5,0,.3,1)' }).onfinish = () => g.remove();
}

document.addEventListener('click', e => {
  const oo = e.target.closest('#list [data-openo]');
  if (oo) { openOrdre(+oo.dataset.openo); return; }
  // clic n'importe où sur une carte d'ordre de la liste (hors boutons) : ouvrir son détail
  const oc = e.target.closest('#list .or[data-card]');
  if (oc && !e.target.closest('button, a')) { openOrdre(+oc.dataset.card); return; }
  const t = e.target.closest('[data-add],[data-open],[data-ordre],[data-load],[data-loadalt]');
  if (!t) return;
  if (t.dataset.add) {
    if (t.disabled) return;
    const src = t.closest('.ag') || t.closest('.dlg')?.querySelector('.imgs img, .imgs .imgfail') || t;
    const from = src.getBoundingClientRect(), img = src.querySelector?.('img.cardimg')?.currentSrc || (src.tagName === 'IMG' ? src.currentSrc : '');
    if (addAgent(+t.dataset.add) === false) return;
    flyToTeam(from, img, AG.get(+t.dataset.add));
  }
  else if (t.dataset.open) { e.preventDefault(); openAgent(+t.dataset.open); }
  else if (t.dataset.ordre) {
    const id = +t.dataset.ordre, adding = !team.ordres.includes(id), from = t.closest('.or')?.getBoundingClientRect();
    toggleOrdre(id);
    if (adding && from) { const o = OR.get(id); flyToTeam(from, '', { nom: o.tactique + ' // ' + o.commandement }, (li => li && !li.offsetParent ? li.closest('details')?.querySelector('summary') : li)($(`#tOrdres [data-rmo="${id}"]`)?.closest('li'))); }
  }
  else if (t.dataset.load || t.dataset.loadalt) {
    if (loadTeam(D.teams[+(t.dataset.load || t.dataset.loadalt)], !!t.dataset.loadalt) === false) return;
    // ordinateur : remonter en haut de la page pour voir l'équipe chargée
    if (mobileMQ.matches) teamSheet(true);   // mobile : la page ne bouge pas, le panneau de l'équipe s'ouvre
    else scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  }
});
document.querySelectorAll('[role=tab]').forEach(b => b.addEventListener('click', () => {
  tab = b.dataset.tab;
  document.querySelectorAll('[role=tab]').forEach(x => x.setAttribute('aria-selected', x === b));
  renderFilters(); renderList();
}));
$('#viewSeg').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  view = b.dataset.view;
  $('#viewSeg').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
  renderList();
});

/* ------------------------------------------------------------------ effet de volume au survol (mode carte) */
const tiltOK = matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)');
let tiltEl = null;
$('#list').addEventListener('pointermove', e => {
  if (!tiltOK.matches || e.pointerType !== 'mouse') return;
  const c = e.target.closest('.cards > .ag, .cards > .tm-card, .ordres > .or');
  if (tiltEl && tiltEl !== c) untilt();
  if (!c) return;
  const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  c.style.setProperty('--ry', ((x - .5) * 16).toFixed(2) + 'deg');
  c.style.setProperty('--rx', ((.5 - y) * 12).toFixed(2) + 'deg');
  c.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
  c.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
  c.classList.add('tilt'); tiltEl = c;
});
function untilt() { if (!tiltEl) return; tiltEl.classList.remove('tilt'); tiltEl.style.removeProperty('--rx'); tiltEl.style.removeProperty('--ry'); tiltEl = null; }
$('#list').addEventListener('pointerleave', untilt);

/* ------------------------------------------------------------------ aperçu de la carte au survol de l'équipe */
const peek = document.createElement('div');
peek.className = 'peek'; peek.setAttribute('aria-hidden', 'true'); peek.hidden = true;
document.body.append(peek);
function showPeek(li) {
  const r = li.getBoundingClientRect(), oid = +li.querySelector('[data-openo]')?.dataset.openo;
  if (oid) {                                           // carte d'ordre : rendu complet des deux moitiés
    const o = OR.get(oid), w = Math.min(380, r.left - 24);
    if (w < 240) { peek.hidden = true; return; }
    peek.innerHTML = `<article class="or${o.cats.includes('Classique') ? ' classique' : ''}">${ordreHalves(o)}</article>`;
    peek.className = 'peek peeko'; peek.hidden = false; peek.style.width = w + 'px';
    const h = peek.offsetHeight;
    Object.assign(peek.style, { left: (r.left - w - 12) + 'px', top: Math.max(8, Math.min(innerHeight - h - 8, r.top + r.height / 2 - h / 2)) + 'px' });
    return;
  }
  const id = +li.querySelector('[data-open]')?.dataset.open; if (!id) return;
  const a = AG.get(id);
  peek.className = 'peek';
  peek.innerHTML = imgTag(a.sain.img, '', 'peekimg', 'remove');
  peek.hidden = false;
  // à gauche de la ligne si la place le permet, sinon à droite ; pas d'aperçu s'il n'y a de place nulle part
  const wl = Math.min(420, r.left - 24), wr = Math.min(420, innerWidth - r.right - 24), right = wl < 200 && wr >= 200;
  const w = right ? wr : wl, h = w * 1203 / 1800;
  if (w < 200) { peek.hidden = true; return; }
  Object.assign(peek.style, { width: w + 'px', left: (right ? r.right + 12 : r.left - w - 12) + 'px', top: Math.max(8, Math.min(innerHeight - h - 8, r.top + r.height / 2 - h / 2)) + 'px' });
}
$('#tAgents').addEventListener('pointerover', e => { const li = e.target.closest('li'); if (li && e.pointerType === 'mouse') showPeek(li); });
$('#tAgents').addEventListener('pointerleave', () => { peek.hidden = true; });
$('#tOrdres').addEventListener('pointerover', e => { const li = e.target.closest('li.oli'); if (e.pointerType !== 'mouse') return; if (li) showPeek(li); else peek.hidden = true; });
$('#tOrdres').addEventListener('pointerleave', () => { peek.hidden = true; });
$('#tOrdres').addEventListener('click', e => { peek.hidden = true; const b = e.target.closest('[data-openo]'); if (b) openOrdre(+b.dataset.openo); });
$('#tAgents').addEventListener('click', () => { peek.hidden = true; });
$('#list').addEventListener('keydown', e => { const t = e.target.closest('.tmlist [data-open]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); t.click(); } });
// aperçu au survol des agents des teams préconstruites
$('#list').addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const li = e.target.closest('.tmlist li'); if (li && li.querySelector('[data-open]')) showPeek(li); else peek.hidden = true; });
$('#list').addEventListener('pointerleave', () => { peek.hidden = true; });
$('#list').addEventListener('click', () => { peek.hidden = true; }, true);

/* ------------------------------------------------------------------ détail d'un agent */
// Navigation précédent / suivant dans la fenêtre de détail : suit la liste affichée (filtres et tri) si l'élément y est,
// sinon l'ordre par défaut (agents : faction puis nom ; ordres : ordre du tableur).
function navSeq(kind) {
  if (tab === kind) { const ids = filtered().map(x => x.id); if (ids.length) return ids; }
  if (kind === 'agents') return [...D.agents].sort((a, b) => a.faction.localeCompare(b.faction, 'fr') || a.nom.localeCompare(b.nom, 'fr')).map(a => a.id);
  return D.ordres.map(o => o.id);
}
function navBtns(kind, id) {
  let seq = navSeq(kind); if (!seq.includes(id)) seq = kind === 'agents' ? D.agents.map(a => a.id) : D.ordres.map(o => o.id);
  const k = seq.indexOf(id), prev = seq[k - 1], next = seq[k + 1];
  const name = x => kind === 'agents' ? AG.get(x).nom : OR.get(x).tactique + ' // ' + OR.get(x).commandement;
  const b = (x, dir, ch) => x == null ? '' : `<button class="navarrow ${dir}" data-nav="${kind}:${x}" data-dir="${dir}" title="${esc(name(x))}" aria-label="${dir === 'prev' ? 'Précédent' : 'Suivant'} : ${esc(name(x))}">${ch}</button>`;
  return { pos: `<p class="navpos">${kind === 'agents' ? 'Agent' : 'Carte'} ${k + 1} sur ${seq.length}</p>`, arrows: b(prev, 'prev', '‹') + b(next, 'next', '›') };
}
// flèches à l'extérieur de la fenêtre, centrées verticalement (collées aux bords de l'écran s'il n'y a pas la place)
function placeNav() {
  const d = $('#dlg'); if (!d.open) return;
  const r = d.getBoundingClientRect(), w = 44, gap = 12;
  const p = $('#dlg .navarrow.prev'), n = $('#dlg .navarrow.next'), top = (innerHeight - w) / 2 + 'px';
  if (p) Object.assign(p.style, { top, left: Math.max(4, r.left - w - gap) + 'px' });
  if (n) Object.assign(n.style, { top, left: Math.min(innerWidth - w - 4, r.right + gap) + 'px' });
}
addEventListener('resize', placeNav);
$('#dlg').addEventListener('click', e => {
  const n = e.target.closest('[data-nav]'); if (!n) return;
  const [kind, x] = n.dataset.nav.split(':');
  kind === 'agents' ? openAgent(+x) : openOrdre(+x);
  $(`#dlg [data-dir="${n.dataset.dir}"]`)?.focus();
});
$('#dlg').addEventListener('keydown', e => {
  if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || /input|select|textarea/i.test(e.target.tagName)) return;
  $(`#dlg [data-dir="${e.key === 'ArrowLeft' ? 'prev' : 'next'}"]`)?.click();
});
function openAgent(id, wounded = false) {
  $('#dlg').classList.remove('narrow');
  const a = AG.get(id), p = wounded ? a.estropie : a.sain, n = team.agents.filter(i => i === id).length, nav = navBtns('agents', id);
  const teams = agentTeams.get(id) || [];
  const diff = JSON.stringify(a.sain.capas) !== JSON.stringify(a.estropie.capas) || ['pv', 'nc', 'vc', 'nt', 'vt', 'vd', 'mv'].some(k => a.sain[k] !== a.estropie[k]);
  $('#dlgBody').innerHTML = `<div class="dlg">
    <div class="imgs"><p class="lbl">Carte ${wounded ? 'estropiée' : 'saine'}</p>
      ${imgTag(p.img, 'Carte ' + (wounded ? 'estropiée' : 'saine') + ' de ' + a.nom, 'bigimg', 'bigimg')}
    </div>
    <div>
      <div class="head"><div class="htitle"><h2>${esc(a.nom)}</h2>${nav.pos}</div><button class="x" data-close aria-label="Fermer">✕</button></div>
      <div class="small mute">${esc(a.faction)} · ${a.pts} pts · socle ${esc(a.socle)}${a.illustrateur ? ' · illu. ' + esc(a.illustrateur) : ''}</div>
      ${a.valide ? '' : '<div class="alert" role="note"><b>⚠ Équilibrage non validé</b>Les caractéristiques et capacités de cet agent peuvent encore changer.</div>'}
      <div class="tog seg" role="group" aria-label="Profil"><button data-w="0" aria-pressed="${!wounded}">Sain</button><button data-w="1" aria-pressed="${wounded}">Estropié${diff ? '' : ' (identique)'}</button></div>
      <div class="kw">${esc(a.mots.join(' · '))}</div>
      <div class="stats" style="margin:8px 0">${statsHtml(p, wounded ? a.sain : null)}</div>
      <div class="badges">${a.mercenaire ? '<span class="bdg merc">Mercenaire</span>' : ''}</div>
      ${p.capas.map((c, ci) => `<div class="capfull"><h4>${esc(stripTags(c.nom))}${c.dmg != null ? ` <span class="st" title="Dégâts">✹ <b>${esc(c.dmg)}</b></span>` : ''}</h4>${rich(wounded ? markAdded(c.texte, (a.sain.capas[ci]?.nom === c.nom ? a.sain.capas[ci] : a.sain.capas.find(x => x.nom === c.nom))?.texte) : c.texte, a.nom)}</div>`).join('')}
      ${synHtml(a)}
      ${a.regles.size ? `<details class="rules" open><summary>Mots-clés de règles (${a.regles.size})</summary><dl>${RULES.filter(r => a.regles.has(r[0])).map(([k, , d]) => {
        const xs = a.regles.get(k);
        return `<dt>${esc(k)}${xs.length ? ' ' + xs.join(', ') : ''}</dt><dd>${esc(d).replace(/\n/g, '<br>')}</dd>`; }).join('')}</dl></details>` : ''}
      ${teams.length ? `<p class="small mute" style="margin-top:10px">Teams préconstruites : ${esc(teams.join(', '))}</p>` : ''}
      <div class="row">${addBtn(a, 'pri', 'Ajouter à mon équipe').replace('<button ', '<button data-close ')}</div>
    </div></div>`;
  $('#dlgBody').querySelectorAll('[data-w]').forEach(b => b.onclick = () => openAgent(id, b.dataset.w === '1'));
  $('#dlgBody').insertAdjacentHTML('beforeend', nav.arrows);
  if (!$('#dlg').open) $('#dlg').showModal();
  placeNav();
}
document.querySelectorAll('dialog').forEach(d => {
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) setTimeout(() => d.close()); });
});

/* ------------------------------------------------------------------ panneau équipe */
function renderTeam() {
  const tot = totalPts();
  $('#teamName').value = team.nom;
  $('#fabPts').textContent = tot;
  $('#gBar').style.width = Math.min(100, tot / MAX_PTS * 100) + '%';
  $('#gBar').classList.toggle('over', tot > MAX_PTS);
  $('#gTxt').textContent = `${tot} / ${MAX_PTS} pts`;
  const fac = teamFaction();
  const ic = fac && factionIcon(fac), ti = $('#teamIcon');
  ti.hidden = !ic;
  if (ic) { if (ti.getAttribute('src') !== ic) ti.src = ic; ti.title = 'Faction : ' + fac; }
  $('#teamFaction').textContent = fac ? `Faction : ${fac} · ${team.agents.length} agent${team.agents.length > 1 ? 's' : ''}` : '';
  // un agent présent plusieurs fois = une seule ligne « ×N »
  const rows = [];
  team.agents.forEach((id, i) => { const r = rows.find(r => r.id === id); r ? r.idx.push(i) : rows.push({ id, idx: [i] }); });
  $('#tAgents').innerHTML = rows.map(({ id, idx }) => {
    const a = AG.get(id), L = idx.includes(team.leader), i = L ? team.leader : idx[0], n = idx.length;
    return `<li data-id="${id}" data-idx="${idx.join(',')}"${L ? ' class="isleader"' : ''}>${a.leader || L ? `<button class="lead" data-lead="${i}" aria-pressed="${L}" title="${L ? 'Leader' : 'Désigner comme leader'}${a.leader ? ' — ' + esc(stripTags(a.leader)) : ' (pas de capacité Leader)'}">${L ? '★' : '☆'}</button>` : '<span class="lead nolead" aria-hidden="true"></span>'}
      <span class="n" data-open="${id}">${esc(a.nom)}${a.valide ? '' : ' <span class="nv" title="Équilibrage non validé" aria-label="Équilibrage non validé">⚠</span>'}${n > 1 ? ` <span class="mult" aria-label="${n} exemplaires">×${n}</span>` : ''}</span><span class="p">${a.pts * n} pts</span><button data-rm="${idx[n - 1]}" aria-label="Retirer ${n > 1 ? 'un exemplaire de ' : ''}${esc(a.nom)}">✕</button></li>`;
  }).join('') || '<li class="ph">Aucun agent</li>';
  const { alloc, cover } = freeInfo();
  // cartes en conflit : même nom de tactique ou de commandement qu'une autre carte de l'équipe
  const nameCount = key => team.ordres.reduce((c, i) => { const k = norm(OR.get(i)[key]); c[k] = (c[k] || 0) + 1; return c; }, {});
  const ct = nameCount('tactique'), cc = nameCount('commandement');
  const clash = id => { const o = OR.get(id), t = ct[norm(o.tactique)] > 1, c = cc[norm(o.commandement)] > 1; return t || c ? [t, c] : null; };
  const oli = (id, extra) => { const o = OR.get(id), cl = clash(id); return `<li class="oli${cl ? ' clash' : ''}"${cl ? ` title="Nom en double avec une autre carte : ${esc([cl[0] && o.tactique, cl[1] && o.commandement].filter(Boolean).join(', '))}"` : ''}><button class="n on" data-openo="${id}" title="Voir la carte"><span class="oh tac ${halfKind(o, 'tac')}">${esc(o.tactique)}</span><span class="oh com ${halfKind(o, 'com')}">${esc(o.commandement)}</span></button>${extra}<button data-rmo="${id}" aria-label="Retirer ${esc(o.tactique)}">✕</button></li>`; };
  const groups = [...alloc].map(([cat, { n, label }]) => {
    const ids = team.ordres.filter((id, i) => cover[i] === cat), full = ids.length >= n;
    return `<li class="fgrp"><details data-cat="${esc(cat)}"${freeClosed.has(cat) ? '' : ' open'}><summary><span>${esc(label)} gratuites</span><span class="cnt${full ? ' full' : ''}">${ids.length}/${n}</span></summary>
      <ul class="tlist">${ids.map(id => oli(id, '<span class="p">0 pts</span>')).join('') || `<li class="ph">Ajoute jusqu'à ${n} carte${n > 1 ? 's' : ''} ${esc(label)} depuis l'onglet Cartes d'ordre</li>`}</ul></details></li>`;
  }).join('');
  const paid = team.ordres.filter((id, i) => !cover[i]);
  const base = `<li class="sub"><span>Ordres de base</span><span class="cnt${paid.length >= 2 ? ' full' : ''}">${Math.min(paid.length, 2)}/2</span></li>` +
    (paid.map((id, k) => { const j = k - 2;   // j-ième carte supplémentaire
      const c = j < 0 ? 0 : j < 3 ? EXTRA_COST[j + 1] - EXTRA_COST[j] : null;
      return oli(id, `<span class="p"${c === null ? ' title="Plus de 5 cartes d\'ordre de base : non autorisé"' : ''}>${c === null ? '✕ max' : c + ' pts'}</span>`); }).join('') || '<li class="ph">Aucune carte d\'ordre</li>');
  $('#tOrdres').innerHTML = groups + base;
  const agPts = team.agents.reduce((t, i) => t + AG.get(i).pts, 0), orPts = ordreCost();
  $('#hAg').textContent = agPts + ' pts'; $('#hOr').textContent = (orPts >= 99 ? '—' : orPts) + ' pts';
  const ck = checks();
  $('#team .box').classList.toggle('legal', ck.some(c => c[0] === 'o'));   // équipe légale : contour vert
  $('#checks').innerHTML = ck.map(([k, t]) => `<li class="${k}"><span>${{ e: '✕', w: '!', o: '✓' }[k]}</span><span>${esc(t)}</span></li>`).join('');
}
$('#tOrdres').addEventListener('toggle', e => { const d = e.target; if (d.dataset?.cat) d.open ? freeClosed.delete(d.dataset.cat) : freeClosed.add(d.dataset.cat); }, true);
// Nouveau leader : il passe en tête de liste, avec une animation de glissement (FLIP) des lignes.
let leaderBusy = false;
const rowOf = i => [...$('#tAgents').children].find(li => (li.dataset.idx || '').split(',').includes(String(i)));
function setLeader(i) {
  if (leaderBusy) return;
  const li = rowOf(i);
  if (!li || matchMedia('(prefers-reduced-motion:reduce)').matches) return moveLeader(i);
  // 1. éclat doré qui balaye l'encart, 2. remontée en tête de liste
  leaderBusy = true;
  // l'ancien leader perd tout de suite son affichage de leader
  const old = team.leader >= 0 ? rowOf(team.leader) : null;
  if (old && old !== li) {
    old.classList.remove('isleader');
    const os = old.querySelector('.lead');
    if (os) { os.textContent = '☆'; os.setAttribute('aria-pressed', 'false'); if (!AG.get(team.agents[team.leader]).leader) os.style.visibility = 'hidden'; }
  }
  document.querySelectorAll('#list .ag.isleader').forEach(c => c.classList.remove('isleader'));
  li.classList.add('shine');
  const st = li.querySelector('.lead'); if (st) { st.textContent = '★'; st.setAttribute('aria-pressed', 'true'); }
  setTimeout(() => { leaderBusy = false; moveLeader(i); }, 550);
}
function moveLeader(i) {
  const top = li => li.getBoundingClientRect().top;
  const before = new Map([...$('#tAgents').children].map(li => [li.dataset.id, top(li)]));
  const order = [i, ...team.agents.map((_, k) => k).filter(k => k !== i)];
  team.agents = order.map(k => team.agents[k]);
  team.leader = 0;
  changed(`${AG.get(team.agents[0]).nom} est le nouveau leader.`);
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  [...$('#tAgents').children].forEach((li, p) => {
    const dy = (before.get(li.dataset.id) ?? top(li)) - top(li);
    if (!dy && p) return;
    li.animate(p === 0
      ? [{ transform: `translateY(${dy}px) scale(1.04)`, zIndex: 2 }, { transform: 'translateY(0) scale(1.06)', offset: .7, zIndex: 2 }, { transform: 'none', zIndex: 2 }]
      : [{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: p === 0 ? 520 : 420, easing: 'cubic-bezier(.3,.7,.2,1)' });
  });
}
$('#team').addEventListener('click', e => {
  const l = e.target.closest('[data-lead]'), r = e.target.closest('[data-rm]'), ro = e.target.closest('[data-rmo]');
  if (l) {
    const i = +l.dataset.lead;
    if (team.leader === i) { team.leader = -1; changed(); }
    else setLeader(i);
  }
  if (r) removeAgent(+r.dataset.rm);
  if (ro) toggleOrdre(+ro.dataset.rmo);
});
$('#teamName').addEventListener('input', e => { team.nom = e.target.value; writeHash(); });
$('#clear').addEventListener('click', () => { if (!team.agents.length && !team.ordres.length) return; if (confirm('Vider l\'équipe ?')) { team = { nom: 'Mon équipe', agents: [], leader: -1, ordres: [] }; changed('Équipe vidée.'); } });

let msgT;
function say(t) { $('#msg').textContent = t || ''; clearTimeout(msgT); if (t) msgT = setTimeout(() => $('#msg').textContent = '', 2500); }
function changed(m) { renderTeam(); renderList(); writeHash(); if (m) say(m); }

/* ------------------------------------------------------------------ export texte */
function exportText() {
  const L = [], fac = teamFaction(), tot = totalPts();
  L.push(`=== ${team.nom || 'Mon équipe'} ===`);
  L.push(`${tot} pts${fac ? ' · ' + fac : ''}`);
  L.push('');
  L.push(`AGENTS (${team.agents.length}) · ${agentPts()} pts`);
  team.agents.forEach((id, i) => {
    const a = AG.get(id), lead = team.leader === i;
    L.push(`${lead ? '★' : '-'} ${a.nom} (${a.pts} pts)${lead ? ' [LEADER' + (a.leader ? ' : ' + stripTags(a.leader).replace(/^Leader\s*-\s*/i, '') : '') + ']' : ''}`);
  });
  L.push('');
  L.push(`CARTES D'ORDRE (${team.ordres.length})${extraCount() ? ` · ${extraCount()} supplémentaire${extraCount() > 1 ? 's' : ''} = ${ordreCost() > 8 ? '?' : ordreCost()} pts` : ''}`);
  const fr = freeOrdres();
  team.ordres.forEach((id, i) => { const o = OR.get(id); L.push(`- ${o.tactique} // ${o.commandement}${fr[i] ? ` (gratuite : ${fr[i]})` : ''}`); });
  const pb = checks().filter(c => c[0] !== 'o');
  if (pb.length) { L.push(''); L.push('À VÉRIFIER'); pb.forEach(([k, t]) => L.push(`${k === 'e' ? '✕' : '!'} ${t}`)); }
  L.push('');
  L.push(`Lien : ${location.href}`);
  return L.join('\n');
}
$('#export').addEventListener('click', () => { $('#expTxt').value = exportText(); $('#exp').showModal(); });
$('#copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#expTxt').value); $('#copy').textContent = 'Copié ✓'; }
  catch (e) { $('#expTxt').select(); document.execCommand('copy'); $('#copy').textContent = 'Copié ✓'; }
  setTimeout(() => $('#copy').textContent = 'Copier', 1500);
});
$('#dl').addEventListener('click', () => {
  const b = new Blob([$('#expTxt').value], { type: 'text/plain;charset=utf-8' });
  const u = URL.createObjectURL(b), a = document.createElement('a');
  a.href = u; a.download = (team.nom || 'equipe').normalize('NFD').replace(/[^\w -]/g, '').trim().replace(/\s+/g, '_') + '.txt';
  a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
});
$('#share').addEventListener('click', async () => {
  writeHash();
  try { await navigator.clipboard.writeText(location.href); say('Lien copié : il recrée cette équipe.'); } catch (e) { say('Copie impossible : copie l\'adresse de la page.'); }
});

/* ------------------------------------------------------------------ démarrage */
$('#ver').textContent = 'v' + APP_VERSION;
$('#gen').textContent = new Date(D.genere).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
if (isApp() && !location.hash && store.get()) history.replaceState(null, '', store.get());   // réouverture de l'application
readHash();
addEventListener('hashchange', () => { readHash(); renderTeam(); renderList(); });
renderFilters(); renderTeam(); renderList();
/* ------------------------------------------------------------------ application installable (PWA) */
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
let installEvt = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// Android / ordinateur (Chrome, Edge…) : le navigateur propose l'installation, on l'expose dans un bouton
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('#installBtn').hidden = false; });
addEventListener('appinstalled', () => { installEvt = null; $('#installBtn').hidden = true; say('Application installée.'); });
// iPhone / iPad : pas d'invite automatique, on explique la marche à suivre
if (isIOS && !standalone()) $('#installBtn').hidden = false;
$('#installBtn').addEventListener('click', async () => {
  if (installEvt) { installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#installBtn').hidden = true; }
  else if (isIOS) alert("Pour installer l'application : touche le bouton Partager (le carré avec une flèche) en bas de Safari, puis « Sur l'écran d'accueil ».");
});
})();
