import type { Metadata } from "next";
import { connection } from "next/server";
import "./globals.css";
import SiteHeader from "@/components/SiteHeader";
import TrpcProvider from "@/components/TrpcProvider";

export const metadata: Metadata = {
  title: "UMKM Digital Store",
  description: "Katalog digital produk UMKM lokal.",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();

  return (
    <html lang="id">
      <body>
        <TrpcProvider>
          <SiteHeader />
          {children}
        </TrpcProvider>
      </body>
    </html>
  );
}
