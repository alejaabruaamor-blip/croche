# Pagamentos (Mercado Pago: Pix e cartão)

Sem as variáveis de `.env.example`, o checkout mostra "Pagamento ainda em configuração".

## 1. Testar antes (credenciais de teste)
1. Em mercadopago.com.br/developers, crie uma aplicação (Checkout Transparente / Bricks).
2. Cadastre uma chave Pix na sua conta Mercado Pago.
3. Na Vercel, em Storage, crie um banco **Upstash Redis** e conecte ao projeto `croche`.
4. Em Settings > Environment Variables, preencha as variáveis com as **credenciais de teste**.
   Nos links de entrega, pode usar um endereço provisório durante o teste.
5. Faça um redeploy e teste com os cartões e usuários de teste da documentação do Mercado Pago.

## 2. Webhook
Em Suas integrações > aplicação > Webhooks > Configurar notificações:
- URL: `https://SEU-SITE/api/webhooks/mercadopago`
- Evento: **Pagamentos** (`payment`)
- Copie a assinatura secreta para `MERCADOPAGO_WEBHOOK_SECRET` e faça um redeploy.
Use o simulador do painel e confira se a resposta é 200.

## 3. Produção
Só troque para as credenciais de produção quando **todos os materiais vendidos existirem** e os
links `LINK_*` apontarem para eles. Faça uma compra real de valor baixo e um reembolso.

## Limites conhecidos
- Sem Resend, o acesso aparece só na tela do checkout (o navegador lembra o pedido).
- Não há envio por WhatsApp.
- Os links de entrega são fixos: quem tiver o link consegue abrir. Para proteger de verdade,
  a área de membros precisa exigir login.
- Os pedidos guardam e-mail e telefone no Redis.
- Cartão com autenticação 3DS não foi implementado.
