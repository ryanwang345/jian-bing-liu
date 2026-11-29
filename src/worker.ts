import openNextWorker from "@open-next/worker";
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "@open-next/worker";

const SITE_ORIGIN = "https://jianbingliu.uk";

interface ScheduledController {
  cron: string;
  scheduledTime: number;
}

interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

interface WorkerEnv {
  WORKER_SELF_REFERENCE?: {
    fetch(input: Request | string, init?: RequestInit): Promise<Response>;
  };
}

const worker = {
  fetch: openNextWorker.fetch,

  async scheduled(
    controller: ScheduledController,
    env: WorkerEnv,
    ctx: WorkerExecutionContext
  ) {
    const warm = (path: string, init?: RequestInit) => {
      const url = `${SITE_ORIGIN}${path}`;
      const useExternalEdgeFetch = Boolean(
        (init as { cf?: unknown } | undefined)?.cf
      );
      const req =
        !useExternalEdgeFetch && env.WORKER_SELF_REFERENCE
          ? env.WORKER_SELF_REFERENCE.fetch(url, init)
          : fetch(url, init);
      return req.catch(() => undefined);
    };

    // Cron-only Google Reviews refresh: writes fresh reviews to Edge Cache + D1
    ctx.waitUntil(
      warm("/api/reviews?refresh=1", {
        headers: { "x-cron-refresh": "1" },
      })
    );

    // Daily pre-open warm-up (UTC 07:30 = 07:30 GMT / 08:30 BST, before London morning open)
    if (controller.cron === "30 7 * * *") {
      ctx.waitUntil(warm("/", { cf: { cacheEverything: true } } as RequestInit));
      ctx.waitUntil(
        warm("/menu", { cf: { cacheEverything: true } } as RequestInit)
      );
      ctx.waitUntil(warm("/api/menu"));
    }
  },
};

export default worker;
