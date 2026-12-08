type Handler = (init?: RequestInit) => Response | Promise<Response>;

/** Stubs fetch with per-route handlers keyed as "METHOD /path". The last handler for a route repeats. */
export function mockApi() {
  const routes = new Map<string, Handler[]>();
  const requests: { route: string; body: unknown }[] = [];

  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const route = `${init?.method ?? "GET"} ${url}`;
    requests.push({ route, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const handlers = routes.get(route);
    if (!handlers?.length) throw new Error(`Unexpected request: ${route}`);
    const handler = handlers.length > 1 ? handlers.shift()! : handlers[0];
    return handler(init);
  }));

  return {
    requests,
    respond(route: string, ...handlers: Handler[]) {
      routes.set(route, [...(routes.get(route) ?? []), ...handlers]);
    },
    sent(route: string) {
      return requests.filter((request) => request.route === route);
    },
  };
}

export const json = (body: unknown, status = 200) => () => Response.json(body, { status });
export const empty = (status = 204) => () => new Response(null, { status });
