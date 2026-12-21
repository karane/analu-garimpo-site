# Segurança — Garimpo Society
Documentos: security-audit.md (diagnóstico e evidências), backup-recovery.md, incident-response.md, threat-model.md. Central de Segurança no painel (/admin/seguranca). Testes: `npm run verify` (build, governança, segurança, backup, painel, breadcrumbs).
Diretriz R$ 0: soluções gratuitas e internas antes de serviços externos; nunca reduzir segurança para economizar.

## Ativar a verificação em duas etapas (TOTP) com segurança
1. Painel → Segurança → "Gerar chave". A chave é mostrada só nessa tela, não é guardada no banco nem em log.
2. Cadastre no app autenticador (Google/Microsoft Authenticator, Aegis, 2FAS: gratuitos) digitando a chave manualmente.
3. Abra `.env.local` (fora do Git) e adicione `ADMIN_TOTP_SECRET=<chave>`; reinicie o servidor. **Não envie a chave por chat nem tire print.**
4. Entre com senha + código; em Segurança → "Gerar novos códigos de recuperação", guarde os 10 códigos offline (papel/cofre). Cada um vale uma vez e só o hash fica no banco.
5. Perdeu o celular: use um código de recuperação. Perdeu também os códigos: com acesso ao servidor, apague `ADMIN_TOTP_SECRET` do `.env.local`, reinicie (sessões antigas caem), entre só com a senha e refaça os passos.
Proteções: código TOTP não é reutilizável (passo anterior é rejeitado); tentativas limitadas com espera progressiva; trocar senha/chave TOTP/AUTH_SECRET derruba todas as sessões; gerar novos códigos encerra as outras sessões; ações críticas pedem senha (+código) de novo.
