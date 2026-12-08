// client/src/components/Answer.jsx
// Shows an answer with clickable citation chips: "...5 sick days [1]." -> the [1] becomes a button
// that opens the PDF at the right page.

// Split text into plain pieces, **bold** pieces and [n] citations
const TOKEN = /(\*\*[^*]+\*\*|\[\d+\])/g;

export default function Answer({ text, sources, onOpen }) {
  const byNumber = new Map(sources.map((s) => [s.n, s]));

  return (
    <p className="answer-text">
      {text.split(TOKEN).map((part, i) => {
        const cite = part.match(/^\[(\d+)\]$/);
        if (cite) {
          const source = byNumber.get(Number(cite[1]));
          if (!source) return null;                // the AI cited a number that does not exist: show nothing
          return (
            <button
              key={i}
              className="cite"
              onClick={() => onOpen(source)}
              title={`${source.title}, page ${source.page}`}
            >
              {source.n}
            </button>
          );
        }
        const bold = part.match(/^\*\*([^*]+)\*\*$/);
        if (bold) return <strong key={i}>{bold[1]}</strong>;
        return part;
      })}
    </p>
  );
}
