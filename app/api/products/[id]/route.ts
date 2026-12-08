import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import { apiError } from "@/lib/api-response";
import { deleteProduct, getProductById, updateProduct } from "@/lib/product-store";
import { productSchema } from "@/lib/product-schema";
import { requireSameOrigin } from "@/lib/request-security";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  const { id } = await params;

  try {
    const product = await getProductById(id);

    if (!product) {
      return apiError(404, "PRODUCT_NOT_FOUND", "Produk tidak ditemukan.");
    }

    return NextResponse.json(product);
  } catch (error) {
    console.error("Gagal membaca produk:", error);
    return apiError(500, "INTERNAL_ERROR", "Terjadi kesalahan pada server.");
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const originError = requireSameOrigin(request);

  if (originError) {
    return originError;
  }

  const denied = await requireApiAdmin();

  if (denied) {
    return denied;
  }

  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Body harus berupa JSON yang valid.");
  }

  const parsed = productSchema.partial().safeParse(body);

  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Data produk tidak valid.", {
      fieldErrors: parsed.error.flatten().fieldErrors,
    });
  }

  if (Object.keys(parsed.data).length === 0) {
    return apiError(400, "VALIDATION_ERROR", "Body tidak boleh kosong.");
  }

  try {
    const existing = await getProductById(id);

    if (!existing) {
      return apiError(404, "PRODUCT_NOT_FOUND", "Produk tidak ditemukan.");
    }

    const updated = await updateProduct(id, {
      name: existing.name,
      description: existing.description,
      price: existing.price,
      category: existing.category,
      ...parsed.data,
    });

    if (!updated) {
      return apiError(404, "PRODUCT_NOT_FOUND", "Produk tidak ditemukan.");
    }

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Gagal memperbarui produk:", error);
    return apiError(500, "INTERNAL_ERROR", "Terjadi kesalahan pada server.");
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const originError = requireSameOrigin(request);

  if (originError) {
    return originError;
  }

  const denied = await requireApiAdmin();

  if (denied) {
    return denied;
  }

  const { id } = await params;

  try {
    const deleted = await deleteProduct(id);

    if (!deleted) {
      return apiError(404, "PRODUCT_NOT_FOUND", "Produk tidak ditemukan.");
    }

    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Gagal menghapus produk:", error);
    return apiError(500, "INTERNAL_ERROR", "Terjadi kesalahan pada server.");
  }
}
