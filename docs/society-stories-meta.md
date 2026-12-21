# Society Stories — investigação Meta (10/12/2026)
**Escopo e limite:** esta sessão não tem navegador e não acessa contas logadas. A parte da CONTA @garimposociety (permissões, tipo de conta, funcionalidades liberadas, capturas de tela) está **NÃO VERIFICADA** e vai no roteiro do Claude do navegador (abaixo). A parte pública vem de resultados de busca em páginas oficiais da Meta; **não li as páginas literalmente**, então trate como indício a confirmar.
Nada foi publicado nem agendado.

## O que as fontes oficiais indicam
| Tema | Indício | Fonte | Nível |
|---|---|---|---|
| Story com link clicável pela interface | Link em Story hoje é o **adesivo de link** (o "arrastar para cima" foi removido) | [Central de Ajuda: adesivo de link](https://www.facebook.com/business/help/529979981436890) | Resumo de busca |
| Criar/agendar Story no Business Suite | Fluxo: Criar story → escolher Facebook/Instagram → mídia → Editar → adesivos → Adicionar link → Agendar; seção Stories mostra ativos, agendados e arquivados | [Curso oficial Business Suite](https://www.facebook.com/business/learn/lessons/introduction-meta-business-suite) | Resumo de busca |
| Publicar Story via API oficial | A referência de "IG User Media" cita contêineres de Story (`media_type`); guias mais antigos diziam o contrário (possível documentação desatualizada) | [IG User Media](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media), [Content Publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing) | Conflito entre páginas: confirmar |
| **Link sticker via API** | **Não suportado** na publicação por API (stickers de link/enquete/local); só menção a usuários | IG User Media (acima) | Resumo de busca |
| Compartilhar para Stories por app | Fluxo app→app (celular) leva mídia/figurinha ao app do Instagram, onde a pessoa publica; a figurinha é imagem, não adesivo de link nativo | [Sharing to stories](https://developers.facebook.com/documentation/instagram-platform/sharing-to-stories) | Resumo de busca |
| Métricas | `link_clicks` em Stories existe na API de insights (só leitura; versão com Facebook Login) | [Changelog](https://developers.facebook.com/documentation/instagram-platform/changelog/) | Resumo de busca |
| Agendamento em lote / rascunhos / permissões necessárias / regras sobre afiliados e automação | **Não confirmado** | — | Pendente |

## Conclusão provisória (a confirmar)
1. **Link clicável em Story agendado só aparece como possível pela interface (Business Suite), não pela API.** Então um agente não conseguiria publicar Story com adesivo de link automaticamente por meios oficiais; a API publicaria a imagem/vídeo sem o link.
2. **Arquitetura que cabe em R$ 0 e é oficial:** o agente produz o Story pronto (arte 1080×1920 + legenda + link de afiliada + validade + status de conformidade) e entrega no Creative Studio; a diretoria baixa o pacote e faz o agendamento manual no Business Suite, colando o link no adesivo. Opcional futuro: publicar imagem sem link pela API oficial, **somente** se a conta tiver permissão, a integração for testada e a diretoria autorizar.
3. Proibido: APIs não oficiais, bots que simulem celular, evasão.

## Roteiro para o Claude do navegador (conta @garimposociety) — sem publicar nem agendar
Verifique e traga capturas (cobrindo qualquer dado pessoal): tipo de conta (profissional/criador), vínculo com a Página; em Business Suite → Stories: existe "Criar story"? permite adicionar adesivo de link? "Agendar" aparece para Story com link? limite de agendamento (dias/quantidade)? existe rascunho? há agendamento em lote? quais permissões/funções a conta exige. Leia a Central de Ajuda sobre adesivo de link (requisitos de elegibilidade) e as políticas de publicidade/conteúdo de marca/divulgação de afiliados da Meta (parcerias pagas, rótulo). Documente URL e data de cada página. Não clique em Publicar/Agendar; se precisar testar, pare antes da confirmação.

## Resumo técnico para o Claude desenvolvedor (Creative Studio)
Entregável "Pacote Story": `{ id, produto_id, arte_png_1080x1920, legenda, link_afiliada (copiado do cadastro, nunca substituído), rotulo_publicidade, origem_das_informacoes, criado_em, valido_ate, status_conformidade, status_aprovacao, versao }`. Fluxo: Brand DNA → conformidade (servidor) → criação → revisão visual → revisão de conformidade → aprovação humana → **revalidação das permissões e do preço/validade no momento do download** → registro de evidências. Publicação automática: desativada (flag fixa, só liga com integração oficial testada + autorização). Campo `link_afiliada` deve ser conferido contra `products.affiliate_url` e o domínio da plataforma no momento da exportação.
