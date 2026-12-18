from dataclasses import dataclass
from typing import Callable

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import get_settings
from app.core.permissions import Permission, has_permission
from app.core.supabase import get_supabase_admin

bearer_scheme = HTTPBearer(auto_error=False)

OPERATIONAL_ROLES = (
    "Administrator",
    "IT Manager",
    "IT Support Engineer",
    "Specialist",
    "Database Administrator",
    "Network Engineer",
)

VERIFICATION_ROLES = ("Administrator", "IT Manager")


@dataclass
class AuthenticatedUser:
    id: str
    email: str
    full_name: str
    role_id: str
    role_name: str
    department: str
    is_active: bool


def decode_supabase_jwt(token: str) -> dict:
    """Decode and validate a Supabase Auth JWT access token (ES256/RS256 via JWKS or HS256)."""
    settings = get_settings()
    try:
        header = jwt.get_unverified_header(token)
        alg = header.get("alg", "HS256")
        if alg == "HS256":
            if not settings.supabase_jwt_secret:
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="SUPABASE_JWT_SECRET is not configured on the server.",
                )
            return jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                audience="authenticated",
            )

        jwks_url = f"{settings.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
        jwks_client = jwt.PyJWKClient(jwks_url)
        signing_key = jwks_client.get_signing_key_from_jwt(token)
        return jwt.decode(
            token,
            signing_key.key,
            algorithms=["ES256", "RS256"],
            audience="authenticated",
        )
    except HTTPException:
        raise
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired. Please sign in again.",
        ) from exc
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        ) from exc


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> AuthenticatedUser:
    """Validate Bearer JWT and load the user's active profile and role from Supabase."""
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
        )

    payload = decode_supabase_jwt(credentials.credentials)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing subject claim.",
        )

    sb = get_supabase_admin()
    res = (
        sb.table("profiles")
        .select("id, full_name, email, role_id, department, is_active, roles(role_name)")
        .eq("id", user_id)
        .limit(1)
        .execute()
    )
    rows = res.data or []
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User profile not provisioned. Contact an Administrator.",
        )

    row = rows[0]
    if not row.get("is_active", False):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is deactivated.",
        )

    role_obj = row.get("roles") or {}
    role_name = role_obj.get("role_name", "Read Only User")

    return AuthenticatedUser(
        id=row["id"],
        email=row["email"],
        full_name=row["full_name"],
        role_id=row["role_id"],
        role_name=role_name,
        department=row.get("department", "IT Operations"),
        is_active=row["is_active"],
    )


def require_permission(permission: Permission) -> Callable[[AuthenticatedUser], AuthenticatedUser]:
    """FastAPI dependency enforcing central permission checks."""

    def _checker(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
        if not has_permission(user.role_name, permission):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{user.role_name}' does not have '{permission.value}' permission.",
            )
        return user

    return _checker


def require_roles(*allowed_roles: str) -> Callable[[AuthenticatedUser], AuthenticatedUser]:
    """FastAPI dependency enforcing role-based access control."""

    def _checker(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
        if user.role_name not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{user.role_name}' is not authorized for this action.",
            )
        return user

    return _checker
