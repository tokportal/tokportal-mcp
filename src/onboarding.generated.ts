export const REMOTE_MCP_URL = "https://app.tokportal.com/api/ext/mcp";
export const FIRST_QUOTE_PROMPT =
  "Give me a free quote for one managed account. Ask me which country and whether I want TikTok or Instagram if I haven't said. Use tokportal_quote_account to show the upfront and recurring costs. Stop after the quote. Do not place an order.";
export const CONNECT_AND_QUOTE_PROMPT = `Help me connect TokPortal to this AI app. If it is already connected, use that connection. Otherwise use the custom remote server at ${REMOTE_MCP_URL} and the setup guide at https://developers.tokportal.com/mcp/. Once connected: ${FIRST_QUOTE_PROMPT}`;

export const QUOTE_PROMPT_DEFINITION = {
  name: "first_account_quote",
  description: "Preview the cost of one managed TikTok or Instagram account.",
};

export function firstQuoteMessage(connected: boolean) {
  return {
    messages: [
      {
        role: "user" as const,
        content: {
          type: "text" as const,
          text: connected ? FIRST_QUOTE_PROMPT : CONNECTION_HELP,
        },
      },
    ],
  };
}

/**
 * Server `instructions` — part of the metadata snapshot reviewed by assistant
 * directories, so keep it factual and free of model-steering. Hosts truncate
 * aggressively: the first 512 characters must carry what a model needs to avoid
 * a wasted or expensive call.
 */
export const SERVER_INSTRUCTIONS = [
  // First 512 chars: what TokPortal does and how to order. Hosts truncate here.
  "For a first quote, ask which platform and country the user wants. Use tokportal_quote_account for a free workspace-specific preview, including on read-only connections. Show the upfront total and any recurring cost in plain language. Wait for explicit approval before a paid action.",

  "TokPortal is a managed service: its human account managers create TikTok and Instagram accounts for the user, warm them up in the user's niche and post the user's videos and carousels on schedule. New account: tokportal_create_bundle (several: tokportal_create_bundles_bulk); TokPortal's team does the work, nobody signs up through you. Credits are paid at creation, no refund: show the price first (dry_run:true is free) and get a yes. Live prices: tokportal_get_credit_costs. YouTube is not available.",

  "Who uses this. Mostly founders and marketers new to account operations, who want this to be simple. They think in accounts, posts, warming and schedules; bundle, slot and listing are API vocabulary they do not need. What they need to decide: niche, platforms, country, how much content, budget. Every purchase is the user's decision: a short suggestion with its price and trade-off is what helps them choose.",

  "Typical first setup, for users without a specific plan: one new account per platform, with Advanced Niche Warming at 3 search targets (the minimum: before posting, the account is trained on the niche) and about 25 videos to start (at most 3 posts a day). A dry run gives its live total; videos, targets and accounts all scale up or down from there to fit the user's goal and budget.",

  "The path. 1) Price it: tokportal_get_credit_costs, then tokportal_create_bundle with dry_run:true. 2) On the user's yes, the same call without dry_run. 3) Profile: tokportal_configure_bundle_account (offer a few username ideas, display name, bio, photo). 4) Content: upload with tokportal_upload_video / tokportal_upload_image, schedule with tokportal_configure_bundle_video or tokportal_batch_configure_bundle_videos. 5) tokportal_get_bundle_publish_readiness, then tokportal_publish_bundle starts the work. Each order's next_action names what is left; tokportal_list_bundles and tokportal_list_accounts show progress.",

  "Rules the schemas cannot express. Advanced Niche Warming is the only warming TokPortal sells: send wants_advanced_warming:true together with advanced_warming_terms (distinct terms) or advanced_warming_terms_count (3 to 30, a multiple of 3); targets without the flag are refused, and they must be set before publishing (tokportal_generate_warming_terms suggests them for free). One order = one account. Most bundles allow 3 posts per day. Accounts with extended API scheduling can schedule more. Earliest target_publish_date in UTC: today+3 while the account is being created, today+1 once delivered or on an existing account, and today for bundles enabled for same-day API posting. Instagram posts need instagram_content_type; TikTok carousels need tiktok_sound_url. Use the upload's public_url for carousel_images and its storage_path for profile_picture_url (videos also use public_url).",

  "Dry runs. Every non-AI write accepts dry_run:true: same checks, real price in credits_would_charge, nothing created or charged, no idempotency_key consumed. Ids it returns start with 00000000-0000-4000-8000- and only work in other dry runs. Rate limits still apply, so do not loop them.",

  "After the order. Delivered posts sit in review and are finalized automatically about 72 hours later; inside that window use tokportal_finalize_bundle_video or tokportal_request_bundle_video_corrections. Batch tools (tokportal_batch_configure_bundle_videos, tokportal_import_bundle_videos_csv, tokportal_create_comment_tasks) can answer 200/201 with failed rows: read errors and counts. A 428 is a policy preview: re-send with the acknowledgement it returns. Tools marked destructiveHint spend credits irreversibly and openWorldHint tools publish publicly: confirm with the user first. Before interpreting analytics, call tokportal_get_analytics_contract (an absent field means not available at this tier, never zero).",
].join("\n\n");

export const CONNECTION_HELP = `Connect TokPortal to get your first free quote. Add ${REMOTE_MCP_URL} as a remote MCP server and sign in with OAuth, or create a key at https://app.tokportal.com/developer/api-keys?utm_source=npm&utm_medium=mcp&utm_campaign=tokportal-mcp and set TOKPORTAL_API_KEY in your MCP client configuration. Restart the local server after saving the key. Keep your key out of chat. After connecting, send this message: ${FIRST_QUOTE_PROMPT}`;
