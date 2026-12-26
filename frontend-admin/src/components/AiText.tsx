import { Fragment } from "react";

const INLINE = /(\*\*(?=\S).+?\*\*|\*(?=[^\s*])[^*\n]*[^\s*]\*|`[^`\n]+`)/g;

/** Renders the light Markdown AI replies use: bold, italic, code, headings and bullets. Parent keeps line breaks. */
export default function AiText({ text }: { text: string }) {
  const inline = (line: string) => line.split(INLINE).map((part, i) => {
    if (i % 2 === 0) return part;
    if (part.startsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*")) return <em key={i}>{part.slice(1, -1)}</em>;
    return <code key={i}>{part.slice(1, -1)}</code>;
  });

  return text.trim().split("\n").map((line, i) => {
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    return (
      <Fragment key={i}>
        {i > 0 && "\n"}
        {heading ? <strong>{inline(heading[1])}</strong> : inline(line.replace(/^(\s*)[-*]\s+/, "$1• "))}
      </Fragment>
    );
  });
}
