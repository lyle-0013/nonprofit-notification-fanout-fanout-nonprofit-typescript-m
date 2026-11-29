type ApiError = { code?: string; message?: string; [key: string]: unknown };
type Envelope<T> = { ok: boolean; data?: T; error?: ApiError; metadata?: unknown };

export class InfraiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: ApiError;

  constructor(
    code: string,
    status: number,
    details: ApiError,
  ) {
    super(details.message ?? code);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const delay = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

class InfraiQueue {
  private readonly queue = "notifications";
  private readonly apiKey: string;
  private readonly request: typeof fetch;

  constructor(
    apiKey: string,
    request: typeof fetch = fetch,
  ) {
    this.apiKey = apiKey;
    this.request = request;
  }

  async publish(payload: unknown, idempotencyKey: string): Promise<{ message_id: string }> {
    return this.post("/v1/queue/publish", { queue: this.queue, payload }, idempotencyKey);
  }

  async consume(maxMessages = 10, visibilityTimeout = 60): Promise<{ items: QueueMessage[] }> {
    return this.post("/v1/queue/consume", {
      queue: this.queue,
      max_messages: maxMessages,
      visibility_timeout: visibilityTimeout,
    });
  }

  async ack(messageId: string): Promise<unknown> {
    return this.post("/v1/queue/ack", {
      queue: this.queue,
      message_id: messageId,
    }, `ack:${messageId}`);
  }

  private async post<T>(path: string, body: object, idempotencyKey?: string): Promise<T> {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await this.request(`https://api.infrai.cc${path}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
          ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
        },
        body: JSON.stringify(body),
      });
      const envelope = await response.json() as Envelope<T>;

      if (response.status === 429 && attempt < 3) {
        const retryAfter = Number(response.headers.get("Retry-After"));
        const milliseconds = Number.isFinite(retryAfter) && retryAfter >= 0
          ? retryAfter * 1000
          : 250 * (2 ** attempt);
        await delay(milliseconds);
        continue;
      }
      if (!envelope.ok) {
        const details = envelope.error ?? {};
        throw new InfraiError(details.code ?? "REQUEST_REJECTED", response.status, details);
      }
      if (response.status >= 500) {
        throw new Error(`Transport request failed with status ${response.status}`);
      }
      return envelope.data as T;
    }
    throw new Error("Rate limit retry budget exhausted");
  }
}

export type QueueMessage = { message_id: string; payload: unknown };

export function createInfrai(apiKey = process.env.INFRAI_API_KEY) {
  if (!apiKey) throw new Error("INFRAI_API_KEY is required");
  return { queue: new InfraiQueue(apiKey) };
}
