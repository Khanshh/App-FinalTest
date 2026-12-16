from app.core.database import Base
from app.ownerapplication import models as ownerapplication_models  # noqa: F401


def test_owner_application_tables_registered_in_metadata():
    assert "owner_applications" in Base.metadata.tables
    assert "owner_application_documents" in Base.metadata.tables
    assert "owner_application_reviews" in Base.metadata.tables

    app_table = Base.metadata.tables["owner_applications"]
    assert {
        "id",
        "applicant_user_id",
        "applicant_name",
        "applicant_phone",
        "applicant_email",
        "facility_name",
        "facility_address",
        "status",
        "reviewer_user_id",
        "rejection_reason",
        "approved_venue_id",
        "submitted_at",
        "reviewed_at",
    }.issubset(app_table.columns.keys())
