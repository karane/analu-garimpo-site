import Link from "next/link";
import { requireAdmin, listSessions, currentSessionId } from "@/lib/auth";
import { recentSecurity } from "@/lib/security";
import { mfaEnabled, randomSecret, otpauthUri } from "@/lib/totp";
import { remainingRecoveryCodes } from "@/lib/recovery";
import { verifyChain } from "@/lib/auditlog";
import RecoveryCodes from "./RecoveryCodes";
import ConfirmButton from "@/components/admin/ConfirmButton";
import Icon from "@/components/admin/Icon";
import { logoutAll } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Segurança · Painel Garimpo" };

const BR = (ms) => new Date(Number(ms)).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
const prod = process.env.NODE_ENV === "production";
import { backupStatus } from "@/lib/backup-status";

export default async function Seguranca({ searchParams }) {
  await requireAdmin();
  const sp = await searchParams;
  const [sessions, events, curId, remaining, chainSec, chainPerm] = await Promise.all([listSessions(), recentSecurity(40), currentSessionId(), remainingRecoveryCodes(), verifyChain("security_log"), verifyChain("permission_log")]);
  const chainOk = chainSec.ok && chainPerm.ok;
  const mfa = mfaEnabled();
  const backup = await backupStatus();
  const newSecret = !mfa && sp.gerar ? randomSecret() : null;
  // Estado real dos controles. "Aprovado" só quando comprovado pelo código/configuração atual.
  const controls = [
    ["Verificação em duas etapas (TOTP)", mfa ? "ok" : "bad", mfa ? "Ativa para o login e para ações críticas." : "NÃO ativa. Obrigatória antes de publicar."],
    ["Credenciais do painel por variável de ambiente", process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD_HASH ? "ok" : prod ? "bad" : "warn", process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD_HASH ? "Configuradas (valores não exibidos)." : "Não configuradas: em desenvolvimento vale a conta local de testes; em produção o login não funciona sem elas."],
    ["Segredo de assinatura da sessão (AUTH_SECRET)", process.env.AUTH_SECRET ? "ok" : prod ? "bad" : "warn", process.env.AUTH_SECRET ? "Configurado (valor não exibido)." : "Não configurado: em desenvolvimento usa valor local; em produção o painel não abre."],
    ["Sessões revogáveis no servidor", "ok", "Cada sessão fica registrada; sair ou \"encerrar todas\" invalida o cookie na hora. Duração máxima 8 h."],
    ["Reautenticação para ações críticas", "ok", "Link de afiliada, permissões, plataformas, grupos, exclusões e ações em massa exigem senha recente (10 min)."],
    ["Bloqueio progressivo de login", "ok", "A partir da 5ª falha: espera de 30 s, dobrando até 15 min. Nunca é permanente."],
    ["Trilhas de auditoria somente de inserção, com cadeia de hash", chainOk ? "ok" : "bad", chainOk ? `Cadeia íntegra (${chainSec.checked + chainPerm.checked} registros encadeados; ${chainSec.legacy + chainPerm.legacy} anteriores à cadeia). O banco recusa editar/apagar.` : `CADEIA QUEBRADA (segurança: ${chainSec.brokenAt ?? "ok"}, permissões: ${chainPerm.brokenAt ?? "ok"}). Investigue: possível adulteração.`],
    ["Proxy confiável para IP (TRUST_PROXY)", process.env.TRUST_PROXY === "1" ? "ok" : "warn", process.env.TRUST_PROXY === "1" ? "Cabeçalhos de proxy usados (use só atrás de proxy que os sobrescreve)." : "Desligado: cabeçalhos de IP ignorados por serem falsificáveis. Na hospedagem, defina TRUST_PROXY=1 somente se houver proxy confiável."],
    ["Códigos de recuperação", remaining > 0 ? "ok" : mfa ? "bad" : "warn", `${remaining} código(s) de uso único disponível(is), guardados só como hash.`],
    ["HTTPS e HSTS", prod ? "ok" : "warn", prod ? "Cabeçalho HSTS enviado; o HTTPS em si depende da hospedagem (ainda não escolhida)." : "Só em produção."],
    ["Backup automático local com verificação", backup.ok ? "ok" : "warn", backup.msg],
    ["Monitoramento externo de erros", "warn", "Não ativado (R$ 0 e privacidade ainda não aprovada)."],
  ];
  const chip = { ok: ["ok", "Em vigor"], warn: ["warn", "Parcial"], bad: ["bad", "Pendente"] };
  return (
    <>
      <div className="adm-head"><div><h1>Central de Segurança</h1><p>Somente informações reais deste ambiente. Nenhum segredo é exibido.</p></div></div>
      {!mfa && <div className="callout warn" role="alert"><Icon name="alert" /><span><b>Verificação em duas etapas desativada.</b> Ative antes de qualquer publicação.</span></div>}

      <section className="card pad" style={{ marginBottom: 16 }}>
        <h2>Controles</h2>
        <ul className="list">{controls.map(([n, st, d]) => <li key={n}><span><b>{n}</b><br /><span className="subt">{d}</span></span><span className={`chip ${chip[st][0]}`}>{chip[st][1]}</span></li>)}</ul>
      </section>

      {!mfa && (
        <section className="card pad" style={{ marginBottom: 16 }}>
          <h2>Ativar verificação em duas etapas</h2>
          <ol className="subt" style={{ paddingLeft: 18 }}>
            <li>Gere um segredo abaixo e cadastre no aplicativo autenticador (Google Authenticator, Microsoft Authenticator, Aegis… todos gratuitos), digitando a chave manualmente.</li>
            <li>No arquivo <code>.env.local</code> (nunca no Git, nunca no chat) adicione a linha <code>ADMIN_TOTP_SECRET=chave</code> e reinicie o servidor.</li>
            <li>Para desfazer em caso de perda do celular: apague essa linha, reinicie e gere outra (exige acesso ao servidor).</li>
          </ol>
          {newSecret ? (
            <div className="callout"><span>Chave (mostrada só agora, não é guardada): <code style={{ userSelect: "all" }}>{newSecret}</code><br /><span className="subt">URI: {otpauthUri(newSecret, "admin")}</span></span></div>
          ) : <Link className="ab" href="/admin/seguranca?gerar=1">Gerar chave</Link>}
        </section>
      )}

      {mfa && <section className="card pad" style={{ marginBottom: 16 }}><h2>Recuperação de acesso</h2><RecoveryCodes remaining={remaining} /></section>}

      <section className="card pad" style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div><h2>Sessões ativas ({sessions.length})</h2><p className="subt">Se algo parecer estranho, encerre todas: você será desconectada e precisará entrar de novo.</p></div>
          <form><ConfirmButton formAction={logoutAll} title="Encerrar todas as sessões?" message="Todas as sessões do painel serão encerradas agora, inclusive esta." confirmLabel="Encerrar">Encerrar todas as sessões</ConfirmButton></form>
        </div>
        <div className="tw"><table className="tbl"><thead><tr><th>Quem</th><th>Iniciada</th><th>Última confirmação</th><th>Expira</th><th></th></tr></thead>
          <tbody>{sessions.map((s) => <tr key={s.id}><td>{s.who}</td><td>{BR(s.created_at)}</td><td>{BR(s.auth_at)}</td><td>{BR(s.expires_at)}</td><td>{s.id === curId && <span className="chip ok">esta sessão</span>}</td></tr>)}</tbody></table></div>
      </section>

      <section className="card pad">
        <h2>Eventos recentes</h2><p className="subt">Logins, falhas, bloqueios, alterações de links e exclusões. Nunca incluem senhas, códigos ou cookies.</p>
        {events.length === 0 ? <div className="emp">Nenhum evento registrado ainda.</div> : (
          <div className="tw"><table className="tbl"><thead><tr><th>Quando</th><th>Evento</th><th>Quem</th><th>Detalhe</th></tr></thead>
            <tbody>{events.map((e) => <tr key={e.id}><td className="mut">{BR(Date.parse(e.at.replace(" ", "T") + "Z"))}</td><td>{e.event}</td><td>{e.actor || "—"}</td><td className="mut" style={{ whiteSpace: "normal", wordBreak: "break-all" }}>{e.detail}</td></tr>)}</tbody></table></div>)}
      </section>
    </>
  );
}
