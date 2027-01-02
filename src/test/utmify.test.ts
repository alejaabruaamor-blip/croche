import { describe, expect, it } from "vitest";

import { utmifyOrder } from "../lib/utmify.server";

describe("venda enviada à UTMify", () => {
  const sale = {
    orderId: "abc",
    method: "pix" as const,
    plan: "completo" as const,
    cents: 3989,
    createdAt: "2027-01-01T09:33:54.856688-03:00",
    email: "cliente@example.com",
    utm: { utm_source: "fb" },
  };

  it("pendente vai sem data de aprovação e com a hora em UTC", () => {
    const order = utmifyOrder({ ...sale, status: "waiting_payment" });
    expect(order.createdAt).toBe("2027-01-01 12:33:54");
    expect(order.approvedDate).toBeNull();
    expect(order.trackingParameters).toMatchObject({ utm_source: "fb", sck: null });
    expect(order.commission.userCommissionInCents).toBe(3989);
  });

  it("aprovada leva a data do pagamento e desconta a taxa", () => {
    const order = utmifyOrder({
      ...sale,
      status: "paid",
      feeCents: 299,
      paidAt: "2027-01-01T09:33:59-03:00",
    });
    expect(order.approvedDate).toBe("2027-01-01 12:33:59");
    expect(order.commission).toMatchObject({ gatewayFeeInCents: 299, userCommissionInCents: 3690 });
  });
});
