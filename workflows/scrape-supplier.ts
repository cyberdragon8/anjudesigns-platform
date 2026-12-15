import { FatalError, sleep } from "workflow";
import { beginRun, finishRun, noteTaskFailure, PermanentScrapeError, processTask, type ScrapePlan, type ScrapeTask } from "@/lib/scraping/run";

// A supplier import as a durable job. Each page is its own step, so the job can pause between pages,
// retry a page that fails, and carry on after a restart without starting again.

async function begin(runId: string) {
  "use step";
  return beginRun(runId);
}

async function work(runId: string, plan: ScrapePlan, task: ScrapeTask, remaining: number) {
  "use step";
  try {
    return await processTask(runId, plan, task, remaining);
  } catch (error) {
    if (error instanceof PermanentScrapeError) throw new FatalError(error.message);
    throw error;
  }
}

async function noteFailure(runId: string, task: ScrapeTask, message: string) {
  "use step";
  await noteTaskFailure(runId, task, message);
}

async function finish(runId: string, plan: ScrapePlan, outcome: { failures: number; capped: boolean; seen: number }) {
  "use step";
  await finishRun(runId, plan, outcome);
}

export async function scrapeSupplierWorkflow(runId: string) {
  "use workflow";
  const plan = await begin(runId);
  if (!plan) return { started: false };

  const queue = [...plan.tasks];
  let seen = 0;
  let failures = 0;
  let capped = false;
  let steps = 0;

  while (queue.length) {
    if (seen >= plan.maxProducts || steps >= 400) {
      capped = true;
      break;
    }
    const task = queue.shift()!;
    steps++;
    try {
      const result = await work(runId, plan, task, plan.maxProducts - seen);
      seen += result.seen;
      queue.push(...result.newTasks);
    } catch (error) {
      failures++;
      await noteFailure(runId, task, error instanceof Error ? error.message : "Unknown problem");
    }
    // A short pause between pages keeps the load on the supplier's site low.
    if (queue.length) await sleep("1s");
  }

  await finish(runId, plan, { failures, capped, seen });
  return { started: true, seen, failures, capped };
}
