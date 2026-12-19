# Telegram bot setup (Netlify)

The bot webhook is implemented in `netlify/functions/telegram-webhook.mts`.

## Required Netlify environment variables

Create these as **Secret** variables with **Functions** scope:

- `TELEGRAM_BOT_TOKEN`: token copied from BotFather. Never commit or paste it into chat.
- `TELEGRAM_WEBHOOK_SECRET`: a random 32–64 character value using only letters, numbers, underscore, and hyphen.
- `TELEGRAM_SETUP_SECRET`: a separate long random secret used only once to register the webhook.
- `TELEGRAM_ADMIN_IDS`: comma-separated numeric Telegram user IDs, added only after the people send a fresh `/start` after webhook setup.

Do not put these in `VITE_*` variables. Do not store them in GitHub files.

## Register the webhook

After the variables are saved and a deploy containing this function is published, send one POST request to:

`https://YOUR-SITE/.netlify/functions/telegram-webhook`

with JSON body:

```json
{ "action": "setup", "setup_secret": "THE_VALUE_OF_TELEGRAM_SETUP_SECRET" }
```

The function calls Telegram `setWebhook` server-side and configures Telegram's secret-token header. It does not discard pending updates.

## Identify admins

After webhook registration, each approved manager opens the bot and sends `/start` (or `/id`). The bot replies with that account's numeric Telegram ID. Add only the two approved manager IDs to `TELEGRAM_ADMIN_IDS`, separated by a comma, then redeploy so the function receives the updated secret.

The username is not used as an authorization credential. The numeric ID allowlist is authoritative.

## Current scope

This is the secure webhook foundation and initial bot command handler (`/start`, `/id`, `/owner`, `/status`). It is not yet the complete owner dashboard, order management, payment verification, or fulfillment system. Those require the corresponding database-backed workflows and must be implemented before accepting real customer payments.
