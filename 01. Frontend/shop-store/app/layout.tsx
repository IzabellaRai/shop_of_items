import type { Metadata } from "next";
import "@fontsource-variable/golos-text";
import "./globals.css";

export const metadata: Metadata = {
  title: "Сделайка — наборы и инструкции для творчества",
  description: "Наборы с материалами, пошаговые инструкции и идеи для творчества от независимых авторов.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
