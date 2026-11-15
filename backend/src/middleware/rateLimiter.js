import { logger } from "../utils/logger.js";

const rateLimitStore = new Map();
const WINDOW_SIZE = 60 * 1000; // 1 minute

export function createRateLimiter(maxRequests = 100, windowMs = WINDOW_SIZE) {
  return (req, res, next) => {
    const key = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();

    if (!rateLimitStore.has(key)) {
      rateLimitStore.set(key, []);
    }

    const requests = rateLimitStore.get(key);
    const recentRequests = requests.filter((timestamp) => now - timestamp < windowMs);

    if (recentRequests.length >= maxRequests) {
      logger.warn("Rate limit exceeded", {
        ip: key,
        requests: recentRequests.length,
        limit: maxRequests,
      });
      return res.status(429).json({
        error: "Too many requests",
        retryAfter: Math.ceil((recentRequests[0] + windowMs - now) / 1000),
      });
    }

    recentRequests.push(now);
    rateLimitStore.set(key, recentRequests);

    res.set("X-RateLimit-Limit", maxRequests);
    res.set("X-RateLimit-Remaining", maxRequests - recentRequests.length);
    res.set("X-RateLimit-Reset", new Date(now + windowMs).toISOString());

    next();
  };
}

export function createLoginRateLimiter(maxAttempts = 5, windowMs = 15 * 60 * 1000) {
  const loginAttempts = new Map();

  return (req, res, next) => {
    const key = (req.body?.adminId || req.ip || "unknown") + "_login";
    const now = Date.now();

    if (!loginAttempts.has(key)) {
      loginAttempts.set(key, []);
    }

    const attempts = loginAttempts.get(key);
    const recentAttempts = attempts.filter((timestamp) => now - timestamp < windowMs);

    if (recentAttempts.length >= maxAttempts) {
      const remainingTime = Math.ceil((recentAttempts[0] + windowMs - now) / 1000);
      logger.warn("Login rate limit exceeded", {
        key,
        attempts: recentAttempts.length,
        limit: maxAttempts,
      });
      return res.status(429).json({
        error: "Too many login attempts. Please try again later.",
        retryAfter: remainingTime,
      });
    }

    req.loginAttemptKey = key;
    req.loginAttempts = recentAttempts;
    req.loginAttemptStore = loginAttempts;

    next();
  };
}

export function recordFailedLoginAttempt(req) {
  if (req.loginAttemptKey && req.loginAttemptStore) {
    const attempts = req.loginAttemptStore.get(req.loginAttemptKey) || [];
    attempts.push(Date.now());
    req.loginAttemptStore.set(req.loginAttemptKey, attempts);
  }
}

export function clearLoginAttempts(req) {
  if (req.loginAttemptKey && req.loginAttemptStore) {
    req.loginAttemptStore.delete(req.loginAttemptKey);
  }
}
