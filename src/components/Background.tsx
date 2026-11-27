/** Fond animé : halos colorés flous + grain léger. */
export function Background() {
  return (
    <div className="bg" aria-hidden>
      <div className="bg-blob bg-blob-1" />
      <div className="bg-blob bg-blob-2" />
      <div className="bg-blob bg-blob-3" />
      <div className="bg-grid" />
    </div>
  );
}
