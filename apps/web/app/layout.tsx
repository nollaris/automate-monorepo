import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Providers } from "@/components/Providers";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "AccessOps IAM | Enterprise Cloud Access Governance",
  description: "Enterprise Cloud Access Governance & Automated Provisioning System",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" suppressHydrationWarning className={inter.className}>
      <body className="min-h-screen text-slate-800 dark:text-slate-100 flex selection:bg-blue-100 selection:text-blue-900 antialiased bg-[#f8fafc] dark:bg-[#0b0f19]">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
