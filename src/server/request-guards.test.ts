import { afterEach, describe, expect, it } from "vitest";
import { requestIp } from "./throttle";
import { cronAuthorized, refuseBigBody } from "./request-guards";

const h = (o: Record<string, string>) => new Headers(o);

describe("refuseBigBody", () => {
  it("lets a body of the declared size through", () => expect(refuseBigBody(h({ "content-length": "1000" }), 2000)).toBeNull());
  it("refuses one over the limit", () => expect(refuseBigBody(h({ "content-length": "5000" }), 2000)).toEqual({ status: 413 }));
  it("refuses one that does not say how large it is (chunked)", () => expect(refuseBigBody(h({}), 2000)).toEqual({ status: 411 }));
  it("refuses a nonsense length", () => expect(refuseBigBody(h({ "content-length": "-5" }), 2000)).toEqual({ status: 411 }));
});

describe("cronAuthorized", () => {
  const secret = "s".repeat(30);
  it("accepts the bearer secret and the x-cron-secret header", () => {
    expect(cronAuthorized(new Request("http://x", { headers: { authorization: `Bearer ${secret}` } }), secret)).toBe(true);
    expect(cronAuthorized(new Request("http://x", { headers: { "x-cron-secret": secret } }), secret)).toBe(true);
  });
  it("refuses a wrong or missing secret", () => {
    expect(cronAuthorized(new Request("http://x", { headers: { authorization: "Bearer nope" } }), secret)).toBe(false);
    expect(cronAuthorized(new Request("http://x"), secret)).toBe(false);
  });
});

describe("requestIp", () => {
  afterEach(() => { delete process.env.TRUSTED_PROXY_HOPS; });
  it("prefers the platform's own header", () => expect(requestIp(h({ "x-vercel-forwarded-for": "1.2.3.4", "x-forwarded-for": "9.9.9.9" }))).toBe("1.2.3.4"));
  it("ignores an address the client wrote at the front of x-forwarded-for", () => expect(requestIp(h({ "x-forwarded-for": "6.6.6.6, 1.2.3.4" }))).toBe("1.2.3.4"));
  it("counts the configured number of proxies from the end", () => {
    process.env.TRUSTED_PROXY_HOPS = "2";
    expect(requestIp(h({ "x-forwarded-for": "6.6.6.6, 1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
  });
  it("is null when nothing is sent", () => expect(requestIp(h({}))).toBeNull());
});
