import type { CvDocument, CvDocumentRow } from "@/lib/cv-export/document";
import { AutoPrint } from "./auto-print";
import "./europass.css";

function PrintRow({ row }: { row: CvDocumentRow }) {
  return (
    <tr>
      {row.label ? <th scope="row">{row.label}</th> : <td aria-hidden="true" />}
      <td>
        {row.heading && <h3>{row.heading}</h3>}
        {row.paragraphs?.map((text, i) => <p key={i}>{text}</p>)}
        {Boolean(row.details?.length) && (
          <dl>
            {row.details?.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {Boolean(row.bullets?.length) && (
          <ul>
            {row.bullets?.map((text, i) => <li key={i}>{text}</li>)}
          </ul>
        )}
      </td>
    </tr>
  );
}

/** Render the shared Europass rows as selectable text for browser printing. */
export function EuropassPrint({ cv, missingMessage }: { cv: CvDocument | null; missingMessage: string }) {
  if (!cv) return <div className="europass-cv"><p>{missingMessage}</p></div>;
  const { photo } = cv;
  return (
    <article className="europass-cv" lang={cv.lang}>
      <header className="europass-identity">
        <div>
          <h1>{cv.name}</h1>
          {cv.headline && <p>{cv.headline}</p>}
        </div>
        {photo && (
          // The avatar is already resized on the server and bundled with the print page.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            alt=""
            width={photo.width}
            height={photo.height}
            src={`data:image/png;base64,${Buffer.from(photo.png).toString("base64")}`}
          />
        )}
      </header>
      {cv.sections.map((section) => (
        <section key={section.title}>
          <h2>{section.title}</h2>
          <table>
            <colgroup><col className="europass-label" /><col /></colgroup>
            <tbody>
              {section.rows.map((row, i) => <PrintRow key={i} row={row} />)}
            </tbody>
          </table>
        </section>
      ))}
      <AutoPrint />
    </article>
  );
}
