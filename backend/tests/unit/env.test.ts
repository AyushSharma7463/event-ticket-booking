import { describe, expect, it } from "vitest";
import { parseEnv } from "../../src/config/env.js";

describe("parseEnv", () => {
  const validBaseEnv = {
    DATABASE_URL: "postgresql://user:pass@localhost:5432/test_db",
    JWT_SECRET: "a-very-strong-test-secret-with-at-least-32-chars",
  };

  it("parses valid environment variables and applies sensible defaults", () => {
    const config = parseEnv(validBaseEnv);

    expect(config.PORT).toBe(5000);
    expect(config.NODE_ENV).toBe("development");
    expect(config.DATABASE_URL).toBe(validBaseEnv.DATABASE_URL);
    expect(config.JWT_SECRET).toBe(validBaseEnv.JWT_SECRET);
    expect(config.JWT_EXPIRES_IN).toBe("1d");
  });

  it("coerces valid PORT and NODE_ENV overrides", () => {
    const config = parseEnv({
      ...validBaseEnv,
      PORT: "8080",
      NODE_ENV: "test",
      JWT_EXPIRES_IN: "2h",
    });

    expect(config.PORT).toBe(8080);
    expect(config.NODE_ENV).toBe("test");
    expect(config.JWT_EXPIRES_IN).toBe("2h");
  });

  it("throws when DATABASE_URL is missing", () => {
    expect(() =>
      parseEnv({
        JWT_SECRET: validBaseEnv.JWT_SECRET,
      }),
    ).toThrow(/DATABASE_URL/);
  });

  it("throws when JWT_SECRET is shorter than 32 characters", () => {
    expect(() =>
      parseEnv({
        DATABASE_URL: validBaseEnv.DATABASE_URL,
        JWT_SECRET: "too-short",
      }),
    ).toThrow(/JWT_SECRET/);
  });

  it("throws when PORT is not a valid port number", () => {
    expect(() =>
      parseEnv({
        ...validBaseEnv,
        PORT: "not-a-number",
      }),
    ).toThrow(/PORT/);
  });
});
