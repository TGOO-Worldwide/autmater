"use client";

import { useEffect, useRef, useState } from "react";
import NumberFlow from "@number-flow/react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { CARD_COUNT, CardEngine, GROUPINGS, HERO_COUNTS, type HeroCounts } from "./engine";
import s from "./landing.module.css";

type Phase = "running" | "sorted" | "scattered";

const STATUS: Record<Phase, string> = {
  running: `A analisar ${CARD_COUNT} novos leads…`,
  sorted: `${CARD_COUNT} leads organizados`,
  scattered: `${CARD_COUNT} novos leads na fila`,
};

const TABS = ["Por prioridade", "Por canal", "Por dia"] as const;

const AGENTS = [
  { name: "Agente de Vendas", role: "Qualificação de leads" },
  { name: "Agente de Suporte", role: "Atendimento ao cliente" },
  { name: "Agente de Dados", role: "Análise de informação" },
];

const HIGHLIGHTS = [
  "Atendimento automatizado",
  "Integração com as tuas ferramentas",
  "Tarefas executadas 24/7",
  "Agentes personalizados",
];

function Logo() {
  return (
    <span className={s.logo}>
      <span className={s.logoMark} aria-hidden>
        A
      </span>
      AUTMATER
    </span>
  );
}

export default function Landing({ commit }: { commit?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<CardEngine | null>(null);
  const headerRef = useRef<HTMLElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const heroAnchorRef = useRef<HTMLDivElement>(null);
  const featuresRef = useRef<HTMLElement>(null);
  const visualRef = useRef<HTMLDivElement>(null);
  const block2Ref = useRef<HTMLHeadingElement>(null);
  const block3Ref = useRef<HTMLHeadingElement>(null);
  const creamRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);

  const [phase, setPhase] = useState<Phase>("running");
  const [counts, setCounts] = useState<HeroCounts>([0, 0, 0]);
  const [mode, setMode] = useState(0);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new CardEngine(canvas, {
      onHeroProgress: (c, done) => {
        setCounts(c);
        if (done) setPhase((p) => (p === "running" ? "sorted" : p));
      },
    });
    engineRef.current = engine;
    engine.setAnchor("hero", heroAnchorRef.current);
    engine.setAnchor("features", visualRef.current);
    engine.setAnchor("timeline", trackRef.current);
    engine.setAnchor("deck", deckRef.current);
    engine.setTriggers([
      { el: heroRef.current, target: "hero" },
      { el: featuresRef.current, target: "clock" },
      { el: block2Ref.current, target: "funnel" },
      { el: block3Ref.current, target: "priority" },
      { el: creamRef.current, target: "timeline" },
      { el: ctaRef.current, target: "deck" },
    ]);
    engine.start();
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setGroupMode(mode);
  }, [mode]);

  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setNow(d);
      engineRef.current?.setNowHours(d.getHours() + d.getMinutes() / 60);
    };
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);

  // O menu inverte as cores conforme a secção que está por baixo dele.
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const header = headerRef.current;
      if (!header) return;
      const y = header.offsetHeight / 2;
      const sections = document.querySelectorAll<HTMLElement>("[data-theme-section]");
      for (const sec of sections) {
        const r = sec.getBoundingClientRect();
        if (r.top <= y && r.bottom > y) {
          header.dataset.theme = sec.dataset.themeSection;
          break;
        }
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  const onAction = () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (phase === "scattered") {
      engine.execute();
      setPhase("running");
    } else {
      engine.shuffle();
      setCounts([0, 0, 0]);
      setPhase("scattered");
    }
  };

  const nowH = now ? now.getHours() + now.getMinutes() / 60 : null;
  const nowLabel = now
    ? `Agora, ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
    : "";

  return (
    <MotionConfig reducedMotion="user">
      <div className={s.page}>
        <canvas ref={canvasRef} className={s.canvas} aria-hidden />

        <header ref={headerRef} className={s.header} data-theme="orange">
          <div className={`${s.wrap} ${s.headerInner}`}>
            <a href="#topo" className={s.logoLink} aria-label="AUTMATER, início">
              <Logo />
            </a>
            <nav className={s.nav} aria-label="Principal">
              <a href="#solucoes">Soluções</a>
              <a href="#colaborador">Como funciona</a>
              <a href="#contacto">Contacto</a>
            </nav>
            <a href="#contacto" className={`${s.btn} ${s.headerBtn}`}>
              Começar agora
            </a>
          </div>
        </header>

        <main className={s.main}>
          {/* ---------- Hero ---------- */}
          <section id="topo" ref={heroRef} className={`${s.section} ${s.hero}`} data-theme-section="orange">
            <div className={s.wrap}>
              <h1 className={`${s.display} ${s.heroTitle} ${s.enterLead}`}>
                Agentes de IA que trabalham por&nbsp;ti.
              </h1>
              <div className={s.heroGrid}>
                <div className={`${s.heroCopy} ${s.enterSupport}`}>
                  <p className={s.heroKicker}>Inteligência artificial à medida do teu negócio.</p>
                  <p className={s.heroText}>
                    Automatiza processos, atendimento e tarefas repetitivas com agentes inteligentes criados
                    para o teu negócio.
                  </p>
                  <div className={s.ctaRow}>
                    <a href="#contacto" className={`${s.btn} ${s.btnInk}`}>
                      Criar o meu agente
                    </a>
                    <a href="#solucoes" className={s.textLink}>
                      Conhecer soluções <span aria-hidden>→</span>
                    </a>
                  </div>
                </div>

                <div className={s.heroDemo}>
                  <div ref={heroAnchorRef} className={s.heroAnchor} aria-hidden />
                  <dl className={s.counters}>
                    {(["Qualificados", "Em análise", "Descartados"] as const).map((label, g) => (
                      <div key={label} className={s.counter} data-group={g}>
                        <dt>{label}</dt>
                        <dd>
                          <NumberFlow value={counts[g]} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <div className={s.taskBar}>
                    <span className={s.taskMark} aria-hidden>
                      A
                    </span>
                    <div className={s.taskText}>
                      <p>Analisa os novos leads e organiza os mais qualificados.</p>
                      <p className={s.taskStatus} aria-live="polite">
                        <AnimatePresence mode="popLayout" initial={false}>
                          <motion.span
                            key={phase}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                          >
                            {STATUS[phase]}
                          </motion.span>
                        </AnimatePresence>
                      </p>
                    </div>
                    <button type="button" className={`${s.btn} ${s.btnOrange}`} onClick={onAction}>
                      {phase === "scattered" ? "Executar" : "Embaralhar"}
                    </button>
                  </div>
                  <p className={s.srOnly}>
                    Demonstração: {HERO_COUNTS[0]} leads qualificados, {HERO_COUNTS[1]} em análise e{" "}
                    {HERO_COUNTS[2]} descartados.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* ---------- Secção escura ---------- */}
          <section id="solucoes" ref={featuresRef} className={`${s.section} ${s.dark}`} data-theme-section="dark">
            <div className={s.wrap}>
              <div className={s.intro}>
                <h2 className={`${s.display} ${s.sectionTitle}`}>
                  Automatiza o trabalho. <span className={s.dim}>Foca-te no que importa.</span>
                </h2>
                <p className={s.introText}>
                  Criamos agentes inteligentes capazes de executar tarefas, atender clientes e ligar as
                  diferentes partes da tua operação.
                </p>
              </div>

              <div className={s.featureGrid}>
                <div className={s.featureVisual}>
                  <div ref={visualRef} className={s.featureAnchor} aria-hidden />
                </div>
                <div className={s.blocks}>
                  <div className={s.block}>
                    <h3 className={s.blockTitle}>Atendimento inteligente</h3>
                    <p>Agentes disponíveis 24 horas para responder a clientes, esclarecer dúvidas e fazer atendimentos.</p>
                    <a href="#contacto" className={s.textLink}>
                      Automatizar o meu atendimento <span aria-hidden>→</span>
                    </a>
                  </div>
                  <div className={s.block}>
                    <h3 ref={block2Ref} className={s.blockTitle}>
                      Automação de processos
                    </h3>
                    <p>Elimina tarefas repetitivas e deixa a IA tratar dos processos operacionais da tua empresa.</p>
                    <a href="#contacto" className={s.textLink}>
                      Automatizar um processo <span aria-hidden>→</span>
                    </a>
                  </div>
                  <div className={s.block}>
                    <h3 ref={block3Ref} className={s.blockTitle}>
                      Agentes personalizados
                    </h3>
                    <p>
                      Desenvolvemos agentes treinados para perceber as tuas regras, a tua informação e as tuas
                      necessidades específicas.
                    </p>
                    <div className={s.tabs} role="group" aria-label="Organizar leads">
                      {TABS.map((label, i) => (
                        <button
                          key={label}
                          type="button"
                          className={s.tab}
                          aria-pressed={mode === i}
                          onClick={() => setMode(i)}
                        >
                          {mode === i && (
                            <motion.span
                              layoutId="tab-pill"
                              className={s.tabPill}
                              transition={{ type: "spring", duration: 0.3, bounce: 0.12 }}
                            />
                          )}
                          <span className={s.tabLabel}>{label}</span>
                        </button>
                      ))}
                    </div>
                    <p className={s.srOnly}>Grupos atuais: {GROUPINGS[mode].labels.join(", ")}.</p>
                    <a href="#contacto" className={s.textLink}>
                      Criar com as minhas regras <span aria-hidden>→</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ---------- Secção creme ---------- */}
          <section id="colaborador" ref={creamRef} className={`${s.section} ${s.cream}`} data-theme-section="cream">
            <div className={s.wrap}>
              <div className={s.creamHead}>
                <h2 className={`${s.display} ${s.sectionTitle}`}>
                  Um novo colaborador. <span className={s.dim}>Só que movido por IA.</span>
                </h2>
                <div className={s.creamAside}>
                  <p>
                    Os teus agentes acedem a informação, analisam dados, executam ações e trabalham integrados com
                    as ferramentas que a tua empresa já usa.
                  </p>
                  <a href="#contacto" className={`${s.btn} ${s.btnInk}`}>
                    Quero automatizar
                  </a>
                </div>
              </div>

              <div className={s.timeline}>
                <div className={s.tlHead}>
                  <span className={s.tlTitle}>Os teus agentes</span>
                  <div className={s.tlHours} aria-hidden>
                    {[0, 6, 12, 18, 24].map((h) => (
                      <span key={h} style={{ left: `${(h / 24) * 100}%` }}>
                        {h}h
                      </span>
                    ))}
                  </div>
                  <span className={s.online}>Online</span>
                </div>
                {AGENTS.map((a, i) => (
                  <div key={a.name} className={s.tlRow} style={{ gridRow: i + 2 }}>
                    <div className={s.tlAgent}>
                      <strong>{a.name}</strong>
                      <span>{a.role}</span>
                    </div>
                    <span className={s.active}>Ativo</span>
                  </div>
                ))}
                <div ref={trackRef} className={s.tlTrack} aria-hidden>
                  <div className={s.business} style={{ left: `${(9 / 24) * 100}%`, width: `${(9 / 24) * 100}%` }}>
                    <span>Horário comercial</span>
                  </div>
                  {nowH !== null && (
                    <div className={s.nowLine} style={{ left: `${(nowH / 24) * 100}%` }}>
                      {/* Perto das 0h ou das 24h a etiqueta encosta-se à linha em vez de sair da grelha. */}
                      <span data-edge={nowH < 2.5 ? "start" : nowH > 21.5 ? "end" : undefined}>{nowLabel}</span>
                    </div>
                  )}
                </div>
              </div>

              <ul className={s.highlights}>
                {HIGHLIGHTS.map((h) => (
                  <li key={h}>
                    <span aria-hidden />
                    {h}
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* ---------- CTA final ---------- */}
          <section id="contacto" ref={ctaRef} className={`${s.section} ${s.cta}`} data-theme-section="orange">
            <div className={`${s.wrap} ${s.ctaGrid}`}>
              <div>
                <h2 className={`${s.display} ${s.sectionTitle}`}>Pronto para pôr a IA a trabalhar?</h2>
                <p className={s.ctaText}>
                  Conta-nos o que precisas de automatizar e descobre como um agente de IA pode transformar a tua
                  operação.
                </p>
                <a href="#contacto" className={`${s.btn} ${s.btnInk} ${s.btnLarge}`}>
                  Falar com um especialista <span aria-hidden>→</span>
                </a>
              </div>
              <div ref={deckRef} className={s.deckAnchor} aria-hidden />
            </div>
          </section>
        </main>

        <footer className={s.footer} data-theme-section="dark">
          <div className={`${s.wrap} ${s.footerInner}`}>
            <Logo />
            <p>© 2026 AUTMATER. Todos os direitos reservados.</p>
            {commit && <p className={s.commit}>Versão {commit}</p>}
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
