# Conformidade — Garimpo Society
Fonte de verdade operacional: painel /admin/conformidade (Permissões, Regras permanentes, Acompanhamento) e src/lib/governance.js.
- 4 plataformas × 20 permissões; nascem "não verificada" (bloqueadas). Só valem com status permitida, aprovação nominal, evidência, data e validade em dia.
- Aplicação no servidor: publicação, preço, desconto, imagem, vídeo, ações em massa e duplicação.
- Regras ainda não confirmadas ficam marcadas "aguardando dossiê"; ausência de informação nunca é autorização.

## Diretriz financeira (R$ 0)
Ver CLAUDE.md. Orçamento atual para ferramentas, serviços, infraestrutura e assinaturas: R$ 0. Gratuito não autoriza improviso: segurança, conformidade e qualidade não são reduzidas. Planos gratuitos que proíbam uso comercial são vedados; limites e cobranças excedentes devem ser verificados antes de qualquer adoção; configurar tetos técnicos de consumo. Monitoramento: primeiro logs, healthcheck e registro de falhas internos; Sentry apenas opcional, sem custo e com privacidade aprovada.

## Agentes e Central de Conformidade
A Central é a única fonte de regras. Todo agente a consulta (no servidor) por plataforma, produto, canal e operação antes de pesquisar, coletar, armazenar, gerar, editar, exportar, agendar ou publicar; permissão ausente/vencida/proibida/não verificada bloqueia. Agentes não alteram nem aprovam permissões. Publicação automática de Stories desativada. Regras da Meta sobre afiliados/automação: **não confirmadas** (ver docs/society-stories-meta.md).
