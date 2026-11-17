import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import { deleteProduct, getProductById, updateProduct } from "@/lib/product-store";
import { productSchema } from "@/lib/product-schema";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  const denied = await requireApiAdmin();

  if (denied) {
    return denied;
  }

  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body harus berupa JSON yang valid" }, { status: 400 });
  }

  const parsed = productSchema.partial().safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  if (Object.keys(parsed.data).length === 0) {
    return NextResponse.json({ error: "Body tidak boleh kosong" }, { status: 400 });
  }

  try {
    const existing = await getProductById(id);

    if (!existing) {
      return NextResponse.json({ error: "Produk tidak ditemukan" }, { status: 404 });
    }

    const updated = await updateProduct(id, {
      name: existing.name,
      description: existing.description,
      price: existing.price,
      category: existing.category,
      ...parsed.data,
    });

    if (!updated) {
      return NextResponse.json({ error: "Produk tidak ditemukan" }, { status: 404 });
    }

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Gagal memperbarui produk:", error);
    return NextResponse.json({ error: "Terjadi kesalahan pada server." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const denied = await requireApiAdmin();

  if (denied) {
    return denied;
  }

  const { id } = await params;

  try {
    const deleted = await deleteProduct(id);

    if (!deleted) {
      return NextResponse.json({ error: "Produk tidak ditemukan" }, { status: 404 });
    }

    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Gagal menghapus produk:", error);
    return NextResponse.json({ error: "Terjadi kesalahan pada server." }, { status: 500 });
  }
}
