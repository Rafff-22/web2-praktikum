import Link from "next/link";

export default function AksesDitolakPage() {
  return (
    <main className="mx-auto max-w-xl px-6 py-16 text-slate-900 dark:text-slate-100">
      <h1 className="text-2xl font-bold">Akses Ditolak</h1>

      <p className="mt-3 text-slate-600 dark:text-slate-300">
        Akun Anda tidak memiliki izin untuk melakukan tindakan tersebut.
      </p>

      <Link
        href="/akun"
        className="mt-6 inline-block rounded bg-blue-700 px-4 py-2 text-white hover:bg-blue-800"
      >
        Kembali ke Akun
      </Link>
    </main>
  );
}
