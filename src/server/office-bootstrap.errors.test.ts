import { describe, expect, it } from "vitest";
import { explainDatabaseError } from "./office-bootstrap";

const NEON = "postgresql://u:secretpw@ep-x-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require";
const LOCAL = "postgresql://postgres@localhost:5432/orqestra";

describe("explainDatabaseError", () => {
  it("explains the common failures in plain words", () => {
    expect(explainDatabaseError({ code: "ENOTFOUND", message: "getaddrinfo ENOTFOUND x" }, NEON)).toMatch(/host name was not found/);
    expect(explainDatabaseError({ code: "ECONNREFUSED" }, LOCAL)).toMatch(/Nothing is listening/);
    expect(explainDatabaseError({ code: "28P01", message: "password authentication failed for user" }, NEON)).toMatch(/user name or password/);
    expect(explainDatabaseError({ code: "3D000", message: 'database "neondb" does not exist' }, NEON)).toMatch(/"neondb" does not exist/);
    expect(explainDatabaseError({ message: "connection is insecure (try using sslmode=require)" }, NEON)).toMatch(/sslmode=require/);
    expect(explainDatabaseError(new Error("Connection terminated due to connection timeout"), NEON)).toMatch(/waking up/);
    expect(explainDatabaseError(new Error("something odd"), NEON)).toMatch(/Check the URL/);
  });
  it("never repeats the password or user name", () => {
    for (const e of [{ code: "28P01", message: "password authentication failed for user u" }, new Error("boom secretpw")]) expect(explainDatabaseError(e, NEON)).not.toMatch(/secretpw|\bu:/);
  });
});
