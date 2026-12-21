import { Fraunces, Inter } from "next/font/google";
import "./globals.css";
import MetaPixel from "@/components/MetaPixel";
import { pixelConfig } from "@/lib/pixel";

const display = Fraunces({ subsets: ["latin"], variable: "--font-display", style: ["normal", "italic"], axes: ["opsz"] });
const sans = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata = {
  title: "Analu · Garimpo Society: achados e promoções",
  description: "Oi, eu sou a Analu. Achados e promoções no meu grupo do WhatsApp e no Instagram.",
};

export const viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }) {
  const px = pixelConfig();
  return (
    <html lang="pt-BR" className={`${display.variable} ${sans.variable}`}>
      <body>{children}{px && <MetaPixel id={px.id} />}</body>
    </html>
  );
}
