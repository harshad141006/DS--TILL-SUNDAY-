from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase as AsyncDatabase
from typing import Dict, Any, List, Optional
from bson import ObjectId
from datetime import datetime, timedelta
from pydantic import BaseModel
from app.core.database import get_database
from app.api.routes.auth import get_current_user
from app.schemas.schemas import RoleEnum
import logging

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/od", tags=["On Duty"])

class ODApplyRequest(BaseModel):
    startDate: str
    endDate: str
    reason: str
    paymentProof: Optional[str] = None
    appliedScreenshot: Optional[str] = None

class ODStatusUpdate(BaseModel):
    status: str
    rejectionReason: Optional[str] = None

class ODReportSubmit(BaseModel):
    reportContent: str


async def _get_advised_student_user_ids(advisor: Dict[str, Any], db: AsyncDatabase) -> List[str]:
    faculty_doc = await db["faculty"].find_one({"user_id": advisor["id"]})
    if not faculty_doc:
        return []

    query: Dict[str, Any] = {}
    dept = faculty_doc.get("assigned_department")
    batch = faculty_doc.get("assigned_batch")
    section = faculty_doc.get("assigned_section")
    if dept:
        query["department"] = dept
    if batch:
        query["batch"] = batch
    if section:
        query["section"] = section

    students = await db["students"].find(query).to_list(None)
    return [s["user_id"] for s in students if s.get("user_id")]


async def _mark_od_attendance_for_date_range(
    db: AsyncDatabase,
    user_id: str,
    start_date: str,
    end_date: str,
) -> None:
    """Mark attendance as OD for all sessions within the approved date range."""
    student = await db["students"].find_one({"user_id": user_id})
    if not student:
        return

    student_id = str(student["_id"])
    start = datetime.strptime(start_date[:10], "%Y-%m-%d")
    end = datetime.strptime(end_date[:10], "%Y-%m-%d")
    current = start

    while current <= end:
        day_start = current.replace(hour=0, minute=0, second=0, microsecond=0)
        day_end = current.replace(hour=23, minute=59, second=59, microsecond=999999)

        sessions = await db["attendance_sessions"].find({
            "$or": [
                {"actual_start_time": {"$gte": day_start, "$lte": day_end}},
                {"scheduled_start_time": {"$gte": day_start, "$lte": day_end}},
            ]
        }).to_list(None)

        for session in sessions:
            session_id = str(session["_id"])
            existing = await db["attendance_records"].find_one({
                "session_id": session_id,
                "student_id": student_id,
            })
            if existing:
                if existing.get("status") not in ("present", "od"):
                    await db["attendance_records"].update_one(
                        {"_id": existing["_id"]},
                        {"$set": {"status": "od", "updated_at": datetime.utcnow()}},
                    )
            else:
                await db["attendance_records"].insert_one({
                    "session_id": session_id,
                    "student_id": student_id,
                    "marking_time": current,
                    "status": "od",
                    "wifi_bssid": "od_approved",
                    "face_confidence": 1.0,
                    "verified": True,
                    "created_at": datetime.utcnow(),
                    "updated_at": datetime.utcnow(),
                })

        current += timedelta(days=1)


async def _notify_student_od_status(
    db: AsyncDatabase,
    user_id: str,
    od_status: str,
    rejection_reason: Optional[str] = None,
) -> None:
    if od_status == "accepted":
        title = "OD Request Accepted"
        message = "Your On-Duty request has been approved by your advisor."
    else:
        title = "OD Request Rejected"
        message = f"Your On-Duty request was rejected. Reason: {rejection_reason or 'Not specified'}"

    await db["notifications"].insert_one({
        "user_id": user_id,
        "title": title,
        "message": message,
        "notification_type": "od_approval",
        "read": False,
        "created_at": datetime.utcnow(),
    })


@router.post("/", response_model=Dict[str, Any])
@router.post("", response_model=Dict[str, Any])
async def apply_od(
    payload: ODApplyRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncDatabase = Depends(get_database)
):
    try:
        if current_user.get("role") != RoleEnum.STUDENT:
            raise HTTPException(status_code=403, detail="Only students can apply for OD")

        if not payload.paymentProof:
            raise HTTPException(status_code=400, detail="Payment proof attachment is required")
        if not payload.appliedScreenshot:
            raise HTTPException(status_code=400, detail="Applied screenshot attachment is required")

        student = await db["students"].find_one({"user_id": current_user["id"]})
        if not student:
            raise HTTPException(status_code=404, detail="Student record not found")

        od_doc = {
            "userId": current_user["id"],
            "student_id": str(student["_id"]),
            "userEmail": current_user["email"],
            "userName": f"{current_user.get('first_name', '')} {current_user.get('last_name', '')}".strip(),
            "startDate": payload.startDate,
            "endDate": payload.endDate,
            "reason": payload.reason,
            "paymentProof": payload.paymentProof,
            "appliedScreenshot": payload.appliedScreenshot,
            "status": "pending",
            "rejectionReason": None,
            "reportContent": None,
            "createdAt": datetime.utcnow(),
            "updatedAt": datetime.utcnow(),
        }

        result = await db["od_requests"].insert_one(od_doc)

        return {
            "message": "OD Request submitted successfully",
            "od_request_id": str(result.inserted_id),
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to apply OD: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to submit OD request: {str(e)}")


@router.get("/student")
async def get_student_od_requests(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncDatabase = Depends(get_database)
):
    try:
        if current_user.get("role") != RoleEnum.STUDENT:
            raise HTTPException(status_code=403, detail="Only students can view their OD requests")

        records = await db["od_requests"].find({"userId": current_user["id"]}).sort("createdAt", -1).to_list(None)

        for r in records:
            r["id"] = str(r["_id"])
            r["_id"] = str(r["_id"])

        return records
    except Exception as e:
        logger.error(f"Failed to fetch student OD requests: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch requests")


@router.get("/advisor")
async def get_advisor_od_requests(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncDatabase = Depends(get_database)
):
    try:
        if current_user.get("role") not in [RoleEnum.ADVISOR, "hod", RoleEnum.FACULTY, RoleEnum.ADMIN, "admin"]:
            raise HTTPException(status_code=403, detail="Insufficient permissions")

        query: Dict[str, Any] = {"startDate": {"$exists": True}}
        if current_user.get("role") == RoleEnum.ADVISOR:
            advised_user_ids = await _get_advised_student_user_ids(current_user, db)
            if advised_user_ids:
                query["userId"] = {"$in": advised_user_ids}
            else:
                return []

        records = await db["od_requests"].find(query).sort("createdAt", -1).to_list(None)

        for r in records:
            r["id"] = str(r["_id"])
            r["_id"] = str(r["_id"])

        return records
    except Exception as e:
        logger.error(f"Failed to fetch advisor OD requests: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch requests")


@router.put("/{id}/status", response_model=Dict[str, Any])
async def update_od_status(
    id: str,
    payload: ODStatusUpdate,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncDatabase = Depends(get_database)
):
    try:
        if current_user.get("role") not in [RoleEnum.ADVISOR, "hod", RoleEnum.FACULTY, RoleEnum.ADMIN, "admin"]:
            raise HTTPException(status_code=403, detail="Insufficient permissions")

        if payload.status not in ["accepted", "rejected"]:
            raise HTTPException(status_code=400, detail="Invalid status")

        if payload.status == "rejected" and not payload.rejectionReason:
            raise HTTPException(status_code=400, detail="Rejection reason is required")

        od_doc = await db["od_requests"].find_one({"_id": ObjectId(id)})
        if not od_doc:
            raise HTTPException(status_code=404, detail="OD Request not found")

        update_data = {
            "status": payload.status,
            "rejectionReason": payload.rejectionReason if payload.status == "rejected" else None,
            "approved_by": current_user["id"],
            "approved_at": datetime.utcnow(),
            "updatedAt": datetime.utcnow(),
        }

        await db["od_requests"].update_one(
            {"_id": ObjectId(id)},
            {"$set": update_data},
        )

        user_id = od_doc.get("userId")
        if user_id:
            await _notify_student_od_status(db, user_id, payload.status, payload.rejectionReason)

            if payload.status == "accepted":
                await _mark_od_attendance_for_date_range(
                    db,
                    user_id,
                    od_doc.get("startDate", ""),
                    od_doc.get("endDate", ""),
                )

        return {"message": f"OD Request {payload.status} successfully"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to update OD status: {e}")
        raise HTTPException(status_code=500, detail="Failed to update OD request")


@router.put("/{id}/report", response_model=Dict[str, Any])
async def submit_od_report(
    id: str,
    payload: ODReportSubmit,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncDatabase = Depends(get_database)
):
    try:
        doc = await db["od_requests"].find_one({"_id": ObjectId(id)})
        if not doc:
            raise HTTPException(status_code=404, detail="OD Request not found")

        if doc.get("userId") != current_user["id"]:
            raise HTTPException(status_code=403, detail="Not your request")

        if doc.get("status") != "accepted":
            raise HTTPException(status_code=400, detail="OD Request must be accepted to submit report")

        if not payload.reportContent.strip():
            raise HTTPException(status_code=400, detail="Report content is required")

        await db["od_requests"].update_one(
            {"_id": ObjectId(id)},
            {"$set": {
                "reportContent": payload.reportContent.strip(),
                "reportSubmittedAt": datetime.utcnow(),
                "updatedAt": datetime.utcnow(),
            }},
        )

        return {"message": "Report submitted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to submit OD report: {e}")
        raise HTTPException(status_code=500, detail="Failed to submit report")
