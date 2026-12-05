// Publication Instagram automatique (API Graph de Meta, Instagram API « connexion unifiée », jeton d'utilisateur système).
// Lancé par .github/workflows/instagram.yml ; utilisable aussi à la main.
//
//   node tools/publish-instagram.mjs --check     → vérifie le jeton et le compte, ne publie rien
//   node tools/publish-instagram.mjs --dry-run   → montre ce qui serait publié, ne publie rien
//   node tools/publish-instagram.mjs             → publie le prochain post « approved » de social/posts.json
//   node tools/publish-instagram.mjs --coup-de-coeur → publie le prochain coup de cœur (data/decouvertes.json), un par jour au plus
//   node tools/publish-instagram.mjs --refresh   → renouvelle le jeton (60 jours) et l'écrit dans social/.token-refreshed
//
// Règles :
// - seul un post au statut "approved" est publié (validation humaine), un seul par lancement, dans l'ordre de n ;
//   un champ facultatif "not_before": "AAAA-MM-JJ" le retient jusqu'à cette date ; le prochain post est celui dont la
//   date est la plus ancienne, puis le plus petit n (un post inséré avec une date plus ancienne passe devant et la file glisse) ;
// - un reel ("kind": "reel") est la vidéo social/media/<nn>-<slug>/reel.mp4 (copiée depuis `node tools/reels.mjs <slug>`),
//   servie par le site (house-intelligence.pages.dev, type video/mp4) après le déploiement qui suit la fusion ;
// - les images sont celles de social/media/<nn>-<slug>/01.jpg, 02.jpg… (rendues par `node tools/instagram.mjs media <n>`),
//   servies en https depuis le dépôt public (raw.githubusercontent.com) ; la légende est social/media/<nn>-<slug>/caption.txt ;
// - après publication, le post passe en "published" avec la date, l'identifiant et le lien Instagram.
//
// Secrets (jamais dans le dépôt, uniquement en secrets GitHub ou variables d'environnement) :
//   IG_USER_ID       identifiant du compte Instagram professionnel (nombre de ~17 chiffres)
//   IG_ACCESS_TOKEN  jeton d'utilisateur système (SUAT) de l'app Meta « HOUSE INTEL PUBLISHER » : n'expire pas
// Facultatif : MEDIA_BASE_URL (défaut : la branche main du dépôt public sur raw.githubusercontent.com, en ligne dès la
// fusion, sans attendre un déploiement du site), GRAPH_VERSION (défaut v23.0),
// GRAPH_HOST (défaut graph.facebook.com ; graph.instagram.com pour un jeton « Instagram Login », qui dure 60 jours
// et se prolonge avec --refresh).
//
// Limite de l'API : la musique Instagram ne peut pas être ajoutée à un post publié ainsi.

import { readFileSync, writeFileSync, readdirSync, existsSync, appendFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const QUEUE_FILE = join(ROOT, "social", "posts.json");
const SITE = (process.env.MEDIA_BASE_URL || process.env.SITE_URL || "https://raw.githubusercontent.com/Multism/house-intelligence/main").replace(/\/$/, "");
// Jeton « Instagram Login » (commence par IG…) → graph.instagram.com ; jeton Facebook (EAA…) → graph.facebook.com.
const HOST = process.env.GRAPH_HOST || ((process.env.IG_ACCESS_TOKEN || "").trim().startsWith("IG") ? "graph.instagram.com" : "graph.facebook.com");
const VIDEO_BASE = (process.env.VIDEO_BASE_URL || "https://house-intelligence.pages.dev").replace(/\/$/, "");
const GRAPH = `https://${HOST}/${process.env.GRAPH_VERSION || "v23.0"}`;
const IG = (process.env.IG_USER_ID || "").trim();
const TOKEN = (process.env.IG_ACCESS_TOKEN || "").trim();
const args = process.argv.slice(2);
const CHECK = args.includes("--check");
const REFRESH = args.includes("--refresh");
const DRY = args.includes("--dry-run") || process.env.DRY_RUN === "true";
// Les coups de cœur (channel "coup-de-coeur") ont leur propre workflow et sortent hors calendrier.
const COUP = args.includes("--coup-de-coeur");
const COUP_CHANNEL = "coup-de-coeur";

const summary = (line) => {
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + "\n");
};
const fail = (msg) => {
  summary(`❌ ${msg}`);
  process.exit(1);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function graph(method, path, params = {}) {
  const body = new URLSearchParams({ ...params, access_token: TOKEN });
  const url = method === "GET" ? `${GRAPH}/${path}?${body}` : `${GRAPH}/${path}`;
  const res = await fetch(url, method === "GET" ? {} : { method, body });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) {
    const e = json.error || {};
    throw new Error(`API Meta (${path.split("?")[0]}) : ${e.message || res.status}${e.code ? ` [code ${e.code}${e.error_subcode ? "/" + e.error_subcode : ""}]` : ""}`);
  }
  return json;
}

function nextPost(posts) {
  const today = new Date().toISOString().slice(0, 10);
  return posts
    .filter((p) => p.status === "approved" && (!p.not_before || p.not_before <= today) && (p.channel === COUP_CHANNEL) === COUP)
    .sort((a, b) => (a.not_before || "").localeCompare(b.not_before || "") || a.n - b.n)[0];
}

const folderOf = (post) => `${String(post.n).padStart(2, "0")}-${post.slug}`;

function mediaOf(post) {
  const folder = folderOf(post);
  const dir = join(ROOT, "social", "media", folder);
  if (post.kind === "reel") {
    const vid = join(dir, "reel.mp4");
    if (!existsSync(vid) || statSync(vid).size < 200000) fail(`Vidéo absente ou suspecte : social/media/${folder}/reel.mp4. Rien n'a été publié.`);
    const caption = existsSync(join(dir, "caption.txt")) ? readFileSync(join(dir, "caption.txt"), "utf8").trim() : "";
    if (!caption) fail(`Légende absente : social/media/${folder}/caption.txt`);
    if (caption.length > 2200) fail(`Légende trop longue (${caption.length} caractères, 2200 au plus).`);
    return { urls: [`${VIDEO_BASE}/social/media/${folder}/reel.mp4`], caption, reel: true };
  }
  if (!existsSync(dir)) fail(`Images absentes : social/media/${folder}/ (lancer « node tools/instagram.mjs media ${post.n} »).`);
  const images = readdirSync(dir).filter((f) => /^\d+\.jpg$/.test(f)).sort();
  if (!images.length || images.length > 10) fail(`social/media/${folder}/ doit contenir de 1 à 10 images JPEG (trouvé ${images.length}).`);
  // Garde-fou : une image presque vide (rendu raté, polices absentes) pèse quelques kilo-octets seulement.
  for (const f of images) if (statSync(join(dir, f)).size < 20000) fail(`Image suspecte (presque vide) : social/media/${folder}/${f}. Rien n'a été publié.`);
  const capFile = join(dir, "caption.txt");
  const caption = existsSync(capFile) ? readFileSync(capFile, "utf8").trim() : "";
  if (!caption) fail(`Légende absente : social/media/${folder}/caption.txt`);
  if (caption.length > 2200) fail(`Légende trop longue (${caption.length} caractères, 2200 au plus).`);
  if ((caption.match(/#[\p{L}\p{N}_]+/gu) || []).length > 30) fail("Plus de 30 hashtags : Instagram refuserait le post.");
  return { urls: images.map((f) => `${SITE}/social/media/${folder}/${f}`), caption };
}

async function assertOnline(urls, want = "jpeg") {
  for (const u of urls) {
    // Juste après un push, raw.githubusercontent.com peut mettre une minute à servir un nouveau fichier.
    let res, type = "";
    for (let i = 0; i < 8; i++) {
      res = await fetch(u, { method: "HEAD" });
      type = res.headers.get("content-type") || "";
      if (res.ok && type.includes(want)) break;
      await sleep(15000);
    }
    if (!res.ok || !type.includes(want)) fail(`Fichier pas encore en ligne : ${u} (HTTP ${res.status}, ${type || "sans type"}). Le post est-il bien fusionné sur main (et le site déployé, pour un reel) ?`);
  }
}

async function waitReady(id, tries = 30) {
  for (let i = 0; i < tries; i++) {
    const { status_code } = await graph("GET", id, { fields: "status_code" });
    if (status_code === "FINISHED") return;
    if (status_code === "ERROR" || status_code === "EXPIRED") throw new Error(`Conteneur ${id} : ${status_code}`);
    await sleep(5000);
  }
  throw new Error(`Conteneur ${id} toujours pas prêt après ${tries * 5} s.`);
}

// ---------------------------------------------------------------------------
if (REFRESH) {
  // Un jeton Instagram dure 60 jours ; on le prolonge à chaque passage. Le nouveau jeton est écrit dans un fichier
  // non versionné que le workflow enregistre comme secret GitHub, puis supprime.
  if (!TOKEN) fail("Secret IG_ACCESS_TOKEN manquant.");
  const r = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(TOKEN)}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) fail(`Renouvellement du jeton impossible : ${j.error?.message || r.status}. Il faut en générer un nouveau dans l'app Meta.`);
  writeFileSync(join(ROOT, "social", ".token-refreshed"), j.access_token, { mode: 0o600 });
  summary(`🔑 Jeton renouvelé, valable ${Math.round((j.expires_in || 0) / 86400)} jours.`);
  process.exit(0);
}

const queueJson = JSON.parse(readFileSync(QUEUE_FILE, "utf8"));
const post = nextPost(queueJson.posts);

if (COUP && !CHECK) {
  // Garde-fou : un coup de cœur par jour au plus, pour qu'une série de modifications ne déclenche pas une rafale.
  const today = new Date().toISOString().slice(0, 10);
  const done = queueJson.posts.find((p) => p.channel === COUP_CHANNEL && (p.published_at || "").slice(0, 10) === today);
  if (done && post) {
    summary(`Un coup de cœur est déjà parti aujourd'hui (« ${done.slug} ») : « ${post.slug} » attend le passage de demain.`);
    process.exit(0);
  }
}

if (!CHECK && !post) {
  summary(COUP ? "Aucun coup de cœur en attente. Rien n'a été publié." : "Aucun post au statut « approved » à publier aujourd'hui. Rien n'a été publié.");
  process.exit(0);
}

if (!DRY || CHECK) {
  if (!IG || !TOKEN) fail("Secrets IG_USER_ID et IG_ACCESS_TOKEN manquants (Settings → Secrets and variables → Actions).");
  const me = await graph("GET", IG, { fields: "username,media_count" }).catch((e) => fail(e.message));
  summary(`Compte Instagram : @${me.username} (${me.media_count} publications).`);
  const lim = await graph("GET", `${IG}/content_publishing_limit`, { fields: "quota_usage,config" }).catch(() => null);
  if (lim?.data?.[0]) summary(`Quota de publication sur 24 h : ${lim.data[0].quota_usage}/${lim.data[0].config?.quota_total ?? 100}.`);
  if (CHECK) {
    // Durée de vie du jeton : expires_at = 0 signifie « n'expire jamais » (jeton d'utilisateur système).
    const dbg = await graph("GET", "debug_token", { input_token: TOKEN }).catch(() => null);
    const info = dbg?.data;
    if (info) {
      const when = (t) => (t ? new Date(t * 1000).toISOString().slice(0, 10) : "jamais");
      summary(`Jeton : ${info.is_valid ? "valide" : "INVALIDE"}, type ${info.type || "?"}, expire : ${when(info.expires_at)}, accès aux données jusqu'au : ${when(info.data_access_expires_at)}.`);
      if (info.expires_at || info.data_access_expires_at) summary("⚠️ Le jeton a une date limite : le remplacer par un jeton d'utilisateur système permanent avant une longue absence.");
    } else summary("Durée de vie du jeton : non lisible (debug_token indisponible pour ce jeton).");
    const ahead = queueJson.posts.filter((p) => p.status === "approved").sort((a, b) => a.n - b.n);
    summary(`Posts validés en attente : ${ahead.length}${ahead.length ? ` (dernier : n° ${ahead.at(-1).n} « ${ahead.at(-1).slug} »${ahead.at(-1).not_before ? `, prévu le ${ahead.at(-1).not_before}` : ""})` : ""}.`);
    summary(post ? `Prochain post approuvé : n° ${post.n} « ${post.slug} ».` : "Aucun post approuvé dans la file pour l'instant.");
    process.exit(0);
  }
}

const { urls, caption, reel } = mediaOf(post);
await assertOnline(urls, reel ? "video/mp4" : "jpeg");

if (DRY) {
  summary(`🧪 Essai à blanc : le post n° ${post.n} « ${post.slug} » serait publié (${urls.length} image${urls.length > 1 ? "s" : ""}).`);
  urls.forEach((u) => summary(`- ${u}`));
  summary("\n```\n" + caption + "\n```");
  process.exit(0);
}

// Garde-fou contre une double publication (si un lancement précédent a publié sans pouvoir enregistrer le statut).
const recent = await graph("GET", `${IG}/media`, { fields: "caption,permalink,timestamp", limit: "10" });
const head = caption.slice(0, 80);
const already = (recent.data || []).find((m) => (m.caption || "").slice(0, 80) === head);

let permalink, mediaId;
if (already) {
  summary(`Ce post est déjà sur Instagram (${already.permalink}) : pas de nouvelle publication, statut mis à jour.`);
  ({ permalink, id: mediaId } = already);
} else {
  try {
    let creation;
    if (reel) {
      creation = (await graph("POST", `${IG}/media`, { media_type: "REELS", video_url: urls[0], caption, share_to_feed: "true", thumb_offset: "1000" })).id;
      await waitReady(creation, 120); // traitement vidéo : jusqu'à 10 min
    } else if (urls.length === 1) {
      creation = (await graph("POST", `${IG}/media`, { image_url: urls[0], caption })).id;
    } else {
      const children = [];
      for (const image_url of urls) children.push((await graph("POST", `${IG}/media`, { image_url, is_carousel_item: "true" })).id);
      for (const c of children) await waitReady(c);
      creation = (await graph("POST", `${IG}/media`, { media_type: "CAROUSEL", children: children.join(","), caption })).id;
    }
    await waitReady(creation);
    mediaId = (await graph("POST", `${IG}/media_publish`, { creation_id: creation })).id;
    permalink = (await graph("GET", mediaId, { fields: "permalink" })).permalink;
  } catch (e) {
    fail(`Publication du post n° ${post.n} « ${post.slug} » échouée. ${e.message}`);
  }
  summary(`✅ Publié : post n° ${post.n} « ${post.slug} » (${urls.length} image${urls.length > 1 ? "s" : ""}) → ${permalink}`);
}

Object.assign(post, { status: "published", published_at: new Date().toISOString(), ig_media_id: mediaId, permalink });
writeFileSync(QUEUE_FILE, JSON.stringify(queueJson, null, 2) + "\n");
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `slug=${post.slug}\n`);
