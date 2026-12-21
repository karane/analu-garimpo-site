import { requireAdmin } from "@/lib/auth";
import Icon from "@/components/admin/Icon";
import { Empty } from "@/components/admin/Charts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Monitoramento · Painel Garimpo" };

// Registro das permissões verificadas (auditoria dos termos de 10/12/2026). Texto estático: nenhuma consulta externa é feita aqui.
const PERMS = [
  ["Consulta diária automática", "Pendente", "Termos 124094 não tratam de API; cláusula 4.3(d) restringe extração automatizada. Aguardando documentação da Open API e suporte."],
  ["Campos disponibilizados pela API", "Pendente", "Documentação da Open API não pôde ser lida (página carrega por JavaScript)."],
  ["Armazenamento em banco próprio", "Pendente", "Cláusulas 6.1(c)/(d) e 6.3(c) tratam dados da Shopee como confidenciais."],
  ["Prazo de retenção", "Pendente", "Não consta."],
  ["Histórico de preços", "Pendente", "Não consta."],
  ["Análises comerciais internas", "Pendente", "Não consta permissão expressa."],
  ["Exibição pública de preços, avaliações, vendas e imagens", "Pendente", "Cláusula 2.2 licencia apenas Links de Afiliado."],
  ["Limites de requisições", "Pendente", "Não consta."],
  ["Atualização, exclusão e atribuição", "Pendente", "Não consta."],
  ["Processamento por inteligência artificial", "Pendente", "Não consta."],
  ["Hospedagem externa", "Pendente", "Cláusula 6.3(b) restringe divulgação a terceiros."],
];
const RADAR = ["Quedas relevantes de preço", "Aumentos de comissão", "Crescimento nas vendas", "Quedas de avaliação", "Produtos indisponíveis", "Anúncios removidos", "Possíveis oportunidades de divulgação", "Dados desatualizados"];
const SOURCES = [["Shopee", "Aguardando autorização"], ["Mercado Livre", "Não configurado"], ["TikTok Shop", "Não configurado"]];

export default async function Monitoramento() {
  await requireAdmin();
  // Só informa SE as variáveis existem. Os valores nunca são lidos nem exibidos.
  const hasCreds = !!(process.env.SHOPEE_APP_ID && process.env.SHOPEE_APP_SECRET);
  return (
    <>
      <div className="adm-head"><div><h1>Monitoramento automático</h1>
        <p>Estrutura preparada para sincronizar dados comerciais pelas APIs oficiais. <b>Nada é consultado nem armazenado enquanto não houver autorização documentada.</b></p></div>
        <div className="acts"><button className="ab" disabled><Icon name="pause" size={16} /> Pausar sincronização</button><button className="ab primary" disabled><Icon name="refresh" size={16} /> Atualizar tudo</button></div></div>

      <div className="callout warn"><Icon name="alert" /><span><b>Aguardando autorização.</b> Esta etapa não usa credenciais, não faz consultas e não coleta dados externos. Uma permissão pendente não é uma proibição definitiva: aguardamos a documentação oficial e a resposta do suporte da Shopee.</span></div>

      <div className="kpis">
        <div className="card kpi"><div className="k">Status da conexão</div><div className="v" style={{ fontSize: "1.3rem", paddingTop: 8 }}>Aguardando autorização</div><div className="d">Shopee</div></div>
        <div className="card kpi"><div className="k">Última tentativa</div><div className="v" style={{ fontSize: "1.3rem", paddingTop: 8 }}>—</div><div className="d">nenhuma tentativa feita</div></div>
        <div className="card kpi"><div className="k">Última sincronização</div><div className="v" style={{ fontSize: "1.3rem", paddingTop: 8 }}>—</div><div className="d">nenhuma sincronização</div></div>
        <div className="card kpi"><div className="k">Próxima atualização</div><div className="v" style={{ fontSize: "1.3rem", paddingTop: 8 }}>Desativada</div><div className="d">agendamento não configurado</div></div>
        <div className="card kpi"><div className="k">Credenciais no ambiente</div><div className="v" style={{ fontSize: "1.3rem", paddingTop: 8 }}>{hasCreds ? "Detectadas" : "Não detectadas"}</div><div className="d">valores nunca são exibidos nem usados</div></div>
      </div>

      <div className="grid2">
        <section className="card pad"><h2>Fontes de dados</h2><p className="subt">Um conector por plataforma, todos desligados.</p>
          <ul className="list">{SOURCES.map(([n, s]) => <li key={n}><b>{n}</b><span className="chip warn">{s}</span></li>)}</ul></section>
        <section className="card pad"><h2>Registro de erros</h2><p className="subt">Falhas de sincronização aparecerão aqui.</p>
          <div style={{ marginTop: 14 }}><Empty title="Nenhum erro registrado">Nenhuma sincronização foi executada.</Empty></div></section>
      </div>

      <section className="card pad" style={{ marginBottom: 20 }}>
        <h2>Permissões verificadas</h2>
        <p className="subt">Resultado da auditoria dos termos do Programa de Afiliados (10/12/2026). Autorização de acesso, de armazenamento, de processamento, de divulgação pública e aprovação do domínio são coisas distintas: uma não substitui a outra.</p>
        <div className="tw" style={{ marginTop: 12 }}><table className="tbl resp"><thead><tr><th>Item</th><th>Situação</th><th>Fonte / observação</th></tr></thead>
          <tbody>{PERMS.map(([a, b, c]) => <tr key={a}><td><b>{a}</b></td><td><span className="chip warn">{b}</span></td><td className="mut">{c}</td></tr>)}</tbody></table></div>
      </section>

      <div className="grid2">
        <section className="card pad"><h2>Histórico de preços</h2><p className="subt">Evolução de preço, comissão e vendas por produto.</p>
          <div style={{ marginTop: 14 }}><Empty title="Desativado até autorização">Só será ativado se os termos autorizarem o armazenamento e o histórico. Nenhum dado fictício é exibido.</Empty></div></section>
        <section className="card pad"><h2>Radar de oportunidades</h2><p className="subt">Desativado até autorização.</p>
          <ul className="list">{RADAR.map((r) => <li key={r}><span>{r}</span><span className="chip">desativado</span></li>)}</ul></section>
      </div>
    </>
  );
}
