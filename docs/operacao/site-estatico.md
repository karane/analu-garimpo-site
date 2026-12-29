# Site estático (Cloudflare Pages)

O site que vai ao ar é **gerado a partir de um arquivo**, sem banco, sem servidor e sem upload em produção.
O painel (`npm run dev`) continua existindo só no computador da titular e **não** faz parte do que é publicado.

## Fonte da verdade
`data/ofertas.json`. Cada item tem: `n`, `nome`, `loja`, `categoria`, `preco`, `preco_a_partir_de`, `preco_nota` ("no Pix"),
`preco_conferido_em` (AAAA-MM-DD), `link`, `foto`, `foto_autorizada`, `foto_fonte`, `video`, `capa_video`, `video_proprio`,
`video_fonte`, `cupom`, `frete_gratis`, `destaque`, `encerrado`, `ativo`, `publicado_em`.
Mídias ficam em `site/midia/` (nome `NN-produto-foto|video|capa.ext`). Texto, estilo e script em `site/`.
A seção `plataformas` é o retrato da Central de Conformidade (aprovada, preço, foto, vídeo, domínios). SHEIN, Mercado Livre e
TikTok Shop estão como não aprovadas até a titular validar os termos.

## Comandos
- `npm run site:gerar` gera `dist/` (só itens com `"ativo": true`; é o que vai ao ar).
- `npm run site:previa` gera `dist-previa/` (inclui os inativos, com faixa vermelha; **nunca publicar**) e abre em http://localhost:4000.
- `npm run site:servir` serve `dist/` em http://localhost:4000.
- Exportar de novo do painel local: `node --import ./tests/lib/alias.mjs scripts/exportar-dados.mjs <leva-1> <leva-2> --aplicar`.

## Regras aplicadas no build (o que não cumpre não entra, ou o build para)
- Plataforma não aprovada: item fica fora (aviso "FORA").
- Link fora dos domínios da plataforma, categoria fora da lista, cupom inválido, arquivo de mídia ausente, arquivo de 25 MiB ou mais,
  travessão no texto, menção a Pinterest/YouTube/Facebook/TikTok pessoal: **o build para**.
- Preço só com permissão de preço da plataforma, valor e data válidos. Foto só com plataforma liberada + `foto_autorizada` + `foto_fonte`.
  Vídeo só se `video_proprio` + `video_fonte` + permissão de vídeo. Vídeo de terceiro não entra.
- Aviso de vídeo acima de 8 MB.

## Prazo de 7 dias (roda no navegador)
Cada card guarda a data da conferência. O script da página compara com a hora de quem visita: passadas 168 h do início do dia
da conferência (Brasília), o preço some e o card mostra "Ver o preço de hoje", sem republicar. Sem JavaScript o preço nunca aparece.

## Cabeçalhos e privacidade
`site/_headers` define CSP estrita (só arquivos do próprio site, sem rede para terceiros), nosniff e frame-ancestors none.
Pixel da Meta ligado por pedido de 21/12/2026 (`site.pixel` com número e `aprovado: true`): `site/assets/pixel.js` envia PageView, Lead
(clique no grupo) e CliqueOferta (botões "Ver a oferta" e "Ver na loja" dos vídeos, com o nome do produto), sem aviso de cookies. Com o Pixel, a CSP libera só a Meta.
O parágrafo de cookies de `/privacidade/` informa o Pixel.

## Publicar (ainda NÃO feito)
Cloudflare Pages: comando de build `node scripts/gerar-site.mjs`, pasta de saída `dist`. Nada foi criado nem publicado.
Pendências antes: aprovação da titular, termos do Cloudflare (ver nota abaixo), 2FA, domínio.
**Termos:** no plano gratuito, os termos de serviço específicos do CDN (https://www.cloudflare.com/service-specific-terms-application-services/)
dizem que, a menos que seja Enterprise, é preciso usar serviços pagos (Developer Platform, Images, Stream) para servir vídeo e outros arquivos grandes
pelo CDN, e que a Cloudflare pode limitar o acesso a quem serve vídeo sem esses serviços. Não há proibição de site comercial ou de afiliados
nos termos lidos. O vídeo no Pages gratuito precisa de confirmação com a Cloudflare antes de publicar.

## Pedir atualização
Peça em uma frase (ex.: "ativa os itens 15 a 20 e gera o site") e o Claude edita `data/ofertas.json`, roda `npm run site:gerar`, confere e mostra a prévia.

## Vídeos em endereço de fora (preparo para o Cloudflare R2)
Decisão de 18/12/2026: página e fotos no Cloudflare Pages; vídeos no R2. O endereço vem de configuração:
`--videos-base https://videos.seudominio.com.br`, variável `VIDEOS_BASE_URL` ou `site.videos_base_url` no `data/ofertas.json`.
- **Sem configuração** (hoje): os vídeos são arquivos locais em `midia/` (como na prévia).
- **Com configuração:** o `<video>` aponta para `<endereço>/<nome-do-arquivo>.mp4`; o site (`dist/`) **não leva** os vídeos; eles saem em `dist-videos/`
  (ou `dist-previa-videos/`), prontos para subir na raiz do bucket; a CSP ganha `media-src 'self' <endereço>`. Capas continuam no site.
- O endereço precisa ser https, sem usuário, porta, `?` ou `#`; senão o build para.
Nenhuma conta foi criada. Quando a conta existir: subir o conteúdo de `dist-videos/`, preencher `site.videos_base_url`, rodar `npm run site:gerar`.

## Home enxuta
Itens com `"home": true` em `data/ofertas.json` são os que aparecem na página inicial (vídeos, "achados de hoje" e grade). Sem nenhuma marcação, aparecem todos.
