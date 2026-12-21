import { requireAdmin } from "@/lib/auth";
import ConformidadeTabs from "@/components/admin/ConformidadeTabs";
import { AD_LABEL } from "@/lib/texts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Regras permanentes · Conformidade · Painel Garimpo" };

// Natureza de cada regra. Nada aqui afirma lei ou contrato que ainda não foi lido: o que não foi confirmado fica marcado como tal.
const T = {
  legal: ["ok", "Exigência legal"], contratual: ["ok", "Exigência contratual / oficial da plataforma"], seguranca: ["", "Recomendação de segurança"],
  interna: ["pub", "Política preventiva interna"], pendente: ["warn", "Ainda não confirmada"],
};
const SH124 = "Programa de Afiliados Shopee – Termos e Condições (help.shopee.com.br/portal/10/article/124094). Lido em 10/12/2026: texto literal até cerca de 64%; o restante só em resumo.";
const SH196 = "Guia CONAR 2026 para Influenciadores e Afiliados (help.shopee.com.br/portal/10/article/196794), lido em 10/12/2026.";

const LIB = [
  ["Transparência publicitária e CONAR", [
    ["Identificar como publicidade todo conteúdo com link de afiliada", "contratual", "A página oficial da Shopee orienta usar o termo em português (\"Publicidade\"), de forma visível, próxima ao anúncio, com contraste, sem esconder no fim do texto; em vídeo, no início ou no momento da publicidade.", SH196],
    [`Rótulo fixo "${AD_LABEL}" em todo cartão e vídeo`, "interna", "Mantido o tempo todo, inclusive em tela cheia e sem preço. Não há opção no painel para desligar. Vai além do mínimo descrito pela Shopee.", "Decisão da diretoria (dez/2026)"],
    ["Texto integral do guia do CONAR e do Código", "pendente", "A página da Shopee remete ao guia completo no site do CONAR, ainda não lido. Aguardando o dossiê de regularização.", "—"],
  ]],
  ["Direitos autorais", [
    ["Só mídia própria, licenciada ou expressamente autorizada", "interna", "Vídeo e imagem exigem origem, titular, autorização registrada e validade. Que algo esteja público na internet não é autorização.", "Decisão da diretoria"],
    ["Imagens e vídeos de anúncios das plataformas", "pendente", "A cláusula 2.2 dos termos da Shopee licencia só os Links de Afiliado e diz não conceder direitos sobre a propriedade intelectual da Shopee. Uso de mídia do anúncio depende de permissão específica ainda não localizada.", SH124],
    ["Lei de Direitos Autorais (Lei 9.610/98)", "pendente", "Obrigações aplicáveis ainda não pesquisadas em fonte oficial.", "—"],
  ]],
  ["Termos das plataformas", [
    ["Shopee: extração automatizada de dados", "contratual", "A cláusula 4.3(d) proíbe métodos automatizados de extração de dados. Por isso não há coleta automática e a integração com a API só será ativada após esclarecimento.", SH124],
    ["Shopee: informações confidenciais", "contratual", "Cláusulas 6.1 e 6.3 tratam dados compartilhados pela Shopee como confidenciais, com divulgação a terceiros restrita.", SH124],
    ["Mercado Livre: grupos de WhatsApp/Telegram", "pendente", "Orientações oficiais não puderam ser lidas (erro 403). Divulgação em grupos permanece bloqueada. Não tratar como regra confirmada.", "—"],
    ["TikTok Shop", "pendente", "Termos ainda não pesquisados.", "—"],
  ]],
  ["Links de afiliada", [
    ["Link exatamente como a plataforma forneceu", "interna", "Sem encurtar, trocar ou redirecionar. Apenas domínios cadastrados e https, validados no servidor.", "Decisão da diretoria"],
  ]],
  ["Tráfego pago", [
    ["Nenhuma campanha sem permissão registrada", "interna", "As três permissões de tráfego pago nascem bloqueadas.", "Decisão da diretoria"],
    ["Regras de tráfego pago de cada programa", "pendente", "Ainda não pesquisadas.", "—"],
  ]],
  ["Privacidade e LGPD", [
    ["Coleta mínima", "interna", "Cliques guardam só tipo, item e data; IP existe apenas em memória, com hash, para limitar abusos. Sem cookies de rastreamento ou analytics de terceiros.", "Código-fonte (src/app/api/click)"],
    ["Obrigações da LGPD aplicáveis ao projeto", "pendente", "Mapa de dados, bases legais e retenção em preparação. Recomendada revisão por profissional de proteção de dados.", "—"],
  ]],
  ["APIs e tratamento de dados", [
    ["Nenhuma chamada às APIs de afiliados enquanto a permissão estiver pendente", "interna", "Verificado no servidor pela Central de Conformidade.", "Decisão da diretoria"],
    ["Armazenamento, retenção e histórico dos dados da API", "pendente", "Os termos lidos não esclarecem. Aguardando documentação da Open API e resposta do suporte.", SH124],
  ]],
  ["Inteligência artificial", [
    ["Dados de plataformas não vão a IA externa sem permissão", "interna", "Exige as permissões \"IA\" e \"serviços externos\" válidas.", "Decisão da diretoria"],
    ["Regras das plataformas sobre IA", "pendente", "Os termos da Shopee lidos não tratam do tema.", SH124],
  ]],
  ["Automações", [
    ["Nenhuma automação de publicação ou descoberta de ofertas", "interna", "Bloqueadas até permissão válida. Sem scraping, nem automação de navegador para coleta recorrente.", "Decisão da diretoria"],
  ]],
  ["Produtos proibidos e restritos", [
    ["Política da Shopee de produtos proibidos e restritos", "pendente", "A cláusula 1.11 cita a política (help.shopee.com.br/s/article/Produtos-proibidos), ainda não lida. Itens regulados (por exemplo, produtos para bebês e saúde) pedem verificação antes de publicar.", SH124],
  ]],
  ["Preços e descontos", [
    ["Preço só com permissão e conferência dentro da validade", "interna", "A validade é definida por plataforma (padrão 7 dias, decisão da titular em 17/12/2026): o preço aparece sempre com a data da conferência; depois do prazo o card continua e mostra Ver o preço de hoje. Desconto só com preço original comprovado e permissão própria.", "Decisão da diretoria"],
    ["Código de Defesa do Consumidor", "pendente", "Obrigações sobre oferta e preço ainda não pesquisadas em fonte oficial.", "—"],
  ]],
  ["Segurança das credenciais", [
    ["Credenciais só no servidor", "seguranca", "Variáveis de ambiente em arquivo fora do Git; nunca no código, no navegador, em logs ou em capturas de tela. Nunca enviar segredos por chat.", "docs de segurança do projeto"],
  ]],
];

export default async function Regras() {
  await requireAdmin();
  const total = LIB.reduce((a, [, r]) => a + r.length, 0), pend = LIB.reduce((a, [, r]) => a + r.filter((x) => x[1] === "pendente").length, 0);
  return (
    <>
      <div className="adm-head"><div><h1>Regras permanentes</h1>
        <p>Biblioteca de referência para todos os módulos. Cada regra diz de onde vem: <b>exigência legal</b>, <b>contratual</b>, <b>recomendação de segurança</b>, <b>política interna</b> ou <b>ainda não confirmada</b>. Ausência de informação nunca é tratada como autorização.</p></div>
        <span className="chip warn">{pend} de {total} aguardando confirmação</span></div>
      <ConformidadeTabs active="/admin/conformidade/regras" />
      {LIB.map(([cat, rules]) => (
        <section className="card pad" key={cat} style={{ marginBottom: 14 }}>
          <h2>{cat}</h2>
          {rules.map(([title, type, text, src]) => (
            <div className="rule" key={title}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}><h4>{title}</h4><span className={`chip ${T[type][0]}`}>{T[type][1]}</span></div>
              <p>{text}</p>{src !== "—" && <p style={{ fontSize: ".8rem" }}><b>Fonte:</b> {src}</p>}
            </div>
          ))}
        </section>
      ))}
    </>
  );
}
