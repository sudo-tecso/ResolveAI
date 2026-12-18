from fastapi import APIRouter, Depends, status

from app.core.permissions import Permission
from app.core.security import (
    OPERATIONAL_ROLES,
    AuthenticatedUser,
    get_current_user,
    require_permission,
    require_roles,
)
from app.repositories.supabase_repo import UserRepository
from app.schemas.common import ProvisionUserRequest, UpdateUserRequest
from app.services.user_service import UserService

router = APIRouter(tags=["users"])


@router.get("/roles")
def list_roles(_: AuthenticatedUser = Depends(get_current_user)) -> list[dict]:
    """List available RBAC roles."""
    return UserRepository.list_roles()


@router.get("/users")
def list_users(_: AuthenticatedUser = Depends(require_roles(*OPERATIONAL_ROLES))) -> list[dict]:
    """List provisioned user profiles (operational roles only; excludes Read Only User)."""
    return UserRepository.list_profiles()


@router.post("/users", status_code=status.HTTP_201_CREATED)
def provision_user(
    payload: ProvisionUserRequest,
    admin: AuthenticatedUser = Depends(require_permission(Permission.USER_MANAGE)),
) -> dict:
    """Administrator-provisioned user onboarding (creates Supabase Auth user + profile)."""
    return UserService.provision_user(payload, admin)


@router.patch("/users/{user_id}")
def update_user(
    user_id: str,
    payload: UpdateUserRequest,
    admin: AuthenticatedUser = Depends(require_permission(Permission.USER_MANAGE)),
) -> dict:
    """Update a user's role, department, or active status (Administrator only)."""
    return UserService.update_user(user_id, payload, admin)
