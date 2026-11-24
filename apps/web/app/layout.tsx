import type { Metadata } from "next";
import { Geist, JetBrains_Mono, Noto_Sans_Thai } from "next/font/google";
import { Providers } from "./_components/provider";
import "./globals.css";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  variable: "--font-thai",
  display: "swap",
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
      className={`${geistSans.variable} ${jetbrainsMono.variable} ${notoSansThai.variable}`}
    >
      <body className="min-h-screen bg-background text-foreground flex selection:bg-primary/15 selection:text-primary antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
