// Definições estáticas das 20 permissões por plataforma (sem acesso a banco, para poder ser importado em qualquer lugar).
export const PERMS = [
  { key: "publicar_site", group: "Site", label: "Publicação de produtos no site" },
  { key: "imagens", group: "Site", label: "Utilização de imagens" },
  { key: "videos", group: "Site", label: "Utilização de vídeos demonstrativos" },
  { key: "precos", group: "Site", label: "Exibição de preços" },
  { key: "descontos", group: "Site", label: "Exibição de descontos" },
  { key: "avaliacoes_vendas", group: "Site", label: "Exibição de avaliações e quantidade vendida" },
  { key: "instagram", group: "Divulgação", label: "Divulgação no Instagram" },
  { key: "whatsapp", group: "Divulgação", label: "Divulgação no WhatsApp" },
  { key: "telegram", group: "Divulgação", label: "Divulgação no Telegram" },
  { key: "trafego_link", group: "Tráfego pago", label: "Tráfego pago direto ao link de afiliada" },
  { key: "trafego_site", group: "Tráfego pago", label: "Tráfego pago ao nosso site" },
  { key: "trafego_comunidade", group: "Tráfego pago", label: "Tráfego pago à comunidade" },
  { key: "api_oficial", group: "API e dados", label: "Utilização da API oficial" },
  { key: "consultas_api", group: "API e dados", label: "Consultas automáticas pela API" },
  { key: "armazenar_dados", group: "API e dados", label: "Armazenamento de dados" },
  { key: "historico_precos", group: "API e dados", label: "Histórico de preços" },
  { key: "ia", group: "IA e automação", label: "Processamento de dados por inteligência artificial" },
  { key: "servicos_externos", group: "IA e automação", label: "Processamento por serviços externos" },
  { key: "descoberta", group: "IA e automação", label: "Descoberta automática de ofertas" },
  { key: "automacao_publicacoes", group: "IA e automação", label: "Automação de publicações" },
];
export const PERM_KEYS = PERMS.map((p) => p.key);
export const PERM_GROUPS = [...new Set(PERMS.map((p) => p.group))];

export const STATUS = {
  nao_verificada: "Não verificada",
  permitida: "Permitida",
  permitida_condicoes: "Permitida com condições",
  proibida: "Proibida",
  aguardando: "Aguardando resposta oficial",
};
// Base da regra: diferencia exigência/permissão oficial de política interna de prevenção.
export const BASIS = {
  nao_confirmada: "Ainda não confirmada",
  oficial: "Documento oficial aplicável",
  interna: "Política interna de prevenção",
};
export const STORE_KEYS = ["shopee", "mercado_livre", "tiktok_shop", "shein"];
