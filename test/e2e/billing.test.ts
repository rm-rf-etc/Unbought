import { describe, it, expect, beforeAll, beforeEach } from "bun:test";
import { getProbes, userRow, getToken, authHeader } from "./helpers";
import type { ProbesInstance } from "@codery/probes";

let p: ProbesInstance;
let tokenFree: string;
let tokenPaid: string;

beforeAll(async () => {
  p = await getProbes();
});

describe("billing", () => {
  beforeEach(async () => {
    await p.sql.put({
      table: "users",
      rows: [
        userRow({ id: 1, username: "billfree", plan: "free" }),
        userRow({
          id: 2,
          username: "billpaid",
          plan: "paid",
          stripe_customer_id: "cus_123",
          stripe_subscription_id: "sub_456",
        }),
      ],
    });
    tokenFree = await getToken("billfree");
    tokenPaid = await getToken("billpaid");
  });

  it("creates checkout session for free user", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/billing/checkout",
      headers: authHeader(tokenFree),
    });
    expect(res.status).toBe(200);
    expect((res.body as any).url).toBeString();
  });

  it("rejects checkout for already paid user", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/billing/checkout",
      headers: authHeader(tokenPaid),
    });
    expect(res.status).toBe(409);
    expect((res.body as any).error.code).toBe("ALREADY_SUBSCRIBED");
  });

  it("processes subscription activation webhook", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/billing/webhook",
      headers: { "Stripe-Signature": "t=123,v1=valid_sig" },
      body: {
        id: "evt_activate_001",
        type: "checkout.session.completed",
        data: { object: { client_reference_id: "1", customer: "cus_new", subscription: "sub_new" } },
      },
    });
    expect(res.status).toBe(200);
  });

  it("processes subscription deletion webhook", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/billing/webhook",
      headers: { "Stripe-Signature": "t=123,v1=valid_sig" },
      body: {
        id: "evt_delete_001",
        type: "customer.subscription.deleted",
        data: { object: { client_reference_id: "2" } },
      },
    });
    expect(res.status).toBe(200);
  });

  it("handles subscription cancellation scheduled", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/billing/webhook",
      headers: { "Stripe-Signature": "t=123,v1=valid_sig" },
      body: {
        id: "evt_cancel_001",
        type: "customer.subscription.updated",
        data: {
          object: {
            client_reference_id: "2",
            cancel_at_period_end: true,
          },
        },
      },
    });
    expect(res.status).toBe(200);
  });

  it("handles duplicate webhook event idempotently", async () => {
    const event = {
      id: "evt_idempotent_001",
      type: "checkout.session.completed",
      data: { object: { client_reference_id: "1", customer: "cus_dup", subscription: "sub_dup" } },
    };
    const res1 = await p.http.send({
      method: "POST",
      path: "/api/v1/billing/webhook",
      headers: { "Stripe-Signature": "t=123,v1=valid_sig" },
      body: event,
    });
    expect(res1.status).toBe(200);
    const res2 = await p.http.send({
      method: "POST",
      path: "/api/v1/billing/webhook",
      headers: { "Stripe-Signature": "t=123,v1=valid_sig" },
      body: event,
    });
    expect(res2.status).toBe(200);
  });

  it("rejects webhook with invalid signature", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/billing/webhook",
      headers: { "Stripe-Signature": "t=bad,v1=invalid" },
      body: { id: "evt_bad", type: "checkout.session.completed", data: {} },
    });
    expect(res.status).toBe(400);
  });
});
