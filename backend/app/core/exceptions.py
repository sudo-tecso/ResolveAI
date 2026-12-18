import logging
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

logger = logging.getLogger("resolveai.errors")


def register_exception_handlers(app: FastAPI) -> None:
    """Register consistent, safe JSON error handlers without leaking secrets or stack traces."""

    @app.exception_handler(HTTPException)
    async def http_exception_handler(_: Request, exc: HTTPException) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            headers=exc.headers,
            content={
                "detail": exc.detail,
                "error": {
                    "code": f"http_{exc.status_code}",
                    "message": str(exc.detail),
                },
            },
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content={
                "detail": "Request validation failed.",
                "error": {
                    "code": "validation_error",
                    "message": "One or more input fields are invalid.",
                    "fields": [
                        {
                            "loc": ".".join(str(x) for x in err.get("loc", [])),
                            "msg": err.get("msg", "Invalid value"),
                        }
                        for err in exc.errors()
                    ],
                },
            },
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_: Request, exc: Exception) -> JSONResponse:
        logger.error("Unhandled server error: %s", exc.__class__.__name__)
        is_db_error = "APIError" in exc.__class__.__name__ or "Postgrest" in exc.__class__.__name__
        code_status = (
            status.HTTP_503_SERVICE_UNAVAILABLE
            if is_db_error
            else status.HTTP_500_INTERNAL_SERVER_ERROR
        )
        msg = (
            "Database service temporarily unavailable."
            if is_db_error
            else "An unexpected internal error occurred."
        )
        return JSONResponse(
            status_code=code_status,
            content={
                "detail": msg,
                "error": {
                    "code": "database_error" if is_db_error else "internal_server_error",
                    "message": msg,
                },
            },
        )
