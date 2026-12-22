import { describe, expect, it } from "vitest";
import { cleanDatabaseUrl, describeTarget, directDatabaseUrl, maskDatabaseUrl } from "./database-url";

const NEON = "postgresql://neondb_owner:npg_AbC123xyz@ep-cool-sun-a1b2c3d4-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require";

describe("cleanDatabaseUrl", () => {
  it("accepts a local URL unchanged, including mixed-case names and no user", () => {
    for (const u of ["postgresql://postgres@localhost:5432/orqestra", "postgresql://operator@localhost:5432/Mixed_Case_Office", "postgresql://localhost/orqestra"]) expect(cleanDatabaseUrl(u)).toBe(u);
  });

  it("accepts a Neon connection string exactly as the dashboard shows it", () => {
    expect(cleanDatabaseUrl(NEON)).toBe(NEON);
  });

  it("accepts the other ways people paste it", () => {
    const base = "postgresql://u:p@db.example.com:5432/office?sslmode=require";
    for (const pasted of [`  ${base}  `, `"${base}"`, `'${base}'`, `DATABASE_URL=${base}`, `DATABASE_URL="${base}"`, `psql '${base}'`, `export DATABASE_URL='${base}';`]) expect(cleanDatabaseUrl(pasted), pasted).toBe(base);
    expect(cleanDatabaseUrl("postgres://u:p@db.example.com/office?sslmode=require")).toBe("postgresql://u:p@db.example.com/office?sslmode=require");
  });

  it("adds sslmode=require to an online database that names none, but not to a local one", () => {
    expect(cleanDatabaseUrl("postgresql://u:p@ep-x.neon.tech/neondb")).toBe("postgresql://u:p@ep-x.neon.tech/neondb?sslmode=require");
    expect(cleanDatabaseUrl("postgresql://postgres@localhost/orqestra")).toBe("postgresql://postgres@localhost/orqestra");
    expect(cleanDatabaseUrl("postgresql://u:p@db.example.com/office?sslmode=disable")).toContain("sslmode=disable");
  });

  it("keeps the name 'postgres' usable online (Supabase) but not on this computer", () => {
    expect(cleanDatabaseUrl("postgresql://u:p@db.supabase.co:5432/postgres")).not.toBeNull();
    expect(cleanDatabaseUrl("postgresql://u@localhost/postgres")).toBeNull();
    expect(cleanDatabaseUrl("postgresql://u@localhost/template1")).toBeNull();
  });

  it("refuses options that could redirect the connection, and anything that is not PostgreSQL", () => {
    for (const bad of ["postgresql://u@db.example.com/office?host=other", "postgresql://u@db.example.com/office?sslrootcert=/etc/passwd", "postgresql://u@db.example.com/office?sslmode=bogus",
      "https://db.example.com/office", "mysql://u@db.example.com/office", "not a url", "", "postgresql://u@db.example.com/", "postgresql://u@db.example.com/bad name", "postgresql://u@db.example.com/office#frag"]) expect(cleanDatabaseUrl(bad), bad).toBeNull();
  });

  it("encodes special characters in a password and keeps them", () => {
    const url = "postgresql://orq:p%40ss%3Aw%2Frd%231@localhost:5432/orqestra";
    expect(cleanDatabaseUrl(url)).toBe(url);
    expect(decodeURIComponent(new URL(url).password)).toBe("p@ss:w/rd#1");
  });
});

describe("directDatabaseUrl", () => {
  it("drops Neon's -pooler from the host so migrations can run", () => {
    expect(directDatabaseUrl(NEON)).toBe(NEON.replace("-pooler", ""));
  });
  it("removes pgbouncer=true and leaves other URLs alone", () => {
    expect(directDatabaseUrl("postgresql://u:p@pool.example.com:6543/office?pgbouncer=true&sslmode=require")).toBe("postgresql://u:p@pool.example.com:6543/office?sslmode=require");
    expect(directDatabaseUrl("postgresql://postgres@localhost:5432/orqestra")).toBe("postgresql://postgres@localhost:5432/orqestra");
  });
});

describe("showing a URL", () => {
  it("hides the password", () => {
    expect(maskDatabaseUrl("postgresql://orq:secret@localhost:5432/orqestra")).not.toContain("secret");
    expect(maskDatabaseUrl("postgresql://orq@localhost:5432/orqestra")).toBe("postgresql://orq@localhost:5432/orqestra");
  });
  it("describes the target without the user or password", () => {
    expect(describeTarget(NEON)).toEqual({ host: "ep-cool-sun-a1b2c3d4-pooler.ap-southeast-1.aws.neon.tech", database: "neondb", local: false });
    expect(describeTarget("postgresql://u@localhost/office")?.local).toBe(true);
  });
});
