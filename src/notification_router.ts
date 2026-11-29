import { z } from "zod";

const subscriberSchema = z.object({
  subscriberId: z.string().min(1),
  roles: z.array(z.enum(["donor", "volunteer", "campaign_staff"])),
  topics: z.array(z.enum(["donor_receipts", "volunteer_reminders", "campaign_reports"])),
});

const notificationSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("donor_receipt"),
    notificationId: z.string().min(1),
    donorId: z.string().min(1),
    donationId: z.string().min(1),
    amountCents: z.number().int().positive(),
  }),
  z.object({
    kind: z.literal("volunteer_reminder"),
    notificationId: z.string().min(1),
    shiftId: z.string().min(1),
    startsAt: z.string().datetime(),
  }),
  z.object({
    kind: z.literal("campaign_report"),
    notificationId: z.string().min(1),
    campaignId: z.string().min(1),
    reportingPeriod: z.string().min(1),
  }),
]);

export const fanoutRequestSchema = z.object({
  notification: notificationSchema,
  subscribers: z.array(subscriberSchema).min(1).max(1000),
});

export type FanoutRequest = z.infer<typeof fanoutRequestSchema>;
export type Notification = FanoutRequest["notification"];
export type Subscriber = FanoutRequest["subscribers"][number];

export type Delivery = {
  notificationId: string;
  subscriberId: string;
  kind: Notification["kind"];
  content: Omit<Notification, "notificationId">;
};

export function planDeliveries(request: FanoutRequest): Delivery[] {
  const { notification } = request;

  return request.subscribers
    .filter((subscriber) => isEligible(notification, subscriber))
    .map((subscriber) => ({
      notificationId: notification.notificationId,
      subscriberId: subscriber.subscriberId,
      kind: notification.kind,
      content: omitNotificationId(notification),
    }));
}

function isEligible(notification: Notification, subscriber: Subscriber): boolean {
  if (notification.kind === "donor_receipt") {
    return subscriber.subscriberId === notification.donorId
      && subscriber.roles.includes("donor")
      && subscriber.topics.includes("donor_receipts");
  }
  if (notification.kind === "volunteer_reminder") {
    return subscriber.roles.includes("volunteer")
      && subscriber.topics.includes("volunteer_reminders");
  }
  return subscriber.roles.includes("campaign_staff")
    && subscriber.topics.includes("campaign_reports");
}

function omitNotificationId(notification: Notification): Omit<Notification, "notificationId"> {
  const { notificationId: _notificationId, ...content } = notification;
  return content;
}
