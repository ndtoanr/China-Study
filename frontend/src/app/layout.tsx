import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro, Noto_Sans_SC, Noto_Serif_SC } from "next/font/google";
import "./globals.css";
import { HanLoProvider } from "@/lib/store";
import { AppShell } from "@/components/AppShell";

const vnFont = Be_Vietnam_Pro({
  variable: "--font-vn",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
});

const zhSans = Noto_Sans_SC({
  variable: "--font-zh-sans",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

const zhSerif = Noto_Serif_SC({
  variable: "--font-zh-serif",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF7F2" },
    { media: "(prefers-color-scheme: dark)", color: "#121110" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "HánLộ (汉路) — Tự học tiếng Trung HSK 1–4",
  description:
    "Ứng dụng tự học tiếng Trung miễn phí trên iPhone: nhập giáo trình PDF & MP3 ZIP, tự tách bài học bằng Gemini AI, Flashcard SRS và luyện viết chữ Hán.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "HánLộ",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      className={`${vnFont.variable} ${zhSans.variable} ${zhSerif.variable}`}
    >
      <body className="antialiased">
        <HanLoProvider>
          <AppShell>{children}</AppShell>
        </HanLoProvider>
      </body>
    </html>
  );
}
