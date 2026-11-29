export {};

const response = await fetch("http://127.0.0.1:3000/notifications/fanout", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    notification: {
      kind: "volunteer_reminder",
      notificationId: "notice_shift_204",
      shiftId: "shift_food_bank_sat",
      startsAt: "2026-10-03T09:00:00.000Z",
    },
    subscribers: [
      { subscriberId: "person_amy", roles: ["volunteer"], topics: ["volunteer_reminders"] },
      { subscriberId: "person_lee", roles: ["donor"], topics: ["donor_receipts"] },
      { subscriberId: "person_sam", roles: ["volunteer"], topics: ["volunteer_reminders"] },
    ],
  }),
});

console.log(JSON.stringify(await response.json(), null, 2));
