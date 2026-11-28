import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import Landing from "@/components/landing/Landing";

// O rodapé mostra o commit publicado (SOURCE_COMMIT), lido em runtime.
export const dynamic = "force-dynamic";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AUTMATER — Agentes de IA que trabalham por ti",
  description:
    "Automatiza processos, atendimento e tarefas repetitivas com agentes de IA criados à medida do teu negócio.",
};

// Só para esta página: o /relatorio continua com o viewport por omissão.
// viewport-fit=cover deixa o laranja chegar à zona do notch; o menu compensa com safe-area.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ff6b00",
};

export default function Home() {
  const commit = process.env.SOURCE_COMMIT?.slice(0, 7);
  return (
    <div className={archivo.variable}>
      <Landing commit={commit} />
    </div>
  );
}
