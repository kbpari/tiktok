# KBDuit — TikTok Content Posting API

## Implemented in KBDuit
- Direct Post through TikTok's `/v2/post/publish/video/init/` endpoint.
- Draft upload through `/v2/post/publish/inbox/video/init/`.
- Creator-info lookup before Direct Post.
- Per-account scope checks for `video.publish` and `video.upload`.
- Explicit user confirmation and post-status polling.
- Final merged MP4 is read from the user's private Supabase storage; the app does not publish without an explicit action.

## Developer Portal steps (owner action)
1. Open the KB Duit app in TikTok Developer Portal.
2. Add the **Content Posting API** product.
3. Enable **Direct Post** for the product.
4. Request both scopes:
   - `video.publish` — Direct Post.
   - `video.upload` — upload to the creator's TikTok inbox as a draft.
5. Keep the existing Login Kit product and redirect URI unchanged.
6. Submit the product/scope review with an end-to-end demonstration showing the KBDuit workflow, account authorization, the user's explicit choice of Direct Post or draft, and the resulting TikTok status.
7. Request the Content Posting API audit required for public visibility. Until audit approval, unaudited Direct Post clients are restricted to private visibility.

## OAuth rollout safety
The OAuth function supports an environment flag:
- `TIKTOK_CONTENT_POSTING_ENABLED=false` (default): request only the existing Login Kit scopes.
- Set `TIKTOK_CONTENT_POSTING_ENABLED=true` only after the Content Posting API product and both scopes have been enabled/approved in the Developer Portal. Then users must reconnect their TikTok accounts to grant the new scopes.

Do not enable the flag early: requesting scopes that are not enabled for the app can cause TikTok authorization to fail.

## Review and policy note
The submitted product description and demo must match the real product and intended users. Do not describe this as a private utility exclusively for uploading to accounts owned or operated by the developer/team; TikTok's Content Sharing Guidelines identify that use case as unacceptable. Present only genuine supported user-facing functionality and comply with TikTok's content, consent, and posting requirements.

## Not included in this product
Share Kit is a separate mobile SDK and is not required for this web-based Content Posting API integration. Posting schedules in KBDuit are preparation/queue records; the current user action initiates the TikTok API request.
