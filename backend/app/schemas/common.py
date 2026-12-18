from typing import Literal
from pydantic import BaseModel, EmailStr, Field

IncidentCategory = Literal["Application", "Database", "Authentication", "Network", "Capacity"]
IncidentSeverity = Literal["Critical", "High", "Medium", "Low"]
IncidentPriority = Literal["P1", "P2", "P3", "P4"]
IncidentStatus = Literal["Open", "Investigating", "Pending", "Resolved", "Closed"]


class UserProfileOut(BaseModel):
    id: str
    full_name: str
    email: str
    role_id: str
    role_name: str
    department: str
    is_active: bool


class ProvisionUserRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    temporary_password: str = Field(min_length=8, max_length=128)
    role_id: str
    department: str = Field(default="IT Operations", max_length=120)


class UpdateUserRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    role_id: str | None = None
    department: str | None = Field(default=None, max_length=120)
    is_active: bool | None = None


class IncidentCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=255)
    description: str = Field(min_length=10)
    category: IncidentCategory
    severity: IncidentSeverity
    priority: IncidentPriority | None = None
    configuration_item_id: str | None = None


class IncidentUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=255)
    description: str | None = Field(default=None, min_length=10)
    category: IncidentCategory | None = None
    status: IncidentStatus | None = None
    assigned_to: str | None = None
    configuration_item_id: str | None = None
    severity: IncidentSeverity | None = None
    priority: IncidentPriority | None = None


class PaginatedIncidentsOut(BaseModel):
    items: list[dict]
    total: int
    page: int
    page_size: int
    total_pages: int


class InvestigationCreateRequest(BaseModel):
    findings: str = Field(min_length=3)
    actions_taken: str = ""


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    service: str
    database: str
    llm: str = "not_checked"


class RecurringGroupOut(BaseModel):
    configuration_item_id: str
    configuration_item_name: str
    category: str
    incident_count: int


class AnalyticsSummaryOut(BaseModel):
    total_incidents: int
    open_incidents: int
    critical_incidents: int
    critical_open_incidents: int
    resolved_incidents: int
    verified_resolutions: int
    mttr_minutes: float | None
    mttr_sample_size: int
    by_category: dict[str, int]
    by_status: dict[str, int]
    recurring_groups: list[RecurringGroupOut]
    recent_incidents: list[dict]


class ResolutionCreateRequest(BaseModel):
    root_cause: str = Field(min_length=3)
    resolution_description: str = Field(min_length=3)
    is_workaround: bool = False
    is_verified: bool = False
