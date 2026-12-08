// Links to "/" are plain anchors: a full load keeps this page's global stylesheet out of the app.
/* eslint-disable @next/next/no-html-link-for-pages */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Atkinson_Hyperlegible_Mono } from "next/font/google";
import { DemoSwitcher } from "./DemoSwitcher";
import { LiveBoard } from "./LiveBoard";
import { SignupForm } from "./SignupForm";
import "./welcome.css";

const monoFont = Atkinson_Hyperlegible_Mono({ variable: "--font-outlier", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "Kanban Studio, the board you can ask to move cards",
  description: "Kanban boards with an assistant that creates, edits and moves cards for you.",
};

// Stroke icons on a 24 px grid, decorative beside their headings.
const icon = (path: ReactNode) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {path}
  </svg>
);

const facts = [
  {
    tone: "purple",
    icon: icon(<><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>),
    q: "Can anyone else open my boards?",
    a: "No. Every other account gets a not-found error.",
  },
  {
    tone: "yellow",
    icon: icon(<><path d="M12 3v3M12 18v3M3 12h3M18 12h3" /><circle cx="12" cy="12" r="4" /></>),
    q: "What if I edit while it answers?",
    a: "Your edit wins, and the sidebar asks you to send again.",
  },
  {
    tone: "blue",
    icon: icon(<><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M9 9h6v6H9z" /><path d="M9 2v2M15 2v2M9 20v2M15 20v2M2 9h2M2 15h2M20 9h2M20 15h2" /></>),
    q: "Which model answers?",
    a: (
      <>
        <code>qwen3:14b</code> on your own Ollama, or <code>openai/gpt-oss-120b</code> with{" "}
        <code>AI_PROVIDER=openrouter</code>.
      </>
    ),
  },
  {
    tone: "gray",
    icon: icon(<><ellipse cx="12" cy="6" rx="8" ry="3" /><path d="M4 6v12c0 1.66 3.58 3 8 3s8-1.34 8-3V6" /><path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" /></>),
    q: "Where are my boards kept?",
    a: "In one SQLite file on a named Docker volume, on your machine.",
  },
];

export default function WelcomePage() {
  return (
    <div className={`welcome ${monoFont.variable}`}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="slab">
        <div className="container slab__row">
          <a className="wordmark" href="/welcome/" aria-label="Kanban Studio, home">
            <span className="mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4"
                strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <path d="M9 3v18M15 3v18" />
              </svg>
            </span>
            Kanban Studio
          </a>
          <nav aria-label="Page">
            <a href="#demo">See it work</a>
            <a href="#facts">Questions</a>
            <a href="#run">Run it</a>
            <a className="btn btn--quiet" href="/">
              Sign in
            </a>
          </nav>
        </div>
      </header>

      <main id="main">
        <section className="hero" aria-labelledby="hero-title">
          <div className="container hero__grid">
            <div className="hero__text">
              <p className="eyebrow">
                <span className="eyebrow__dot" aria-hidden="true" />
                Kanban boards with an assistant built in
              </p>
              <h1 id="hero-title">
                Tell the board <span className="shine">what changed.</span>
              </h1>
              <p className="lead">Drag cards, or ask the assistant to create, edit and move them.</p>
              <ul className="proof">
                <li>One Docker container</li>
                <li>Your own Ollama model</li>
                <li>Private boards per account</li>
              </ul>
            </div>
            <SignupForm />
          </div>
          <div className="container stage">
            <LiveBoard />
          </div>
        </section>

        <section id="demo" className="demo" aria-labelledby="demo-title">
          <div className="container">
            <div className="head head--center">
              <p className="kicker">The real thing</p>
              <h2 id="demo-title">What does the assistant do?</h2>
              <p className="lead">It reads the open board, then saves every change in one go.</p>
            </div>
            <DemoSwitcher />
          </div>
        </section>

        <section id="facts" className="faq" aria-labelledby="faq-title">
          <div className="container">
            <div className="head">
              <p className="kicker">Before you start</p>
              <h2 id="faq-title">What should I know first?</h2>
            </div>
            <dl className="bento">
              {facts.map(({ tone, icon: glyph, q, a }) => (
                <div className={`tile tile--${tone}`} key={q}>
                  <span className="tile__icon">{glyph}</span>
                  <dt>{q}</dt>
                  <dd>{a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="run" className="run" aria-labelledby="run-title">
          <div className="container">
            <div className="head">
              <p className="kicker">Self-hosted</p>
              <h2 id="run-title">Can I run it myself?</h2>
              <p className="lead">Yes. One Docker container, with the data kept on a named volume.</p>
            </div>
            <div className="run__panels">
              <figure className="term">
                <figcaption>
                  <span className="term__dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  Windows, from the project folder
                </figcaption>
                <pre>
                  <span className="term__prompt" aria-hidden="true">PS&gt;</span>
                  <code>.\scripts\start.ps1</code>
                </pre>
              </figure>
              <figure className="term">
                <figcaption>
                  <span className="term__dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  macOS and Linux
                </figcaption>
                <pre>
                  <span className="term__prompt" aria-hidden="true">$</span>
                  <code>sh scripts/start.sh</code>
                </pre>
              </figure>
            </div>
            <p className="run__then">
              Then open <code>http://127.0.0.1:8000</code> and sign in with the demo account, <code>user</code> and{" "}
              <code>password</code>.
            </p>
          </div>
        </section>
      </main>

      <footer className="foot">
        <div className="container">
          <p className="foot__line">
            Your boards live in <span className="shine">one SQLite file</span> on your machine.
          </p>
          <div className="foot__cta">
            <a className="btn btn--action btn--inline" href="#signup">
              Create an account
            </a>
            <a className="btn btn--quiet" href="/">
              Sign in
            </a>
          </div>
          <nav className="foot__links" aria-label="Footer">
            <a href="#demo">See it work</a>
            <a href="#facts">Questions</a>
            <a href="#run">Run it</a>
          </nav>
          <p className="foot__giant" aria-hidden="true">
            Kanban Studio
          </p>
        </div>
      </footer>
    </div>
  );
}
