export function requestLogger(req, res, next) {
    const start = Date.now();
    const requestPath = req.originalUrl.split('?')[0];

    res.on('finish', () => {
        const duration = Date.now() - start;

        console.log(
            `${req.method} ${requestPath} ${res.statusCode} - ${duration}ms`
        );
    });

    next();
}