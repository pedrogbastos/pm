// A looping illustration of one assistant request, drawn in CSS. Decorative: the screenshots below are the evidence.
const columns = [
  { name: "Backlog", tone: "gray", cards: ["Write launch FAQ", "Gather customer signals"] },
  { name: "In Progress", tone: "yellow", cards: ["Refine status language"] },
  { name: "Done", tone: "blue", cards: ["Ship marketing page"] },
];

export function LiveBoard() {
  return (
    <div className="live" aria-hidden="true">
      <div className="live__chrome">
        <span className="live__dots">
          <i />
          <i />
          <i />
        </span>
        <span className="live__url">127.0.0.1:8000/#/boards/1</span>
      </div>
      <div className="live__body">
        <div className="live__board">
          {columns.map((column) => (
            <div className={`live__col live__col--${column.tone}`} key={column.name}>
              <div className="live__head">
                <i />
                {column.name}
                <b className="live__count">
                  {column.name === "Backlog" ? (
                    <>
                      <span className="live__n live__n--before">2</span>
                      <span className="live__n live__n--after">1</span>
                    </>
                  ) : column.name === "Done" ? (
                    <>
                      <span className="live__n live__n--before">1</span>
                      <span className="live__n live__n--after">2</span>
                    </>
                  ) : (
                    column.cards.length
                  )}
                </b>
              </div>
              {column.cards.map((card, index) => (
                <div
                  className={`live__card${column.name === "Backlog" && index === 0 ? " live__card--ghost" : ""}`}
                  key={card}
                >
                  <span>{card}</span>
                  <em />
                </div>
              ))}
            </div>
          ))}
          {/* The card that travels from Backlog to Done. */}
          <div className="live__card live__card--flying">
            <span>Write launch FAQ</span>
            <em />
          </div>
        </div>
        <div className="live__chat">
          <div className="live__chat-head">
            <span className="live__orb" />
            Assistant
          </div>
          <div className="live__msg live__msg--you">
            <span>Move Write launch FAQ to Done</span>
          </div>
          <div className="live__typing">
            <i />
            <i />
            <i />
          </div>
          <div className="live__msg live__msg--ai">Done. Write launch FAQ is in Done, saved with the board.</div>
        </div>
      </div>
    </div>
  );
}
