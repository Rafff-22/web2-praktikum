import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { productRouter } from "@/server/routers/product";
import { auth } from "@/auth";

export const runtime = "nodejs";

const handler = (req: Request) =>
  fetchRequestHandler({
    endpoint: "/api/trpc",
    req,
    router: productRouter,
    createContext: async () => ({ session: await auth() }),
  });

export { handler as GET, handler as POST };
