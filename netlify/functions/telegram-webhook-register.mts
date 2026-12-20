type DeploySucceededEvent = {
  deploy: { context: string };
  site: { url?: string };
};

export default {
  async deploySucceeded(event: DeploySucceededEvent) {
    if (event.deploy.context !== "production") return;

    const token = Netlify.env.get("TELEGRAM_BOT_TOKEN")?.trim();
    const secret = Netlify.env.get("TELEGRAM_WEBHOOK_SECRET")?.trim();
    const rawSiteUrl = event.site.url?.trim();
    let siteUrl: string | undefined;
    try {
      siteUrl = rawSiteUrl ? new URL(rawSiteUrl).origin.replace(/^http:/, "https:") : undefined;
    } catch {
      siteUrl = undefined;
    }

    if (!token || !secret || !siteUrl) {
      console.error("Telegram webhook registration skipped: required production configuration is missing or invalid.");
      return;
    }

    const response = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        url: `${siteUrl}/.netlify/functions/telegram-webhook`,
        secret_token: secret,
        allowed_updates: ["message", "callback_query", "pre_checkout_query"],
        drop_pending_updates: false,
      }),
    });
    const result = await response.json() as { ok?: boolean; description?: string };
    if (!response.ok || !result.ok) {
      console.error("Telegram webhook registration failed:", result.description ?? response.status);
      return;
    }
    console.log("Telegram webhook registered for the production site.");
  },
};
