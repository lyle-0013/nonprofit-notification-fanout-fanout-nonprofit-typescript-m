import assert from "node:assert/strict";
import test from "node:test";
import { fanoutRequestSchema, planDeliveries } from "../src/notification_router.js";

test("a donor receipt reaches its donor and no other opted-in donor", () => {
  const request = fanoutRequestSchema.parse({
    notification: {
      kind: "donor_receipt",
      notificationId: "notice_501",
      donorId: "donor_alex",
      donationId: "gift_900",
      amountCents: 7500,
    },
    subscribers: [
      { subscriberId: "donor_alex", roles: ["donor"], topics: ["donor_receipts"] },
      { subscriberId: "donor_blair", roles: ["donor"], topics: ["donor_receipts"] },
      { subscriberId: "staff_casey", roles: ["campaign_staff"], topics: ["campaign_reports"] },
    ],
  });

  assert.deepEqual(planDeliveries(request).map((item) => item.subscriberId), ["donor_alex"]);
});
