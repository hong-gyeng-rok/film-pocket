export function ResultCard({
  title,
  detail,
  action = "다시",
  onRestart,
}: {
  title: string;
  detail?: string;
  action?: string;
  onRestart: () => void;
}) {
  return (
    <div className="result-scrim">
      <div className="result-card">
        <h2 className="text-2xl font-black">{title}</h2>
        {detail ? <p className="mt-2 text-sm text-dim">{detail}</p> : null}
        <button type="button" className="film-btn mt-5 w-full" onClick={onRestart}>
          {action}
        </button>
      </div>
    </div>
  );
}

/** Instructions live in the header strip and the start card, never over the playfield. */
export function Hint({ children }: { children: string }) {
  void children;
  return null;
}
