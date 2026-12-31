export function PublicationInstructions() {
  return (
    <header className="mb-8 max-w-prose space-y-4 text-sm">
      <h3 className="text-lg font-medium">
        Publikacje kategorii <span className="font-semibold">temat</span>
      </h3>
      <p>
        Publikacje z ubiegłych 5 lat związane <span className="font-semibold">bezpośrednio</span> tematycznie z
        zadaniami do realizacji na planowanym rejsie{' '}
        <span className="font-semibold">
          opublikowane przez zespoł zaangażowany w realizację rejsu – z afiliacją UG.
        </span>
      </p>
      <h3 className="text-lg font-medium">
        Publikacje kategorii <span className="font-semibold">dopisek</span>
      </h3>
      <p>
        Publikacje autorstwa zespołu zaangażowanego w realizację rejsu, ALE zawierające dopisek w treści publikacji (w
        wersji angielskiej lub w innym języku):
      </p>
      <details className="print:details-content:[content-visibility:visible]">
        <summary className="w-fit cursor-pointer rounded-sm font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:outline-hidden">
          Przykłady dopisku po angielsku
        </summary>
        <ul className="mt-2 list-disc space-y-2 pl-8 font-semibold" lang="en">
          <li>
            „…the research/study was conducted onboard r/v Oceanograf (the research vessel owned by the University of
            Gdańsk)…”,
          </li>
          <li>„… samples for the present study were collected during a research cruise onboard r/v Oceanograf…”</li>
        </ul>
      </details>
      <p>
        lub podobny, ale wskazujący jednoznacznie, że badania w ramach niniejszej publikacji były prowadzone z pokładu
        jednostki RV Oceanograf.
      </p>
    </header>
  );
}
