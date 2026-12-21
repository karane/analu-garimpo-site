# Creative Studio, Society Stories e Referências — como usar (11/12/2026)

**O que é:** montador de Stories (1080×1920) e carrosséis (1080×1350) por **layouts HTML/CSS renderizados em PNG** (Chrome headless). **Não é geração de imagem por IA** e **não usa IA de texto**: legendas e roteiros são modelos fixos que só reorganizam dados do cadastro. Nada é publicado ou agendado externamente.

## Pré-requisitos (o sistema bloqueia a criação sem eles)
1. **Brand DNA aprovado como regra obrigatória**, com campos legíveis por máquina: paleta (fundo, texto, destaque; apoio opcional, formato #RRGGBB), tipografia (fonte do título e do corpo, **instaladas no Windows**) e logotipo (PNG/JPG/WebP). Contraste fundo×texto ≥ 4,5:1, senão a paleta é recusada para criativos. Nenhum valor vem pré-cadastrado: use só o que a diretoria confirmou.
2. Produto cadastrado com link de afiliada válido para o domínio da plataforma.
3. Para **aprovar/exportar**: Central de Conformidade válida para o canal Instagram da plataforma (e para imagens/preços se a arte os usar).

## Fluxo
Creative Studio → **Nova peça** (produto + formato; layout e abertura "automático" varia o uso) → conferir prévia, conformidade, legenda, roteiro → **Solicitar alteração / nova versão** (cada versão é guardada; as anteriores não mudam) → **Aprovar** (senha recente) ou **Rejeitar** → **Exportar pacote (.zip)**.
- **Dados comerciais:** preço só aparece se verificado, dentro da validade e com permissão; sempre com data da verificação; **sem desconto nesta versão**. Imagem só se autorizada no cadastro **e** permitida na Central (baixada com proteção SSRF, só https, tipo conferido). Título/texto de apoio podem ser editados; preço, datas e link, não.
- **Link:** exatamente o cadastrado (copiável individualmente), nunca encurtado.
- **Rótulo** "Publicidade · Link de afiliada" desenhado na arte e na legenda.
- **Revalidação:** ao aprovar e ao exportar, o sistema confere de novo permissão, link, Brand DNA e validade do preço; se algo mudou, bloqueia ("gere nova versão").
- **Anti-repetição:** rodízio automático de layouts e aberturas (últimos 30 dias) e aviso se o mesmo layout se repetir 3 vezes seguidas.
- **Calendário:** planejamento interno por data/horário; sugestão de horário = rodízio entre 12:00, 19:00 e 21:00, **sem base em dados de audiência**.

## Pacote Story (conteúdo do .zip)
`story.png` (ou `slide-N.png`), `link-afiliada.txt`, `legenda.txt` (texto complementar), `roteiro.txt`, `pacote.json` (produto, loja, link exato, rótulo, data de verificação, validade, status de conformidade, horário sugerido, versões do Brand DNA, hash dos arquivos) e `LEIA-ME.txt`. O adesivo de link é colocado **manualmente** ao publicar.

## Referências e aprendizados (/admin/referencias)
Parte do Brand DNA. Cadastre link, nicho e formato. **Análise** (gancho, composição, estratégia) só é aceita se marcada como autorizada **e** com a base da autorização. **Métricas** só valem com fonte e data. Sem coleta automática. Aprendizados nascem como proposta/hipótese; só viram permanentes quando **uma pessoa** os aprova como "preferência" ou "obrigatória".

## Limites reais desta versão
- Depende do **Google Chrome instalado** na máquina que roda o painel; fontes precisam estar instaladas no sistema.
- A renderização roda no processo do painel (código nosso, texto escapado, JavaScript desligado, rede bloqueada); não roda no runtime isolado porque o Chrome precisa criar processos.
- Sem desconto, sem vídeo, sem imagem por IA, sem publicação/agendamento, sem métricas de desempenho.
- Layouts são 4; carrossel tem estrutura fixa de 3 slides.
