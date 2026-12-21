# Pixel da Meta: preparo (NADA INSTALADO)

> 21/12/2026: instalado **no site estático** por pedido direto, sem aviso de cookies (ver docs/operacao/site-estatico.md). O texto abaixo é o histórico e segue valendo para o app Next.

Estado em 17/12/2026: o Pixel **não está instalado**. Decisão consciente da Analu de usar o Pixel; falta o número dele. Este documento é o rascunho para ela aprovar antes de qualquer instalação.

## O que preciso da Analu
1. O **número do Pixel**, que fica no Gerenciador de Eventos da Meta (aba Fontes de dados). Não vou inventar nem adivinhar.
2. A aprovação dos três textos abaixo.
3. Confirmar que a conta de anúncios está pronta para otimizar por evento (a Meta costuma pedir um volume mínimo de eventos antes de otimizar por eles).

## Onde os eventos vão entrar (já marcados no código com `PIXEL-EVENT`)
| Quando | Evento proposto | Dados enviados |
|---|---|---|
| Toque em "Entrar no grupo do WhatsApp" | evento de contato ou lead (a confirmar na documentação oficial da Meta) | nenhum dado pessoal |
| Clique em uma oferta | evento personalizado de clique em oferta | categoria e loja |

Regra do projeto: clique é clique. Os nomes dos eventos não podem dizer "compra", "conversão" ou "entrada confirmada", porque a Meta só vê o toque no botão.

## Como vai funcionar (para você aprovar)
- O Pixel só carrega **depois** que a pessoa aceita o aviso de cookies. Sem aceite, nada da Meta é carregado.
- Quem recusa continua usando o site normalmente.
- Os cliques continuam sendo contados pelo contador interno do site (sem cookie), com ou sem Pixel.
- Prerrogativa técnica: será preciso liberar a Meta na política de segurança do site (scripts e conexões da Meta).

## Rascunho do aviso de cookies
> **Seu aviso de privacidade.** Uso cookies para medir se meus anúncios estão chegando às pessoas certas. Se você aceitar, a Meta (dona do Facebook e do Instagram) recebe o aviso de que você tocou no grupo ou em uma oferta. Nenhum nome, e-mail ou telefone é enviado. Se recusar, o site funciona igual.
> [Aceitar] [Recusar]  ·  Saiba mais na página de privacidade.

## Rascunho do texto novo da página de privacidade
Substitui hoje a frase "não usamos Google Analytics, pixels ou ferramentas semelhantes":

> **Pixel da Meta.** Se você aceitar o aviso de cookies, o site carrega o Pixel da Meta. Ele avisa a Meta quando você toca no botão do grupo do WhatsApp ou em uma oferta, informando a categoria e a loja da oferta. A Meta pode relacionar essa informação à sua conta no Facebook ou Instagram e usar para medir e otimizar anúncios, conforme a política dela. Nenhum nome, e-mail ou telefone é enviado por este site. Você pode recusar no aviso, e sua escolha fica guardada só no seu navegador. Para mudar de ideia, limpe os dados do site no navegador.

Também precisarão ser revistos: o parágrafo "Cookies" da página de privacidade e a lista de fornecedores (Meta) e de transferência internacional de dados, que hoje dizem "ainda não definido" e dependem de você (responsável pelo site).

## Regras que seguem valendo
- Pixel só depois do aceite; sem Clarity, sem GTM, sem outros rastreadores.
- Eventos só com categoria e loja, sem dado pessoal e sem preço de comprador.
- A decisão de instalar é da Analu; o assistente instala somente depois de receber o número e a aprovação dos textos.
