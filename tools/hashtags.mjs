// Banque de hashtags Instagram, tirés des données du post (genre, micro-scène, ville, label, artiste, machines, année, ligne).
// But : des tags de niche et de communauté, 8 à 12 par post, plutôt que des tags géants où le post se noie.
// Ordre : tags de données d'abord, puis les tags éditoriaux du post (posts.json → hashtags), puis des tags de communauté
// tournants selon le type de post. Pour corriger un tag, éditer les tables ci-dessous puis relancer `node tools/instagram.mjs captions`.

export const tag = (s) => "#" + String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/&/g, "and").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();

// Genres de data/tracks.json → tags de communauté du style.
const GENRES = {
  chicago: ["#chicagohouse", "#jackinhouse"], acid: ["#acidhouse"], "garage-nyc": ["#garagehouse", "#newyorkhouse"],
  "hip-house": ["#hiphouse"], detroit: ["#detroittechno", "#detroithouse"], deep: ["#deephouse"], balearic: ["#balearic"],
  "tribal-nyc": ["#tribalhouse"], "french-touch": ["#frenchtouch", "#filterhouse"], "tech-house": ["#techhouse"],
  ukg: ["#ukgarage", "#2step"], afro: ["#afrohouse", "#southafricanhouse"], lofi: ["#lofihouse"], amapiano: ["#amapiano"],
  microhouse: ["#microhouse", "#minimalhouse"], disco: ["#discoclassics", "#protohouse"], electro: ["#electro", "#synthpop"],
  "rave-jungle": ["#oldskoolrave", "#jungle"], trance: ["#classictrance"], "uk-bass": ["#bleepandbass", "#ukbass"],
  techno: ["#technohistory"], footwork: ["#ghettohouse", "#footwork"], gqom: ["#gqom"], ballroom: ["#ballroomculture", "#voguebeats"],
  "chart-house": ["#ukhouse"], "broken-beat": ["#brokenbeat"],
};

// Micro-scènes (tracks.json → scenes) : prioritaires sur le genre quand la fiche en a une.
const SCENES = {
  "chicago-2e-vague": ["#chicagohouse", "#90schicago"], "uk-tech-house": ["#techhouse", "#londonunderground"],
  "deep-suedoise": ["#swedishhouse"], "paris-deep": ["#parisdeephouse"], microhouse: ["#microhouse"],
  "minimal-house": ["#minimalhouse"], "detroit-beatdown": ["#beatdown", "#detroithouse"], "spiritual-deep": ["#spiritualhouse", "#soulfulhouse"],
  "broken-beat": ["#brokenbeat"], rominimal: ["#rominimal"], "us-underground-deep": ["#undergroundhouse", "#deephouse"],
  workshop: ["#hypnotichouse"], "japon-mule": ["#japanesehouse"], dial: ["#melodicminimal"], "uk-funky": ["#ukfunky"],
  "hambourg-deep": ["#hamburghouse"], "outsider-house": ["#outsiderhouse"], "queer-underground": ["#queerhouse", "#queerclubculture"],
  cabaret: ["#japaneseminimal"], "mood-hut": ["#vancouverhouse"], "melbourne-naarm": ["#melbournehouse"], "canada-house": ["#canadianhouse"],
};

// Villes : seulement quand un tag de scène locale existe ; une ville absente ne donne rien (pas de #southampton noyé).
const CITIES = {
  Chicago: "#chicagomusic", Detroit: "#detroitmusic", "New York": "#nycnightlife", Philadelphie: "#phillysound", Philadelphia: "#phillysound",
  Paris: "#parisnightlife", Manchester: "#madchester", London: "#londonnightlife", Londres: "#londonnightlife", Berlin: "#berlinnightlife",
  Durban: "#durbanhouse", Johannesburg: "#joburgnightlife", Pretoria: "#pitori", Ibiza: "#ibizaclassics",
};

// Labels : tag de communauté connu ; null = major sans communauté propre (pas de tag). Sinon, nom du label normalisé.
const LABELS = {
  "Trax Records": "#traxrecords", "DJ International": "#djinternational", "Dance Mania": "#dancemania", Transmat: "#transmatrecords",
  "Cutting Records": "#cuttingrecords", Champion: "#championrecords", "Philadelphia International": "#philadelphiainternational",
  "Soma Quality Recordings": "#somarecords", "Roulé": "#roule", "Classic Music Company": "#classicmusiccompany",
  "Rham! Records": "#rhamrecords", "Soulistic Music": "#soulisticmusic", "Relentless Records": "#relentlessrecords",
  "Jes Say Records": "#jessayrecords", Persona: "#personarecords", "Pitori Music": "#pitorimusic", Strictly: "#strictlyrhythm",
  "Strictly Rhythm": "#strictlyrhythm", "Nervous Records": "#nervousrecords", "Prescription": "#prescriptionrecords",
  Mercury: null, Maverick: null, "Warner Bros.": null, Columbia: null, Sony: null, Virgin: null, EMI: null, Polydor: null, Atlantic: null,
};

const MACHINE_TYPE = [[/rythmes|drum/i, "#drummachine"], [/échantillonneur|sampler/i, "#sampler"], [/synth/i, "#synthesizer"]];

// Lignes du métro : un tag par ligne ; L7 sert aussi aux disques et stations qui y passent.
const LINES = { L1: "#chicagohouse", L2: "#garagehouse", L3: "#deephouse", L4: "#ukbassmusic", L5: "#europeanhouse", L6: "#electronicmusichistory", L7: "#queerhistory", L8: "#africanhouse", L9: "#technohistory" };

// Tags trop larges où un petit compte disparaît : jamais repris, même depuis posts.json.
const GIANT = new Set(["#housemusic", "#house", "#vinyl", "#techno", "#disco", "#synth", "#analog", "#music", "#dj", "#nyc", "#chicago", "#paris",
  "#808", "#303", "#vogue", "#mpc", "#electronicmusic", "#edm", "#dance", "#newmusic", "#musicproducer", "#bpm", "#camelot"]);

// Communauté, par type de post : le premier est fixe, les autres tournent selon le numéro du post.
const COMMUNITY = {
  track: ["#househistory", "#vinylcommunity", "#recordcollector", "#cratedigging", "#blackmusichistory", "#clubhistory", "#djculture", "#undergroundhouse"],
  station: ["#househistory", "#clubhistory", "#nightlifehistory", "#blackmusichistory", "#clubculture", "#dancefloorhistory"],
  line: ["#househistory", "#dancemusichistory", "#musicmap", "#clubhistory", "#blackmusichistory"],
  machine: ["#househistory", "#drummachines", "#vintagesynth", "#synthhistory", "#beatmaking", "#synthcommunity"],
  feature: ["#househistory", "#musicarchive", "#djculture", "#dancemusichistory", "#clubhistory"],
  reel: ["#househistory", "#beatmaking", "#drumprogramming", "#fourtothefloor", "#sequencer", "#drummachines"],
  decouverte: ["#currentfavourite", "#supportindependentmusic", "#digginginthecrates", "#undergroundhouse", "#djculture", "#househistory"],
};

const decade = (y) => {
  y = Number(String(y).slice(0, 4));
  if (!y) return [];
  const out = [];
  if (y >= 1980 && y < 2010) out.push(`#${String(y).slice(2, 3)}0shouse`.replace("#00shouse", "#2000shouse"));
  if (y >= 1980 && y < 1995) out.push("#oldschoolhouse");
  return out;
};

const artistTags = (a) => String(a || "").split(/\s+(?:feat\.?|ft\.?|&|and|x|vs\.?)\s+|\s*[\/,]\s*/i).map((s) => tag(s)).filter((t) => t.length > 3 && t.length <= 24).slice(0, 2);
const labelTag = (l) => {
  const name = String(l || "").split(/\s*\/\s*|\s+\(/)[0].trim();
  if (!name) return "";
  if (name in LABELS) return LABELS[name] || "";
  const t = tag(name);
  return t.length > 3 && t.length <= 24 ? t : "";
};

/**
 * ctx : { kind, n, genres[], scenes[], cities[], labels[], artists[], machines[] (ids), makers[], types[], years[], lines[], stations[] (noms), extra[] (posts.json), base[] (tags imposés en tête) }
 * Renvoie 8 à 12 tags, sans doublon.
 */
export function hashtagsFor(ctx) {
  const n = Number(ctx.n) || 0;
  const data = [
    ...(ctx.base || []),
    ...(ctx.scenes || []).flatMap((s) => SCENES[s] || []),
    ...(ctx.genres || []).flatMap((g) => (GENRES[g] || []).slice(0, (ctx.genres.length > 1 ? 1 : 2))),
    ...(ctx.stations || []).filter((s) => !/&| and /i.test(s)).map(tag), // « Ballroom & Voguing » ne fait pas un tag
    ...(ctx.artists || []).flatMap(artistTags),
    ...(ctx.labels || []).map(labelTag),
    ...(ctx.machines || []).map((id) => tag(id)),
    ...(ctx.makers || []).map(tag),
    ...(ctx.types || []).map((t) => (MACHINE_TYPE.find(([re]) => re.test(t)) || [])[1]),
    ...(ctx.cities || []).flatMap((c) => String(c).split(/\s*\/\s*/)).map((c) => CITIES[c]),
    ...(ctx.lines || []).map((l) => LINES[l]),
    ...(ctx.years || []).flatMap(decade).slice(0, 2),
  ];
  const extra = (ctx.extra || []).map((t) => String(t).toLowerCase());
  const pool = COMMUNITY[ctx.kind] || COMMUNITY.track;
  const rot = pool.slice(1).map((_, i, a) => a[(i + n) % a.length]);
  const seen = new Set(), out = [];
  const add = (t, max) => { if (t && t.length > 2 && !GIANT.has(t) && !seen.has(t) && out.length < max) { seen.add(t); out.push(t); } };
  data.forEach((t) => add(t, 8));
  extra.forEach((t) => add(t, 10));
  add(pool[0], 12);
  const target = Math.min(12, Math.max(8, out.length + 2)); // au moins deux tags de communauté en plus, 8 à 12 au total
  rot.forEach((t) => add(t, target));
  return out.slice(0, 12);
}
