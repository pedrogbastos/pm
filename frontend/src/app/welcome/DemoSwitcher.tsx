"use client";

import { type CSSProperties, type KeyboardEvent, useState, useSyncExternalStore } from "react";

const noSubscription = () => () => {};

const states = [
  {
    id: "request",
    tab: "The request",
    image: "/welcome/board-before.webp",
    alt: "The Product launch board with a request typed into the assistant sidebar",
    caption: (
      <>
        <span className="person">You</span> Add a card called Write launch FAQ to Backlog, move Prototype analytics view to
        In Progress, and rename Refine status language to Final status copy.
      </>
    ),
  },
  {
    id: "reply",
    tab: "The reply",
    image: "/welcome/board-after.webp",
    alt: "The same board after the reply: a new Backlog card, a moved card and a renamed card",
    caption: (
      <>
        <span className="instrument">qwen3:14b</span> Three changes, saved together. The board updated without a reload.
      </>
    ),
  },
];

export function DemoSwitcher() {
  // Before hydration every state shows in order, so the page reads without script.
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  const [active, setActive] = useState(0);

  function onKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const next = (active + (event.key === "ArrowRight" ? 1 : states.length - 1)) % states.length;
    setActive(next);
    document.getElementById(`demo-tab-${states[next].id}`)?.focus();
  }

  return (
    <div className="switch">
      {ready && (
        <div className="seg" role="tablist" aria-label="Demo" style={{ "--active": active } as CSSProperties}>
          <span className="seg__glow" aria-hidden="true" />
          {states.map((state, index) => (
            <button key={state.id} id={`demo-tab-${state.id}`} type="button" role="tab" aria-selected={index === active}
              aria-controls={`demo-panel-${state.id}`} tabIndex={index === active ? 0 : -1}
              onClick={() => setActive(index)} onKeyDown={onKey}>
              {state.tab}
            </button>
          ))}
        </div>
      )}
      {states.map((state, index) => (
        <figure key={state.id} id={`demo-panel-${state.id}`} className="shot" {...(ready && { role: "tabpanel",
          "aria-labelledby": `demo-tab-${state.id}` })} hidden={ready && index !== active}>
          <div className="shot__window">
            <div className="shot__chrome" aria-hidden="true">
              <span className="term__dots">
                <i />
                <i />
                <i />
              </span>
              <span className="shot__url">127.0.0.1:8000</span>
            </div>
            <div className="shot__frame" data-slot={`demo-${state.id}`} data-kind="product" data-alt={state.alt}>
            {/* eslint-disable-next-line @next/next/no-img-element -- static export, no image optimizer */}
              <img src={state.image} alt={state.alt} width={2880} height={1800} loading="lazy" />
            </div>
          </div>
          <figcaption>{state.caption}</figcaption>
        </figure>
      ))}
    </div>
  );
}
