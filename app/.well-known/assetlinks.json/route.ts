export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const packageNamePattern = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/;
const fingerprintPattern = /^(?:[A-Fa-f0-9]{2}:){31}[A-Fa-f0-9]{2}$/;

function unavailable(message: string, status = 503) {
  return new Response(message, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET() {
  const packageName = process.env.ANDROID_APP_PACKAGE_NAME?.trim() ?? "";
  const fingerprints = (process.env.ANDROID_PLAY_APP_SIGNING_SHA256 ?? "")
    .split(/[\r\n,]+/)
    .map((value) => value.trim().toUpperCase())
    .filter(Boolean);

  // Never publish a template or guessed package/certificate values as valid
  // Digital Asset Links metadata.
  if (!packageName || fingerprints.length === 0) {
    return unavailable("Digital Asset Links is not configured.", 503);
  }

  if (!packageNamePattern.test(packageName)) {
    return unavailable("ANDROID_APP_PACKAGE_NAME is invalid.", 500);
  }

  if (fingerprints.some((fingerprint) => !fingerprintPattern.test(fingerprint))) {
    return unavailable("ANDROID_PLAY_APP_SIGNING_SHA256 must contain colon-separated SHA-256 fingerprints.", 500);
  }

  const payload = [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: packageName,
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ];

  return Response.json(payload, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
