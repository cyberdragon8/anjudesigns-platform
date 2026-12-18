// Shown under the project header and tabs while a tab loads, so switching tabs answers straight away.
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse">
      <div className="h-9 w-64 max-w-full rounded-lg bg-muted" />
      <div className="mt-3 h-4 w-96 max-w-full rounded bg-muted" />
      <div className="mt-8 h-40 rounded-2xl bg-muted" />
      <div className="mt-6 h-64 rounded-2xl bg-muted" />
    </div>
  );
}
