"""
SQLAlchemy Models for JanRakshAI
================================
All database models using SQLAlchemy ORM with SQLite
"""

from sqlalchemy import (
    Column, String, Integer, Float, Boolean, DateTime, Text, Enum, ForeignKey, Table, JSON
)
from sqlalchemy.orm import relationship
from database import Base
from datetime import datetime
import uuid
import enum


def gen_uuid():
    return str(uuid.uuid4())


def utc_iso(dt):
    """Serialize a naive-UTC timestamp with an explicit "Z" so browsers convert it to local time."""
    return dt.isoformat() + "Z" if dt else None


# ─── Enums ──────────────────────────────────────────────

class Role(str, enum.Enum):
    ADMIN = "ADMIN"
    OFFICER = "OFFICER"

class OfficerStatus(str, enum.Enum):
    INVITED = "INVITED"
    ACTIVE = "ACTIVE"
    SUSPENDED = "SUSPENDED"
    INACTIVE = "INACTIVE"

class PatrolStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"
    PAUSED = "PAUSED"

class BodycamStatus(str, enum.Enum):
    RECORDING = "RECORDING"
    OFFLINE = "OFFLINE"
    PAUSED = "PAUSED"
    ERROR = "ERROR"

class SignalStrength(str, enum.Enum):
    STRONG = "STRONG"
    MEDIUM = "MEDIUM"
    WEAK = "WEAK"
    NONE = "NONE"

class ComplaintStatus(str, enum.Enum):
    OPEN = "OPEN"
    INVESTIGATING = "INVESTIGATING"
    RESOLVED = "RESOLVED"
    CLOSED = "CLOSED"

class ComplaintPriority(str, enum.Enum):
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"

class FIRStatus(str, enum.Enum):
    DRAFT = "DRAFT"
    FILED = "FILED"
    UNDER_INVESTIGATION = "UNDER_INVESTIGATION"
    CLOSED = "CLOSED"
    TRANSFERRED = "TRANSFERRED"

class AlertType(str, enum.Enum):
    EMERGENCY = "EMERGENCY"
    HOTSPOT = "HOTSPOT"
    SYSTEM = "SYSTEM"
    FIR = "FIR"
    PATROL = "PATROL"
    COMPLAINT = "COMPLAINT"

class ZoneType(str, enum.Enum):
    TRANSPORT = "TRANSPORT"
    COMMERCIAL = "COMMERCIAL"
    MIXED = "MIXED"
    RESIDENTIAL = "RESIDENTIAL"
    SLUM = "SLUM"
    INDUSTRIAL = "INDUSTRIAL"


# ─── Association Tables ─────────────────────────────────

patrol_officers = Table(
    "patrol_officers",
    Base.metadata,
    Column("patrol_id", String, ForeignKey("patrols.id"), primary_key=True),
    Column("officer_id", String, ForeignKey("police_officers.id"), primary_key=True),
)


# ─── Models ─────────────────────────────────────────────

class PoliceOfficer(Base):
    __tablename__ = "police_officers"

    id = Column(String, primary_key=True, default=gen_uuid)
    clerk_user_id = Column(String, unique=True, nullable=True)
    email = Column(String, unique=True, nullable=False)
    name = Column(String, nullable=True)
    rank = Column(String, nullable=True)
    badge = Column(String, nullable=True)
    phone = Column(String, nullable=True)
    role = Column(String, default=Role.OFFICER.value)
    status = Column(String, default=OfficerStatus.INVITED.value)
    password_hash = Column(String, nullable=True)
    last_login_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relations
    patrols = relationship("Patrol", secondary=patrol_officers, back_populates="officers")
    leading_patrols = relationship("Patrol", back_populates="lead_officer", foreign_keys="Patrol.lead_officer_id")
    complaints_handled = relationship("Complaint", back_populates="handler", foreign_keys="Complaint.handler_id")
    firs_registered = relationship("FIR", back_populates="registered_by", foreign_keys="FIR.registered_by_id")
    firs_assigned = relationship("FIR", back_populates="assigned_to", foreign_keys="FIR.assigned_to_id")

    def to_dict(self):
        return {
            "id": self.id,
            "clerkUserId": self.clerk_user_id,
            "email": self.email,
            "name": self.name,
            "rank": self.rank,
            "badge": self.badge,
            "phone": self.phone,
            "role": self.role,
            "status": self.status,
            "hasPassword": bool(self.password_hash),
            "lastLoginAt": utc_iso(self.last_login_at),
            "createdAt": utc_iso(self.created_at),
            "updatedAt": utc_iso(self.updated_at),
        }


class Zone(Base):
    __tablename__ = "zones"

    id = Column(String, primary_key=True, default=gen_uuid)
    zone_id = Column(String, unique=True, nullable=False)
    name = Column(String, nullable=False)
    coords = Column(JSON, default=list)
    type = Column(String, default=ZoneType.MIXED.value)
    pop_density = Column(Integer, default=0)
    crowd_base = Column(Float, default=0.0)
    lighting = Column(Float, default=0.5)
    cctv_density = Column(Float, default=0.3)
    police_score = Column(Float, default=0.5)
    patrol_freq = Column(Integer, default=0)
    risk_base = Column(Float, default=0.5)
    crime_rates = Column(JSON, default=dict)
    risk_score = Column(Float, nullable=True)
    last_updated = Column(DateTime, default=datetime.utcnow)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relations
    patrols = relationship("Patrol", back_populates="zone")
    complaints = relationship("Complaint", back_populates="zone")
    firs = relationship("FIR", back_populates="zone")
    alerts = relationship("Alert", back_populates="zone")

    def to_dict(self):
        return {
            "id": self.id,
            "zoneId": self.zone_id,
            "name": self.name,
            "coords": self.coords or [],
            "type": self.type,
            "popDensity": self.pop_density,
            "crowdBase": self.crowd_base,
            "lighting": self.lighting,
            "cctvDensity": self.cctv_density,
            "policeScore": self.police_score,
            "patrolFreq": self.patrol_freq,
            "riskBase": self.risk_base,
            "crimeRates": self.crime_rates or {},
            "riskScore": self.risk_score,
            "lastUpdated": utc_iso(self.last_updated),
            "createdAt": utc_iso(self.created_at),
        }


class Patrol(Base):
    __tablename__ = "patrols"

    id = Column(String, primary_key=True, default=gen_uuid)
    patrol_number = Column(String, unique=True, nullable=False)
    status = Column(String, default=PatrolStatus.ACTIVE.value)
    bodycam_status = Column(String, default=BodycamStatus.OFFLINE.value)
    signal_strength = Column(String, default=SignalStrength.NONE.value)
    current_lat = Column(Float, nullable=True)
    current_lng = Column(Float, nullable=True)
    last_location_update = Column(DateTime, nullable=True)
    start_time = Column(DateTime, default=datetime.utcnow)
    end_time = Column(DateTime, nullable=True)
    scheduled_start = Column(DateTime, nullable=True)
    scheduled_end = Column(DateTime, nullable=True)
    route_data = Column(JSON, nullable=True)
    checkpoints = Column(JSON, nullable=True)
    completed_checkpoints = Column(Integer, default=0)
    total_checkpoints = Column(Integer, default=0)
    zone_id = Column(String, ForeignKey("zones.id"), nullable=True)
    lead_officer_id = Column(String, ForeignKey("police_officers.id"), nullable=True)
    distance_covered = Column(Float, nullable=True)
    incidents_reported = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relations
    zone = relationship("Zone", back_populates="patrols")
    lead_officer = relationship("PoliceOfficer", back_populates="leading_patrols", foreign_keys=[lead_officer_id])
    officers = relationship("PoliceOfficer", secondary=patrol_officers, back_populates="patrols")
    firs = relationship("FIR", back_populates="patrol")
    alerts = relationship("Alert", back_populates="patrol")

    def to_dict(self):
        return {
            "id": self.id,
            "patrolNumber": self.patrol_number,
            "status": self.status,
            "bodycamStatus": self.bodycam_status,
            "signalStrength": self.signal_strength,
            "currentLat": self.current_lat,
            "currentLng": self.current_lng,
            "lastLocationUpdate": utc_iso(self.last_location_update),
            "startTime": utc_iso(self.start_time),
            "endTime": utc_iso(self.end_time),
            "scheduledStart": self.scheduled_start.isoformat() if self.scheduled_start else None,
            "scheduledEnd": self.scheduled_end.isoformat() if self.scheduled_end else None,
            "routeData": self.route_data,
            "checkpoints": self.checkpoints,
            "completedCheckpoints": self.completed_checkpoints,
            "totalCheckpoints": self.total_checkpoints,
            "zoneId": self.zone_id,
            "leadOfficerId": self.lead_officer_id,
            "distanceCovered": self.distance_covered,
            "incidentsReported": self.incidents_reported,
            "createdAt": utc_iso(self.created_at),
            "zone": self.zone.to_dict() if self.zone else None,
            "leadOfficer": self.lead_officer.to_dict() if self.lead_officer else None,
            "officers": [o.to_dict() for o in self.officers] if self.officers else [],
        }


class Complaint(Base):
    __tablename__ = "complaints"

    id = Column(String, primary_key=True, default=gen_uuid)
    complaint_number = Column(String, unique=True, nullable=False)
    type = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    location = Column(String, nullable=False)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    status = Column(String, default=ComplaintStatus.OPEN.value)
    priority = Column(String, default=ComplaintPriority.LOW.value)
    reporter_name = Column(String, nullable=True)
    reporter_phone = Column(String, nullable=True)
    reporter_email = Column(String, nullable=True)
    is_anonymous = Column(Boolean, default=False)
    handler_id = Column(String, ForeignKey("police_officers.id"), nullable=True)
    zone_id = Column(String, ForeignKey("zones.id"), nullable=True)
    resolution = Column(Text, nullable=True)
    resolved_at = Column(DateTime, nullable=True)
    linked_fir_id = Column(String, ForeignKey("firs.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relations
    handler = relationship("PoliceOfficer", back_populates="complaints_handled", foreign_keys=[handler_id])
    zone = relationship("Zone", back_populates="complaints")
    linked_fir = relationship("FIR", back_populates="complaints", foreign_keys=[linked_fir_id])

    def to_dict(self):
        return {
            "id": self.id,
            "complaintNumber": self.complaint_number,
            "type": self.type,
            "description": self.description,
            "location": self.location,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "status": self.status,
            "priority": self.priority,
            "reporterName": self.reporter_name,
            "reporterPhone": self.reporter_phone,
            "reporterEmail": self.reporter_email,
            "isAnonymous": self.is_anonymous,
            "handlerId": self.handler_id,
            "zoneId": self.zone_id,
            "resolution": self.resolution,
            "resolvedAt": utc_iso(self.resolved_at),
            "linkedFirId": self.linked_fir_id,
            "createdAt": utc_iso(self.created_at),
        }


class FIR(Base):
    __tablename__ = "firs"

    id = Column(String, primary_key=True, default=gen_uuid)
    fir_number = Column(String, unique=True, nullable=False)
    status = Column(String, default=FIRStatus.DRAFT.value)
    incident_type = Column(String, nullable=False)
    incident_date = Column(DateTime, nullable=False)
    incident_time = Column(String, nullable=True)
    location = Column(String, nullable=False)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    description = Column(Text, nullable=True)
    evidence = Column(JSON, nullable=True)
    witnesses = Column(JSON, nullable=True)
    complainant_name = Column(String, nullable=False)
    complainant_phone = Column(String, nullable=True)
    complainant_email = Column(String, nullable=True)
    complainant_address = Column(String, nullable=True)
    accused_name = Column(String, nullable=True)
    accused_description = Column(String, nullable=True)
    registered_by_id = Column(String, ForeignKey("police_officers.id"), nullable=True)
    assigned_to_id = Column(String, ForeignKey("police_officers.id"), nullable=True)
    zone_id = Column(String, ForeignKey("zones.id"), nullable=True)
    patrol_id = Column(String, ForeignKey("patrols.id"), nullable=True)
    investigation_notes = Column(Text, nullable=True)
    closure_reason = Column(String, nullable=True)
    closed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relations
    registered_by = relationship("PoliceOfficer", back_populates="firs_registered", foreign_keys=[registered_by_id])
    assigned_to = relationship("PoliceOfficer", back_populates="firs_assigned", foreign_keys=[assigned_to_id])
    zone = relationship("Zone", back_populates="firs")
    patrol = relationship("Patrol", back_populates="firs")
    complaints = relationship("Complaint", back_populates="linked_fir", foreign_keys="Complaint.linked_fir_id")

    def to_dict(self):
        return {
            "id": self.id,
            "firNumber": self.fir_number,
            "status": self.status,
            "incidentType": self.incident_type,
            "incidentDate": self.incident_date.isoformat() if self.incident_date else None,
            "incidentTime": self.incident_time,
            "location": self.location,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "description": self.description,
            "evidence": self.evidence,
            "witnesses": self.witnesses,
            "complainantName": self.complainant_name,
            "complainantPhone": self.complainant_phone,
            "complainantEmail": self.complainant_email,
            "complainantAddress": self.complainant_address,
            "accusedName": self.accused_name,
            "accusedDescription": self.accused_description,
            "registeredById": self.registered_by_id,
            "registeredBy": {"id": self.registered_by.id, "name": self.registered_by.name} if self.registered_by else None,
            "assignedToId": self.assigned_to_id,
            "assignedTo": {"id": self.assigned_to.id, "name": self.assigned_to.name or self.assigned_to.email} if self.assigned_to else None,
            "zoneId": self.zone_id,
            "zone": {"id": self.zone.id, "name": self.zone.name} if self.zone else None,
            "patrolId": self.patrol_id,
            "investigationNotes": self.investigation_notes,
            "closureReason": self.closure_reason,
            "closedAt": utc_iso(self.closed_at),
            "createdAt": utc_iso(self.created_at),
        }


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(String, primary_key=True, default=gen_uuid)
    type = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    priority = Column(String, default=ComplaintPriority.MEDIUM.value)
    acknowledged = Column(Boolean, default=False)
    acknowledged_at = Column(DateTime, nullable=True)
    acknowledged_by_id = Column(String, ForeignKey("police_officers.id"), nullable=True)
    zone_id = Column(String, ForeignKey("zones.id"), nullable=True)
    patrol_id = Column(String, ForeignKey("patrols.id"), nullable=True)
    created_by_id = Column(String, ForeignKey("police_officers.id"), nullable=True)
    metadata_json = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relations
    zone = relationship("Zone", back_populates="alerts")
    patrol = relationship("Patrol", back_populates="alerts")

    def to_dict(self):
        return {
            "id": self.id,
            "type": self.type,
            "message": self.message,
            "priority": self.priority,
            "acknowledged": self.acknowledged,
            "acknowledgedAt": utc_iso(self.acknowledged_at),
            "acknowledgedById": self.acknowledged_by_id,
            "zoneId": self.zone_id,
            "patrolId": self.patrol_id,
            "createdById": self.created_by_id,
            "metadata": self.metadata_json,
            "createdAt": utc_iso(self.created_at),
        }


class CrowdReading(Base):
    """Crowd density readings from various sources"""
    __tablename__ = "crowd_readings"

    id = Column(String, primary_key=True, default=gen_uuid)
    zone_id = Column(String, ForeignKey("zones.id"), nullable=False)
    density_level = Column(Float, nullable=False)  # 0.0 - 1.0
    estimated_count = Column(Integer, nullable=True)
    source = Column(String, default="sensor")  # sensor, cctv, manual, prediction
    confidence = Column(Float, default=0.8)
    timestamp = Column(DateTime, default=datetime.utcnow)
    metadata_json = Column(JSON, nullable=True)

    zone = relationship("Zone")

    def to_dict(self):
        return {
            "id": self.id,
            "zoneId": self.zone_id,
            "densityLevel": self.density_level,
            "estimatedCount": self.estimated_count,
            "source": self.source,
            "confidence": self.confidence,
            "timestamp": utc_iso(self.timestamp),
            "metadata": self.metadata_json,
        }


class CrowdEvent(Base):
    """A planned gathering (festival, rally, match, procession) that adds people to a zone.

    Times are local wall-clock (the deployment's city), like patrol schedules.
    """
    __tablename__ = "crowd_events"

    id = Column(String, primary_key=True, default=gen_uuid)
    name = Column(String, nullable=False)
    zone_id = Column(String, ForeignKey("zones.id"), nullable=False)
    start_time = Column(DateTime, nullable=False)
    end_time = Column(DateTime, nullable=False)
    expected_attendance = Column(Integer, nullable=False)
    notes = Column(Text, nullable=True)
    created_by_id = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    zone = relationship("Zone")

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "zoneId": self.zone_id,
            "zoneName": self.zone.name if self.zone else None,
            "startTime": self.start_time.isoformat() if self.start_time else None,
            "endTime": self.end_time.isoformat() if self.end_time else None,
            "expectedAttendance": self.expected_attendance,
            "notes": self.notes,
            "createdAt": utc_iso(self.created_at),
        }


class CrowdPrediction(Base):
    """AI-generated crowd density predictions"""
    __tablename__ = "crowd_predictions"

    id = Column(String, primary_key=True, default=gen_uuid)
    zone_id = Column(String, ForeignKey("zones.id"), nullable=False)
    predicted_density = Column(Float, nullable=False)
    predicted_count = Column(Integer, nullable=True)
    prediction_hour = Column(Integer, nullable=False)
    prediction_date = Column(DateTime, nullable=False)
    risk_level = Column(String, default="LOW")
    confidence = Column(Float, default=0.7)
    model_version = Column(String, default="1.0")
    factors = Column(JSON, nullable=True)  # Contributing factors
    created_at = Column(DateTime, default=datetime.utcnow)

    zone = relationship("Zone")

    def to_dict(self):
        return {
            "id": self.id,
            "zoneId": self.zone_id,
            "predictedDensity": self.predicted_density,
            "predictedCount": self.predicted_count,
            "predictionHour": self.prediction_hour,
            "predictionDate": self.prediction_date.isoformat() if self.prediction_date else None,
            "riskLevel": self.risk_level,
            "confidence": self.confidence,
            "modelVersion": self.model_version,
            "factors": self.factors,
            "createdAt": utc_iso(self.created_at),
        }


class ContactRequest(Base):
    """Public contact form submissions"""
    __tablename__ = "contact_requests"

    id = Column(String, primary_key=True, default=gen_uuid)
    name = Column(String, nullable=False)
    email = Column(String, nullable=False)
    subject = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    phone = Column(String, nullable=True)
    status = Column(String, default="PENDING")  # PENDING, REVIEWED, RESPONDED
    created_at = Column(DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "subject": self.subject,
            "message": self.message,
            "phone": self.phone,
            "status": self.status,
            "createdAt": utc_iso(self.created_at),
        }


class AccessRequest(Base):
    """Public access request submissions"""
    __tablename__ = "access_requests"

    id = Column(String, primary_key=True, default=gen_uuid)
    name = Column(String, nullable=False)
    email = Column(String, nullable=False)
    organization = Column(String, nullable=False)
    role = Column(String, nullable=False)
    reason = Column(Text, nullable=False)
    phone = Column(String, nullable=True)
    status = Column(String, default="PENDING")  # PENDING, APPROVED, REJECTED
    created_at = Column(DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "organization": self.organization,
            "role": self.role,
            "reason": self.reason,
            "phone": self.phone,
            "status": self.status,
            "createdAt": utc_iso(self.created_at),
        }
