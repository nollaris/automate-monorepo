import type { Metadata } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import { Providers } from "@/providers/app-providers";
import "./globals.css";
import { cn } from "@repo/ui/lib/utils";

const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: {
    template: "%s | Automate Monorepo",
    default: "Automate Monorepo",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      suppressHydrationWarning
      className={cn(notoSansThai.variable, "font-sans antialiased")}
    >
      <body className="min-h-svh bg-background text-foreground flex selection:bg-primary/15 selection:text-primary antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
