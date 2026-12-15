import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const INTEGRATION_PROVIDER = "tiktok";
const INTEGRATION_KEY = "shakh_store_official";
const TIKTOK_API = "https://open.tiktokapis.com";

export class TikTokIntegrationError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 400, code = "tiktok_integration_error") {
    super(message);
    this.name = "TikTokIntegrationError";
    this.status = status;
    this.code = code;
  }
}

export type TikTokIntegrationRow = {
  provider: string;
  integration_key: string;
  encrypted_access_token: string;
  encrypted_refresh_token: string;
  access_token_expires_at: string;
  refresh_token_expires_at: string;
  open_id: string;
  display_name: string | null;
  avatar_url: string | null;
  scopes: string[];
  updated_at: string;
};

export type TikTokCreatorInfo = {
  creator_avatar_url?: string;
  creator_username?: string;
  creator_nickname?: string;
  privacy_level_options?: string[];
  comment_disabled?: boolean;
  duet_disabled?: boolean;
  stitch_disabled?: boolean;
  max_video_post_duration_sec?: number;
  can_post?: boolean;
};

type SupabaseRouteClient = Awaited<ReturnType<typeof createSupabaseRouteClient>>;

export function isTikTokConfigured() {
  return Boolean(
    process.env.TIKTOK_CLIENT_KEY &&
    process.env.TIKTOK_CLIENT_SECRET &&
    process.env.TIKTOK_REDIRECT_URI &&
    process.env.TIKTOK_TOKEN_ENCRYPTION_KEY &&
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
}

export function getTikTokRedirectUri() {
  const value = process.env.TIKTOK_REDIRECT_URI;
  if (!value) throw new TikTokIntegrationError("TIKTOK_REDIRECT_URI is not configured.", 503, "configuration_missing");
  const uri = new URL(value);
  if (uri.protocol !== "https:") {
    throw new TikTokIntegrationError("TikTok OAuth redirect URI must use HTTPS.", 500, "invalid_redirect_uri");
  }
  return uri.toString();
}

export async function createSupabaseRouteClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new TikTokIntegrationError("Supabase server configuration is missing.", 503, "configuration_missing");
  }

  const cookieStore = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(values) {
        try {
          values.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Route handlers can write cookies; read-only server contexts cannot.
        }
      },
    },
  });
}

export async function requireTikTokSuperAdmin() {
  const supabase = await createSupabaseRouteClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    throw new TikTokIntegrationError("تکایە بچۆ ژوورەوە.", 401, "authentication_required");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role,is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || profile?.role !== "super_admin" || profile?.is_active !== true) {
    throw new TikTokIntegrationError("تەنها سوپەر ئەدمینی چالاک دەتوانێت هەژماری TikTok بەڕێوەببات.", 403, "admin_only");
  }

  return { supabase, user };
}

function getEncryptionKey() {
  const encoded = process.env.TIKTOK_TOKEN_ENCRYPTION_KEY;
  if (!encoded) throw new TikTokIntegrationError("TIKTOK_TOKEN_ENCRYPTION_KEY is not configured.", 503, "configuration_missing");
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32) {
    throw new TikTokIntegrationError("TIKTOK_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key.", 500, "invalid_encryption_key");
  }
  return key;
}

export function encryptTikTokToken(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString("base64"), tag.toString("base64"), encrypted.toString("base64")].join(".");
}

export function decryptTikTokToken(value: string) {
  const [ivText, tagText, encryptedText] = value.split(".");
  if (!ivText || !tagText || !encryptedText) {
    throw new TikTokIntegrationError("Stored TikTok token cannot be decrypted.", 500, "token_decryption_failed");
  }
  const decipher = createDecipheriv("aes-256-gcm", getEncryptionKey(), Buffer.from(ivText, "base64"));
  decipher.setAuthTag(Buffer.from(tagText, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedText, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

export async function getTikTokIntegration(supabase: SupabaseRouteClient) {
  const db = supabase as any;
  const { data, error } = await db
    .from("platform_integrations")
    .select("*")
    .eq("provider", INTEGRATION_PROVIDER)
    .eq("integration_key", INTEGRATION_KEY)
    .maybeSingle();

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      throw new TikTokIntegrationError("TikTok integration migration has not been applied to Supabase yet.", 503, "migration_required");
    }
    throw new TikTokIntegrationError(error.message || "Could not read TikTok connection.", 500, "integration_read_failed");
  }
  return data as TikTokIntegrationRow | null;
}

export async function saveTikTokIntegration(
  supabase: SupabaseRouteClient,
  tokens: {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    refresh_expires_in: number;
    open_id: string;
    scope?: string;
  },
  profile: { display_name?: string | null; avatar_url?: string | null } = {},
) {
  const now = Date.now();
  const scopes = (tokens.scope || "").split(",").map((scope) => scope.trim()).filter(Boolean);
  const db = supabase as any;
  const { error } = await db.from("platform_integrations").upsert({
    provider: INTEGRATION_PROVIDER,
    integration_key: INTEGRATION_KEY,
    encrypted_access_token: encryptTikTokToken(tokens.access_token),
    encrypted_refresh_token: encryptTikTokToken(tokens.refresh_token),
    access_token_expires_at: new Date(now + Math.max(0, tokens.expires_in) * 1000).toISOString(),
    refresh_token_expires_at: new Date(now + Math.max(0, tokens.refresh_expires_in) * 1000).toISOString(),
    open_id: tokens.open_id,
    display_name: profile.display_name || null,
    avatar_url: profile.avatar_url || null,
    scopes,
    updated_at: new Date(now).toISOString(),
  }, { onConflict: "provider,integration_key" });

  if (error) {
    throw new TikTokIntegrationError(error.message || "Could not save the TikTok connection.", 500, "integration_save_failed");
  }
}

async function exchangeRefreshToken(refreshToken: string) {
  const clientKey = process.env.TIKTOK_CLIENT_KEY;
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET;
  if (!clientKey || !clientSecret) {
    throw new TikTokIntegrationError("TikTok client credentials are missing.", 503, "configuration_missing");
  }

  const body = new URLSearchParams({
    client_key: clientKey,
    client_secret: clientSecret,
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  const response = await fetch(`${TIKTOK_API}/v2/oauth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.error) {
    throw new TikTokIntegrationError(
      payload?.error_description || payload?.message || "TikTok token refresh failed. Reconnect the official account.",
      response.status || 502,
      payload?.error || "token_refresh_failed",
    );
  }
  if (!payload?.access_token || !payload?.refresh_token) {
    throw new TikTokIntegrationError("TikTok returned an incomplete refreshed token.", 502, "invalid_token_response");
  }
  return payload as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    refresh_expires_in: number;
    open_id: string;
    scope?: string;
  };
}

export async function getValidTikTokAccessToken(supabase: SupabaseRouteClient) {
  const row = await getTikTokIntegration(supabase);
  if (!row) throw new TikTokIntegrationError("هەژماری فەرمی TikTok پەیوەست نەکراوە.", 409, "tiktok_not_connected");

  const accessExpiry = new Date(row.access_token_expires_at).getTime();
  if (Number.isFinite(accessExpiry) && accessExpiry > Date.now() + 5 * 60 * 1000) {
    return { accessToken: decryptTikTokToken(row.encrypted_access_token), integration: row };
  }

  const refreshExpiry = new Date(row.refresh_token_expires_at).getTime();
  if (!Number.isFinite(refreshExpiry) || refreshExpiry <= Date.now() + 30_000) {
    throw new TikTokIntegrationError("ماوەی مۆڵەتی TikTok تەواو بووە؛ تکایە هەژمارەکە دووبارە پەیوەست بکە.", 401, "reconnect_required");
  }

  const refreshed = await exchangeRefreshToken(decryptTikTokToken(row.encrypted_refresh_token));
  await saveTikTokIntegration(supabase, refreshed, {
    display_name: row.display_name,
    avatar_url: row.avatar_url,
  });
  const updated = await getTikTokIntegration(supabase);
  if (!updated) throw new TikTokIntegrationError("TikTok token refresh was not saved.", 500, "integration_save_failed");
  return { accessToken: decryptTikTokToken(updated.encrypted_access_token), integration: updated };
}

export async function callTikTokApi<T>(
  accessToken: string,
  path: string,
  payload: Record<string, unknown>,
): Promise<T> {
  const response = await fetch(`${TIKTOK_API}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || (result?.error?.code && result.error.code !== "ok")) {
    throw new TikTokIntegrationError(
      result?.error?.message || result?.message || "TikTok API request failed.",
      response.status || 502,
      result?.error?.code || "tiktok_api_error",
    );
  }
  return result as T;
}

export async function fetchTikTokCreatorInfo(accessToken: string) {
  const result = await callTikTokApi<{ data: TikTokCreatorInfo }>(
    accessToken,
    "/v2/post/publish/creator_info/query/",
    {},
  );
  return result.data;
}

export function getOfficialMediaBaseUrl() {
  return "https://daim-post.online";
}

export function jsonError(error: unknown) {
  if (error instanceof TikTokIntegrationError) {
    return Response.json({ error: error.message, code: error.code }, { status: error.status });
  }
  return Response.json({ error: "هەڵەیەکی نەزانراو ڕوویدا لە پەیوەندی TikTok." }, { status: 500 });
}
