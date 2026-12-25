import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  // 标题由 Gugugu 组件按计数渲染 <title>（React 19 会提升到 <head>）
  description: "点一下，咕一声。珠颈斑鸠咕咕咕。",
  icons: { icon: [{ url: "/assets/dove-1.webp", type: "image/webp" }] },
};

export const viewport: Viewport = {
  themeColor: "#f1ebdd",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
