import { NextResponse } from "next/server";
import { createProduct, getProducts } from "@/lib/product-store";
import { productSchema } from "@/lib/product-schema";
import { requireApiAdmin } from "@/lib/api-auth";
import { apiError } from "@/lib/api-response";
import { requireSameOrigin } from "@/lib/request-security";

export const runtime = "nodejs";

export async function GET() {
  try {
    const products = await getProducts();
    return NextResponse.json(products);
  } catch (error) {
    console.error("Gagal membaca produk:", error);
    return apiError(500, "INTERNAL_ERROR", "Terjadi kesalahan pada server.");
  }
}

export async function POST(request: Request) {
  const originError = requireSameOrigin(request);

  if (originError) {
    return originError;
  }

  const denied = await requireApiAdmin();

  if (denied) {
    return denied;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Body harus berupa JSON yang valid.");
  }

  const parsed = productSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Data produk tidak valid.", {
      fieldErrors: parsed.error.flatten().fieldErrors,
    });
  }

  try {
    const newProduct = await createProduct(parsed.data);
    return NextResponse.json(newProduct, { status: 201 });
  } catch (error) {
    console.error("Gagal menyimpan produk:", error);
    return apiError(500, "INTERNAL_ERROR", "Terjadi kesalahan pada server.");
  }
}
