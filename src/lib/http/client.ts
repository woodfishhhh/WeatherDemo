import { appEnv, hasQWeatherApiKey } from "@/config/env";

export type HttpRequestConfig = {
  params?: Record<string, string | number | undefined>;
  signal?: AbortSignal;
  timeoutMs?: number;
};

export class HttpError extends Error {
  readonly status?: number;
  readonly data?: unknown;
  readonly code?: string;

  constructor(message: string, options: { status?: number; data?: unknown; code?: string } = {}) {
    super(message);
    this.name = "HttpError";
    this.status = options.status;
    this.data = options.data;
    this.code = options.code;
  }
}

export const isHttpError = (error: unknown): error is HttpError => error instanceof HttpError;

export const isRequestCanceled = (error: unknown): boolean =>
  (isHttpError(error) && error.code === "ERR_CANCELED") ||
  (error instanceof DOMException && error.name === "AbortError") ||
  (error instanceof Error && error.name === "AbortError");

const buildRequestUrl = (url: string, params?: HttpRequestConfig["params"]): string => {
  if (!params) return url;
  const target = new URL(
    url,
    typeof window !== "undefined" ? window.location.origin : "http://localhost"
  );
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      target.searchParams.set(key, String(value));
    }
  }
  return target.toString();
};

export const httpClient = {
  async get<T>(url: string, config: HttpRequestConfig = {}): Promise<{ data: T }> {
    const controller = new AbortController();
    const timeoutMs = config.timeoutMs ?? 12000;
    let timedOut = false;

    const onExternalAbort = () => controller.abort();
    if (config.signal) {
      if (config.signal.aborted) {
        throw new HttpError("Request canceled", { code: "ERR_CANCELED" });
      }
      config.signal.addEventListener("abort", onExternalAbort, { once: true });
    }

    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const headers: Record<string, string> = {};
      if (hasQWeatherApiKey()) {
        headers["X-QW-Api-Key"] = appEnv.qweather.apiKey;
      }

      const response = await fetch(buildRequestUrl(url, config.params), {
        method: "GET",
        headers,
        signal: controller.signal,
      });

      const contentType = response.headers.get("content-type") ?? "";
      const data = contentType.includes("application/json")
        ? await response.json().catch(() => undefined)
        : await response.text().catch(() => undefined);

      if (!response.ok) {
        throw new HttpError(`HTTP ${response.status}`, { status: response.status, data });
      }

      return { data: data as T };
    } catch (error) {
      if (error instanceof HttpError) throw error;
      if (controller.signal.aborted && !timedOut) {
        throw new HttpError("Request canceled", { code: "ERR_CANCELED" });
      }
      if (timedOut) {
        throw new HttpError("Request timed out", { code: "ECONNABORTED" });
      }
      throw error;
    } finally {
      clearTimeout(timer);
      config.signal?.removeEventListener("abort", onExternalAbort);
    }
  },
};
