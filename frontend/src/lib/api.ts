export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

type RequestOptions = { method?: string; body?: unknown; signal?: AbortSignal };

// FastAPI reports errors as {detail}, a string for HTTPException and a list for validation errors.
async function errorDetail(response: Response) {
  try {
    const { detail } = await response.json();
    if (typeof detail === "string") return detail;
  } catch {
    // Not JSON: fall back to the status line.
  }
  return `Request failed with HTTP ${response.status}`;
}

export async function api<T = void>(path: string, { method, body, signal }: RequestOptions = {}): Promise<T> {
  const response = await fetch(path, {
    signal,
    ...(method && { method }),
    ...(body !== undefined && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  if (!response.ok) throw new ApiError(response.status, await errorDetail(response));
  // 201 and 204 responses from the auth and delete routes have no body.
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const isUnauthorized = (error: unknown) => error instanceof ApiError && error.status === 401;
