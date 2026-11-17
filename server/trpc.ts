import { initTRPC, TRPCError } from "@trpc/server";
import type { Session } from "next-auth";

export type TrpcContext = { session: Session | null };

const t = initTRPC.context<TrpcContext>().create();

export const router = t.router;
export const publicProcedure = t.procedure;

export const adminProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.session?.user) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Anda harus login untuk melakukan tindakan ini.",
    });
  }

  if (ctx.session.user.role !== "admin") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Anda tidak memiliki izin untuk tindakan ini.",
    });
  }

  return next({ ctx: { session: ctx.session } });
});
