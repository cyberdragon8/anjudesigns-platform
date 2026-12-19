// Shown under the project header and navigation while a page loads, so moving between pages answers straight away.
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse">
      <div className="h-7 w-48 max-w-full rounded-lg bg-muted" />
      <div className="mt-2.5 h-4 w-96 max-w-full rounded bg-muted" />
      <div className="mt-6 h-28 rounded-[0.875rem] bg-muted" />
      <div className="mt-5 h-64 rounded-[0.875rem] bg-muted" />
    </div>
  );
}
