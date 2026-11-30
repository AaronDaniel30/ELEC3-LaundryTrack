export function createAuthRateLimit({
    max = 30,
    windowMs = 15 * 60 * 1000,
    now = Date.now
} = {}) {
    const requests = new Map();

    let currentWindow = null;

    return function (req, res, next) {
        const time = now();

        const windowStart =
            Math.floor(time / windowMs) * windowMs;

        if (windowStart !== currentWindow) {
            requests.clear();
            currentWindow = windowStart;
        }

        const key =
            req.ip ||
            req.socket.remoteAddress ||
            'unknown';

        const count = requests.get(key) || 0;

        if (
            count >= max ||
            (!requests.has(key) && requests.size >= 10000)
        ) {
            const retryAfter = Math.max(
                1,
                Math.ceil(
                    (windowStart + windowMs - time) / 1000
                )
            );

            res.set('Retry-After', String(retryAfter));

            return res.status(429).json({
                error: 'Too many requests. Please try again later.'
            });
        }

        requests.set(key, count + 1);

        next();
    };
}
