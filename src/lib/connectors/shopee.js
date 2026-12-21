// Conector da API de Afiliados da Shopee (GraphQL) — ESQUELETO, NÃO IMPLEMENTADO.
//
// Por que não está implementado:
//   A documentação oficial (portal de afiliados, com login e carregada por JavaScript) não pôde ser lida.
//   Só há fontes de terceiros, e elas divergem entre si em pontos que quebram a assinatura. Regra do
//   projeto: integração só com documentação oficial verificada.
//
// O que as fontes NÃO oficiais dizem (a CONFIRMAR no portal de afiliados antes de usar):
//   - Endpoint Brasil:  https://open-api.affiliate.shopee.com.br/graphql
//   - Cabeçalho:        Authorization: SHA256 Credential={appId}, Timestamp={ts}, Signature={assinatura}
//   - Assinatura:       SHA256 (hash simples, e NÃO HMAC) de  appId + timestamp + payload + secret
//   - Timestamp:        segundos Unix, janela de ~5 minutos
//   - Payload:          o corpo JSON exato enviado na requisição (qualquer espaço a mais muda a assinatura)
//   - Erros citados:    10020 (assinatura/credencial), 10030 (limite), 10035 (sem acesso à Open API)
//   Atenção: a tarefa pedia HMAC-SHA256, mas essas fontes descrevem SHA256 simples. Só o documento
//   oficial resolve isso.
//
// Credenciais: SOMENTE por variáveis de ambiente (SHOPEE_APP_ID, SHOPEE_APP_SECRET). Nunca no código.
//   O acesso à Open API exige conta de afiliado aprovada.
//
// Para implementar depois de confirmar a documentação, descomente e ajuste:
//
// import crypto from "node:crypto";
//
// const ENDPOINT = "https://open-api.affiliate.shopee.com.br/graphql"; // confirmar
//
// function credentials() {
//   const appId = process.env.SHOPEE_APP_ID;
//   const secret = process.env.SHOPEE_APP_SECRET;
//   if (!appId || !secret) throw new Error("SHOPEE_APP_ID e SHOPEE_APP_SECRET não configurados");
//   return { appId, secret };
// }
//
// function sign(appId, secret, timestamp, payload) {
//   // CONFIRMAR: SHA256 simples ou HMAC-SHA256, e a ordem dos campos.
//   return crypto.createHash("sha256").update(`${appId}${timestamp}${payload}${secret}`).digest("hex");
// }
//
// export async function shopeeQuery(query, variables = {}) {
//   const { appId, secret } = credentials();
//   const payload = JSON.stringify({ query, variables });
//   const timestamp = Math.floor(Date.now() / 1000);
//   const res = await fetch(ENDPOINT, {
//     method: "POST",
//     headers: {
//       "Content-Type": "application/json",
//       Authorization: `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${sign(appId, secret, timestamp, payload)}`,
//     },
//     body: payload,
//     signal: AbortSignal.timeout(10_000),
//   });
//   if (!res.ok) throw new Error(`Shopee API HTTP ${res.status}`);
//   const json = await res.json();
//   if (json.errors?.length) throw new Error(`Shopee API: ${json.errors[0].message}`);
//   return json.data;
// }

export async function shopeeQuery() {
  throw new Error(
    "Conector da Shopee não implementado: falta verificar a documentação oficial. Veja src/lib/connectors/shopee.js."
  );
}
