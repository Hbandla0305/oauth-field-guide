// The connection string the running app uses. In production it must be APP_DATABASE_URL (the
// least-privilege app_runtime role, scripts/create-runtime-role.ts): falling back to DATABASE_URL
// there would silently run the app as the database owner, so it throws instead. Locally and on
// previews, DATABASE_URL (the owner) is still the fallback. Undefined when neither is set.
export function appDatabaseUrl(): string | undefined {
  const app = process.env.APP_DATABASE_URL;
  if (app) return app;
  if (process.env.VERCEL_ENV === "production") throw new Error("APP_DATABASE_URL must be set in production (the app never runs as the database owner)");
  return process.env.DATABASE_URL;
}
