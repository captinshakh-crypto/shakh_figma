export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const buildVersion =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.GITHUB_SHA ||
    "local";

  return new Response(
    `self.__SHAKH_BUILD_VERSION__ = ${JSON.stringify(buildVersion)};`,
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "Content-Type": "application/javascript; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
