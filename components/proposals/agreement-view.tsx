import type { AgreementDocument, Block } from "@/lib/proposals/types";
import { cn } from "@/lib/utils";

// An interior design agreement as a page, laid out like the PDF: the two parties side by side, each section under
// a spaced capital heading, the terms, and the signature blocks. Used for the live preview in the builder and for
// the page a client reads and signs, so what the designer sees is what the client gets. Reads well on a phone.

export type SignedMarks = { typedName: string; dateText: string; drawnSignature: string | null };

function Blocks({ blocks, small }: { blocks: Block[]; small?: boolean }) {
  return (
    <>
      {blocks.map((b, i) =>
        b.type === "p" ? (
          <p key={i} className={cn("mb-3 leading-relaxed", small && "text-[15px]")}>
            {b.text}
          </p>
        ) : b.type === "h" ? (
          <h4 key={i} className="mb-2 mt-5 font-semibold">
            {b.text}
          </h4>
        ) : (
          <ul key={i} className={cn("mb-3 list-disc space-y-1.5 pl-5 leading-relaxed marker:text-foreground/40", small && "text-[15px]")}>
            {b.items.map((item, j) => (
              <li key={j}>{item}</li>
            ))}
          </ul>
        ),
      )}
    </>
  );
}

const capsHeading = "text-[0.72rem] font-semibold uppercase tracking-[0.18em]";

function SignatureLine({ label, value, image }: { label: string; value?: string; image?: string | null }) {
  return (
    <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-end gap-3">
      <dt className="pb-1 text-sm text-muted-foreground">{label}</dt>
      <dd className="min-h-9 border-b border-foreground/25 pb-1">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- a small stored drawing, not a page image
          <img src={image} alt="Drawn signature" className="h-12 w-auto max-w-full" />
        ) : (
          (value ?? "")
        )}
      </dd>
    </div>
  );
}

export function AgreementView({ document: doc, signed, className }: { document: AgreementDocument; signed?: SignedMarks | null; className?: string }) {
  return (
    <article aria-label="Document to sign" className={cn("text-[16px]", className)}>
      <header>
        <p className="eyebrow mb-2">{[doc.typeLabel, doc.dateText].filter(Boolean).join(", ")}</p>
        <h2 className="text-[2rem] leading-tight sm:text-[2.5rem]">{doc.title}</h2>
      </header>

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        {[
          { label: "Client", lines: doc.client },
          { label: "Designer", lines: doc.designer },
        ].map((party) => (
          <section key={party.label} aria-label={party.label} className="border-t border-border pt-3">
            <h3 className={cn(capsHeading, "mb-2 text-brand")}>{party.label}</h3>
            {party.lines.map((line, i) => (
              <p key={i} className={cn("break-words leading-relaxed", i === 0 ? "font-semibold" : "text-muted-foreground")}>
                {line}
              </p>
            ))}
          </section>
        ))}
      </div>

      {doc.terms.length ? (
        <p className="mt-5 text-sm">
          <a href="#terms" className="underline underline-offset-4">
            Go to the {doc.terms.length} terms and conditions
          </a>
        </p>
      ) : null}

      {doc.sections.map((s, i) => (
        <section key={i} className="mt-8">
          <h3 className={cn(capsHeading, "mb-3 border-b border-border pb-2")}>{s.heading}</h3>
          {s.lead ? <p className="mb-3 font-heading text-[1.35rem] leading-snug">{s.lead}</p> : null}
          <Blocks blocks={s.blocks} />
        </section>
      ))}

      {doc.terms.length ? (
        <section id="terms" aria-label="Terms and conditions" className="mt-10 scroll-mt-6 border-t border-border pt-6">
          <h3 className="text-[1.6rem] leading-tight">Terms and Conditions</h3>
          {doc.terms.map((t, i) => (
            <section key={i} className="mt-6">
              <h4 className="mb-2 break-words text-[15px] font-semibold leading-snug">
                {t.number ? <span className="mr-1.5 text-muted-foreground">{t.number}.</span> : null}
                {t.heading}
              </h4>
              <Blocks blocks={t.blocks} small />
            </section>
          ))}
        </section>
      ) : null}

      <section aria-label="Signatures" className="mt-10 grid gap-8 border-t border-border pt-6 sm:grid-cols-2">
        <div>
          <p className={cn(capsHeading, "text-muted-foreground")}>Signed for the Client</p>
          <p className="mb-4 mt-1 font-semibold">For: {doc.signatures.client}</p>
          <dl className="grid gap-3">
            <SignatureLine label="By" value={signed?.typedName} />
            <SignatureLine label="Signature" image={signed?.drawnSignature} value={signed && !signed.drawnSignature ? "Signed electronically" : undefined} />
            <SignatureLine label="Date" value={signed?.dateText} />
          </dl>
        </div>
        <div>
          <p className={cn(capsHeading, "text-muted-foreground")}>Signed for the Designer</p>
          <p className="mb-4 mt-1 font-semibold">For: {doc.signatures.studio}</p>
          <dl className="grid gap-3">
            <SignatureLine label="By" value={doc.signatures.signatories.join(", ")} />
            <SignatureLine label="Signature" />
            <SignatureLine label="Date" />
          </dl>
        </div>
      </section>

      {doc.footer.length ? <p className="mt-8 border-t border-border pt-3 text-sm text-muted-foreground">{doc.footer.join("   ")}</p> : null}
    </article>
  );
}
