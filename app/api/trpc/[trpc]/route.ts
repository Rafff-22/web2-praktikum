import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { productRouter } from "@/server/routers/product";
import { auth } from "@/auth";
import { requireSameOrigin } from "@/lib/request-security";

export const runtime = "nodejs";

const handler = (req: Request) =>
  fetchRequestHandler({
    endpoint: "/api/trpc",
    req,
    router: productRouter,
    createContext: async () => ({ session: await auth() }),
  });

async function postHandler(request: Request) {
  const originError = requireSameOrigin(request);

  if (originError) {
    return originError;
  }

  return handler(request);
}

export { handler as GET, postHandler as POST };
