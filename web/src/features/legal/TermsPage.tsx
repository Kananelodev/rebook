import terms from "../../../../docs/rebook/terms-and-conditions.md?raw";
import { Notice } from "../../components/ui.tsx";

const [title, ...sections] = terms.trim().split(/\n\n(?=## )/);

export function TermsPage() {
  return (
    <article className="container stack-lg" style={{ maxWidth: 760, paddingBlock: 48 }}>
      <h1>{title.replace(/^# /, "")}</h1>
      <Notice tone="warning">Hackathon draft for review. Final terms have yet to take effect.</Notice>
      {sections.map((section) => {
        const [heading, body] = section.split(/\n\n(.+)/s);
        return (
          <section className="stack" key={heading}>
            <h2>{heading.replace(/^## /, "")}</h2>
            {body.split("\n\n").map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </section>
        );
      })}
    </article>
  );
}
