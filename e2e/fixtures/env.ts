import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ENV_FILE = path.resolve(HERE, "../../.env.test");

export interface E2EEnv {
  apiBase: string;
  webBase: string;
  a: Tenant;
  b: Tenant;
  /** Non-admin roles in academy A, seeded for the role-boundary specs. */
  aCoach: Tenant;
  aSuperAdmin: Tenant;
  /**
   * Academy B's SUPER_ADMIN. Needed by the tenant matrix: a handful of endpoints
   * are SUPER_ADMIN-only and refuse an ADMIN with 403 before they ever look the
   * tournament up, so probing them as B's ADMIN proves the ROLE gate and says
   * nothing about the TENANT one. The credentials were already in `.env.test`.
   */
  bSuperAdmin: Tenant;
  /**
   * The PLATFORM_ADMIN, for tenant provisioning only.
   *
   * roles.md limits this role to academy onboarding and player-count billing, so
   * it is used by exactly one spec — BUG-22's, which has to create real academies
   * to prove their player-id prefixes cannot collide.
   */
  platform: Tenant;
  db: { name: string; user: string; host: string; port: string };
}
export interface Tenant {
  slug: string;
  origin: string;   // http://<slug>.localhost:8081 — needed because the login
                    // endpoint resolves the tenant from the Host header
  email: string;
  password: string;
}

let cached: E2EEnv | null = null;

const DEFAULT_WEB_BASE = "http://localhost:5173";

/**
 * The single place that decides which frontend the suite talks to: the
 * E2E_WEB_PORT override, falling back to .env.test's E2E_WEB_BASE, falling
 * back to http://localhost:5173. playwright.config.ts and config() both read
 * webBase through here (config() calls it while building `cached`; the config
 * file just uses the already-resolved config().webBase) so they can't disagree
 * about which port is live — the thing that broke tournament-list.spec.ts,
 * section-14.spec.ts and section-16.spec.ts when the config's own override
 * lived only in playwright.config.ts and those specs read .env.test directly.
 */
export function resolveWebBase(configuredBase?: string): string {
  const base = configuredBase || DEFAULT_WEB_BASE;
  const port = process.env.E2E_WEB_PORT;
  return port ? base.replace(/:\d+$/, `:${port}`) : base;
}

/**
 * Reads .env.test — a gitignored file (.gitignore:26, `.env.*`) holding the two
 * local test-academy logins. It is NOT committed and NOT shared; regenerate it
 * with docs/testing/t20-scoring/TEST-PLAN.md if it is missing.
 */
export function config(): E2EEnv {
  if (cached) return cached;

  if (!fs.existsSync(ENV_FILE)) {
    throw new Error(
      `Missing ${ENV_FILE}.\n` +
        `The scoring suite needs local credentials for the two test academies.\n` +
        `See docs/testing/t20-scoring/TEST-PLAN.md § "First-time setup".`,
    );
  }

  const raw: Record<string, string> = {};
  for (const line of fs.readFileSync(ENV_FILE, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i > 0) raw[t.slice(0, i).trim()] = t.slice(i + 1).trim();
  }

  const need = (k: string) => {
    const v = raw[k];
    if (!v) throw new Error(`${ENV_FILE} is missing ${k}`);
    return v;
  };

  cached = {
    apiBase: need("E2E_API_BASE"),
    webBase: resolveWebBase(raw["E2E_WEB_BASE"]),
    a: {
      slug: need("E2E_A_SLUG"),
      origin: need("E2E_A_ORIGIN"),
      // E2E_AS_SUPER_ADMIN=1 runs the whole suite as academy A's SUPER_ADMIN
      // instead of its ADMIN. Used to confirm the scoring and kit rules behave
      // identically for a branchless super admin.
      email: process.env.E2E_AS_SUPER_ADMIN === "1"
        ? need("E2E_A_SUPERADMIN_EMAIL") : need("E2E_A_EMAIL"),
      password: process.env.E2E_AS_SUPER_ADMIN === "1"
        ? need("E2E_A_SUPERADMIN_PASSWORD") : need("E2E_A_PASSWORD"),
    },
    platform: {
      slug: "platform",
      origin: need("E2E_PLATFORM_ORIGIN"),
      email: need("E2E_PLATFORM_EMAIL"),
      password: need("E2E_PLATFORM_PASSWORD"),
    },
    aCoach: {
      slug: need("E2E_A_SLUG"),
      origin: need("E2E_A_ORIGIN"),
      email: need("E2E_A_COACH_EMAIL"),
      password: need("E2E_A_COACH_PASSWORD"),
    },
    aSuperAdmin: {
      slug: need("E2E_A_SLUG"),
      origin: need("E2E_A_ORIGIN"),
      email: need("E2E_A_SUPERADMIN_EMAIL"),
      password: need("E2E_A_SUPERADMIN_PASSWORD"),
    },
    b: {
      slug: need("E2E_B_SLUG"),
      origin: need("E2E_B_ORIGIN"),
      email: need("E2E_B_EMAIL"),
      password: need("E2E_B_PASSWORD"),
    },
    bSuperAdmin: {
      slug: need("E2E_B_SLUG"),
      origin: need("E2E_B_ORIGIN"),
      email: need("E2E_B_SUPERADMIN_EMAIL"),
      password: need("E2E_B_SUPERADMIN_PASSWORD"),
    },
    db: {
      name: need("E2E_DB_NAME"),
      user: need("E2E_DB_USER"),
      host: need("E2E_DB_HOST"),
      port: need("E2E_DB_PORT"),
    },
  };
  return cached;
}
