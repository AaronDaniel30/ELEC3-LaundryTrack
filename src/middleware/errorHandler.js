export function notFound(req, res) {
    res.status(404).json({
        error: 'Requested resource not found.'
    });
}

export function errorHandler(err, req, res, next) {
    if (res.headersSent) {
        return next(err);
    }

    const requestedStatus = err.status || err.statusCode;

    const status =
        Number.isInteger(requestedStatus) &&
        requestedStatus >= 400 &&
        requestedStatus <= 599
            ? requestedStatus
            : 500;

    console.error('Request error:', status);

    let message = 'Request failed.';

    if (status === 502) {
        message = 'Payment or external service could not be verified. Please retry status refresh or contact the owner.';
    } else if (status === 503) {
        message = 'External service is not configured or temporarily unavailable.';
    } else if (status >= 500) {
        message = 'Internal server error.';
    } else if (err.publicMessage) {
        message = err.publicMessage;
    } else if (status === 400) {
        message = 'Invalid request data.';
    }

    res.status(status).json({
        error: message
    });
}
