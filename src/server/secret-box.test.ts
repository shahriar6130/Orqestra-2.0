import { describe, expect, it } from "vitest";
import { isSealed, seal, unseal } from "./secret-box";

const env = { AUTH_SECRET: "a-long-enough-secret-for-tests-0123456789" };
describe("secret box", () => {
  it("round-trips and hides the text", () => {
    const s = seal('{"token":"sk-live-123"}', env);
    expect(isSealed(s)).toBe(true);
    expect(s).not.toContain("sk-live");
    expect(unseal(s, env)).toBe('{"token":"sk-live-123"}');
  });
  it("uses a fresh nonce each time", () => expect(seal("x", env)).not.toBe(seal("x", env)));
  it("cannot be opened with another secret or tampered with", () => {
    const s = seal("hello", env);
    expect(unseal(s, { AUTH_SECRET: "another-secret-another-secret-0000" })).toBeNull();
    expect(unseal(s.slice(0, -3) + "AAA", env)).toBeNull();
    expect(unseal(s, {})).toBeNull();
  });
  it("leaves plain text alone, and does not encrypt without a secret", () => {
    expect(unseal("plain", env)).toBe("plain");
    expect(seal("plain", {})).toBe("plain");
  });
});
