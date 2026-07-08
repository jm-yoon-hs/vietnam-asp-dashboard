import "./globals.css";

export const metadata = {
  title: "EOL ASP Erosion 대시보드 · 베트남 가전",
  description: "Seg별 브랜드 ASP 시계열 하락(Erosion) 분석 대시보드",
};

export default function RootLayout({ children }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
