import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE_URL = "https://daim-post.online";
const GITHUB_REPO = "captinshakh-crypto/shakh_figma";
const VERCEL_PROJECT_ID = "prj_POL8hLegjwRjEZnTCehhgVvjNqYw";

type ServiceStatus = "healthy" | "warning" | "degraded" | "failed" | "unconfigured";
type CheckResult = {
  status: ServiceStatus;
  summary: string;
  recommendedAction?: string;
  httpStatus?: number | null;
  safeDetails?: Record<string, unknown>;
  fingerprint: string;
};

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const githubToken = Deno.env.get("GITHUB_TOKEN") ?? "";
const vercelToken = Deno.env.get("VERCEL_TOKEN") ?? "";
const resendApiKey = Deno.env.get("RESEND_API_KEY") ?? "";

const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
};

function json(body: unknown, status = 200, origin = "") {
  const allowed = new Set([
    "https://daim-post.online",
    "https://www.daim-post.online",
    "http://localhost:3000",
  ]);
  const headers = new Headers({
    ...corsHeaders,
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  if (allowed.has(origin)) headers.set("Access-Control-Allow-Origin", origin);
  return new Response(JSON.stringify(body), { status, headers });
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(
  url: string,
  init: RequestInit = {},
  timeoutMs = 9000,
): Promise<{ response: Response; attempts: number; elapsedMs: number }> {
  const started = Date.now();
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
        redirect: "follow",
      });
      if (response.status >= 500 && attempt === 1) {
        await response.body?.cancel().catch(() => undefined);
        await delay(450);
        continue;
      }
      return { response, attempts: attempt, elapsedMs: Date.now() - started };
    } catch (error) {
      lastError = error;
      if (attempt === 1) await delay(450);
    } finally {
      clearTimeout(timer);
    }
  }
  const message = lastError instanceof Error ? lastError.name : "NetworkError";
  throw new Error(message === "AbortError" ? "request_timeout" : "network_unavailable");
}

function safeHttpStatus(status: number): ServiceStatus {
  if (status >= 200 && status < 400) return "healthy";
  if (status === 401 || status === 403) return "warning";
  if (status === 429 || status >= 500) return "degraded";
  return "failed";
}

function failureText(status: number) {
  if (status === 401 || status === 403) return "خزمەتگوزاری داوای پەسەندکردن یان کلیلێکی دروست دەکات.";
  if (status === 429) return "سنووری داواکارییەکان گەیشتووەتە ئاستی بەرز.";
  if (status >= 500) return "خزمەتگوزاریی دەرەکی وەڵامی هەڵەی سێرڤەری داوەتەوە.";
  return "پشکنینی خزمەتگوزاری سەرکەوتوو نەبوو.";
}

function asJson(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

async function checkSite(): Promise<CheckResult> {
  try {
    const { response, attempts, elapsedMs } = await fetchWithRetry(SITE_URL + "/", {
      method: "GET",
      headers: { "Cache-Control": "no-cache", "User-Agent": "Shakh-Ops-Monitor/1.0" },
    });
    const status = safeHttpStatus(response.status);
    await response.body?.cancel().catch(() => undefined);
    return {
      status,
      summary: status === "healthy" ? "وێبگەی شاخ بەردەستە." : failureText(response.status),
      recommendedAction: status === "healthy" ? undefined : "دۆخی Vercel، DNS و Runtime Logs بپشکنە.",
      httpStatus: response.status,
      safeDetails: { url: SITE_URL, elapsed_ms: elapsedMs, attempts, final_url: response.url },
      fingerprint: status === "healthy" ? "" : "public_site_unreachable",
    };
  } catch (error) {
    const code = error instanceof Error ? error.message : "network_unavailable";
    return {
      status: "failed",
      summary: code === "request_timeout" ? "وەڵامی وێبگە لە کاتی دیاریکراودا نەگەیشت." : "پەیوەندی بە وێبگەی شاخ دامەزراو نەبوو.",
      recommendedAction: "پەیوەندی Network، Vercel و دۆخی Domain بپشکنە.",
      safeDetails: { error_code: code },
      fingerprint: "public_site_unreachable",
    };
  }
}

async function checkSupabase(admin: ReturnType<typeof createClient>): Promise<CheckResult> {
  const started = Date.now();
  const { count, error } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true });
  if (error) {
    return {
      status: "failed",
      summary: "پشکنینی Database ـی Supabase سەرکەوتوو نەبوو.",
      recommendedAction: "Supabase Database، کلیلەکانی Edge Function و Database Logs بپشکنە.",
      safeDetails: { error_code: error.code ?? "database_error" },
      fingerprint: "database_health_failed",
    };
  }

  const authUrl = supabaseUrl + "/auth/v1/health";
  let authStatus: number | null = null;
  try {
    const { response } = await fetchWithRetry(authUrl, {
      method: "GET",
      headers: { apikey: serviceRoleKey },
    });
    authStatus = response.status;
    await response.body?.cancel().catch(() => undefined);
  } catch {
    authStatus = null;
  }

  const authHealthy = authStatus !== null && authStatus >= 200 && authStatus < 400;
  return {
    status: authHealthy ? "healthy" : "warning",
    summary: authHealthy
      ? "Database و Auth ـی Supabase بەردەستن."
      : "Database بەردەستە؛ بەڵام پشکنینی Auth تەواو نەبوو.",
    recommendedAction: authHealthy ? undefined : "دۆخی Supabase Auth و API Health بپشکنە.",
    httpStatus: authStatus,
    safeDetails: { database_query: "ok", profile_rows: count ?? null, auth_http_status: authStatus, elapsed_ms: Date.now() - started },
    fingerprint: authHealthy ? "" : "supabase_auth_health_warning",
  };
}

async function checkGithub(admin: ReturnType<typeof createClient>, allowRepair: boolean): Promise<CheckResult> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "Shakh-Ops-Monitor/1.0",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (githubToken) headers.Authorization = "Bearer " + githubToken;

  try {
    const url = "https://api.github.com/repos/" + GITHUB_REPO + "/actions/runs?branch=main&per_page=5";
    const { response, attempts, elapsedMs } = await fetchWithRetry(url, { headers }, 9000);
    if (!response.ok) {
      const status = safeHttpStatus(response.status);
      await response.body?.cancel().catch(() => undefined);
      return {
        status: status === "failed" ? "warning" : status,
        summary: failureText(response.status),
        recommendedAction: response.status === 403
          ? "GitHub API rate limit یان مۆڵەتی API بپشکنە."
          : "پەیوەندی GitHub و دەستگەیشتنی Repository بپشکنە.",
        httpStatus: response.status,
        safeDetails: { api_mode: githubToken ? "authenticated" : "public_read_only", attempts, elapsed_ms: elapsedMs },
        fingerprint: "github_actions_api_unavailable",
      };
    }

    const payload = asJson(await response.json());
    const runs = Array.isArray(payload.workflow_runs) ? payload.workflow_runs as Record<string, unknown>[] : [];
    const latest = runs[0] ?? null;
    if (!latest) {
      return {
        status: "warning",
        summary: "هیچ Workflow ـێکی نوێ بۆ branch ـی main نەدۆزرایەوە.",
        recommendedAction: "ڕێکخستنی GitHub Actions و workflow ـەکانی repository بپشکنە.",
        safeDetails: { api_mode: githubToken ? "authenticated" : "public_read_only", runs_found: 0 },
        fingerprint: "github_no_workflow_runs",
      };
    }

    const workflowStatus = String(latest.status ?? "unknown");
    const conclusion = typeof latest.conclusion === "string" ? latest.conclusion : null;
    const runId = Number(latest.id);
    const failed = workflowStatus === "completed" && conclusion !== "success";
    let repair: "not_needed" | "not_configured" | "already_attempted" | "requested" | "failed" = "not_needed";

    if (failed && allowRepair) {
      if (!githubToken) {
        repair = "not_configured";
      } else if (!Number.isFinite(runId) || Date.now() - Date.parse(String(latest.created_at ?? "")) > 2 * 60 * 60 * 1000) {
        repair = "not_configured";
      } else {
        const actionKey = "github-rerun-failed-" + runId;
        const { data: previous } = await admin.from("ops_actions").select("id").eq("action_key", actionKey).maybeSingle();
        if (previous) {
          repair = "already_attempted";
        } else {
          await admin.from("ops_actions").insert({
            action_key: actionKey,
            service_key: "github",
            action_type: "retry_failed_workflow_jobs",
            status: "started",
            summary: "هەوڵی دووبارەکردنەوەی Job ـە شکستخواردووەکانی GitHub Actions.",
            actor_type: "system",
          });
          try {
            const retryUrl = "https://api.github.com/repos/" + GITHUB_REPO + "/actions/runs/" + runId + "/rerun-failed-jobs";
            const retry = await fetchWithRetry(retryUrl, { method: "POST", headers }, 9000);
            if (retry.response.status === 201 || retry.response.status === 202) {
              repair = "requested";
              await admin.from("ops_actions").update({
                status: "succeeded",
                summary: "داواکاری Retry بۆ GitHub Actions نێردرا.",
                safe_result: { run_id: runId, http_status: retry.response.status },
                completed_at: new Date().toISOString(),
              }).eq("action_key", actionKey);
            } else {
              repair = "failed";
              await admin.from("ops_actions").update({
                status: "failed",
                summary: "GitHub ڕێگەی Retry ـی خۆکار نەدا.",
                safe_result: { run_id: runId, http_status: retry.response.status },
                completed_at: new Date().toISOString(),
              }).eq("action_key", actionKey);
            }
            await retry.response.body?.cancel().catch(() => undefined);
          } catch {
            repair = "failed";
            await admin.from("ops_actions").update({
              status: "failed",
              summary: "پەیوەندی Retry بۆ GitHub Actions شکستی هێنا.",
              safe_result: { run_id: runId, error_code: "network_error" },
              completed_at: new Date().toISOString(),
            }).eq("action_key", actionKey);
          }
        }
      }
    }

    const status: ServiceStatus = failed ? "warning" : workflowStatus === "completed" ? "healthy" : "warning";
    return {
      status,
      summary: failed
        ? "دوایین GitHub Actions سەرکەوتوو نەبوو؛ هۆکاری CI پێویستی بە پشکنین هەیە."
        : workflowStatus === "completed"
          ? "دوایین GitHub Actions بە سەرکەوتوویی تەواو بوو."
          : "GitHub Actions کار لەسەر Workflow ـی نوێ دەکات.",
      recommendedAction: failed
        ? repair === "requested"
          ? "Retry نێردرا؛ دۆخی Run ـی نوێ بپشکنە."
          : "TypeScript، Build و GitHub Logs بپشکنە؛ بۆ Retry ـی خۆکار GITHUB_TOKEN بە Actions: write پێویستە."
        : undefined,
      httpStatus: response.status,
      safeDetails: {
        run_id: Number.isFinite(runId) ? runId : null,
        run_status: workflowStatus,
        conclusion,
        created_at: latest.created_at ?? null,
        html_url: typeof latest.html_url === "string" ? latest.html_url : null,
        api_mode: githubToken ? "authenticated" : "public_read_only",
        auto_retry: repair,
        elapsed_ms: elapsedMs,
      },
      fingerprint: failed ? "github_latest_workflow_failed" : status === "healthy" ? "" : "github_workflow_in_progress",
    };
  } catch (error) {
    return {
      status: "degraded",
      summary: "پشکنینی GitHub Actions بەهۆی کێشەی پەیوەندی تەواو نەبوو.",
      recommendedAction: "API و GitHub Status بپشکنە.",
      safeDetails: { error_code: error instanceof Error ? error.message : "github_network_error" },
      fingerprint: "github_actions_network_error",
    };
  }
}

async function checkVercel(siteResult: CheckResult): Promise<CheckResult> {
  if (!vercelToken) {
    return {
      status: siteResult.status === "healthy" ? "unconfigured" : "warning",
      summary: siteResult.status === "healthy"
        ? "Production وێبگە بەردەستە؛ بەڵام Vercel API Token نییە بۆ چاودێری وردی Deployment."
        : "وێبگە بەردەست نییە و Vercel API Token ـیش ڕێک نەخراوە.",
      recommendedAction: "VERCEL_TOKEN بە مۆڵەتی Deployments: read لە Supabase Edge Function Secrets زیاد بکە.",
      safeDetails: { public_site_probe: siteResult.status, api_control_plane: "unconfigured" },
      fingerprint: "vercel_api_token_missing",
    };
  }

  try {
    const url = "https://api.vercel.com/v6/deployments?projectId=" + encodeURIComponent(VERCEL_PROJECT_ID) + "&limit=5&target=production";
    const { response, attempts, elapsedMs } = await fetchWithRetry(url, {
      headers: { Authorization: "Bearer " + vercelToken, Accept: "application/json" },
    });
    if (!response.ok) {
      const status = safeHttpStatus(response.status);
      await response.body?.cancel().catch(() => undefined);
      return {
        status: status === "failed" ? "warning" : status,
        summary: "Vercel API نەتوانی دۆخی Production Deployment بگەڕێنێتەوە.",
        recommendedAction: "مۆڵەتی VERCEL_TOKEN و دۆخی Project لە Vercel بپشکنە.",
        httpStatus: response.status,
        safeDetails: { api_access: "failed", public_site_probe: siteResult.status, attempts, elapsed_ms: elapsedMs },
        fingerprint: "vercel_api_check_failed",
      };
    }
    const payload = asJson(await response.json());
    const deployments = Array.isArray(payload.deployments) ? payload.deployments as Record<string, unknown>[] : [];
    const latest = deployments[0] ?? null;
    const state = String(latest?.readyState ?? latest?.state ?? "unknown").toUpperCase();
    const failed = ["ERROR","CANCELED","BLOCKED"].includes(state);
    const healthy = state === "READY";
    return {
      status: healthy ? "healthy" : failed ? "warning" : "degraded",
      summary: healthy
        ? "دوایین Production Deployment ـی Vercel ئامادەیە."
        : failed
          ? "دوایین Production Deployment ـی Vercel سەرکەوتوو نەبوو."
          : "دۆخی Deployment ـی Vercel لە ئامادەبوون دایە.",
      recommendedAction: failed ? "Build Logs بپشکنە؛ دوای چاککردنی هۆکار، Deployment ـی سەلامەت دووبارە دروست بکە." : undefined,
      safeDetails: {
        deployment_id: latest?.uid ?? latest?.id ?? null,
        state,
        created_at: latest?.created ?? null,
        url: latest?.url ?? null,
        public_site_probe: siteResult.status,
        elapsed_ms: elapsedMs,
      },
      fingerprint: failed ? "vercel_production_deployment_failed" : healthy ? "" : "vercel_deployment_not_ready",
    };
  } catch {
    return {
      status: "degraded",
      summary: "پشکنینی Vercel API بەهۆی کێشەی پەیوەندی تەواو نەبوو.",
      recommendedAction: "Vercel API و Token بپشکنە.",
      safeDetails: { public_site_probe: siteResult.status },
      fingerprint: "vercel_api_network_error",
    };
  }
}

async function checkResend(): Promise<CheckResult> {
  if (!resendApiKey) {
    return {
      status: "unconfigured",
      summary: "کلیلی Resend API لە Edge Function Secret ـەکاندا نەدۆزرایەوە؛ پشکنینی دۆمەین و ناردن چالاک نییە.",
      recommendedAction: "RESEND_API_KEY لە Supabase Edge Function Secrets زیاد بکە.",
      safeDetails: { api_connection: "unconfigured" },
      fingerprint: "resend_api_key_missing",
    };
  }
  try {
    const { response, attempts, elapsedMs } = await fetchWithRetry("https://api.resend.com/domains", {
      headers: { Authorization: "Bearer " + resendApiKey, Accept: "application/json" },
    });
    if (!response.ok) {
      const status = safeHttpStatus(response.status);
      await response.body?.cancel().catch(() => undefined);
      return {
        status: status === "failed" ? "warning" : status,
        summary: failureText(response.status),
        recommendedAction: "Resend API Key، Domain Verification و Email Limits بپشکنە.",
        httpStatus: response.status,
        safeDetails: { api_access: "failed", attempts, elapsed_ms: elapsedMs },
        fingerprint: "resend_api_check_failed",
      };
    }
    const payload = asJson(await response.json());
    const domains = Array.isArray(payload.data) ? payload.data as Record<string, unknown>[] : [];
    const verified = domains.filter((domain) => String(domain.status ?? "").toLowerCase() === "verified").length;
    const pending = domains.length - verified;
    return {
      status: domains.length > 0 && pending === 0 ? "healthy" : "warning",
      summary: domains.length === 0
        ? "هیچ Domain ـێک لە Resend نەدۆزرایەوە."
        : pending === 0
          ? "Domain ـەکانی Resend پشتڕاستکراونەتەوە."
          : "هەندێک Domain لە Resend هێشتا پشتڕاست نەکراوەتەوە.",
      recommendedAction: pending > 0 ? "DNS و Domain Verification لە Resend پشکنە." : undefined,
      safeDetails: { domain_count: domains.length, verified_count: verified, pending_count: pending, attempts, elapsed_ms: elapsedMs },
      fingerprint: domains.length > 0 && pending === 0 ? "" : "resend_domain_verification_pending",
    };
  } catch {
    return {
      status: "degraded",
      summary: "پشکنینی Resend بەهۆی کێشەی پەیوەندی تەواو نەبوو.",
      recommendedAction: "Resend API و دۆخی خزمەتگوزاری بپشکنە.",
      safeDetails: { error_code: "resend_network_error" },
      fingerprint: "resend_network_error",
    };
  }
}

async function checkPush(admin: ReturnType<typeof createClient>): Promise<CheckResult> {
  const { count, error } = await admin
    .from("push_subscriptions")
    .select("id", { count: "exact", head: true });
  if (error) {
    return {
      status: "warning",
      summary: "نەتوانرا دۆخی Push Subscription بپشکنرێت.",
      recommendedAction: "Push Subscription table و RLS بپشکنە.",
      safeDetails: { error_code: error.code ?? "push_storage_error" },
      fingerprint: "push_subscription_check_failed",
    };
  }

  try {
    const { response } = await fetchWithRetry(supabaseUrl + "/functions/v1/send-web-push", {
      method: "GET",
      headers: { apikey: serviceRoleKey },
    });
    const reachable = response.status === 405 || response.status === 400 || response.status === 401;
    await response.body?.cancel().catch(() => undefined);
    return {
      status: reachable ? "healthy" : "warning",
      summary: reachable
        ? "Edge Function ـی Push بەردەستە؛ هیچ ئاگادارکردنەوەیەک لەم پشکنینەدا نەنێردرا."
        : "دۆخی Edge Function ـی Push پێویستی بە پشکنین هەیە.",
      recommendedAction: reachable ? undefined : "send-web-push، VAPID و Webhook Secret بپشکنە.",
      httpStatus: response.status,
      safeDetails: { active_subscriptions: count ?? 0, function_reachable: reachable, test_notification_sent: false },
      fingerprint: reachable ? "" : "push_edge_function_unavailable",
    };
  } catch {
    return {
      status: "degraded",
      summary: "پەیوەندی بە Edge Function ـی Push دامەزراو نەبوو.",
      recommendedAction: "Supabase Edge Function و Push Webhook بپشکنە.",
      safeDetails: { active_subscriptions: count ?? 0 },
      fingerprint: "push_edge_function_network_error",
    };
  }
}

async function recordService(
  admin: ReturnType<typeof createClient>,
  serviceKey: string,
  result: CheckResult,
) {
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    status: result.status,
    last_checked_at: now,
    last_http_status: result.httpStatus ?? null,
    last_error: result.status === "healthy" ? null : result.summary.slice(0, 240),
    safe_details: result.safeDetails ?? {},
    updated_at: now,
  };
  if (result.status === "healthy") {
    patch.last_success_at = now;
    patch.consecutive_failures = 0;
  } else {
    patch.last_failure_at = now;
    const { data: current } = await admin.from("ops_services").select("consecutive_failures").eq("service_key", serviceKey).maybeSingle();
    patch.consecutive_failures = Number(current?.consecutive_failures ?? 0) + 1;
  }
  const { error } = await admin.from("ops_services").update(patch).eq("service_key", serviceKey);
  if (error) console.error("ops_service_state_write_failed", { service_key: serviceKey, code: error.code });
}

async function notifyAdmins(
  admin: ReturnType<typeof createClient>,
  incident: { title: string; summary: string; service_key: string },
) {
  const { data: admins, error } = await admin
    .from("profiles")
    .select("id")
    .eq("role", "super_admin")
    .eq("is_active", true);
  if (error || !admins?.length) return;

  const body = incident.summary + " · " + incident.service_key;
  await admin.from("notifications").insert(
    admins.map((profile) => ({
      user_id: profile.id,
      title: incident.title.slice(0, 120),
      body: body.slice(0, 500),
      kind: "system_alert",
    })),
  );
}

async function recordIncident(
  admin: ReturnType<typeof createClient>,
  serviceKey: string,
  result: CheckResult,
) {
  if (result.status === "healthy" || !result.fingerprint) {
    await admin.from("ops_incidents").update({
      state: "resolved",
      resolved_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      summary: "خزمەتگوزاری دووبارە بۆ دۆخی ئاسایی گەڕایەوە.",
    }).eq("service_key", serviceKey).neq("state", "resolved");
    return;
  }

  const severity = result.status === "failed" && ["shakh_site","supabase"].includes(serviceKey)
    ? "critical"
    : "warning";
  const { data: existing } = await admin
    .from("ops_incidents")
    .select("id,state,occurrences")
    .eq("service_key", serviceKey)
    .eq("fingerprint", result.fingerprint)
    .maybeSingle();

  const now = new Date().toISOString();
  let incidentId: string | null = null;
  let shouldNotify = false;
  if (!existing) {
    const { data, error } = await admin.from("ops_incidents").insert({
      service_key: serviceKey,
      fingerprint: result.fingerprint,
      severity,
      state: "open",
      title: serviceKey.toUpperCase() + ": " + (result.status === "unconfigured" ? "پێویستی بە ڕێکخستن هەیە" : "کێشەی خزمەتگوزاری"),
      summary: result.summary,
      recommended_action: result.recommendedAction ?? null,
      safe_details: result.safeDetails ?? {},
      first_seen_at: now,
      last_seen_at: now,
      occurrences: 1,
    }).select("id").single();
    if (!error) {
      incidentId = data.id;
      shouldNotify = true;
    }
  } else {
    incidentId = existing.id;
    const reopened = existing.state === "resolved";
    const { error } = await admin.from("ops_incidents").update({
      severity,
      state: reopened ? "open" : existing.state,
      summary: result.summary,
      recommended_action: result.recommendedAction ?? null,
      safe_details: result.safeDetails ?? {},
      first_seen_at: reopened ? now : undefined,
      last_seen_at: now,
      occurrences: reopened ? 1 : Number(existing.occurrences) + 1,
      acknowledged_by: reopened ? null : undefined,
      acknowledged_at: reopened ? null : undefined,
      resolved_by: reopened ? null : undefined,
      resolved_at: reopened ? null : undefined,
      updated_at: now,
    }).eq("id", existing.id);
    shouldNotify = reopened && !error;
  }

  if (shouldNotify && incidentId) {
    await notifyAdmins(admin, {
      title: serviceKey.toUpperCase() + ": " + (severity === "critical" ? "ئاگاداری فۆری" : "ئاگاداری خزمەتگوزاری"),
      summary: result.summary,
      service_key: serviceKey,
    });
  }
}

async function checkAndRecord(
  admin: ReturnType<typeof createClient>,
  serviceKey: string,
  check: () => Promise<CheckResult>,
) {
  let result: CheckResult;
  try {
    result = await check();
  } catch {
    result = {
      status: "degraded",
      summary: "پشکنینی خزمەتگوزاری بە هەڵەیەکی نەناسراو کۆتایی هات.",
      recommendedAction: "Logs و پەیوەندییەکانی خزمەتگوزاری بپشکنە.",
      safeDetails: { error_code: "unexpected_check_error" },
      fingerprint: "unexpected_check_error",
    };
  }
  await recordService(admin, serviceKey, result);
  await recordIncident(admin, serviceKey, result);
  return { service_key: serviceKey, ...result };
}

async function authenticateRequest(
  req: Request,
  admin: ReturnType<typeof createClient>,
): Promise<{ internal: boolean; userId: string | null }> {
  const monitorToken = req.headers.get("x-shakh-ops-auth")?.trim() ?? "";
  if (monitorToken) {
    const { data, error } = await admin.rpc("verify_shakh_ops_monitor_secret", {
      p_candidate: monitorToken,
    });
    if (!error && data === true) return { internal: true, userId: null };
  }

  const auth = req.headers.get("Authorization") ?? "";
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) return { internal: false, userId: null };
  const { data, error } = await admin.auth.getUser(match[1].trim());
  if (error || !data.user) return { internal: false, userId: null };

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("role,is_active")
    .eq("id", data.user.id)
    .maybeSingle();
  if (profileError || profile?.role !== "super_admin" || profile.is_active !== true) {
    return { internal: false, userId: null };
  }
  return { internal: false, userId: data.user.id };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin") ?? "";
  if (req.method === "OPTIONS") return json({ ok: true }, 200, origin);
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Monitor service configuration is incomplete" }, 503, origin);
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = asJson(await req.json());
  } catch {
    return json({ error: "Invalid JSON body" }, 400, origin);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { "X-Shakh-Ops-Agent": "1.0" } },
  });

  const identity = await authenticateRequest(req, admin);
  if (!identity.internal && !identity.userId) {
    return json({ error: "Unauthorized" }, 401, origin);
  }

  const source = identity.internal ? "scheduled_worker" : "super_admin_manual";
  if (!identity.internal && identity.userId) {
    const since = new Date(Date.now() - 30_000).toISOString();
    const { data: recent } = await admin
      .from("ops_actions")
      .select("id")
      .eq("actor_id", identity.userId)
      .eq("action_type", "manual_scan")
      .gte("started_at", since)
      .limit(1);
    if (recent?.length) return json({ error: "تکایە ٣٠ چرکە چاوەڕێ بکە پێش پشکنینی دووبارە." }, 429, origin);
  }

  const { data: settings, error: settingsError } = await admin
    .from("ops_agent_settings")
    .select("*")
    .eq("singleton", true)
    .single();
  if (settingsError || !settings) return json({ error: "Agent settings are unavailable" }, 503, origin);

  const now = new Date().toISOString();
  const runKey = "ops-cycle-" + crypto.randomUUID();
  await admin.from("ops_actions").insert({
    action_key: runKey,
    action_type: identity.internal ? "scheduled_monitor_cycle" : "manual_scan",
    status: "started",
    summary: identity.internal ? "دەوری چاودێری خۆکار دەستی پێکرد." : "سوپەر ئەدمین پشکنینی دەستی داوا کرد.",
    actor_type: identity.internal ? "system" : "admin",
    actor_id: identity.userId,
  });
  await admin.from("ops_agent_settings").update({
    last_run_at: now,
    last_heartbeat_at: now,
    last_run_status: "running",
    last_run_summary: "پشکنینی خزمەتگوزارییەکان لە جێبەجێکردندایە.",
    updated_at: now,
  }).eq("singleton", true);

  if (!settings.enabled && identity.internal) {
    const finished = new Date().toISOString();
    await admin.from("ops_agent_settings").update({
      last_heartbeat_at: finished,
      last_run_status: "warning",
      last_run_summary: "ئەجێنت ناچالاکە؛ دەوری خۆکار وەستا.",
      updated_at: finished,
    }).eq("singleton", true);
    await admin.from("ops_actions").update({
      status: "skipped",
      summary: "دەوری خۆکار بەهۆی ناچالاکبوونی ئەجێنت جێبەجێ نەکرا.",
      completed_at: finished,
    }).eq("action_key", runKey);
    return json({ ok: true, skipped: true, reason: "agent_disabled" }, 200, origin);
  }

  const allowRepair = settings.enabled === true && settings.auto_repair_enabled === true;
  const siteResult = await checkSite();
  const checks = await Promise.all([
    checkAndRecord(admin, "shakh_site", async () => siteResult),
    checkAndRecord(admin, "domain", async () => ({
      ...siteResult,
      summary: siteResult.status === "healthy" ? "Domain و SSL ـی daim-post.online بەردەستن." : "Domain یان SSL پەیوەندییەکی سەلامەتی نییە.",
      recommendedAction: siteResult.status === "healthy" ? undefined : "Domain، SSL و DNS لە Vercel/Registrar بپشکنە.",
      fingerprint: siteResult.status === "healthy" ? "" : "domain_tls_or_dns_failed",
      safeDetails: { ...siteResult.safeDetails, domain: "daim-post.online", tls_probe: true },
    })),
    checkAndRecord(admin, "supabase", () => checkSupabase(admin)),
    checkAndRecord(admin, "github", () => checkGithub(admin, allowRepair)),
    checkAndRecord(admin, "vercel", () => checkVercel(siteResult)),
    checkAndRecord(admin, "resend", () => checkResend()),
    checkAndRecord(admin, "push", () => checkPush(admin)),
  ]);

  const critical = checks.filter((item) => item.status === "failed").length;
  const warnings = checks.filter((item) => ["warning","degraded","unconfigured"].includes(item.status)).length;
  const runStatus = critical > 0 ? "failed" : warnings > 0 ? "warning" : "healthy";
  const summary = checks.filter((item) => item.status === "healthy").length + " healthy · " + warnings + " warning · " + critical + " failed";
  const finished = new Date().toISOString();

  await admin.from("ops_agent_settings").update({
    last_heartbeat_at: finished,
    last_run_status: runStatus,
    last_run_summary: summary,
    updated_at: finished,
  }).eq("singleton", true);

  await admin.from("ops_actions").update({
    status: "succeeded",
    summary: "کۆتایی دەوری چاودێری: " + summary + ".",
    safe_result: { services_checked: checks.length, healthy: checks.filter((x) => x.status === "healthy").length, warnings, critical },
    completed_at: finished,
  }).eq("action_key", runKey);

  return json({
    ok: true,
    source,
    agent_enabled: settings.enabled,
    auto_repair_enabled: allowRepair,
    run_status: runStatus,
    summary,
    checks,
    checked_at: finished,
  }, 200, origin);
});
