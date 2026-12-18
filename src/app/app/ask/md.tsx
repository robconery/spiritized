import { Fragment, type ReactNode } from "react";

/**
 * Just enough markdown for Ask's answers: paragraphs, bullet and numbered lists, small
 * tables, **bold** and `code`. Built as React elements, never as HTML, so nothing the
 * model writes can inject markup.
 */
export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.replace(/\r/g, "").split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (/^\s*\|/.test(line)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) {
        const cells = lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells);
        i++;
      }
      const [head, ...body] = rows;
      blocks.push(
        <div key={blocks.length} className="-mx-1 overflow-x-auto px-1">
          <table className="num my-1 w-full min-w-max border-collapse text-[13.5px]">
            {head && (
              <thead>
                <tr>
                  {head.map((h, n) => (
                    <th key={n} className="border-b border-line-2 py-1.5 pr-4 text-left text-xs font-medium text-ink-3 last:pr-0">
                      {inline(h)}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {body.map((r, n) => (
                <tr key={n} className="border-b border-line last:border-0">
                  {r.map((c, k) => (
                    <td key={k} className="py-1.5 pr-4 last:pr-0">
                      {inline(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]/.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*([-*•]|\d+[.)])\s+/, ""));
        i++;
      }
      const List = ordered ? "ol" : "ul";
      blocks.push(
        <List key={blocks.length} className={`space-y-1 pl-5 ${ordered ? "list-decimal" : "list-disc marker:text-spirit-2"}`}>
          {items.map((it, n) => (
            <li key={n} className="pl-0.5">
              {inline(it)}
            </li>
          ))}
        </List>,
      );
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^\s*(\||[-*•]\s|\d+[.)]\s)/.test(lines[i])) {
      para.push(lines[i].replace(/^#{1,6}\s+/, ""));
      i++;
    }
    blocks.push(
      <p key={blocks.length} className="text-pretty">
        {para.map((p, n) => (
          <Fragment key={n}>
            {n > 0 && <br />}
            {inline(p)}
          </Fragment>
        ))}
      </p>,
    );
  }
  return <div className="space-y-2.5">{blocks}</div>;
}

function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  for (const m of s.matchAll(re)) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const tok = m[0];
    out.push(
      tok.startsWith("**") ? (
        <strong key={out.length} className="font-semibold text-ink">
          {tok.slice(2, -2)}
        </strong>
      ) : (
        <code key={out.length} className="num rounded bg-sunk px-1 py-0.5 text-[0.92em]">
          {tok.slice(1, -1)}
        </code>
      ),
    );
    last = m.index + tok.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}
