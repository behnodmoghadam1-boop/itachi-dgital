# ITACHI DGITAL — server configuration

This file lists the server-side settings required by the Telegram bot, order API, and owner console. Add secrets in Netlify **Environment variables** with **Secret** type and **Functions** scope. Never put bot tokens or Supabase service-role keys in chat, source code, or any `VITE_*` variable.

## Required server variables

| Variable | Purpose |
|---|---|
| `TELEGRAM_BOT_TOKEN` | Fresh token from BotFather for `@ITACHI_DIGITALBO`. Revoke any token previously exposed. |
| `TELEGRAM_WEBHOOK_SECRET` | Random 32+ character secret sent by Telegram in the webhook header. |
| `TELEGRAM_SETUP_SECRET` | Separate random one-time setup secret for registering the webhook. |
| `TELEGRAM_WEBAPP_URL` | HTTPS URL of the published storefront, e.g. `https://itachi-dgital-store-d2hc.netlify.app`. |
| `TELEGRAM_ADMIN_IDS` | Comma-separated numeric Telegram user IDs allowed to administer the store and receive order alerts. |
| `TELEGRAM_OWNER_ID` | Numeric Telegram user ID of the store owner. |
| `SUPABASE_URL` | Server-side Supabase project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role key; Functions scope only. |

The public storefront also needs the existing build-time variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. These are public-client values and must never be replaced with the service-role key.

## Configure the bot

1. In BotFather, revoke the old token and create a fresh token. Do not paste it into this repository or chat.
2. Add the server variables above in Netlify as Secrets with Functions scope. Use separate, randomly generated values for both Telegram secrets.
3. Set `TELEGRAM_WEBAPP_URL` to the HTTPS storefront URL.
4. Set `TELEGRAM_ADMIN_IDS` and `TELEGRAM_OWNER_ID` only after obtaining the numeric IDs with `/id` from the actual Telegram accounts.
5. Add the bot as an administrator in all required channels so Telegram can reliably answer `getChatMember`: `@ishowShopX`, `@TrustishowShop`, and `@itachi_channell`.
6. After the final approved deployment has picked up the environment variables, register the webhook by POSTing to `/.netlify/functions/telegram-webhook` with JSON `{"action":"setup","setup_secret":"<TELEGRAM_SETUP_SECRET>"}`. Do this only once after deployment.
7. Each admin opens the bot and uses the Mini App owner console. The server allowlist and database administrator record are checked before any privileged action.

## Current implementation boundaries

- The storefront supports browsing, cart creation, configuration names, server-priced per-GB order requests, and private image submissions for custom GIF/gift requests.
- The owner console includes order review, price updates, virtual-number stock records, group consent controls, gift-request review, basic order metrics, and recent audit history.
- Group admins can explicitly opt a group in with /campaign_on and opt out with /campaign_off. Broadcasts use a daily cap (maximum 5, default 1), quiet hours, and audit records.
- The Telegram chat keyboard includes card-to-card and TON information buttons. They display the configured payment instructions only; they do not collect receipts, confirm transfers, or mark orders as paid. Payment verification remains a manual admin action.
- Creating an order does **not** mean that it has been paid. The owner receives a Telegram notification when `TELEGRAM_ADMIN_IDS` is configured.
- Manual bank-transfer/crypto submissions are not exposed in the customer UI yet; the database RPC records submissions but a private receipt-upload workflow and payment verification UI are still required.
- Zibal is not live until a merchant account and server-side credentials/callback URL are configured and tested.
- Telegram digital goods sold inside the Telegram Mini App must use Telegram Stars. External payment options must remain in a separate independent web checkout and must not be presented as a compliant Mini App payment method.
- Membership verification fails closed if the bot cannot query a channel. The bot needs administrator access in each required channel.
- Manual fulfilment is expected. An admin must verify payment before marking an order ready or delivered.

## Security

- Never commit secrets or send them in chat.
- Do not expose `SUPABASE_SERVICE_ROLE_KEY` or `TELEGRAM_BOT_TOKEN` to browser code.
- A screenshot or receipt upload is not proof of payment. Verify the transfer or on-chain transaction before setting `payment_status=verified`.
- Keep production RLS policies closed for orders, payment events, and admin tables. Use the server-side admin functions only.
