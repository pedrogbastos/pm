// Links to "/" are plain anchors: a full load keeps this page's global stylesheet out of the app.
/* eslint-disable @next/next/no-html-link-for-pages */
import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Mono } from "next/font/google";
import { DemoSwitcher } from "./DemoSwitcher";
import { SignupForm } from "./SignupForm";
import "./welcome.css";

const monoFont = Atkinson_Hyperlegible_Mono({ variable: "--font-outlier", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "Kanban Studio, the board you can ask to move cards",
  description: "Kanban boards with an assistant that creates, edits and moves cards for you.",
};

const questions = [
  {
    q: "Can anyone else open my boards?",
    a: "No. Every other account gets a not-found error.",
  },
  {
    q: "What if I edit while it answers?",
    a: "Your edit wins, and the sidebar asks you to send again.",
  },
  {
    q: "Which model answers?",
    a: (
      <>
        <code>qwen3:14b</code> on your own Ollama, or <code>openai/gpt-oss-120b</code> with{" "}
        <code>AI_PROVIDER=openrouter</code>.
      </>
    ),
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
            Kanban Studio
          </a>
          <nav aria-label="Page">
            <a href="#demo">See it work</a>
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
              <h1 id="hero-title">Tell the board what changed.</h1>
              <p className="lead">Drag cards, or ask the assistant to create, edit and move them.</p>
            </div>
            <SignupForm />
          </div>
        </section>

        <section id="demo" className="demo" aria-labelledby="demo-title">
          <div className="container">
            <div className="head">
              <h2 id="demo-title">What does the assistant do?</h2>
              <p className="lead">It reads the open board, then saves every change in one go.</p>
            </div>
            <DemoSwitcher />
          </div>
        </section>

        <section className="faq" aria-labelledby="faq-title">
          <div className="container faq__grid">
            <h2 id="faq-title">What should I know first?</h2>
            <dl className="rows">
              {questions.map(({ q, a }) => (
                <div className="row" key={q}>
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
              <h2 id="run-title">Can I run it myself?</h2>
              <p className="lead">Yes. One Docker container, with the data kept on a named volume.</p>
            </div>
            <div className="panels run__panels">
              <figure>
                <figcaption>Windows, from the project folder</figcaption>
                <pre>
                  <code>.\scripts\start.ps1</code>
                </pre>
              </figure>
              <figure>
                <figcaption>macOS and Linux</figcaption>
                <pre>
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
          <p className="foot__line">Your boards live in one SQLite file on your machine.</p>
          <nav className="foot__links" aria-label="Footer">
            <a href="#signup">Create an account</a>
            <a href="/">Sign in</a>
            <a href="#run">Run it</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
