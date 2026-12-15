"""Pure Bambu Lab MQTT telemetry extraction, state mapping, and write throttling."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import PurePosixPath
from typing import Any

from config import AppConfig


VALID_SUPABASE_STATUSES = ("available", "printing", "maintenance")


@dataclass
class PrinterTelemetry:
    slot_id: int
    connected: bool = False
    ready: bool = False
    gcode_state: str = "UNKNOWN"
    print_stage: str = "UNKNOWN"
    progress_percent: int | None = None
    remaining_minutes: int | None = None
    nozzle_temp: float | None = None
    nozzle_target_temp: float | None = None
    bed_temp: float | None = None
    bed_target_temp: float | None = None
    job_name: str | None = None
    layer_num: int = 0
    total_layers: int = 0
    error_code: int = 0
    last_message_monotonic: float | None = None
    last_error: str | None = None


def _parse_int_clamped(value: Any, low: int | None = None, high: int | None = None) -> int | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        parsed = int(float(str(value).strip()))
    except (TypeError, ValueError):
        return None
    if low is not None:
        parsed = max(low, parsed)
    if high is not None:
        parsed = min(high, parsed)
    return parsed


def _parse_temp(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        num = round(float(value), 1)
    except (TypeError, ValueError):
        return None
    if num < -20 or num > 450:
        return None
    return num


def _clean_job_name(subtask: Any, gcode_file: Any) -> str | None:
    raw = str(subtask or "").strip()
    if not raw:
        gcode_raw = str(gcode_file or "").strip()
        if gcode_raw:
            raw = PurePosixPath(gcode_raw).name
    if not raw:
        return None
    return raw[:120]


def extract_telemetry_from_mqtt_client(
    slot_id: int,
    mqtt_client: Any,
    *,
    connected: bool,
    last_message_monotonic: float | None = None,
    last_error: str | None = None,
) -> PrinterTelemetry:
    """Extracts telemetry safely using bambulabs_api's PrinterMQTTClient API."""
    is_ready = bool(connected and getattr(mqtt_client, "ready", lambda: False)())
    if not is_ready:
        return PrinterTelemetry(
            slot_id=slot_id,
            connected=connected,
            ready=False,
            gcode_state="UNKNOWN" if connected else "OFFLINE",
            last_message_monotonic=last_message_monotonic,
            last_error=last_error,
        )

    raw_gcode_state = mqtt_client.get_printer_state()
    gcode_state = str(raw_gcode_state or "UNKNOWN").upper()

    try:
        print_stage = str(mqtt_client.get_current_state() or "UNKNOWN")
    except Exception:
        print_stage = "UNKNOWN"

    progress = _parse_int_clamped(mqtt_client.get_last_print_percentage(), low=0, high=100)
    remaining_minutes = _parse_int_clamped(mqtt_client.get_remaining_time(), low=0)
    nozzle_temp = _parse_temp(mqtt_client.get_nozzle_temperature())
    nozzle_target = _parse_temp(mqtt_client.get_nozzle_temperature_target())
    bed_temp = _parse_temp(mqtt_client.get_bed_temperature())
    bed_target = _parse_temp(mqtt_client.get_bed_temperature_target())
    job_name = _clean_job_name(mqtt_client.subtask_name(), mqtt_client.gcode_file())

    try:
        layer_num = int(mqtt_client.current_layer_num() or 0)
    except Exception:
        layer_num = 0
    try:
        total_layers = int(mqtt_client.total_layer_num() or 0)
    except Exception:
        total_layers = 0
    try:
        error_code = int(mqtt_client.print_error_code() or 0)
    except Exception:
        error_code = 0

    return PrinterTelemetry(
        slot_id=slot_id,
        connected=connected,
        ready=True,
        gcode_state=gcode_state,
        print_stage=print_stage,
        progress_percent=progress,
        remaining_minutes=remaining_minutes,
        nozzle_temp=nozzle_temp,
        nozzle_target_temp=nozzle_target,
        bed_temp=bed_temp,
        bed_target_temp=bed_target,
        job_name=job_name,
        layer_num=layer_num,
        total_layers=total_layers,
        error_code=error_code,
        last_message_monotonic=last_message_monotonic,
        last_error=last_error,
    )


def map_telemetry_to_supabase_payload(
    telemetry: PrinterTelemetry,
    config: AppConfig,
    *,
    now_iso: str | None = None,
) -> dict[str, Any] | None:
    """Maps Bambu Lab printer state into a Supabase `public.printers` PATCH payload."""
    ts = now_iso or datetime.now(timezone.utc).isoformat()

    if not telemetry.connected:
        if config.map_offline_to_maintenance:
            return {
                "status": "maintenance",
                "print_progress": None,
                "remaining_minutes": None,
                "nozzle_temp": None,
                "bed_temp": None,
                "current_gcode_file": None,
                "bambu_state": "OFFLINE",
                "last_telemetry_at": ts,
            }
        # Preserve bookable availability unless previously printing or unknown
        if telemetry.gcode_state == "UNKNOWN":
            return None
        return {
            "status": "available",
            "print_progress": None,
            "remaining_minutes": None,
            "nozzle_temp": None,
            "bed_temp": None,
            "current_gcode_file": None,
            "bambu_state": "OFFLINE",
            "last_telemetry_at": ts,
        }

    state = (telemetry.gcode_state or "UNKNOWN").upper()
    if state == "UNKNOWN" or not telemetry.ready:
        return None

    if state in ("PREPARE", "RUNNING", "PAUSE"):
        return {
            "status": "printing",
            "print_progress": telemetry.progress_percent if telemetry.progress_percent is not None else 0,
            "remaining_minutes": telemetry.remaining_minutes,
            "nozzle_temp": telemetry.nozzle_temp,
            "bed_temp": telemetry.bed_temp,
            "current_gcode_file": telemetry.job_name,
            "bambu_state": state,
            "last_telemetry_at": ts,
        }

    if state == "FINISH":
        return {
            "status": "available",
            "print_progress": 100,
            "remaining_minutes": 0,
            "nozzle_temp": telemetry.nozzle_temp,
            "bed_temp": telemetry.bed_temp,
            "current_gcode_file": telemetry.job_name,
            "bambu_state": "FINISH",
            "last_telemetry_at": ts,
        }

    if state == "FAILED":
        return {
            "status": "maintenance" if config.map_failed_to_maintenance else "available",
            "print_progress": telemetry.progress_percent,
            "remaining_minutes": 0,
            "nozzle_temp": telemetry.nozzle_temp,
            "bed_temp": telemetry.bed_temp,
            "current_gcode_file": telemetry.job_name,
            "bambu_state": "FAILED",
            "last_telemetry_at": ts,
        }

    # IDLE and any fallback known idle state
    return {
        "status": "available",
        "print_progress": None,
        "remaining_minutes": 0,
        "nozzle_temp": telemetry.nozzle_temp,
        "bed_temp": telemetry.bed_temp,
        "current_gcode_file": None,
        "bambu_state": "IDLE",
        "last_telemetry_at": ts,
    }


def _round_temp_for_diff(value: float | None) -> float | None:
    if value is None:
        return None
    return round(value * 2) / 2  # 0.5 C deadband avoids jittery noise writes


def _comparable_signature(payload: dict[str, Any]) -> tuple[Any, ...]:
    return (
        payload.get("status"),
        payload.get("bambu_state"),
        payload.get("current_gcode_file"),
        payload.get("print_progress"),
        payload.get("remaining_minutes"),
        _round_temp_for_diff(payload.get("nozzle_temp")),
        _round_temp_for_diff(payload.get("bed_temp")),
    )


class SyncThrottle:
    """Throttles periodic telemetry writes while syncing state changes immediately."""

    def __init__(self) -> None:
        self._last_sent_at: dict[int, float] = {}
        self._last_state_key: dict[int, tuple[Any, Any, Any]] = {}
        self._last_full_sig: dict[int, tuple[Any, ...]] = {}

    def should_sync(
        self,
        slot_id: int,
        payload: dict[str, Any] | None,
        now_monotonic: float,
        interval_seconds: int,
    ) -> bool:
        if payload is None:
            return False

        state_key = (
            payload.get("status"),
            payload.get("bambu_state"),
            payload.get("current_gcode_file"),
        )
        full_sig = _comparable_signature(payload)

        if slot_id not in self._last_sent_at:
            return True

        # State transitions bypass throttling immediately
        if self._last_state_key.get(slot_id) != state_key:
            return True

        elapsed = now_monotonic - self._last_sent_at[slot_id]
        if elapsed < max(1, int(interval_seconds)):
            return False

        # Skip redundant REST writes when telemetry values did not change
        if self._last_full_sig.get(slot_id) == full_sig and elapsed < 60:
            return False

        return True

    def mark_synced(
        self,
        slot_id: int,
        payload: dict[str, Any],
        now_monotonic: float,
    ) -> None:
        self._last_sent_at[slot_id] = now_monotonic
        self._last_state_key[slot_id] = (
            payload.get("status"),
            payload.get("bambu_state"),
            payload.get("current_gcode_file"),
        )
        self._last_full_sig[slot_id] = _comparable_signature(payload)

    def reset(self, slot_id: int | None = None) -> None:
        if slot_id is None:
            self._last_sent_at.clear()
            self._last_state_key.clear()
            self._last_full_sig.clear()
        else:
            self._last_sent_at.pop(slot_id, None)
            self._last_state_key.pop(slot_id, None)
            self._last_full_sig.pop(slot_id, None)
