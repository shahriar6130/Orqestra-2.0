import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { demoAvatarUrl } from "./demo-avatars";

describe("demo avatars", () => {
  it("gives the demo company's people a picture and nobody else", () => {
    expect(demoAvatarUrl("Amina Rahman")).toBe("/demo-avatars/amina.rahman.webp");
    expect(demoAvatarUrl("  mahin alam ")).toBe("/demo-avatars/mahin.alam.webp");
    expect(demoAvatarUrl("Someone Real")).toBeNull();
  });
  it("every listed picture exists on disk", () => {
    for (const n of ["Amina Rahman", "Rafiq Hasan", "Rukhsana Parvin", "Hasib Rahman", "Tuhin Mondal", "Jubayer Ahmed"]) {
      expect(existsSync(`public${demoAvatarUrl(n)}`)).toBe(true);
    }
  });
});
