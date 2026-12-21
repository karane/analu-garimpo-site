import { createClient } from "@libsql/client";
import { INTERNAL_MIGRATIONS } from "@/lib/internal";
import { PERM_KEYS, STORE_KEYS } from "@/lib/perm-defs";

const g = globalThis;

function client() {
  if (!g.__garimpoDb) {
    g.__garimpoDb = createClient({
      url: process.env.TURSO_DATABASE_URL || "file:garimpo.db",
      authToken: process.env.TURSO_AUTH_TOKEN || undefined,
    });
  }
  return g.__garimpoDb;
}

async function init() {
  const db = client();
  try { await db.execute("PRAGMA busy_timeout = 5000"); } catch {} // vários processos (painel + testes/backup) no mesmo arquivo: espera em vez de falhar
  await db.batch(
    [
      `CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        store TEXT NOT NULL DEFAULT 'shopee',
        affiliate_url TEXT NOT NULL,
        image_url TEXT,
        price REAL,
        price_verified INTEGER NOT NULL DEFAULT 0,
        original_price REAL,
        original_proven INTEGER NOT NULL DEFAULT 0,
        active INTEGER NOT NULL DEFAULT 1,
        featured INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS communities (
        slug TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        url TEXT,
        active INTEGER NOT NULL DEFAULT 0
      )`,
      `CREATE TABLE IF NOT EXISTS clicks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL,
        product_id INTEGER,
        community_slug TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      // visualizações agregadas por dia e produto (sem IP, sem cookie, sem dado pessoal)
      `CREATE TABLE IF NOT EXISTS product_views (
        day TEXT NOT NULL,
        product_id INTEGER NOT NULL,
        n INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (day, product_id)
      )`,
      `CREATE TABLE IF NOT EXISTS login_attempts (
        key TEXT NOT NULL,
        ts INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_login_attempts ON login_attempts(key, ts)`,
      `CREATE TABLE IF NOT EXISTS admin_sessions (
        id TEXT PRIMARY KEY,
        who TEXT,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        auth_at INTEGER NOT NULL,
        revoked_at INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS recovery_codes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code_hash TEXT NOT NULL UNIQUE,
        created_at INTEGER NOT NULL,
        used_at INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS security_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        at TEXT NOT NULL DEFAULT (datetime('now')),
        event TEXT NOT NULL,
        actor TEXT,
        detail TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
      `CREATE TABLE IF NOT EXISTS testimonials (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        author TEXT NOT NULL,
        message TEXT,
        image_url TEXT,
        consent INTEGER NOT NULL DEFAULT 0,
        active INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_clicks_created ON clicks(created_at)`,
      `INSERT OR IGNORE INTO communities (slug, name, url, active) VALUES
        ('grupo', 'Grupo do clube', NULL, 0)`,
      // versões antigas tinham um grupo por loja; só removemos os nunca configurados
      `DELETE FROM communities WHERE slug IN ('shopee','mercado-livre') AND (url IS NULL OR url = '')`,
    ],
    "write"
  );
  // Conformidade por plataforma. Ausência de informação NUNCA conta como autorização:
  // tudo nasce "pendente" / 0 e só muda quando você preenche e salva no painel.
  await db.execute(`CREATE TABLE IF NOT EXISTS platforms (
    store TEXT PRIMARY KEY,
    status TEXT NOT NULL DEFAULT 'pendente',
    domain TEXT,
    media_approved INTEGER NOT NULL DEFAULT 0,
    verified_at TEXT,
    doc_url TEXT,
    proof TEXT,
    images_allowed INTEGER NOT NULL DEFAULT 0,
    groups_allowed INTEGER NOT NULL DEFAULT 0,
    prices_allowed INTEGER NOT NULL DEFAULT 0,
    link_domains TEXT,
    notes TEXT
  )`);
  const NO_DOC = "Não sei, preciso do termo oficial.";
  const ML_OLD_NOTE_START = "ALERTA: uma vistoria externa";
  const ML_NOTE =
    "DIVULGAÇÃO EM GRUPOS BLOQUEADA (WhatsApp/Telegram) até confirmarmos os termos aplicáveis à nossa conta. " +
    "Informado pela vistoria de conformidade: haveria orientação oficial contrária, em " +
    "https://www.mercadolivre.com.br/l/afiliados-aproveite-o-programa . Há informação aparentemente divergente em " +
    "https://www.mercadolivre.com.br/l/casacor-mercadolivre . Eu tentei ler as duas páginas e ambas retornaram erro 403 " +
    "(não consegui verificar o conteúdo). Não tratar como regra universal nem definitiva: Não sei, preciso do termo oficial. " +
    "Página oficial do ML (verificada em busca anterior): não usar encurtador de links externo nem link de afiliado para a página inicial.";
  for (const [store, note] of [["shopee", NO_DOC], ["tiktok_shop", NO_DOC], ["shein", NO_DOC], ["mercado_livre", ML_NOTE]]) {
    await db.execute({ sql: "INSERT OR IGNORE INTO platforms (store, notes) VALUES (?, ?)", args: [store, note] });
  }
  // atualiza a observação antiga do ML, sem apagar o que você tenha escrito
  await db.execute({
    sql: "UPDATE platforms SET notes = ? WHERE store = 'mercado_livre' AND notes LIKE ?",
    args: [ML_NOTE, `${ML_OLD_NOTE_START}%`],
  });

  // Governança: permissões por plataforma (20 por loja) e histórico de alterações. Tudo nasce "não verificada".
  await db.batch([
    `CREATE TABLE IF NOT EXISTS permissions (
      store TEXT NOT NULL, perm_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'nao_verificada',
      basis TEXT NOT NULL DEFAULT 'nao_confirmada',
      doc_name TEXT, doc_url TEXT, clause TEXT, excerpt TEXT, doc_date TEXT,
      verified_at TEXT, valid_until TEXT, next_review TEXT,
      conditions TEXT, protocol TEXT, evidence TEXT, notes TEXT,
      approved_by TEXT, approved_at TEXT, updated_at TEXT,
      PRIMARY KEY (store, perm_key)
    )`,
    `CREATE TABLE IF NOT EXISTS permission_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL DEFAULT (datetime('now')),
      store TEXT NOT NULL, perm_key TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,
      old_status TEXT, new_status TEXT, detail TEXT
    )`,
    `CREATE INDEX IF NOT EXISTS idx_permlog_at ON permission_log(at)`,
    // trilhas de auditoria somente de inserção: não podem ser editadas nem apagadas pelo aplicativo
    `CREATE TRIGGER IF NOT EXISTS permission_log_no_update BEFORE UPDATE ON permission_log BEGIN SELECT RAISE(ABORT, 'registro de auditoria é somente de inserção'); END`,
    `CREATE TRIGGER IF NOT EXISTS permission_log_no_delete BEFORE DELETE ON permission_log BEGIN SELECT RAISE(ABORT, 'registro de auditoria é somente de inserção'); END`,
    `CREATE TRIGGER IF NOT EXISTS security_log_no_update BEFORE UPDATE ON security_log BEGIN SELECT RAISE(ABORT, 'registro de auditoria é somente de inserção'); END`,
    `CREATE TRIGGER IF NOT EXISTS security_log_no_delete BEFORE DELETE ON security_log BEGIN SELECT RAISE(ABORT, 'registro de auditoria é somente de inserção'); END`,
  ], "write");
  // Brand DNA: biblioteca de identidade e inteligência criativa (versionada, com aprovação humana).
  await db.batch([
    `CREATE TABLE IF NOT EXISTS brand_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT, url TEXT,
      asset_file TEXT, asset_mime TEXT, asset_sha256 TEXT,
      rule_level TEXT NOT NULL DEFAULT 'hipotese', status TEXT NOT NULL DEFAULT 'rascunho',
      source TEXT, version INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')),
      approved_by TEXT, approved_at TEXT, updated_at TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS brand_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT, item_id INTEGER NOT NULL, version INTEGER NOT NULL,
      at TEXT NOT NULL DEFAULT (datetime('now')), actor TEXT NOT NULL, action TEXT NOT NULL, snapshot TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_brandver_item ON brand_versions(item_id)`,
    `CREATE TRIGGER IF NOT EXISTS brand_versions_no_update BEFORE UPDATE ON brand_versions BEGIN SELECT RAISE(ABORT, 'histórico é somente de inserção'); END`,
    `CREATE TRIGGER IF NOT EXISTS brand_versions_no_delete BEFORE DELETE ON brand_versions BEGIN SELECT RAISE(ABORT, 'histórico é somente de inserção'); END`,
  ], "write");
  // Serviços de agentes (runtime separado): credencial própria por serviço, nonces anti-replay, entregas em quarentena.
  await db.batch([
    `CREATE TABLE IF NOT EXISTS agent_services (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ativa', paused INTEGER NOT NULL DEFAULT 0,
      secret_enc TEXT NOT NULL, key_version INTEGER NOT NULL DEFAULT 1,
      max_per_min INTEGER NOT NULL DEFAULT 30, max_file_bytes INTEGER NOT NULL DEFAULT 5242880, max_total_bytes INTEGER NOT NULL DEFAULT 104857600,
      created_at TEXT NOT NULL DEFAULT (datetime('now')), rotated_at TEXT, revoked_at TEXT, last_seen_at TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS agent_nonces (service_id TEXT NOT NULL, nonce TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (service_id, nonce))`,
    `CREATE INDEX IF NOT EXISTS idx_agent_nonces_at ON agent_nonces(at)`,
    `CREATE TABLE IF NOT EXISTS agent_deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT, service_id TEXT NOT NULL, idem TEXT NOT NULL, request_hash TEXT NOT NULL,
      store TEXT NOT NULL, tipo TEXT NOT NULL, titulo TEXT NOT NULL, declared TEXT, mime TEXT, bytes INTEGER NOT NULL DEFAULT 0, sha256 TEXT, file TEXT,
      status TEXT NOT NULL DEFAULT 'aguardando_revisao', reason TEXT, received_at TEXT NOT NULL DEFAULT (datetime('now')),
      reviewed_by TEXT, reviewed_at TEXT, review_note TEXT, UNIQUE (service_id, idem)
    )`,
  ], "write");
  // Creative Studio: peças, versões imutáveis, histórico (anti-repetição). Arquivos em pasta privada, nome = hash.
  await db.batch([
    `CREATE TABLE IF NOT EXISTS studio_pieces (
      id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, product_id INTEGER NOT NULL, title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'rascunho', current_version INTEGER NOT NULL DEFAULT 0,
      planned_date TEXT, planned_time TEXT, created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')),
      reviewed_by TEXT, reviewed_at TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS studio_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT, piece_id INTEGER NOT NULL, version INTEGER NOT NULL,
      layout TEXT NOT NULL, hook_style TEXT NOT NULL, spec TEXT NOT NULL, caption TEXT, script TEXT, files TEXT NOT NULL,
      link_url TEXT NOT NULL, verified_at TEXT, valid_until TEXT, compliance TEXT NOT NULL, brand_snapshot TEXT NOT NULL,
      note TEXT, created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE (piece_id, version)
    )`,
    `CREATE TABLE IF NOT EXISTS studio_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, piece_id INTEGER NOT NULL, at TEXT NOT NULL DEFAULT (datetime('now')),
      actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT
    )`,
    `CREATE TRIGGER IF NOT EXISTS studio_versions_no_update BEFORE UPDATE ON studio_versions BEGIN SELECT RAISE(ABORT, 'versões são imutáveis'); END`,
    `CREATE TRIGGER IF NOT EXISTS studio_versions_no_delete BEFORE DELETE ON studio_versions BEGIN SELECT RAISE(ABORT, 'versões são imutáveis'); END`,
    `CREATE TRIGGER IF NOT EXISTS studio_events_no_update BEFORE UPDATE ON studio_events BEGIN SELECT RAISE(ABORT, 'histórico é somente de inserção'); END`,
    `CREATE TRIGGER IF NOT EXISTS studio_events_no_delete BEFORE DELETE ON studio_events BEGIN SELECT RAISE(ABORT, 'histórico é somente de inserção'); END`,
  ], "write");
  await db.batch(
    STORE_KEYS.flatMap((st) => PERM_KEYS.map((k) => ({ sql: "INSERT OR IGNORE INTO permissions (store, perm_key) VALUES (?, ?)", args: [st, k] }))),
    "write"
  );

  // colunas adicionadas depois da primeira versão (ignora erro se já existirem)
  for (const sql of [
    "ALTER TABLE security_log ADD COLUMN prev_hash TEXT",
    "ALTER TABLE security_log ADD COLUMN hash TEXT",
    "ALTER TABLE permission_log ADD COLUMN prev_hash TEXT",
    "ALTER TABLE permission_log ADD COLUMN hash TEXT",
    "ALTER TABLE permissions ADD COLUMN conditions_json TEXT",
    "ALTER TABLE brand_items ADD COLUMN meta TEXT",
    "ALTER TABLE products ADD COLUMN description TEXT",
    "ALTER TABLE products ADD COLUMN image_authorized INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE products ADD COLUMN image_source TEXT",
    "ALTER TABLE products ADD COLUMN video_url TEXT",
    "ALTER TABLE products ADD COLUMN video_authorized INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE products ADD COLUMN video_source TEXT",
    "ALTER TABLE products ADD COLUMN media_active INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE products ADD COLUMN video_owner TEXT",
    "ALTER TABLE products ADD COLUMN video_license TEXT",
    "ALTER TABLE products ADD COLUMN video_terms TEXT",
    "ALTER TABLE products ADD COLUMN video_expires TEXT",
    "ALTER TABLE products ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE testimonials ADD COLUMN consent_proof TEXT",
    "ALTER TABLE products ADD COLUMN price_checked_at TEXT",
    "ALTER TABLE platforms ADD COLUMN price_ttl_hours INTEGER NOT NULL DEFAULT 24",
    "ALTER TABLE products ADD COLUMN coupon_code TEXT",
    "ALTER TABLE products ADD COLUMN free_shipping INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE products ADD COLUMN closed_at TEXT",
    "ALTER TABLE products ADD COLUMN video_poster TEXT",
    "ALTER TABLE products ADD COLUMN price_from INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE products ADD COLUMN price_note TEXT",
    "ALTER TABLE products ADD COLUMN published_at TEXT",
    ...INTERNAL_MIGRATIONS,
  ]) {
    try {
      await db.execute(sql);
    } catch {
      /* coluna já existe */
    }
  }

  // Migrações únicas de 17/12/2026 (cada uma roda uma vez; marcadas em settings).
  // 1) Categorias novas: Casa, Skincare, Maquiagem, Cabelo, Moda. Produtos de categorias que saíram NÃO são apagados:
  //    ficam sem categoria, com a categoria antiga anotada nas observações internas.
  // 2) Validade do preço: o padrão passa de 24 h para 7 dias (168 h) nas plataformas que ainda estavam no padrão antigo.
  const once = async (key, fn) => {
    const [d] = (await db.execute({ sql: "SELECT value FROM settings WHERE key = ?", args: [key] })).rows;
    if (d) return;
    await fn();
    await db.execute({ sql: "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", args: [key, new Date().toISOString()] });
  };
  await once("migr_categorias_2026_12_17", async () => {
    await db.execute("UPDATE products SET i_category = 'Casa' WHERE i_category = 'Society Casa'");
    await db.execute(`UPDATE products SET i_notes = CASE WHEN i_notes IS NULL OR i_notes = '' THEN '' ELSE i_notes || ' | ' END || 'Categoria anterior: ' || REPLACE(i_category, 'Society ', ''), i_category = NULL
      WHERE i_category IN ('Society Pet', 'Society Baby', 'Society Beleza')`);
  });
  await once("migr_preco_7dias_2026_12_17", async () => {
    await db.execute("UPDATE platforms SET price_ttl_hours = 168 WHERE price_ttl_hours = 24");
  });

  // Somente em desenvolvimento: itens de exemplo (is_demo), sem preço e sem foto.
  if (process.env.NODE_ENV !== "production") {
    await db.execute("UPDATE products SET is_demo = 1 WHERE title LIKE 'Exemplo · %'");
    const r = await db.execute("SELECT COUNT(*) AS n FROM products");
    if (Number(r.rows[0].n) === 0) {
      // Exemplos genéricos: não são produtos reais, não têm preço e o link não leva a loja nenhuma.
      const examples = [
        ["Exemplo · Organizador de bancada", "Descrição de exemplo: troque pelo texto do seu achado.", "shopee", 1],
        ["Exemplo · Garrafa térmica", "Descrição de exemplo: uma ou duas linhas sobre o produto.", "mercado_livre", 0],
        ["Exemplo · Luminária de mesa", "Descrição de exemplo: por que esse achado vale a pena.", "shopee", 0],
        ["Exemplo · Necessaire", "Descrição de exemplo: material, tamanho, uso.", "tiktok_shop", 0],
        ["Exemplo · Kit de potes", "Descrição de exemplo: o que vem no kit.", "shopee", 0],
        ["Exemplo · Espelho de parede", "Descrição de exemplo: onde combina e para quem serve.", "mercado_livre", 0],
      ];
      await db.batch(
        examples.map(([title, description, store, featured]) => ({
          sql: "INSERT INTO products (title, description, store, affiliate_url, featured, is_demo) VALUES (?,?,?,?,?,1)",
          args: [title, description, store, "https://example.com/exemplo", featured],
        })),
        "write"
      );
    }
  }
}

/** Retorna o cliente já com o schema criado. */
export async function getDb() {
  if (!g.__garimpoDbReady) g.__garimpoDbReady = init();
  await g.__garimpoDbReady;
  return client();
}

export async function query(sql, args = []) {
  const db = await getDb();
  const r = await db.execute({ sql, args });
  return r.rows.map((row) => ({ ...row }));
}

export async function run(sql, args = []) {
  const db = await getDb();
  return db.execute({ sql, args });
}

export const STORES = {
  shopee: "Shopee",
  mercado_livre: "Mercado Livre",
  tiktok_shop: "TikTok Shop",
  shein: "SHEIN",
};
