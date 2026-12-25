# Pagamentos pela API da Cakto (Pix e cartão)

Sem as variáveis de `.env.example`, o checkout mostra "Pagamento ainda em configuração".

## Configurar
1. Na Cakto, em Integrações > Cakto API, crie duas chaves (escopos em `.env.example`).
   O `client_secret` aparece uma única vez.
2. Na Vercel, em Settings > Environment Variables, preencha as variáveis e faça um redeploy.
3. Faça uma compra real de Pix e uma de cartão e reembolse as duas. A API usada é a de produção.

Não precisa de banco de dados nem de webhook: o status é consultado na Cakto.

## Limites conhecidos
- A API cobra um item por vez. Os adicionais só funcionam depois de criar uma oferta por
  combinação no produto Completo e cadastrá-las em `OFFERS` (`src/lib/pagamentos.server.ts`).
- Cartão somente à vista e sem 3DS (o risco de chargeback por fraude fica com o vendedor).
- Os links aparecem na tela. O e-mail da Cakto só leva o acesso se o produto tiver a entrega
  configurada no painel.
- Os links são fixos: quem tiver o endereço consegue abrir.
