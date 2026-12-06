// server/src/config/redis.js -- how to reach Redis (the shared to-do list for background jobs)
//
// Locally:   REDIS_URL=redis://127.0.0.1:6379
// Hosted:    REDIS_URL=rediss://default:PASSWORD@something.upstash.io:6379   ("rediss" = with encryption)

function redisOptions(extra = {}) {
  const url = new URL(process.env.REDIS_URL || "redis://127.0.0.1:6379");

  return {
    host: url.hostname,
    port: Number(url.port) || 6379,
    username: url.username ? decodeURIComponent(url.username) : undefined,
    password: url.password ? decodeURIComponent(url.password) : undefined,
    ...(url.protocol === "rediss:" ? { tls: {} } : {}),
    ...extra,
  };
}

module.exports = { redisOptions };
