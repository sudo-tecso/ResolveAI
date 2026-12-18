from fastapi import HTTPException, status

from app.core.security import AuthenticatedUser
from app.repositories.supabase_repo import UserRepository
from app.schemas.common import ProvisionUserRequest, UpdateUserRequest
from app.services.audit import write_audit_log


class UserService:
    """Business logic for Administrator-provisioned user management."""

    @staticmethod
    def provision_user(payload: ProvisionUserRequest, admin: AuthenticatedUser) -> dict:
        user_id = UserRepository.create_auth_user(str(payload.email), payload.temporary_password)
        if not user_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Failed to create Supabase Auth user.",
            )
        try:
            profile = UserRepository.insert_profile(
                {
                    "id": user_id,
                    "full_name": payload.full_name,
                    "email": str(payload.email),
                    "role_id": payload.role_id,
                    "department": payload.department,
                    "is_active": True,
                }
            )
        except Exception as exc:
            UserRepository.delete_auth_user(user_id)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Failed to create user profile; auth user rolled back.",
            ) from exc

        write_audit_log(admin.id, f"Provisioned user {payload.email}", "Profile", user_id)
        return profile

    @staticmethod
    def update_user(
        user_id: str, payload: UpdateUserRequest, admin: AuthenticatedUser
    ) -> dict:
        updates = payload.model_dump(exclude_none=True)
        if not updates:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail="No fields to update."
            )
        updated = UserRepository.update_profile(user_id, updates)
        if not updated:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="User profile not found."
            )
        write_audit_log(admin.id, "Updated user profile/role", "Profile", user_id)
        return updated
