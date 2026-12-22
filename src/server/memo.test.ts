import { afterEach, describe, expect, it, vi } from "vitest";
import { forget, remember } from "./memo";

afterEach(() => { forget(); vi.useRealTimers(); });

describe("memo", () => {
  it("asks once within the time, again after it, and again after being forgotten", async () => {
    vi.useFakeTimers();
    const load = vi.fn(async () => "v");
    await remember("k", 1000, load); await remember("k", 1000, load);
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1001);
    await remember("k", 1000, load);
    expect(load).toHaveBeenCalledTimes(2);
    forget("k");
    await remember("k", 1000, load);
    expect(load).toHaveBeenCalledTimes(3);
  });
  it("forgets by prefix only, and keeps different keys apart", async () => {
    const a = vi.fn(async () => 1), b = vi.fn(async () => 2);
    await remember("policy:x", 1000, a); await remember("session:y", 1000, b);
    forget("policy:");
    await remember("policy:x", 1000, a); await remember("session:y", 1000, b);
    expect(a).toHaveBeenCalledTimes(2); expect(b).toHaveBeenCalledTimes(1);
  });
  it("does not remember a failure", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce("ok");
    await expect(remember("k", 1000, load)).rejects.toThrow("down");
    expect(await remember("k", 1000, load)).toBe("ok");
  });
});
