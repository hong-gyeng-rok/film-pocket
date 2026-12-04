import type { Metadata, Viewport } from "next";
import { ServiceWorkerRegister } from "@/components/service-worker-register";
import { SettingsBridge } from "@/components/settings-bridge";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "필름포켓",
    template: "%s · 필름포켓",
  },
  description: "주머니에 넣는 스물일곱 개의 작은 게임. 설치하면 오프라인에서도 열려요.",
  applicationName: "필름포켓",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "필름포켓",
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  themeColor: "#9BBC0F",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>
        <SettingsBridge />
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}
