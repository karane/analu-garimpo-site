# Backup e recuperação (local)
**Aviso:** backups no mesmo computador NÃO protegem contra perda física, roubo, incêndio, ransomware ou falha do disco. Copie periodicamente a pasta `backups/` para pen drive/HD externo guardado em outro lugar.
## Como funciona (scripts/backup.mjs, gratuito)
- `npm run backup`: cópia consistente (VACUUM INTO) → verificação `integrity_check` → manifesto `.json` com SHA-256 e contagens por tabela → retenção → log. Falha de verificação descarta a cópia e registra FALHA (backups bons nunca são apagados por uma falha).
- Configuração por variáveis: `BACKUP_DIR` (padrão `backups/`), `BACKUP_KEEP` (padrão 14 cópias).
- Pasta protegida: Windows `icacls` só para o usuário atual (Linux chmod 700). Backups não são criptografados (futuro: criptografia em repouso, p.ex. disco com BitLocker).
- Status/log: `backups/status.json`, `backups/backup.log`; a Central de Segurança mostra o estado (alerta se o último sucesso tiver > 36 h).
- Agendar (diário, ajuste `-Hora`): `powershell -ExecutionPolicy Bypass -File scripts\agendar-backup.ps1 -Hora 03:00`. Remover: `schtasks /Delete /TN "GarimpoSociety-Backup" /F`. O computador precisa estar ligado no horário. **O agendamento ainda não foi criado (aguarda você rodar o comando).**
## Verificar e testar restauração
- `npm run backup:verify` (último backup) · `npm run backup:restore-test` (copia para pasta temporária isolada, verifica, confere contagens e apaga).
## Restaurar de verdade
1. Pare o servidor. 2. Renomeie o banco atual (`garimpo.db` → `garimpo-antes.db`). 3. `node scripts/backup.mjs restore backups/garimpo-AAAAMMDD-HHMMSS.db garimpo.db` (recusa sobrescrever). 4. Inicie e confira `/admin`. A migração é idempotente.
## Evidências (11/12/2026)
tests/backup.mjs: 14 testes (cópia verificada, manifesto, adulteração detectada, restauração isolada sem resíduos, recusa de sobrescrita, retenção, falha registrada, banco remoto recusado, ACL sem Everyone/Users). Backup real do banco de desenvolvimento verificado e com restauração testada.

## Arquivos do Brand DNA (brand-assets/) — 11/12/2026
- O backup automático agora inclui os arquivos do Brand DNA: cada `garimpo-*.db` ganha uma pasta `garimpo-*.assets/` com todos os arquivos citados pelos itens **e pelas versões antigas** (histórico), e o manifesto lista nome + SHA-256 de cada um.
- **Consistência:** os arquivos têm nome = SHA-256 do conteúdo (imutáveis) e são gravados antes do registro no banco. O backup lê as referências da CÓPIA do banco; portanto tudo que ela cita já existia em disco. Se algum arquivo citado estiver ausente ou com conteúdo que não confere, o backup é marcado como **INCONSISTENTE** (status em falha, visível na Central de Segurança) — nunca como sucesso.
- **Verificação/restauração:** `verify` confere cada arquivo e se o banco restaurado não cita nada fora do backup. `restore <backup.db> <novo.db> <pasta-brand-assets>` restaura banco + arquivos sem sobrescrever nada.
- Teste: `tests/backupbrand.mjs` restaura em local isolado e compara itens, aprovações, versões e arquivos.

## Entregas dos agentes e Creative Studio (11/12/2026)
O backup também copia, com hash verificado e na mesma lógica de consistência: `agent-inbox/` (entregas aprovadas/aguardando) → `garimpo-*.inbox/` e `studio-out/` → `garimpo-*.studio/`. Restaurar: `npm run backup -- restore <backup.db> <novo.db> <pasta-brand-assets> <pasta-agent-inbox> <pasta-studio-out>`. Retenção/exclusão e cifragem: veja `criptografia-e-chaves.md`.

## Fotos e vídeos das ofertas (18/12/2026)
O backup também copia `media-store/` (`MEDIA_DIR`) para `garimpo-*.media/`, com o hash do conteúdo conferido e a mesma regra de consistência. Restaurar: `npm run backup -- restore <backup.db> <novo.db> <brand-assets> <agent-inbox> <studio-out> <media-store>`.
