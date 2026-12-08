import ProductForm from "@/components/products/ProductForm";
import { requireAdmin } from "@/lib/auth-guard";

export default async function NewProductPage() {
  await requireAdmin();

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">Tambah Produk</h1>
      <ProductForm />
    </main>
  );
}
