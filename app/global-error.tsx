"use client";

// The last resort, shown if the app's own frame fails to load. It cannot rely on the app's styles or fonts.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-AU">
      <body style={{ margin: 0, minHeight: "100vh", display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 24px", background: "#f7f3ed", color: "#1a1714", fontFamily: "Georgia, serif" }}>
        <title>Something Went Wrong | Studio Anju</title>
        <h1 style={{ fontSize: 40, fontWeight: 500, margin: 0 }}>Something went wrong on our side.</h1>
        <p style={{ fontSize: 18, maxWidth: 560, color: "#5f574e", fontFamily: "system-ui, sans-serif" }}>Try again. If it keeps happening, let your designer or our support team know.</p>
        {error.digest ? <p style={{ fontSize: 14, color: "#5f574e", fontFamily: "system-ui, sans-serif" }}>Reference: {error.digest}</p> : null}
        <div>
          <button type="button" onClick={reset} style={{ background: "#1a1714", color: "#f7f3ed", border: 0, padding: "10px 20px", fontSize: 14, cursor: "pointer" }}>
            Try Again
          </button>
        </div>
      </body>
    </html>
  );
}
