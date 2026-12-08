import "server-only";

function forbidden(code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status: 403 });
}

export function requireSameOrigin(request: Request): Response | null {
  const origin = request.headers.get("origin");

  if (!origin) {
    return forbidden("ORIGIN_REQUIRED", "Header Origin wajib dikirim.");
  }

  let parsedOrigin: URL;

  try {
    parsedOrigin = new URL(origin);
  } catch {
    return forbidden("INVALID_ORIGIN", "Header Origin tidak valid.");
  }

  const requestOrigin = new URL(request.url).origin;

  if (parsedOrigin.origin !== requestOrigin) {
    return forbidden(
      "CROSS_ORIGIN_REQUEST",
      "Permintaan lintas origin ditolak.",
    );
  }

  const secFetchSite = request.headers.get("sec-fetch-site");

  if (secFetchSite !== null && secFetchSite !== "same-origin") {
    return forbidden("CROSS_SITE_REQUEST", "Permintaan lintas situs ditolak.");
  }

  return null;
}
