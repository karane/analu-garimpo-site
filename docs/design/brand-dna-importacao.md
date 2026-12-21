# Importação de materiais do Brand DNA

Para receber o material organizado (por exemplo, pelo Claude do navegador) **sem criar outra biblioteca**: tudo entra no mesmo Brand DNA (`/admin/marca`), como **rascunho**, e só vale depois de aprovado por uma pessoa.

## Pasta
```
minha-pasta/
  manifest.json
  logo-principal.png
  referencias/post-01.png
```
## manifest.json
```json
{ "items": [
  { "kind": "logotipo", "title": "Logotipo principal", "file": "logo-principal.png", "source": "arquivo original da diretoria, enviado em 10/12/2026", "rule_level": "obrigatoria" },
  { "kind": "ref_instagram", "title": "Post de referência", "file": "referencias/post-01.png", "url": "https://www.instagram.com/p/XXXX/", "source": "perfil @garimposociety", "rule_level": "preferencia" },
  { "kind": "estrategia", "title": "Gancho em pergunta", "body": "Hipótese observada em referências externas.", "rule_level": "hipotese" }
] }
```
Tipos aceitos: paleta, tipografia, logotipo, identidade, ref_instagram, ref_externa, exemplo_aprovado, exemplo_rejeitado, checklist, estrategia, padrao_story, padrao_reel, padrao_carrossel, padrao_anuncio, tom_de_voz, preferencia_diretoria, historico_produto, aprendizado.
Níveis: `obrigatoria`, `preferencia`, `hipotese`. Arquivos: PNG, JPG, WebP ou PDF até 5 MB (SVG recusado). Links: somente https.

## Regras
- **Não invente** códigos de cor, fontes ou elementos oficiais: só cadastre o que foi confirmado e informe a **fonte** (obrigatória para aprovar itens oficiais).
- Conteúdo de terceiros/pesquisa → nível `hipotese`. Nenhum item é aprovado ou promovido pela importação.
- Arquivos devem estar dentro da pasta (caminhos para fora são recusados). Itens com erro são listados e os demais seguem.

## Comando
Simular (não grava): `node --import ./tests/lib/alias.mjs scripts/brand-import.mjs minha-pasta --simular`
Importar: `node --import ./tests/lib/alias.mjs scripts/brand-import.mjs minha-pasta --origem claude-navegador`
Depois: Painel → Brand DNA → revisar cada item → aprovar (pede senha recente).
