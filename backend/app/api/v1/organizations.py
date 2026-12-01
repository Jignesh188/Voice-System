from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deps import get_current_user
from app.db.schemas.organization import Organization
from app.db.schemas.user import User
from app.schemas.organization import OrganizationDetailOut, OrganizationUpdateRequest

router = APIRouter(prefix="/organizations", tags=["Organizations"])


@router.get("/current", response_model=OrganizationDetailOut)
async def get_current_organization(ctx: tuple[User, Organization] = Depends(get_current_user)):
    _, org = ctx
    member_count = await User.find(User.organization_id == org.id).count()
    return OrganizationDetailOut(
        id=str(org.id),
        name=org.name,
        slug=org.slug,
        plan=org.plan,
        member_count=member_count,
        created_at=org.created_at,
    )


@router.patch("/current", response_model=OrganizationDetailOut)
async def update_current_organization(
    payload: OrganizationUpdateRequest,
    ctx: tuple[User, Organization] = Depends(get_current_user),
):
    user, org = ctx
    if user.role not in ("owner", "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only organization owners or admins can rename the workspace.",
        )
    org.name = payload.name.strip()
    org.updated_at = datetime.now(timezone.utc)
    await org.save()
    member_count = await User.find(User.organization_id == org.id).count()
    return OrganizationDetailOut(
        id=str(org.id),
        name=org.name,
        slug=org.slug,
        plan=org.plan,
        member_count=member_count,
        created_at=org.created_at,
    )
