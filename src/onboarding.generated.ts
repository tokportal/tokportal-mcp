export const REMOTE_MCP_URL = "https://app.tokportal.com/api/ext/mcp";
export const FIRST_QUOTE_PROMPT =
  "Give me a free quote for one managed account. Ask me which country and whether I want TikTok or Instagram if I haven't said. Use tokportal_quote_account to show the upfront cost, recurring costs, workspace balance and any missing credits. Explain the next step, then stop. Do not place an order.";
export const CONNECT_AND_QUOTE_PROMPT = `Help me connect TokPortal to this AI app. If it is already connected, use that connection. Otherwise use the custom remote server at ${REMOTE_MCP_URL} and the setup guide at https://developers.tokportal.com/mcp/. Once connected: ${FIRST_QUOTE_PROMPT}`;

export const QUOTE_BALANCE_HEADER = "X-TokPortal-Quote-Balance";
const ACCOUNT_QUOTE = "tokportal_quote_account";

export function quoteHeaders(name: string): Record<string, string> {
  return name === ACCOUNT_QUOTE ? { [QUOTE_BALANCE_HEADER]: "true" } : {};
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function credits(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

// Both transports read the same authenticated quote. Never infer a balance
// from a previous call, another workspace, or an unavailable snapshot.
export function withQuoteGuidance(
  name: string,
  status: number,
  payload: unknown,
  surface: "chatgpt" | "codex" | "claude" | "other" = "other",
): unknown {
  if (!record(payload)) return payload;
  const bundle =
    name === "tokportal_create_bundle" ||
    name === "tokportal_create_bundles_bulk";
  const refused =
    bundle &&
    status === 402 &&
    record(payload.error) &&
    payload.error.code === "INSUFFICIENT_CREDITS";
  const preview = bundle && payload.dry_run === true;
  const account = name === ACCOUNT_QUOTE;
  if (
    !refused &&
    (!(account || preview) ||
      status < 200 ||
      status >= 300 ||
      payload.credits_charged !== 0)
  )
    return payload;

  const error = refused && record(payload.error) ? payload.error : null;
  const details = record(error?.details) ? error.details : null;
  const price = account && record(payload.data) ? payload.data : payload;
  const required = credits(
    refused ? details?.required : price.credits_would_charge,
  );
  if (!refused && required === null) return payload;
  const available = credits(
    refused ? details?.available : payload.credits_remaining,
  );
  const missing =
    available !== null && required !== null
      ? Math.max(0, required - available)
      : required === 0
        ? 0
        : null;
  const restricted = surface === "chatgpt" || surface === "codex";
  const short = missing !== null && missing > 0;
  const next = short
    ? restricted
      ? "The available balance does not cover this order. Explain the shortfall and stop. Do not retry automatically."
      : "Review Plan & credits in the same TokPortal workspace. After any balance change, refresh the quote and confirm the exact order before proceeding. Do not retry automatically."
    : refused
      ? "The order was refused. Check the current balance and refresh the quote. Do not retry automatically."
      : required === 0
        ? "No upfront credits are required. Review any recurring terms. A live order requires write access and explicit approval."
        : missing === null
          ? "The balance is unavailable. Check tokportal_get_credit_balance before considering an order."
          : "The current balance covers the upfront cost. Review the exact configuration and any recurring costs. A live order requires write access and explicit approval.";
  return {
    ...payload,
    ...(error
      ? {
          error: {
            ...error,
            message: "Insufficient workspace credits. The order was refused.",
          },
        }
      : {}),
    ...(!refused && preview
      ? {
          dry_run_notice:
            "Simulation only. Nothing was created or charged. Simulated IDs cannot be used in a live order.",
        }
      : {}),
    quote_guidance: {
      ...(account
        ? {
            scope:
              "One managed account only. Video slots and optional services are separate.",
          }
        : {}),
      required_credits: required,
      available_credits: available,
      missing_credits: missing,
      next_step: next,
      ...(short && !restricted
        ? { workspace_url: "https://app.tokportal.com/dashboard/credits" }
        : {}),
    },
  };
}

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
  "For a first quote, ask which platform and country the user wants. Use tokportal_quote_account for a free workspace-specific preview, including on read-only connections. Show the upfront cost, recurring terms and quote_guidance in plain language. If credits are missing, explain the gap and stop. A quote never authorizes an order. Wait for explicit approval before a paid action.",

  "TokPortal is a managed service: its human account managers create TikTok and Instagram accounts for the user, warm them up in the user's niche and post the user's videos and carousels on schedule. New account: tokportal_create_bundle (several: tokportal_create_bundles_bulk); TokPortal's team does the work, nobody signs up through you. Credits are paid at creation, no refund: show the price first (dry_run:true is free) and get a yes. Live prices: tokportal_get_credit_costs. YouTube is not available.",

  "Who uses this. Mostly founders and marketers new to account operations, who want this to be simple. They think in accounts, posts, warming and schedules; bundle, slot and listing are API vocabulary they do not need. What they need to decide: niche, platforms, country, how much content, budget. Every purchase is the user's decision: a short suggestion with its price and trade-off is what helps them choose.",

  "Typical first setup, for users without a specific plan: one new account per platform, with Advanced Niche Warming at 3 search targets (the minimum: before posting, the account is trained on the niche) and about 25 videos to start (at most 3 posts a day). A dry run gives its live total; videos, targets and accounts all scale up or down from there to fit the user's goal and budget.",

  "The path. 1) Price it: tokportal_get_credit_costs, then tokportal_create_bundle with dry_run:true. 2) Check the available balance against the exact preview. If sufficient, obtain explicit confirmation and use the same call without dry_run only with write access. 3) Profile: tokportal_configure_bundle_account (offer a few username ideas, display name, bio, photo). 4) Content: upload with tokportal_upload_video / tokportal_upload_image, schedule with tokportal_configure_bundle_video or tokportal_batch_configure_bundle_videos. 5) tokportal_get_bundle_publish_readiness, then tokportal_publish_bundle starts the work. Each order's next_action names what is left; tokportal_list_bundles and tokportal_list_accounts show progress.",

  "Rules the schemas cannot express. Advanced Niche Warming is the only warming TokPortal sells: send wants_advanced_warming:true together with advanced_warming_terms (distinct terms) or advanced_warming_terms_count (3 to 30, a multiple of 3); targets without the flag are refused, and they must be set before publishing (tokportal_generate_warming_terms suggests them for free). One order = one account. Most bundles allow 3 posts per day. Accounts with extended API scheduling can schedule more. Earliest target_publish_date in UTC: today+3 while the account is being created, today+1 once delivered or on an existing account, and today for bundles enabled for same-day API posting. Instagram posts need instagram_content_type; TikTok carousels need tiktok_sound_url. Use the upload's public_url for carousel_images and its storage_path for profile_picture_url (videos also use public_url).",

  "Dry runs. Every non-AI write accepts dry_run:true: same checks, real price in credits_would_charge, nothing created or charged, no idempotency_key consumed. Ids it returns start with 00000000-0000-4000-8000- and only work in other dry runs. Rate limits still apply, so do not loop them.",

  "After the order. Delivered posts sit in review and are finalized automatically about 72 hours later; inside that window use tokportal_finalize_bundle_video or tokportal_request_bundle_video_corrections. Batch tools (tokportal_batch_configure_bundle_videos, tokportal_import_bundle_videos_csv, tokportal_create_comment_tasks) can answer 200/201 with failed rows: read errors and counts. A 428 is a policy preview: re-send with the acknowledgement it returns. Confirm with the user before calling tools marked destructiveHint or openWorldHint. Destructive actions can spend credits, replace data or skip queued work. Open-world actions can affect external services or people, including through public replies and direct messages. Before interpreting analytics, call tokportal_get_analytics_contract (an absent field means not available at this tier, never zero).",
].join("\n\n");

export const CONNECTION_HELP = `Connect TokPortal to get your first free quote. Add ${REMOTE_MCP_URL} as a remote MCP server and sign in with OAuth, or create a key at https://app.tokportal.com/developer/api-keys?utm_source=npm&utm_medium=mcp&utm_campaign=tokportal-mcp and set TOKPORTAL_API_KEY in your MCP client configuration. Restart the local server after saving the key. Keep your key out of chat. After connecting, send this message: ${FIRST_QUOTE_PROMPT}`;

const AI_SERVER_INSTRUCTIONS =
  "AI namespace exception: tokportal_ai_* tools use a separate AI USD wallet, not management credits. They do not accept dry_run. Discover the available model and its schema, then call tokportal_ai_generate directly with model, prompt and controls for a user-requested generation. Pricing and reservation are automatic within the spending limits the user already approved on this key. There is no quote step: tokportal_ai_catalog lists tariffs, and a generation returns max_price_usd (the hold at the supplier tariff plus margin) immediately and charged_usd once settled; tell the user the price from those fields. Suggest 480p for less expensive video drafts, 720p for balance and 1080p for final quality; respect the user's resolution choice. Seedance 2.0 Fast is the lower-cost draft model (480p or 720p, 4 to 15 seconds); Seedance 2.5 is the final-quality model (up to 1080p and 30 seconds). Seedream 5.0 Pro prices by output size: pass controls.size (for example 2048x2048, 1440x2560 portrait, 2560x1440 landscape); without it TokPortal requests 2048x2048. Video editing (operation video_modify) keeps the source length: send duration -1 and a sourceVideo. For video with audio, describe the soundtrack in the prompt as fully original background music with its style and mood (for example calm, warm, cinematic), never as an existing song or artist. When a job fails with AI_PROVIDER_CONTENT_POLICY, nothing is charged; read provider_code: OutputAudio* means the provider's check rejected the newly generated soundtrack, not the visuals, so offer the user one regeneration with the original-music wording above, or generateAudio false, or royalty-free audio they own as the audio input where the model accepts one. Other codes mean copyrighted music in a reference, a recognizable person, brand or franchise: suggest references they own or a different clip instead of retrying blindly. Generation returns a private job and never publishes it. Poll that job; never retry uncertain submission with a new key. Cancellation is best effort, not a refund guarantee. Billing checkout, automatic top-ups and changes to spending limits require separate explicit consent.";

export function serverInstructions(aiEnabled: boolean) {
  return aiEnabled
    ? `${SERVER_INSTRUCTIONS}\n\n${AI_SERVER_INSTRUCTIONS}`
    : SERVER_INSTRUCTIONS;
}
