from fastapi import APIRouter, Depends

from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.common import UserProfileOut

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/me", response_model=UserProfileOut)
def get_me(user: AuthenticatedUser = Depends(get_current_user)) -> UserProfileOut:
    """Return the authenticated user's profile and role."""
    return UserProfileOut(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        role_id=user.role_id,
        role_name=user.role_name,
        department=user.department,
        is_active=user.is_active,
    )
