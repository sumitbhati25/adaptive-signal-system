"""Pydantic request and response schemas for the Adaptive Signal System FastAPI backend."""

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

Direction = Literal["North", "East", "South", "West"]
EmergencyType = Literal["fire_truck", "ambulance", "police"]
CameraStatus = Literal["NORMAL", "FOG", "GLARE", "FROZEN", "OFFLINE"]


class CameraHealthPayload(BaseModel):
    status: CameraStatus = "NORMAL"
    brightness: float = 128.0
    blur: float = 120.0


class LaneIngestPayload(BaseModel):
    cars: int = Field(default=0, ge=0)
    bikes: int = Field(default=0, ge=0)
    buses: int = Field(default=0, ge=0)
    trucks: int = Field(default=0, ge=0)
    wait: int = Field(default=0, ge=0)
    emergency: bool = False
    emergencyType: Optional[EmergencyType] = None
    emergencyCounts: Optional[Dict[str, int]] = None
    density: Optional[float] = None
    emissionPressure: Optional[float] = None
    estimatedEmissionsGrams: Optional[float] = None
    green: Optional[int] = None


class TrafficIngestRequest(BaseModel):
    activePhase: Direction = "North"
    signalState: Literal["GREEN", "YELLOW", "RED"] = "GREEN"
    remainingSeconds: int = Field(default=30, ge=0)
    cameraHealth: CameraHealthPayload = Field(default_factory=CameraHealthPayload)
    lanes: Dict[Direction, LaneIngestPayload]
    emergencyAlert: Optional[Dict[str, Any]] = None
    totalEstimatedEmissionsGrams: Optional[float] = None


class TrafficOverrideRequest(BaseModel):
    direction: Optional[Direction] = None
    cars: Optional[int] = Field(default=None, ge=0)
    bikes: Optional[int] = Field(default=None, ge=0)
    buses: Optional[int] = Field(default=None, ge=0)
    trucks: Optional[int] = Field(default=None, ge=0)
    wait: Optional[int] = Field(default=None, ge=0)
    lanes: Optional[Dict[str, Dict[str, Any]]] = None
    emergencyDirection: Optional[Direction] = None
    emergencyType: Optional[EmergencyType] = None
    clearEmergencyDirection: Optional[Direction] = None
    cameraFault: Optional[CameraStatus] = None
    emissionWeight: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    paused: Optional[bool] = None
    reset: bool = False


class EmergencyAlertRecord(BaseModel):
    id: str
    timestamp: str
    direction: Direction
    vehicleType: EmergencyType
    label: str
    priority: int
    message: str
    active: bool = True


class IntersectionStateResponse(BaseModel):
    mode: str
    activePhase: Direction
    signalState: str
    remainingSeconds: int
    paused: bool = False
    cameraFault: CameraStatus
    emissionWeight: float
    totalEstimatedEmissionsGrams: float
    firebaseConnected: bool
    cameraStreamActive: bool = False
    cameraStreamFps: float = 0.0
    yoloAvailable: bool = False
    wsSupported: bool = True
    updatedAt: str
    emergencyAlert: Optional[Dict[str, Any]] = None
    lanes: Dict[str, Dict[str, Any]]
    recentAlerts: List[Dict[str, Any]] = Field(default_factory=list)
