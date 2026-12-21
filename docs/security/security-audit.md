# Auditoria de segurança — Garimpo Society (10/12/2026, ambiente local)
Legenda: Aprovado = comprovado por teste automatizado (tests/security.mjs, governance.mjs) ou inspeção; Parcial; Reprovado; Não testado; N/A.
Referência: OWASP Top 10 e ASVS (conferir versões oficiais vigentes antes da publicação — não verificado nesta sessão).

## Vulnerabilidades críticas
Nenhuma encontrada. Segredos reais: nenhum no Git (histórico completo), nos bundles `.next/static` nem em arquivos rastreados; `.env.local` ainda não existe; os únicos valores "secret" no histórico são fictícios dos testes (tests/lib/harness.mjs). `npm audit`: 0 vulnerabilidades.

## Altas (corrigidas nesta etapa)
| Achado | Correção | Resultado |
|---|---|---|
| Sem MFA | TOTP (RFC 6238) sem dependência; segredo em variável de ambiente; anti-replay | Aprovado (teste); **ativação depende de ADMIN_TOTP_SECRET no .env.local — pendente da administradora** |
| Sessão sem revogação no servidor | Tabela admin_sessions; logout e "encerrar todas" invalidam cookie roubado | Aprovado |
| Ações críticas sem reautenticação | Senha (+TOTP) recente (10 min) para link de afiliada, permissões, plataformas, grupos, exclusão e lote | Aprovado |
| Sem log de segurança / link de afiliada sem trilha | security_log (login, falhas, bloqueios, links, exclusões) sem segredos | Aprovado |

## Médias
| Achado | Situação |
|---|---|
| Limitador de login guardava IP e e-mail em claro; bloqueio fixo | Corrigido: chaves em hash, espera progressiva 30 s→15 min, nunca permanente. Parcial: X-Forwarded-For só é confiável atrás de proxy que o sobrescreva (a definir na hospedagem); um atacante ainda pode atrasar a administradora (até 15 min) tentando o e-mail dela |
| Trilhas editáveis | Corrigido: triggers somente de inserção em permission_log e security_log |
| Cookie SameSite=Lax | Corrigido: Strict |
| CSP com 'unsafe-inline' | Aceito (exigência do Next sem nonce); mitigado por escape do React e CSP restritiva nos demais itens. Melhorar com nonce no futuro |
| Cliques: clientes sem cabeçalhos de navegador contam dentro do limite | Aceito: cliques são indicadores, nunca conversões; limites por visitante/produto |
| Sem rotina automática de backup | Pendente (ver backup-recovery.md) |
## Não testado / pendente
SSRF (safe-fetch.js existe e não é usado; nenhuma busca por URL no servidor), uploads (não existem), webhooks (não existem), WAF/DDoS e HTTPS (dependem da hospedagem), proteção de branches (repositório remoto não existe), scanners externos de terceiros (claude-security, Cloudflare skill) — não instalados sem verificação de procedência.

# Complemento (11/12/2026)
## Referências oficiais consultadas
- OWASP Top 10: edição vigente **2025** (inclui "Software Supply Chain Failures" e "Mishandling of Exceptional Conditions") — [owasp.org/projects/top-ten](https://owasp.org/projects/top-ten). ASVS: versão estável **5.0.0** (30/05/2025) — [OWASP/ASVS](https://github.com/OWASP/ASVS/releases). Um resultado citava "Top 10 2026", fonte secundária e não confirmada: reconferir em owasp.org antes da publicação. Mapeamento item a item ao ASVS 5.0: **ainda não feito** (pendente).
## Ferramentas externas — avaliadas, NÃO instaladas
| Ferramenta | Procedência / licença | Observações | Decisão |
|---|---|---|---|
| Claude Security (`claude-security@claude-plugins-official`) | Marketplace oficial da Anthropic; documentação em code.claude.com | Roda dentro de sessão do Claude Code e consome o uso/limite do plano da conta; não verifiquei custo/limite para o nosso plano nem o que é enviado ao modelo; aplica patches só com revisão | Adiar: avaliar consumo do plano antes; rodar em cópia isolada do repositório |
| Cloudflare `security-audit` skill | Repositório oficial `cloudflare/security-audit-skill`, licença MIT (segundo a página do repositório e resumos; texto da licença não lido) | Skill de instruções + 2 validadores em Node; é instrução que o agente executa: revisar `SKILL.md` e scripts antes; instalação via `npx skills` baixa código de terceiros | Adiar: instalar só em cópia isolada, após leitura integral do conteúdo e aprovação |
Regra: nenhuma ferramenta nova entra sem leitura do código, licença e permissões. Resultados seriam classificados em vulnerabilidades confirmadas / suspeitas / falsos positivos; nenhum patch automático.
## CSP
`script-src` agora usa **nonce por requisição + strict-dynamic, sem 'unsafe-inline'** (src/proxy.js, conforme o guia oficial do Next.js em node_modules/next/dist/docs). Páginas ficam dinâmicas (já eram). Restam `style-src-attr 'unsafe-inline'` (atributos `style=""` do React; não executam script) e, só em desenvolvimento, estilos sem nonce. Testado: sem violações no site público e no painel (produção).
## Login, proxy e logs
- Bloqueio malicioso: limite por IP baixo (5) e por e-mail alto (20; 10 sem IP confiável); espera progressiva 30 s→15 min; chaves em hash. Atacante sem IP confiável precisa de 10 falhas para atrasar a administradora por até 15 min — risco residual aceito (MFA + bcrypt).
- Proxy: X-Forwarded-For/X-Real-IP **ignorados** a menos que `TRUST_PROXY=1`; com isso ligado usa-se o último item (o do proxy). Sem TRUST_PROXY, o limitador de cliques usa uma chave única (limites globais por item continuam). **Na hospedagem, definir TRUST_PROXY=1 somente se houver proxy confiável.**
- Logs: gatilhos do banco + cadeia de hash SHA-256 (security_log e permission_log); edição direta do arquivo quebra a cadeia e a Central de Segurança alerta (testado). Limite: quem tiver o arquivo e recalcular toda a cadeia não é detectado — guarde o hash da ponta fora do computador (futuro). Linhas anteriores à cadeia ficam como "legado".
- Sessões: revogadas ao trocar e-mail/senha/chave TOTP/AUTH_SECRET no ambiente (testado) e ao gerar novos códigos de recuperação (outras sessões).
- `npm audit` = 0 não é garantia: não cobre lógica própria, configuração, segredos nem dependências sem aviso publicado.
## Pendentes
Mapeamento ASVS 5.0; scanners externos; backup fora do computador; WAF/HTTPS/hospedagem; SSRF/uploads/webhooks (não existem ainda — exigem teste quando surgirem); revisão por especialista antes de produção.
