// Presentational pieces shared by the site's pages: rich text from the copy's
// markdown links, a section, a data table with its checked date, a figure and
// the questions. Nothing here decides a layout; each page composes them.

import type { ReactNode } from "react";
import { uiStringsFor } from "../../lib/ui-strings";

export type Loose = Record<string, any>;

const LINK = /\[([^\]]+)\]\(([^)]+)\)/g;

export function inlineNodes(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  LINK.lastIndex = 0;
  let match: RegExpExecArray | null = LINK.exec(text);
  while (match) {
    if (match.index > last) out.push(text.slice(last, match.index));
    out.push(
      <a key={`l${key++}`} href={match[2]}>
        {match[1]}
      </a>,
    );
    last = match.index + match[0].length;
    match = LINK.exec(text);
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function RichText({ text }: { text?: string | null }) {
  if (!text) return null;
  return (
    <>
      {String(text)
        .split(/\n{2,}/)
        .map((block, index) => (
          <p key={index}>{inlineNodes(block)}</p>
        ))}
    </>
  );
}

export function Figure({ image }: { image: Loose }) {
  if (!image) return null;
  const src = typeof image === "string" ? image : image.src || image.url;
  if (!src) return null;
  return (
    <figure className="figure">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={typeof image === "object" ? image.alt || "" : ""} loading="lazy" />
      {typeof image === "object" && image.caption ? <figcaption>{image.caption}</figcaption> : null}
    </figure>
  );
}


/** Render an ISO date the way a person reads it; keep the machine form in <time dateTime>. */
function humanDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" };
  return new Intl.DateTimeFormat("en-US", opts).format(parsed);
}

export function PageUpdated({ date, label }: { date?: string | null; label: string }) {
  if (!date) return null;
  const parsed = new Date(`${date}T12:00:00Z`);
  const shown = Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <p className="page-updated">
      {label} <time dateTime={date}>{shown}</time>
    </p>
  );
}

export function DataTable({ table }: { table?: Loose }) {
  if (!table) return null;
  const t = uiStringsFor("en");
  const columns: string[] = Array.isArray(table.columns) ? table.columns : [];
  const rows: Loose[] = Array.isArray(table.rows) ? table.rows : [];
  const checked = typeof table.lastCheckedAt === "string" ? table.lastCheckedAt : "";

  const dateParts = checked ? t.tableChecked.split("{date}") : ["", ""];  const sources = Array.from(
    new Set(
      rows
        .map((row) => row && row.sourceUrl)
        .filter((value): value is string => typeof value === "string" && value.length > 0),
    ),
  );
  return (
    <div className="table-wrap">
      <table className="table">
        {table.caption ? <caption>{table.caption}</caption> : null}
        {columns.length ? (
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {(Array.isArray(row.cells) ? row.cells : []).map((cell: string, cellIndex: number) =>
                cellIndex === 0 ? (
                  <th key={cellIndex} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={cellIndex}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {checked || sources.length ? (
        <p className="notice">
          {checked ? (
            <>
              {dateParts[0]}
              <time dateTime={checked}>{humanDate(checked)}</time>
              {dateParts[1]}{" "}
            </>
          ) : null}
          {sources.map((source) => (
            <a key={source} href={source}>
              {source.replace(/^https?:\/\//, "").replace(/\/$/, "")}
            </a>
          ))}
        </p>
      ) : null}
    </div>
  );
}

export function SectionBlock({ section, heading = "h2" }: { section: Loose; heading?: "h2" | "h3" }) {
  if (!section) return null;
  const Heading = heading;
  const items: Loose[] = Array.isArray(section.items) ? section.items : [];
  const steps: Loose[] = Array.isArray(section.steps) ? section.steps : [];
  return (
    <section className="section" id={section.id}>
      <div className="section-head">
        <Heading>{typeof section.title === "string" ? section.title.replace(/^\d+\.\s*/, "") : ""}</Heading>
        {section.body ? <RichText text={section.body} /> : null}
      </div>
      {items.length ? (
        <ul className="items">
          {items.map((item, index) => {
            const title = typeof item === "string" ? item : item.title;
            const body = typeof item === "string" ? "" : item.body;
            return (
              <li className="item" key={index}>
                {title ? <h3>{title}</h3> : null}
                {body ? <p>{inlineNodes(body)}</p> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {steps.length ? (
        <ol className="steps">
          {steps.map((step, index) => {
            const title = typeof step === "string" ? step : step.title || "";
            const body = typeof step === "string" ? "" : step.body;
            return (
              <li className="step" key={index}>
                <span className="step__n">{index + 1}</span>
                <h3 className="step__title">{String(title).replace(/^\d+\.\s*/, "")}</h3>
                {body ? <p>{inlineNodes(body)}</p> : null}
              </li>
            );
          })}
        </ol>
      ) : null}
      {section.table ? <DataTable table={section.table} /> : null}
      {section.image ? <Figure image={section.image} /> : null}
    </section>
  );
}

export function Sections({ sections, skip = [] }: { sections?: Loose[]; skip?: string[] }) {
  if (!Array.isArray(sections)) return null;
  return (
    <>
      {sections
        .filter((section) => section && !skip.includes(section.id))
        .map((section) => (
          <SectionBlock key={section.id} section={section} />
        ))}
    </>
  );
}

export function Faq({ items, title, id = "questions" }: { items?: Loose[]; title: string; id?: string }) {
  if (!Array.isArray(items) || !items.length) return null;
  return (
    <section className="section" id={id}>
      <div className="section-head">
        <h2>{title}</h2>
      </div>
      <div className="faq">
        {items.map((item, index) => (
          <details key={index}>
            <summary>{item.question}</summary>
            <RichText text={item.answer} />
          </details>
        ))}
      </div>
    </section>
  );
}
