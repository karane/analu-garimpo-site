# Criptografia local gratuita, chaves e recuperação (avaliação — 11/12/2026)

## Ameaças que cada camada cobre
| Camada | Protege contra | Não protege contra |
|---|---|---|
| **Criptografia do disco** (BitLocker / "Criptografia de dispositivo" do Windows) | Roubo/perda do notebook desligado | Malware com o Windows aberto; apagamento; falha do disco |
| **Backup cifrado** (`scripts/backup-encrypt.mjs`) | Cópia em pen drive/HD externo perdido ou roubado; nuvem pessoal | Senha perdida (não há recuperação) |
| Permissões de pasta (já aplicadas em `backups/`) | Outros usuários do mesmo Windows | Administrador, malware do seu usuário |

## 1) Disco: verificar (não alterei nada)
Windows 11 **Home** não tem o gerenciador completo do BitLocker, mas muitos notebooks oferecem **"Criptografia de dispositivo"**: Configurações → Privacidade e segurança → Criptografia de dispositivo. Verifique se está **Ativada** e **onde a chave de recuperação foi salva** (conta Microsoft pessoal). Se a chave estiver só na conta, anote que o acesso a essa conta é parte da sua recuperação. Não foi possível verificar nesta máquina sem direitos de administrador.

## 2) Backup cifrado (implementado, R$ 0, sem dependências)
- AES-256-GCM (autenticado: detecta adulteração) com chave derivada da senha por scrypt (N=32768); sal e IV aleatórios; **a senha nunca é gravada**.
- Cifrar: `$env:BACKUP_PASSPHRASE="..."; node scripts/backup-encrypt.mjs encrypt backups\garimpo-AAAAMMDD-HHMMSS.db D:\copia.enc` (inclui banco, manifesto e as pastas de arquivos: Brand DNA, entregas dos agentes, Creative Studio).
- Decifrar: `node scripts/backup-encrypt.mjs decrypt D:\copia.enc restaurado.zip` → extrair → `npm run backup -- restore ...` (veja backup-recovery.md).
- Testado: ida e volta, senha errada, arquivo adulterado, senha curta (mínimo 12 caracteres).
- Alternativas gratuitas avaliadas **sem verificar licenças nesta rodada**: 7-Zip (AES-256 em .7z), age, VeraCrypt. Não instaladas; a solução interna evita nova dependência.

## 3) Gestão de chaves independente
- **A senha não fica no projeto, no `.env`, no Git nem no chat.** Use-a só na sessão do PowerShell ao cifrar/decifrar.
- Gere uma frase com **5 a 7 palavras aleatórias** (ou use gerenciador de senhas gratuito já em uso).
- Guarde **duas cópias separadas do computador e dos backups**: (a) gerenciador de senhas; (b) papel em local físico seguro (ex.: envelope lacrado com a diretoria). Quem tem a senha **e** a cópia cifrada acessa os dados: separe-as.
- **Recuperação:** teste a restauração a partir da cópia cifrada ao menos a cada 3 meses (`decrypt` + `restore-test`). **Se a senha for perdida, os dados cifrados são irrecuperáveis** — esta é uma propriedade, não um defeito.
- Rotação: gerar nova cópia com nova senha e destruir as antigas; trocar a senha se alguém que a conhecia sair.

## Retenção e exclusão (arquivos dos agentes)
- Backup automático passou a incluir, além do banco e do Brand DNA: **entregas dos agentes (`agent-inbox/`) aprovadas ou aguardando revisão** e **arquivos do Creative Studio (`studio-out/`)**, com hash verificado. Entregas rejeitadas/recusadas **não** entram no backup.
- Exclusão: `node scripts/inbox-purge.mjs [dias]` (padrão 30) apaga arquivos de entregas rejeitadas/recusadas antigas e órfãos; o registro permanece (auditoria) com arquivo vazio. Recomenda-se agendar junto do backup.
- **Limite:** cópias já feitas em backups antigos permanecem até saírem da retenção (`BACKUP_KEEP`, padrão 14) ou serem apagadas manualmente; cópias externas dependem de você.
- Arquivos do Creative Studio: mantidos (versões são imutáveis e fazem parte do histórico). Não há expurgo automático.
