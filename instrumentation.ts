import type { Instrumentation } from "next";

// Every error thrown while serving a request is written to the logs with where it happened, so it can be
// found in Vercel's runtime logs by its digest, the reference shown to the person who hit it.
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const err = error as Error & { digest?: string };
  console.error(
    JSON.stringify({
      level: "error",
      event: "request_error",
      digest: err.digest ?? null,
      message: err.message,
      path: request.path.split("?")[0],
      method: request.method,
      route: context.routePath,
      kind: context.routeType,
      stack: err.stack?.split("\n").slice(0, 8).join("\n"),
    }),
  );
};
