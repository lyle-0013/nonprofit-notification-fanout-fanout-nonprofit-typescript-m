import { createServer, type ServerResponse } from "node:http";
import { createHash } from "node:crypto";
import { ZodError } from "zod";
import { createInfrai, InfraiError } from "./infrai_queue.js";
import { fanoutRequestSchema, planDeliveries, type Delivery } from "./notification_router.js";

type Publisher = (payload: Delivery, idempotencyKey: string) => Promise<{ message_id: string }>;

export async function fanOutNotification(raw: unknown, publish: Publisher) {
  const request = fanoutRequestSchema.parse(raw);
  const deliveries = planDeliveries(request);
  const published = await Promise.all(deliveries.map(async (delivery) => {
    const identity = `${delivery.notificationId}:${delivery.subscriberId}:${delivery.kind}`;
    const idempotencyKey = createHash("sha256").update(identity).digest("hex");
    const result = await publish(delivery, idempotencyKey);
    return { subscriberId: delivery.subscriberId, messageId: result.message_id };
  }));
  return { notificationId: request.notification.notificationId, published };
}

function sendJson(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

async function readJson(request: AsyncIterable<Uint8Array>) {
  const chunks: Uint8Array[] = [];
  for await (const chunk of request) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export function startService(port = Number(process.env.PORT ?? 3000)) {
  const infrai = createInfrai();
  const server = createServer(async (request, response) => {
    if (request.method !== "POST" || request.url !== "/notifications/fanout") {
      sendJson(response, 404, { error: "route_not_found" });
      return;
    }
    try {
      const result = await fanOutNotification(
        await readJson(request),
        (payload, key) => infrai.queue.publish(payload, key),
      );
      sendJson(response, 202, result);
    } catch (error) {
      if (error instanceof ZodError || error instanceof SyntaxError) {
        sendJson(response, 400, { error: "invalid_request" });
        return;
      }
      if (error instanceof InfraiError) {
        const status = error.status >= 400 && error.status < 500 ? error.status : 502;
        sendJson(response, status, { error: error.code, details: error.details });
        return;
      }
      sendJson(response, 500, { error: "service_error" });
    }
  });
  server.listen(port, "127.0.0.1", () => {
    console.log(`Notification service listening on http://127.0.0.1:${port}`);
  });
  return server;
}

if (process.env.NODE_ENV !== "test") startService();
