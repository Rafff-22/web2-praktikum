import Link from "next/link";
import LogoutButton from "@/components/LogoutButton";
import { requireUser } from "@/lib/auth-guard";

export default async function AkunPage() {
  const session = await requireUser();

  return (
    <main className="mx-auto max-w-2xl px-6 py-12 text-slate-900 dark:text-slate-100">
      <h1 className="text-2xl font-bold">Akun Pengguna</h1>

      <div className="mt-6 space-y-3 rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
        <p>
          <span className="font-semibold">Nama:</span> {session.user.name ?? "-"}
        </p>
        <p>
          <span className="font-semibold">Email:</span> {session.user.email ?? "-"}
        </p>
        <p>
          <span className="font-semibold">Peran:</span> {session.user.role}
        </p>
      </div>

      {session.user.role === "admin" ? (
        <div className="mt-4 space-y-3">
          <p className="text-slate-700 dark:text-slate-300">
            Anda memiliki hak untuk mengelola produk.
          </p>
          <Link
            href="/produk/new"
            className="inline-block rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Tambah produk
          </Link>
        </div>
      ) : null}

      <div className="mt-6">
        <LogoutButton />
      </div>
    </main>
  );
}
