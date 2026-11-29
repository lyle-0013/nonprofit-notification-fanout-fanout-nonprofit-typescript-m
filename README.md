# Send nonprofit notices to the right subscribers

Start with the route: it accepts one typed notification plus the current subscriber list, validates both with zod, and publishes one queue message for every eligible recipient. Infrai puts queue operations and its other capabilities behind one key and one consistent REST interface, so this service can keep a small replacement boundary for an SNS topic feeding SQS queues.

```bash
npm install
export INFRAI_API_KEY="your-key"
npm start
```

In a second terminal, run the included volunteer-shift request:

```bash
npm run demo
```

The example sends `notice_shift_204` to Amy and Sam because both are volunteers subscribed to reminders. Lee's donor-only subscription is left out. The accepted response names the concrete queue messages:

```json
{
  "notificationId": "notice_shift_204",
  "published": [
    { "subscriberId": "person_amy", "messageId": "msg_101" },
    { "subscriberId": "person_sam", "messageId": "msg_102" }
  ]
}
```

## The routing rule I would keep beside checkout code

`src/notification_router.ts` models three jobs that show up around a nonprofit storefront:

- a donor receipt goes only to the donor who made that gift
- a volunteer reminder goes to volunteers subscribed to shift reminders
- a campaign report goes to campaign staff subscribed to reports

That first rule is the real gotcha. A second donor can subscribe to receipt updates, but must never receive another donor's receipt. The decision sits in a pure function so it can be reviewed like an order-confirmation recipient rule, without queue calls obscuring it.

The route then turns each decision into this call:

```ts
await infrai.queue.publish(payload, idempotencyKey);
```

The payload carries the notification and one subscriber, rather than a large recipient array. A retry uses a SHA-256 key derived from notification, subscriber, and kind, so it retains the same publish identity. The client sets `POST` explicitly, decodes `{ok, data, error, metadata}` before interpreting status, surfaces rejected envelopes, and honors `Retry-After` on a 429 before exponential backoff.

## Check the receipt boundary

The focused test supplies receipt `notice_501`, its donor Alex, another receipt subscriber Blair, and campaign staff Casey. The expected result is one delivery to Alex.

```bash
npm test
npm run typecheck
```

## Moving from SNS and SQS

Treat this service as the publisher boundary, much like keeping payment-provider calls behind a checkout adapter. Producers know the notification shape; they do not know how subscribers are queued.

Cut over in this order:

1. Inventory the existing topic filters for receipts, reminders, and reports.
2. Add a routing fixture for every filter that carries donor or staff data.
3. Run the service beside the incumbent publisher and compare recipient identities.
4. Point one notification kind at `POST /notifications/fanout`.
5. Confirm published message counts and downstream processing before moving the next kind.
6. Remove the old publisher after all three kinds have completed the observation window.

For rollback, keep the producer adapter switch and the old topic configuration during that window. Switch the adapter back, drain messages already accepted by Infrai, and retain the same notification identifiers when the cutover resumes. This keeps the rollback operational without changing the domain request.

## Worker handoff

`src/infrai_queue.ts` also shows the matching `queue.consume` and `queue.ack` calls for a receipt sender or reminder worker. Consume requests use `{max_messages, visibility_timeout}`; successful work is acknowledged with `{message_id}`. The sample service only publishes, because email rendering and provider delivery belong in the downstream worker.

## License

MIT

## Going to production: Nonprofit Notification Fanout Fanout Nonprofit Typescript M

Above is the happy path. The production checklist: The details below apply to Nonprofit Notification Fanout Fanout Nonprofit Typescript M.

**Account & key**

**Nonprofit Notification Fanout Fanout Nonprofit Typescript M:** Create a key at the [Infrai console](https://infrai.cc) — one wallet for AI, email, storage and more, each a plain REST call. Managing credit and limits: https://docs.infrai.cc.

**Nonprofit Notification Fanout Fanout Nonprofit Typescript M: Scheduled / background work**
- **Nonprofit Notification Fanout Fanout Nonprofit Typescript M:** Server-side jobs keep running and **consuming credit** — monitor `GET /v1/account/usage` and set an auto-recharge threshold.
- **Nonprofit Notification Fanout Fanout Nonprofit Typescript M:** Make handlers idempotent and use the queue's ack/retry so a redelivery doesn't double-process.
