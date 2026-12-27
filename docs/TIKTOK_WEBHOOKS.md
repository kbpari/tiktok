# KBDuit TikTok Webhooks

## Callback URL

`https://oogitxeadwfzcqkthqol.supabase.co/functions/v1/tiktok-webhook`

## Implemented receiver

- Accepts HTTPS POST callbacks and a GET health check.
- Verifies `TikTok-Signature` using HMAC-SHA256 and `TIKTOK_CLIENT_SECRET`.
- Checks the signature timestamp (maximum clock skew: 5 minutes) and matches `client_key` to `TIKTOK_CLIENT_KEY`.
- Stores event type, TikTok user Open ID, event timestamp, parsed content, request log ID and raw payload in `public.tiktok_webhook_events`.
- Uses a SHA-256 event key and unique constraint for idempotency; duplicate deliveries are acknowledged with HTTP 200.
- Persists events only after signature and app-key validation. It does not change account or publishing states based on unverified event payloads.

## Events

TikTok's Webhooks Events documentation currently describes `authorization.removed`, `video.upload.failed`, and `video.publish.completed` (plus events for other products). The receiver accepts and records event types delivered to the app.

## TikTok Developer Portal setup

1. Open the KBDuit app in TikTok for Developers.
2. Open the Development configuration > Webhooks tab.
3. Set the callback URL above, use Test URL, and save the configuration after TikTok's test succeeds.
4. The official docs state that configuring a callback subscribes the app to all available events by default.

## Supabase requirements

The deployed Edge Function uses the existing `TIKTOK_CLIENT_KEY` and `TIKTOK_CLIENT_SECRET` secrets. No new secret is required. The database table is service-role-only with RLS enabled; do not expose webhook event records to anon or authenticated clients.

## Notes

- Webhooks are separate from Content Posting API OAuth scopes; no new OAuth scope is added for the webhook receiver.
- TikTok may retry deliveries for up to 72 hours and delivery is at least once, so the receiver stores idempotently and acknowledges duplicates.
- A successful endpoint deployment does not register the callback in TikTok Developer Portal. That final URL registration and Test URL confirmation must be done in the portal by the app owner.
