# Pagamentos pela API da Cakto (Pix e cartão)

Sem as variáveis de `.env.example`, o checkout mostra "Pagamento ainda em configuração".

## Configurar
1. Na Cakto, em Integrações > Cakto API, crie duas chaves (escopos em `.env.example`).
   O `client_secret` aparece uma única vez.
2. Na Vercel, em Settings > Environment Variables, preencha as variáveis e faça um redeploy.
3. Faça uma compra real de Pix e uma de cartão e reembolse as duas. A API usada é a de produção.

Não precisa de banco de dados nem de webhook: o status é consultado na Cakto.

## Limites conhecidos
- A API cobra um item por vez: há uma oferta por plano e quantidade de adicionais, em
  `CAKTO` (`src/lib/pagamentos.server.ts`). A Cakto não mostra quais adicionais foram marcados.
- Cartão somente à vista e sem 3DS (o risco de chargeback por fraude fica com o vendedor).
- Os links aparecem na tela. O e-mail da Cakto só leva o acesso se o produto tiver a entrega
  configurada no painel.
- Os links são fixos: quem tiver o endereço consegue abrir.

## Painel e rastreamento

- `/admin`: vendas dos produtos deste site, lidas direto da Cakto. Senha na variável `ADMIN_SENHA`.
- UTMs do link do anúncio são guardadas no navegador e enviadas na cobrança (`metadata`).
- Meta Pixel: só carrega com `META_PIXEL_ID` definido. Eventos: PageView, Lead (nome na pressel),
  InitiateCheckout, Purchase (uma vez por pedido pago) e ViewContent no upsell.
- O Purchase sai do navegador: se a pessoa pagar o Pix e fechar a página antes da confirmação,
  o Pixel não registra essa venda (o painel registra).
