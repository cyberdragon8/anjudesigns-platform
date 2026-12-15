// Shown inside the app shell while a screen loads its data.
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse">
      <div className="h-12 w-72 max-w-full bg-muted" />
      <div className="mt-4 h-5 w-96 max-w-full bg-muted" />
      <div className="mt-12 h-40 bg-muted" />
    </div>
  );
}
