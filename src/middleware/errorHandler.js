export function notFound(req, res) {
    res.status(404).json({
        error: 'Requested resource not found.'
    });
}

export function errorHandler(err, req, res, next) {
    if (res.headersSent) {
        return next(err);
    }

    const status = err.status || err.statusCode || 500;

    console.error('Request error:', status);

    res.status(status).json({
        error: status === 500
            ? 'Internal server error.'
            : status === 400
                ? 'Invalid request data.'
                : err.message
    });
}