// MIAM - vérification des calculs. Ouvrir tests.html.
import * as C from './calc.js';
const D = '2026-12-08', P = (sex, birth, height, activity, goal, rate, prot, health = { answered: true }) => ({ sex, birth, height, activity, goal, rate, prot, health });
const t = (n, got, want, tol = .06) => [n, got, want, typeof want === 'number' ? Math.abs(got - want) <= tol : JSON.stringify(got) === JSON.stringify(want)];
const prof = (n, p, kg, w) => { const x = C.computeTarget(p, kg, D); return [t(`${n} : repos`, x.mb, w[0]), t(`${n} : dépense`, x.tdee, w[1]), t(`${n} : cible`, x.kcal, w[2]), ...(w[3] ? [t(`${n} : protéines`, x.p, w[3]), t(`${n} : lipides`, x.f, w[4]), t(`${n} : glucides`, x.c, w[5])] : [])]; };
const wts = Array.from({ length: 28 }, (_, i) => ({ day: C.addDays(D, i - 28), kg: 80 - .05 * i })), dys = wts.map(w => ({ day: w.day, kcal: 2000 }));
export const run = () => [
  ...prof('Femme 30 ans, 65 kg, perte', P('F', '1996-01-01', 165, 1.55, 'lose', 15, 1.6), 65, [1370.25, 2123.9, 1805.3, 104, 52, 230.3]),
  ...prof('Homme 35 ans, 80 kg, maintien', P('H', '1991-01-01', 180, 1.2, 'keep', 15, 1.2), 80, [1755, 2106, 2106, 96, 64, 286.5]),
  ...prof('Femme 50 ans, 110 kg, plancher', P('F', '1976-01-01', 160, 1.2, 'lose', 20, 1.6), 110, [1689, 2026.8, 1689, 102.4, 51.2, 204.65]),
  ...prof('Femme 70 ans, 45 kg, perte désactivée', P('F', '1956-01-01', 150, 1.2, 'lose', 15, 1.2), 45, [876.5, 1051.8, 1051.8]),
  t('Moins de 18 ans : pas de cible', C.computeTarget(P('H', '2010-01-01', 175, 1.5, 'lose', 15, 1.6), 70, D).none, 'minor'),
  t('Grossesse : pas de cible', C.computeTarget(P('F', '1996-01-01', 165, 1.5, 'keep', 15, 1.2, { answered: true, pregnant: true }), 65, D).none, 'pregnant'),
  t('Trouble alimentaire : pas de perte', C.computeTarget(P('F', '1996-01-01', 165, 1.55, 'lose', 15, 1.2, { answered: true, ed: true }), 65, D).goal, 'keep'),
  t('IMC sous 18,5 : pas de perte', C.computeTarget(P('F', '1996-01-01', 170, 1.55, 'lose', 15, 1.2), 50, D).goal, 'keep'),
  t('Suivi médical : pas de jeûne', C.safety(P('H', '1990-01-01', 180, 1.2, 'keep', 15, 1.2, { answered: true, medical: true }), 80, D).canFast, false),
  t('Sans réponse santé : pas de jeûne', C.safety(P('H', '1990-01-01', 180, 1.2, 'keep', 15, 1.2, {}), 80, D).canFast, false),
  t('Dépense observée sur 28 jours', C.adaptive({ weights: wts, days: dys, prev: 2300, theory: 2300, today: D }).obs, 2385, .5),
  t('Nouvelle dépense proposée', C.adaptive({ weights: wts, days: dys, prev: 2300, theory: 2300, today: D }).next, 2321.25, .5),
  t('Pas assez de pesées', C.adaptive({ weights: wts.slice(0, 5), days: dys, prev: 2300, theory: 2300, today: D }).ok, false),
  t('Vin : pas de fausse alerte', C.atwater({ kcal: 83, p: .1, c: 2.6, f: 0, alcohol: 9.5 }).warn, false),
  t('Eau : pas de fausse alerte', C.atwater({ kcal: 0, p: 0, c: 0, f: 0 }).warn, false),
  t('Étiquette incohérente : alerte', C.atwater({ kcal: 100, p: 10, c: 50, f: 10 }).warn, true),
  t('Poulet à 50 g de protéines pour 110 kcal : impossible', !!C.impossible({ kcal: 110, p: 50, c: 0, f: 1.5 }), true),
  t('Filet de poulet Ciqual : correct', C.impossible({ kcal: 110, p: 23.4, c: 0, f: 1.5 }), null),
  t('Huile : correcte', C.impossible({ kcal: 900, p: 0, c: 0, f: 99.9 }), null),
  t('Recette : 100 g cuits', C.recipePer([{ per: { kcal: 350, p: 7, c: 77, f: 1 }, grams: 200 }], 500).per.kcal, 140),
  t('Virgule acceptée', C.parseNum('12,5'), 12.5), t('Texte refusé', C.parseNum('abc'), null),
  t('Code-barres valide', C.eanOk('3017624010701'), true), t('Code-barres faux', C.eanOk('3017624010702'), false),
  t('Valeur inconnue, pas zéro', C.scale({ kcal: 100 }, 50).fiber, null),
  t('Changement d\'heure', C.addDays('2026-03-28', 2), '2026-03-30'), t('Année bissextile', C.addDays('2028-02-28', 1), '2028-02-29'),
  t('Journée qui finit à 3 h', C.todayStr(new Date(2026, 11, 8, 2, 30), 3), '2026-12-07'),
  t('Nuit de 23 h 30 à 7 h', C.sleepMin('23:30', '07:00'), 450),
  t('Sommeil par semaine : moyenne', C.sleepGroups([{ day: '2026-12-07', min: 420 }, { day: '2026-12-08', min: 480 }, { day: '2026-12-06', min: 360 }], 'week', D).map(g => [g.day, g.min]), [['2026-11-30', 360], ['2026-12-07', 450]]),
  t('Sommeil par mois', C.sleepGroups([{ day: '2026-11-07', min: 400 }, { day: '2026-12-08', min: 480 }], 'month', D).length, 2),
  t('Courbe : passe par les points', C.curve([[0, 10], [10, 20]]).endsWith('10 20'), true),
  t('Série avec un joker', C.streak(new Set(['2026-12-08', '2026-12-07', '2026-12-05', '2026-12-03']), D), 3),
  t('Recherche sans accent', C.score('creme', C.norm('Crème fraîche')) > 0, true), t('Faute de frappe', C.score('poullet', C.norm('Poulet rôti'), true) > 0, true),
];
if (typeof document !== 'undefined') {
  const l = run(), ok = l.filter(x => x[3]).length;
  document.getElementById('sum').textContent = `${ok} vérifications réussies sur ${l.length}`;
  document.getElementById('list').replaceChildren(...l.map(([n, g, w, o]) => { const li = document.createElement('li'); li.className = o ? 'ok' : 'ko'; li.textContent = `${o ? 'OK' : 'ERREUR'} : ${n}` + (o ? '' : ` (obtenu ${JSON.stringify(g)}, attendu ${JSON.stringify(w)})`); return li; }));
}
