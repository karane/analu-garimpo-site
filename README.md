# Garimpo Society

"O clube de quem sabe garimpar" — site de curadoria de ofertas (Shopee e Mercado Livre) com links de afiliados. Não é uma loja.

Stack: Next.js (App Router, JavaScript), SQLite via `@libsql/client` (arquivo local em dev, Turso em produção), login com `jose` + `bcryptjs`.

## Rodar

```
npm install
npm run dev   # http://localhost:3000
```

Em desenvolvimento, `/admin` aceita `admin@garimpo.local` / `garimpo-dev`. Em produção esse acesso não existe: configure as variáveis do `.env.example`.

## Regras de conteúdo

- Preço só aparece com `price_verified=1`; desconto só com `original_proven=1`.
- `/go/ID` e `/entrar/SLUG` registram **cliques**, não conversões nem entradas confirmadas.
- Nada de produtos, preços ou depoimentos inventados. Os 2 itens de exemplo do banco de dev são só placeholders.
- Segredos ficam em `.env*` (fora do git).

## Integrações

- Ofertiva: sem API pública encontrada.
- Shopee: API GraphQL de afiliados existe para contas aprovadas — ainda não implementada.
- Mercado Livre: sem API pública de afiliados localizada.
