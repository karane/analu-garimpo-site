# Plano de resposta a incidentes (resumo)
1. Conter: painel → Segurança → "Encerrar todas as sessões"; pausar agentes; se necessário parar o servidor.
2. Revogar/rotacionar: AUTH_SECRET, senha (novo hash), ADMIN_TOTP_SECRET, chaves de serviços; nunca enviar segredos por chat.
3. Investigar: security_log e permission_log (somente inserção); logs do servidor.
4. Restaurar do backup se houver adulteração; conferir links de afiliada e links de grupos (eventos link_afiliada_alterado / link_comunidade_alterado).
5. LGPD: se houver dado pessoal envolvido, avaliar comunicação à ANPD e aos titulares com assessoria jurídica (decisão da diretoria). Este projeto guarda o mínimo (sem cadastro de visitantes).
6. Registrar causa, correção e teste de regressão.
