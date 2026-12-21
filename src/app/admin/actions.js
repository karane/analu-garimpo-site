"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { lockStatus, recordFailure, clearFailures, loginKeys } from "@/lib/ratelimit";
import { logSecurity } from "@/lib/security";
import { clientIp } from "@/lib/clientip";
import { appendAudit } from "@/lib/auditlog";
import { mfaEnabled, mfaSecret, verifyTotp } from "@/lib/totp";
import { generateRecoveryCodes, consumeRecoveryCode } from "@/lib/recovery";
import { revalidatePath } from "next/cache";
import { checkCredentials, createSession, destroySession, requireAdmin, requireFreshAuth, markFreshAuth, revokeAllSessions, revokeOtherSessions, adminName } from "@/lib/auth";
import { STATUS, BASIS, PERM_KEYS, STORE_KEYS as PERM_STORES } from "@/lib/perm-defs";
import { run, query } from "@/lib/db";
import { instagramHandle } from "@/lib/profile";
import { mediaRef } from "@/lib/media-store";
import { parseConditions, mergeFulfilment } from "@/lib/conditions";
import { CATEGORIES, OFFICIAL, PRIORITY, INTERNAL_COLS } from "@/lib/internal";
import { PRICE_TTL_HOURS, getPlatforms, canPublish, validAffiliateUrl, parseLinkDomains, GROUPS_LOCKED } from "@/lib/platforms";

const STORE_KEYS = PERM_STORES;

// Só https, sem usuário/senha (usado em fotos, grupo, prints e documentos).
function httpsUrl(v) {
  try {
    const u = new URL(String(v || "").trim());
    return u.protocol === "https:" && !u.username && !u.password ? u.toString() : null;
  } catch {
    return null;
  }
}
const num = (v) => {
  const n = parseFloat(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n < 10_000_000 ? n : null;
};
const txt = (v, max) => String(v ?? "").trim().slice(0, max);

// Campos internos (só painel). Vazio/ inválido = null; nada é inventado.
async function saveInternal(id, formData) {
  const f = (k) => formData.get(k);
  const n = (k, max) => { const v = num(f(k)); return v != null && v <= max ? v : null; };
  const int = (k) => { const v = parseInt(String(f(k) ?? "").replace(/\D/g, ""), 10); return Number.isFinite(v) && v >= 0 ? v : null; };
  const pick = (k, allowed) => (allowed.includes(String(f(k))) ? String(f(k)) : null);
  const checked = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(f("i_checked_at"))) ? String(f("i_checked_at")) : null;
  const orig = txt(f("i_orig_url"), 1000);
  const vals = {
    i_category: pick("i_category", CATEGORIES),
    i_seller: txt(f("i_seller"), 200) || null,
    i_official: pick("i_official", Object.keys(OFFICIAL)),
    i_orig_url: orig ? httpsUrl(orig) : null,
    i_rating: n("i_rating", 5),
    i_rating_count: int("i_rating_count"),
    i_sales: txt(f("i_sales"), 100) || null,
    i_price: num(f("i_price")),
    i_comm_pct: n("i_comm_pct", 100),
    i_comm_est: num(f("i_comm_est")),
    i_checked_at: checked,
    i_viral: txt(f("i_viral"), 500) || null,
    i_viral_source: txt(f("i_viral_source"), 500) || null,
    i_notes: txt(f("i_notes"), 1500) || null,
    i_priority: pick("i_priority", Object.keys(PRIORITY)),
  };
  await run(`UPDATE products SET ${INTERNAL_COLS.map((c) => c + "=?").join(", ")} WHERE id=?`, [...INTERNAL_COLS.map((c) => vals[c]), id]);
}

// Código TOTP só vale uma vez: guardamos o último passo aceito (anti-repetição).
async function totpOk(code, allowRecovery = false) {
  if (allowRecovery && !/^\s*\d{6}\s*$/.test(String(code))) {
    if (await consumeRecoveryCode(code)) { await logSecurity("codigo_recuperacao_usado", null, "uso único consumido"); return true; }
    return false;
  }
  const step = verifyTotp(mfaSecret(), code);
  if (step == null) return false;
  const [r] = await query("SELECT value FROM settings WHERE key = 'totp_last_step'");
  if (r && Number(r.value) >= step) return false;
  await run("INSERT INTO settings (key, value) VALUES ('totp_last_step', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [String(step)]);
  return true;
}

const waitMsg = (sec) => `Muitas tentativas. Aguarde ${sec >= 60 ? Math.ceil(sec / 60) + " min" : sec + " s"} e tente de novo.`;

export async function login(prev, formData) {
  // limites de tamanho: evita abuso com senhas gigantes (bcrypt só usa 72 bytes)
  const email = String(formData.get("email") || "").trim().toLowerCase().slice(0, 200);
  const password = String(formData.get("password") || "").slice(0, 200);
  const code = String(formData.get("code") || "").slice(0, 16);

  // O IP vem do cabeçalho do proxy; só é confiável atrás de um proxy que o sobrescreva.
  const h = await headers();
  const ip = clientIp((k) => h.get(k));
  const keys = loginKeys(ip, email);

  const st = await lockStatus(keys);
  if (st.locked) {
    await logSecurity("login_bloqueado", null, `espera de ${st.retryAfter}s`);
    return { error: waitMsg(st.retryAfter), retryAfter: st.retryAfter };
  }
  const ok = await checkCredentials(email, password);
  // com MFA ativo o código também é conferido; a mensagem de erro é a mesma para não revelar qual etapa falhou
  const mfaPass = !mfaEnabled() || (ok && (await totpOk(code, true)));
  if (!ok || !mfaPass) {
    await recordFailure(keys);
    await logSecurity(ok ? "login_falha_mfa" : "login_falha", null, "");
    return { error: "E-mail, senha ou código incorretos." };
  }
  await clearFailures(keys);
  await createSession(email);
  await logSecurity("login_ok", email, mfaEnabled() ? "com MFA" : "SEM MFA");
  redirect("/admin");
}

export async function logout() {
  const who = await adminName();
  await destroySession();
  await logSecurity("logout", who, "");
  redirect("/admin/login");
}

/** Encerra todas as sessões (inclusive esta). Use se suspeitar de acesso indevido. */
export async function logoutAll() {
  await requireAdmin();
  const who = await adminName();
  const n = await revokeAllSessions();
  await logSecurity("sessoes_encerradas", who, `${n} sessão(ões)`);
  await destroySession();
  redirect("/admin/login");
}

/** Confirma a identidade de novo (senha + código, se houver MFA) antes de uma ação crítica. */
export async function reauth(prev, formData) {
  await requireAdmin();
  const who = await adminName();
  const password = String(formData.get("password") || "").slice(0, 200);
  const code = String(formData.get("code") || "").slice(0, 16);
  const next = String(formData.get("next") || "/admin");
  const safeNext = /^\/admin(\/[A-Za-z0-9_\-/\[\]]*)?$/.test(next) ? next : "/admin";
  const keys = loginKeys("", who || "?");
  const st = await lockStatus(keys);
  if (st.locked) return { error: waitMsg(st.retryAfter) };
  const ok = await checkCredentials(who, password);
  if (!ok || (mfaEnabled() && !(await totpOk(code, true)))) {
    await recordFailure(keys);
    await logSecurity("reautenticacao_falha", who, "");
    return { error: "Senha ou código incorretos." };
  }
  await clearFailures(keys);
  await markFreshAuth();
  await logSecurity("reautenticacao_ok", who, "");
  redirect(safeNext);
}

export async function saveProduct(formData) {
  await requireAdmin();
  const id = Number(formData.get("id")) || null;
  const back = `/admin/produtos/${id || "novo"}`;
  const title = txt(formData.get("title"), 200);
  const description = txt(formData.get("description"), 300) || null;
  const storeRaw = String(formData.get("store"));
  const store = STORE_KEYS.includes(storeRaw) ? storeRaw : "shopee";
  const platforms = await getPlatforms();
  const plat = platforms[store];

  // link de afiliado: https, original, e dentro dos domínios que você cadastrou para a plataforma
  const url = validAffiliateUrl(formData.get("affiliate_url"), plat?.link_domains);
  if (!title) redirect(`${back}?erro=1`);
  if (!url) redirect(`${back}?erro=link`);
  // alteração de link de afiliada de produto existente: exige autenticação recente e fica registrada
  if (id) {
    const [prev] = await query("SELECT affiliate_url FROM products WHERE id = ?", [id]);
    if (prev && prev.affiliate_url !== url) {
      await requireFreshAuth(back);
      await logSecurity("link_afiliada_alterado", await adminName(), `produto ${id}: ${prev.affiliate_url} -> ${url}`);
    }
  }

  // imagem: exige autorização e fonte registradas
  const image = txt(formData.get("image_url"), 1000);
  const imageUrl = image ? mediaRef(image) : null;
  if (image && !imageUrl) redirect(`${back}?erro=1`);
  const imageAuthorized = imageUrl && formData.get("image_authorized") ? 1 : 0;
  const imageSource = imageUrl ? txt(formData.get("image_source"), 300) || null : null;
  if (imageUrl && (!imageAuthorized || !imageSource)) redirect(`${back}?erro=imagem`);

  // vídeo: arquivo direto (.mp4/.webm, https), com autorização e fonte registradas
  const video = txt(formData.get("video_url"), 1000);
  let videoUrl = null;
  if (video) {
    videoUrl = mediaRef(video);
    let okExt = false;
    try { okExt = /\.(mp4|webm)$/i.test(new URL(videoUrl, "https://x.invalid").pathname); } catch {}
    if (!videoUrl || !okExt) redirect(`${back}?erro=videofmt`);
  }
  const videoAuthorized = videoUrl && formData.get("video_authorized") ? 1 : 0;
  const videoSource = videoUrl ? txt(formData.get("video_source"), 300) || null : null;
  const videoOwner = videoUrl ? txt(formData.get("video_owner"), 200) || null : null;
  const videoLicense = videoUrl ? txt(formData.get("video_license"), 500) || null : null;
  const videoTerms = videoUrl ? txt(formData.get("video_terms"), 500) || null : null;
  const exp = String(formData.get("video_expires") || "");
  const videoExpires = videoUrl && /^\d{4}-\d{2}-\d{2}$/.test(exp) ? exp : null;
  const mediaActive = formData.get("media_active") ? 1 : 0;
  // vídeo exige: autorização marcada, origem, titular dos direitos e onde a autorização está registrada
  if (videoUrl && (!videoAuthorized || !videoSource || !videoOwner || !videoLicense)) redirect(`${back}?erro=video`);

  // preços: só valem se o campo for preenchido (e a permissão da plataforma é checada na exibição)
  let price = num(formData.get("price"));
  let original = num(formData.get("original_price"));
  const priceVerified = formData.get("price_verified") && price != null ? 1 : 0;
  const originalProven = formData.get("original_proven") && original != null && priceVerified ? 1 : 0;

  // Data/hora da conferência do preço: só é carimbada quando você marca "conferi agora".
  // Se o preço mudar, a conferência anterior deixa de valer (volta a vazio).
  let priceCheckedAt = null;
  if (id) {
    const [old] = await query("SELECT price, original_price, price_checked_at FROM products WHERE id = ?", [id]);
    if (old && old.price === price && old.original_price === original) priceCheckedAt = old.price_checked_at;
  }
  if (formData.get("price_checked_now") && priceVerified) priceCheckedAt = new Date().toISOString();
  if (!priceVerified) priceCheckedAt = null;

  // publicação: só se a plataforma estiver aprovada (e a mídia, autorizada)
  let active = formData.get("active") ? 1 : 0;
  let blocked = false;
  if (active && !canPublish(plat)) {
    active = 0;
    blocked = true;
  }
  const featured = formData.get("featured") ? 1 : 0;
  const args = [title, description, store, url, imageUrl, imageAuthorized, imageSource, videoUrl, videoAuthorized, videoSource, videoOwner, videoLicense, videoTerms, videoExpires, mediaActive, price, priceVerified, priceCheckedAt, original, originalProven, active, featured];

  let savedId = id;
  if (id) {
    await run(
      `UPDATE products SET title=?, description=?, store=?, affiliate_url=?, image_url=?, image_authorized=?, image_source=?, video_url=?, video_authorized=?, video_source=?, video_owner=?, video_license=?, video_terms=?, video_expires=?, media_active=?,
       price=?, price_verified=?, price_checked_at=?, original_price=?, original_proven=?, active=?, featured=? WHERE id=?`,
      [...args, id]
    );
  } else {
    const ins = await run(
      `INSERT INTO products (title, description, store, affiliate_url, image_url, image_authorized, image_source, video_url, video_authorized, video_source, video_owner, video_license, video_terms, video_expires, media_active,
       price, price_verified, price_checked_at, original_price, original_proven, active, featured) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      args
    );
    savedId = Number(ins.lastInsertRowid);
  }
  if (savedId) {
    await saveInternal(savedId, formData);
    // cupom (só letras, números, _ e -), frete grátis e encerramento (a oferta continua no site, em cinza)
    const couponRaw = txt(formData.get("coupon_code"), 40).toUpperCase();
    const coupon = /^[A-Z0-9_-]{2,30}$/.test(couponRaw) ? couponRaw : null;
    const [cur] = await query("SELECT closed_at FROM products WHERE id = ?", [savedId]);
    const closedAt = formData.get("closed") ? cur?.closed_at || new Date().toISOString() : null;
    await run("UPDATE products SET coupon_code = ?, free_shipping = ?, closed_at = ? WHERE id = ?", [coupon, formData.get("free_shipping") ? 1 : 0, closedAt, savedId]);
    // capa do vídeo próprio, qualificadores do preço ("a partir de", "no Pix") e data da primeira publicação
    const poster = videoUrl ? mediaRef(formData.get("video_poster")) : null;
    await run("UPDATE products SET video_poster = ?, price_from = ?, price_note = ?, published_at = CASE WHEN active = 1 AND published_at IS NULL THEN ? ELSE published_at END WHERE id = ?",
      [poster, formData.get("price_from") ? 1 : 0, txt(formData.get("price_note"), 30) || null, new Date().toISOString(), savedId]);
    if (couponRaw && !coupon) { revalidatePath("/"); redirect(`/admin/produtos/${savedId}?erro=cupom`); }
  }
  revalidatePath("/");
  redirect(blocked ? "/admin/produtos?erro=plataforma&salvo=1" : "/admin/produtos?salvo=1");
}

export async function deleteProduct(formData) {
  await requireAdmin();
  await requireFreshAuth("/admin/produtos");
  const id = Number(formData.get("id"));
  if (Number.isInteger(id)) { await run("DELETE FROM products WHERE id = ?", [id]); await logSecurity("produto_excluido", await adminName(), `produto ${id}`); }
  revalidatePath("/");
  redirect("/admin/produtos?excluido=1");
}

const BATCH_OPS = {
  deactivate: "active = 0",
  feature: "featured = 1",
  unfeature: "featured = 0",
};

// Uso: <button formAction={batchProducts.bind(null, "activate")}>. A operação vai como argumento
// (o React reescreve o "name" de botões com ação de servidor, então name/value não chegam aqui).
export async function batchProducts(opArg, formData) {
  await requireAdmin();
  await requireFreshAuth("/admin/produtos");
  const op = String(opArg);
  const ids = [...new Set(formData.getAll("ids").map(Number))].filter((n) => Number.isInteger(n) && n > 0).slice(0, 200);
  if (ids.length === 0) redirect("/admin/produtos?erro=lote");
  const inList = ids.map(() => "?").join(",");

  if (op === "activate") {
    // só ativa produtos de plataformas aprovadas
    const platforms = await getPlatforms();
    const okStores = STORE_KEYS.filter((s) => canPublish(platforms[s]));
    if (okStores.length === 0) redirect("/admin/produtos?erro=plataforma");
    const r = await run(
      `UPDATE products SET active = 1 WHERE id IN (${inList}) AND store IN (${okStores.map(() => "?").join(",")})`,
      [...ids, ...okStores]
    );
    await run(`UPDATE products SET published_at = ? WHERE id IN (${inList}) AND active = 1 AND published_at IS NULL`, [new Date().toISOString(), ...ids]);
    revalidatePath("/");
    redirect(`/admin/produtos?ok=${r.rowsAffected}${r.rowsAffected < ids.length ? "&erro=plataforma" : ""}`);
  }

  const set = BATCH_OPS[op]; // lista fixa: nada do usuário entra no SQL
  if (!set) redirect("/admin/produtos?erro=lote");
  await run(`UPDATE products SET ${set} WHERE id IN (${inList})`, ids);
  revalidatePath("/");
  redirect(`/admin/produtos?ok=${ids.length}`);
}

// Uso: <button formAction={duplicateProduct.bind(null, p.id)}>
export async function duplicateProduct(idArg, formData) {
  await requireAdmin();
  const id = Number(idArg);
  if (!Number.isInteger(id)) redirect("/admin/produtos");
  // A cópia nasce inativa e sem destaque, para você revisar antes de publicar.
  const r = await run(
    `INSERT INTO products (title, description, store, affiliate_url, image_url, image_authorized, image_source, video_url, video_authorized, video_source, video_owner, video_license, video_terms, video_expires, media_active, price, price_verified,
       original_price, original_proven, active, featured, ${INTERNAL_COLS.join(", ")})
     SELECT title || ' (cópia)', description, store, affiliate_url, image_url, image_authorized, image_source, video_url, video_authorized, video_source, video_owner, video_license, video_terms, video_expires, media_active, price, price_verified,
       original_price, original_proven, 0, 0, ${INTERNAL_COLS.join(", ")} FROM products WHERE id = ?`, // a conferência de preço NÃO é copiada: a cópia precisa ser conferida de novo
    [id]
  );
  revalidatePath("/");
  redirect(r.lastInsertRowid ? `/admin/produtos/${r.lastInsertRowid}` : "/admin/produtos");
}

export async function savePlatform(formData) {
  await requireAdmin();
  await requireFreshAuth("/admin/conformidade");
  const store = String(formData.get("store"));
  if (!STORE_KEYS.includes(store)) redirect("/admin/conformidade");
  const back = "/admin/conformidade";

  const docUrl = txt(formData.get("doc_url"), 500);
  const doc = docUrl ? httpsUrl(docUrl) : null;
  if (docUrl && !doc) redirect(`${back}?erro=doc&loja=${store}`);
  const verifiedAt = /^\d{4}-\d{2}-\d{2}$/.test(String(formData.get("verified_at"))) ? String(formData.get("verified_at")) : null;
  const proof = txt(formData.get("proof"), 500) || null;
  const domain = txt(formData.get("domain"), 200) || null;
  // domínios: hostnames puros; qualquer entrada inválida (esquema, caminho, curinga, IP, IDN) rejeita tudo
  const domainsRaw = txt(formData.get("link_domains"), 400);
  const parsedDomains = parseLinkDomains(domainsRaw);
  if (parsedDomains === null) redirect(`${back}?erro=dominios&loja=${store}`);
  const linkDomains = parsedDomains.length ? parsedDomains.join(",") : null;
  const notes = txt(formData.get("notes"), 1500) || null;
  const ttlRaw = parseInt(String(formData.get("price_ttl_hours") || PRICE_TTL_HOURS), 10);
  const priceTtl = Number.isFinite(ttlRaw) ? Math.min(168, Math.max(1, ttlRaw)) : PRICE_TTL_HOURS;

  const mediaApproved = formData.get("media_approved") ? 1 : 0;
  const imagesAllowed = formData.get("images_allowed") ? 1 : 0;
  // grupos: bloqueado por regra interna no Mercado Livre até confirmação dos termos da conta
  const groupsAllowed = !GROUPS_LOCKED.includes(store) && formData.get("groups_allowed") ? 1 : 0;
  const pricesAllowed = formData.get("prices_allowed") ? 1 : 0;

  // "aprovado" exige comprovação: documento oficial, data da verificação e protocolo/comprovante.
  let status = ["pendente", "aprovado", "restrito"].includes(String(formData.get("status"))) ? String(formData.get("status")) : "pendente";
  let incomplete = false;
  if (status === "aprovado" && !(doc && verifiedAt && proof && mediaApproved && linkDomains)) {
    status = "pendente";
    incomplete = true;
  }

  await run(
    `UPDATE platforms SET status=?, domain=?, media_approved=?, verified_at=?, doc_url=?, proof=?, images_allowed=?,
       groups_allowed=?, prices_allowed=?, link_domains=?, price_ttl_hours=?, notes=? WHERE store=?`,
    [status, domain, mediaApproved, verifiedAt, doc, proof, imagesAllowed, groupsAllowed, pricesAllowed, linkDomains, priceTtl, notes, store]
  );
  // plataforma que deixou de estar aprovada: despublica os produtos dela
  if (status !== "aprovado" || !mediaApproved || !linkDomains) await run("UPDATE products SET active = 0 WHERE store = ?", [store]);
  revalidatePath("/");
  redirect(`${back}${incomplete ? `?erro=incompleto&loja=${store}` : "?ok=1"}`);
}

export async function saveStats(formData) {
  await requireAdmin();
  // Só números reais e comprovados. Sem fonte e metodologia, o bloco não aparece no site.
  const int = (v) => {
    const n = parseInt(String(v ?? "").replace(/\D/g, ""), 10);
    return Number.isFinite(n) && n > 0 ? String(n) : "";
  };
  const entries = [
    ["members", int(formData.get("members"))],
    ["saved_reais", int(formData.get("saved_reais"))],
    ["stats_note", txt(formData.get("note"), 120)],
    ["stats_source", txt(formData.get("source"), 200)],
    ["stats_method", txt(formData.get("method"), 400)],
  ];
  for (const [k, v] of entries) {
    await run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [k, v]);
  }
  revalidatePath("/");
  redirect("/admin/indicadores?ok=1");
}

export async function saveTestimonial(formData) {
  await requireAdmin();
  const author = txt(formData.get("author"), 60);
  const message = txt(formData.get("message"), 400) || null;
  const raw = txt(formData.get("image_url"), 1000);
  const image = raw ? httpsUrl(raw) : null;
  const proof = txt(formData.get("consent_proof"), 300);
  const consent = formData.get("consent") ? 1 : 0;
  if (!author || (!message && !image) || (raw && !image)) redirect("/admin/depoimentos?erro=1");
  // Só publica com autorização marcada E a indicação de onde ela está documentada.
  const publish = consent && proof ? 1 : 0;
  await run("INSERT INTO testimonials (author, message, image_url, consent, consent_proof, active) VALUES (?,?,?,?,?,?)", [
    author, message, image, consent, proof || null, publish,
  ]);
  revalidatePath("/");
  redirect(publish ? "/admin/depoimentos" : "/admin/depoimentos?erro=prova");
}

export async function deleteTestimonial(formData) {
  await requireAdmin();
  const id = Number(formData.get("id"));
  if (Number.isInteger(id)) await run("DELETE FROM testimonials WHERE id = ?", [id]);
  revalidatePath("/");
  redirect("/admin/depoimentos");
}

export async function saveCommunity(formData) {
  await requireAdmin();
  await requireFreshAuth("/admin/grupos");
  const slug = String(formData.get("slug") || "");
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) redirect("/admin/grupos?erro=grupo");
  const raw = txt(formData.get("url"), 500);
  const url = raw ? httpsUrl(raw) : null;
  if (raw && !url) redirect("/admin/grupos?erro=grupo");
  const active = formData.get("active") && url ? 1 : 0;
  await run("UPDATE communities SET url = ?, active = ? WHERE slug = ?", [url, active, slug]);
  await logSecurity("link_comunidade_alterado", await adminName(), `${slug}: ${url || "(vazio)"} ativo=${active}`);
  revalidatePath("/");
  redirect("/admin/grupos?ok=1");
}

export async function savePrivacy(formData) {
  await requireAdmin();
  // Só guarda o que você informar. Campo vazio = a página pública diz que a informação ainda não foi definida.
  const contactRaw = txt(formData.get('contact'), 120);
  const contact = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactRaw) ? contactRaw : '';
  const entries = [
    ['contact', contact],
    ['priv_controller', txt(formData.get('controller'), 200)],
    ['priv_controller_doc', txt(formData.get('controller_doc'), 40)],
    ['priv_dpo', txt(formData.get('dpo'), 200)],
    ['priv_legal_basis', txt(formData.get('legal_basis'), 800)],
    ['priv_retention', txt(formData.get('retention'), 600)],
    ['priv_suppliers', txt(formData.get('suppliers'), 600)],
    ['priv_transfer', txt(formData.get('transfer'), 600)],
  ];
  for (const [k, v] of entries) {
    await run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [k, v]);
  }
  revalidatePath('/privacidade');
  redirect('/admin/privacidade?ok=1');
}

// ---------- Governança: permissões por plataforma ----------
// Só a administradora logada altera permissões (agentes e automações não têm acesso a esta função).
// "Permitida" só é gravada com aprovação, evidência, condições (quando "com condições") e validade em dia;
// caso contrário a permissão volta para "Não verificada" e a tela explica o que faltou. Tudo vai para o histórico.
export async function savePermission(formData) {
  await requireAdmin();
  await requireFreshAuth("/admin/conformidade/permissoes");
  const store = String(formData.get("store"));
  const key = String(formData.get("perm_key"));
  if (!PERM_STORES.includes(store) || !PERM_KEYS.includes(key)) redirect("/admin/conformidade/permissoes");
  const back = `/admin/conformidade/permissoes?loja=${store}`;
  const actor = (await adminName()) || "administradora";
  const date = (k) => (/^\d{4}-\d{2}-\d{2}$/.test(String(formData.get(k))) ? String(formData.get(k)) : null);
  const urlRaw = txt(formData.get("doc_url"), 500);
  const docUrl = urlRaw ? httpsUrl(urlRaw) : null;
  if (urlRaw && !docUrl) redirect(`${back}&erro=url&perm=${key}`);
  let status = Object.keys(STATUS).includes(String(formData.get("status"))) ? String(formData.get("status")) : "nao_verificada";
  const basis = Object.keys(BASIS).includes(String(formData.get("basis"))) ? String(formData.get("basis")) : "nao_confirmada";
  const v = {
    doc_name: txt(formData.get("doc_name"), 200) || null, doc_url: docUrl, clause: txt(formData.get("clause"), 200) || null,
    excerpt: txt(formData.get("excerpt"), 600) || null, doc_date: date("doc_date"), verified_at: date("verified_at"),
    valid_until: date("valid_until"), next_review: date("next_review"), conditions: txt(formData.get("conditions"), 800) || null,
    protocol: txt(formData.get("protocol"), 200) || null, evidence: txt(formData.get("evidence"), 500) || null, notes: txt(formData.get("notes"), 800) || null,
  };
  const [old] = await query("SELECT * FROM permissions WHERE store = ? AND perm_key = ?", [store, key]);
  let erro = null;
  // condições estruturadas (verificáveis pelo servidor); o cumprimento já registrado só é mantido se a condição não mudou
  const pc = parseConditions(String(formData.get("conditions_json") || ""));
  if (!pc.ok) redirect(`${back}&erro=condicoes&falta=${encodeURIComponent(pc.error)}&perm=${key}`);
  const oldList = parseConditions(old?.conditions_json).list || [];
  v.conditions_json = pc.list.length ? JSON.stringify(mergeFulfilment(pc.list, oldList)) : null;
  if (status === "permitida" || status === "permitida_condicoes") {
    const missing = [];
    if (!((v.doc_url && v.clause) || v.protocol || v.evidence)) missing.push("evidência");
    if (!v.verified_at) missing.push("data da verificação");
    if (status === "permitida_condicoes" && !v.conditions) missing.push("condições");
    if (v.valid_until && v.valid_until < new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" })) missing.push("validade em dia");
    if (missing.length) { status = "nao_verificada"; erro = missing.join(", "); }
  }
  const approved = status === "permitida" || status === "permitida_condicoes";
  const now = new Date().toISOString();
  const changed = Object.keys(v).filter((k) => String(old?.[k] ?? "") !== String(v[k] ?? "")).concat(old?.status !== status ? ["status"] : []).concat(old?.basis !== basis ? ["basis"] : []);
  await run(
    `UPDATE permissions SET status=?, basis=?, doc_name=?, doc_url=?, clause=?, excerpt=?, doc_date=?, verified_at=?, valid_until=?, next_review=?,
       conditions=?, conditions_json=?, protocol=?, evidence=?, notes=?, approved_by=?, approved_at=?, updated_at=? WHERE store=? AND perm_key=?`,
    [status, basis, v.doc_name, v.doc_url, v.clause, v.excerpt, v.doc_date, v.verified_at, v.valid_until, v.next_review, v.conditions, v.conditions_json, v.protocol, v.evidence, v.notes,
     approved ? actor : null, approved ? now : null, now, store, key]
  );
  await appendAudit("permission_log", {
    store, perm_key: key, actor, action: erro ? "recusada (incompleta)" : approved ? "aprovada" : "atualizada", old_status: old?.status || null, new_status: status, detail: changed.join(", ") || "sem mudanças",
  });
  revalidatePath("/");
  redirect(`${back}&ok=${key}${erro ? `&erro=incompleta&falta=${encodeURIComponent(erro)}&perm=${key}` : ""}`);
}

/** Gera códigos de recuperação (mostrados uma única vez). Encerra as OUTRAS sessões. */
export async function newRecoveryCodes() {
  await requireAdmin();
  await requireFreshAuth("/admin/seguranca");
  const who = await adminName();
  const codes = await generateRecoveryCodes(10);
  const n = await revokeOtherSessions();
  await logSecurity("codigos_recuperacao_gerados", who, `10 códigos; ${n} outra(s) sessão(ões) encerrada(s)`);
  return { codes };
}

/** Registra evidência HUMANA de cumprimento de uma condição (libera operações automatizadas que dependem dela). */
export async function registrarCumprimento(store, key, condId, formData) {
  await requireAdmin();
  await requireFreshAuth("/admin/conformidade/permissoes");
  if (!PERM_STORES.includes(store) || !PERM_KEYS.includes(key)) redirect("/admin/conformidade/permissoes");
  const back = `/admin/conformidade/permissoes?loja=${store}`;
  const actor = (await adminName()) || "administradora";
  const ev = txt(formData.get("evidence"), 500);
  const until = /^\d{4}-\d{2}-\d{2}$/.test(String(formData.get("until"))) ? String(formData.get("until")) : null;
  const [row] = await query("SELECT conditions_json FROM permissions WHERE store = ? AND perm_key = ?", [store, key]);
  const pc = parseConditions(row?.conditions_json);
  const c = pc.list?.find((x) => x.id === condId && x.type === "humana");
  if (!ev || !c) redirect(`${back}&erro=condicoes&falta=${encodeURIComponent("Informe a evidência")}&perm=${key}`);
  c.fulfilled_by = actor; c.fulfilled_at = new Date().toISOString(); c.fulfilled_evidence = ev; if (until) c.fulfilled_until = until; else delete c.fulfilled_until;
  await run("UPDATE permissions SET conditions_json=? WHERE store=? AND perm_key=?", [JSON.stringify(pc.list), store, key]);
  await appendAudit("permission_log", { store, perm_key: key, actor, action: "condicao_cumprida", old_status: null, new_status: null, detail: `condição ${condId}: ${ev.slice(0, 120)}` });
  redirect(`${back}&ok=${key}`);
}

export async function saveProfile(formData) {
  await requireAdmin();
  await requireFreshAuth("/admin/perfil");
  const raw = txt(formData.get("instagram"), 200);
  const ig = instagramHandle(raw);
  if (raw && !ig) redirect("/admin/perfil?erro=1");
  for (const [key, value] of [["profile_intro", txt(formData.get("intro"), 600)], ["profile_instagram", ig]]) {
    await run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [key, value]);
  }
  await logSecurity("perfil_publico_alterado", await adminName(), `instagram=${ig || "-"}`);
  revalidatePath("/");
  redirect("/admin/perfil?ok=1");
}
