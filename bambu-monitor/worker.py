"""Concurrent 4-printer LAN MQTT monitor manager with auto-reconnect and throttled sync."""

from __future__ import annotations

import queue
import threading
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Callable

from _paths import ensure_bambulabs_api_on_path

ensure_bambulabs_api_on_path()

import bambulabs_api as bl  # noqa: E402

from config import AppConfig, PrinterConfig, redact_secrets  # noqa: E402
from mapper import (  # noqa: E402
    PrinterTelemetry,
    SyncThrottle,
    extract_telemetry_from_mqtt_client,
    map_telemetry_to_supabase_payload,
)
from supabase_sync import SupabaseSyncClient, SupabaseSyncError  # noqa: E402


@dataclass
class SlotSnapshot:
    slot_id: int
    enabled: bool = False
    configured: bool = False
    name: str = ""
    ip: str = ""
    connection_label: str = "ปิดใช้งาน"
    telemetry: PrinterTelemetry = field(default_factory=lambda: PrinterTelemetry(slot_id=1))
    last_sync_at: str | None = None
    last_sync_error: str | None = None


@dataclass
class MonitorEvent:
    kind: str  # "snapshot" | "log" | "running"
    slot_id: int | None = None
    snapshot: SlotSnapshot | None = None
    message: str | None = None
    running: bool | None = None


PrinterFactory = Callable[[str, str, str], Any]


def _default_printer_factory(ip: str, access_code: str, serial: str) -> Any:
    return bl.Printer(ip, access_code, serial)


class PrinterMonitorWorker:
    """Dedicated daemon thread for a single Bambu Lab printer slot (1..4)."""

    def __init__(
        self,
        printer_cfg: PrinterConfig,
        app_cfg: AppConfig,
        sync_client: SupabaseSyncClient,
        throttle: SyncThrottle,
        emit_snapshot: Callable[[SlotSnapshot], None],
        emit_log: Callable[[str], None],
        printer_factory: PrinterFactory = _default_printer_factory,
    ) -> None:
        self.printer_cfg = printer_cfg
        self.app_cfg = app_cfg
        self.sync_client = sync_client
        self.throttle = throttle
        self.emit_snapshot = emit_snapshot
        self.emit_log = emit_log
        self.printer_factory = printer_factory

        self._stop_event = threading.Event()
        self._wake_event = threading.Event()
        self._thread: threading.Thread | None = None

        self._connected = False
        self._last_msg_mono: float | None = None
        self._last_sync_at: str | None = None
        self._last_sync_error: str | None = None
        self._last_known_telemetry = PrinterTelemetry(slot_id=printer_cfg.slot_id)

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop_event.clear()
        self._thread = threading.Thread(
            target=self._run,
            name=f"BambuWorker-{self.printer_cfg.slot_id}",
            daemon=True,
        )
        self._thread.start()

    def stop(self, timeout: float = 3.0) -> None:
        self._stop_event.set()
        self._wake_event.set()
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=timeout)

    def _emit(
        self,
        *,
        connection_label: str,
        telemetry: PrinterTelemetry,
    ) -> None:
        snap = SlotSnapshot(
            slot_id=self.printer_cfg.slot_id,
            enabled=self.printer_cfg.enabled,
            configured=self.printer_cfg.has_credentials(),
            name=self.printer_cfg.name,
            ip=self.printer_cfg.ip,
            connection_label=connection_label,
            telemetry=telemetry,
            last_sync_at=self._last_sync_at,
            last_sync_error=self._last_sync_error,
        )
        self.emit_snapshot(snap)

    def _run(self) -> None:
        slot = self.printer_cfg.slot_id
        if not self.printer_cfg.enabled:
            self._emit(
                connection_label="ปิดใช้งาน",
                telemetry=PrinterTelemetry(slot_id=slot, gcode_state="IDLE"),
            )
            return

        if not self.printer_cfg.has_credentials():
            self._emit(
                connection_label="ยังไม่ได้กรอกข้อมูลเชื่อมต่อ",
                telemetry=PrinterTelemetry(slot_id=slot, gcode_state="OFFLINE"),
            )
            self.emit_log(f"เครื่องที่ {slot}: ข้ามการเชื่อมต่อเนื่องจากยังไม่ได้ระบุ IP / Serial / Access Code")
            return

        printer: Any | None = None
        backoff_sec = 5
        disconnected_since: float | None = None
        last_reconnect_attempt = 0.0

        def on_connect(mqtt_wrapper: Any, _client: Any, _userdata: Any, _flags: Any, rc: Any, _props: Any) -> None:
            is_fail = getattr(rc, "is_failure", False)
            if rc == 0 or not is_fail:
                self._connected = True
                self.emit_log(f"เครื่องที่ {slot} ({self.printer_cfg.ip}): เชื่อมต่อ LAN MQTT สำเร็จ")
            else:
                self._connected = False
                self.emit_log(f"เครื่องที่ {slot}: เชื่อมต่อ MQTT ไม่สำเร็จ รหัส {rc}")
            self._wake_event.set()

        def on_message(mqtt_wrapper: Any, _client: Any, _userdata: Any, _msg: Any) -> None:
            self._connected = True
            self._last_msg_mono = time.monotonic()
            self._wake_event.set()

        def on_disconnect(
            _mqtt_wrapper: Any,
            _client: Any,
            _userdata: Any,
            _flags: Any,
            rc: Any,
            _props: Any,
        ) -> None:
            self._connected = False
            if not self._stop_event.is_set():
                self.emit_log(f"เครื่องที่ {slot}: ขาดการเชื่อมต่อ LANชั่วคราว (rc={rc}) กำลังพยายามเชื่อมต่อใหม่")
            self._wake_event.set()

        try:
            printer = self.printer_factory(
                self.printer_cfg.ip,
                self.printer_cfg.access_code,
                self.printer_cfg.serial,
            )
            mqtt = printer.mqtt_client
            mqtt.on_connect_handler = on_connect
            mqtt.on_message_handler = on_message
            mqtt.on_disconnect_handler = on_disconnect

            self._emit(
                connection_label="กำลังเชื่อมต่อ LAN...",
                telemetry=PrinterTelemetry(slot_id=slot, connected=False, gcode_state="UNKNOWN"),
            )
            self.emit_log(f"เครื่องที่ {slot}: เริ่มเชื่อมต่อ {self.printer_cfg.ip}:8883")

            try:
                printer.mqtt_start()
                last_reconnect_attempt = time.monotonic()
            except Exception as exc:
                self.emit_log(f"เครื่องที่ {slot}: เชื่อมต่อไม่สำเร็จ ({exc})")
                disconnected_since = time.monotonic()

            while not self._stop_event.is_set():
                now_mono = time.monotonic()
                try:
                    is_conn = bool(self._connected or printer.mqtt_client_connected())
                except Exception:
                    is_conn = self._connected

                if is_conn:
                    backoff_sec = 5
                    disconnected_since = None
                    telemetry = extract_telemetry_from_mqtt_client(
                        slot,
                        printer.mqtt_client,
                        connected=True,
                        last_message_monotonic=self._last_msg_mono,
                    )
                    if telemetry.ready:
                        self._last_known_telemetry = telemetry
                        conn_label = "เชื่อมต่อ LAN แล้ว"
                    else:
                        conn_label = "รอข้อมูลสถานะจากเครื่องพิมพ์..."
                    self._maybe_sync_to_supabase(telemetry, now_mono)
                    self._emit(connection_label=conn_label, telemetry=telemetry)
                else:
                    if disconnected_since is None:
                        disconnected_since = now_mono

                    offline_elapsed = now_mono - disconnected_since
                    grace = self.app_cfg.offline_grace_seconds

                    if offline_elapsed >= grace:
                        offline_tel = PrinterTelemetry(
                            slot_id=slot,
                            connected=False,
                            ready=False,
                            gcode_state="OFFLINE"
                            if self._last_known_telemetry.ready or self.app_cfg.map_offline_to_maintenance
                            else "UNKNOWN",
                            last_message_monotonic=self._last_msg_mono,
                        )
                        self._maybe_sync_to_supabase(offline_tel, now_mono)
                        self._emit(
                            connection_label=f"ขาดการเชื่อมต่อ LAN ({int(offline_elapsed)} วิ)",
                            telemetry=offline_tel,
                        )
                    else:
                        self._emit(
                            connection_label="กำลังเชื่อมต่อ LAN ใหม่...",
                            telemetry=PrinterTelemetry(
                                slot_id=slot,
                                connected=False,
                                gcode_state=self._last_known_telemetry.gcode_state,
                                progress_percent=self._last_known_telemetry.progress_percent,
                                remaining_minutes=self._last_known_telemetry.remaining_minutes,
                                nozzle_temp=self._last_known_telemetry.nozzle_temp,
                                bed_temp=self._last_known_telemetry.bed_temp,
                                job_name=self._last_known_telemetry.job_name,
                            ),
                        )

                    if now_mono - last_reconnect_attempt >= backoff_sec:
                        last_reconnect_attempt = now_mono
                        backoff_sec = min(60, backoff_sec * 2)
                        try:
                            printer.mqtt_client.connect()
                        except Exception as exc:
                            self.emit_log(f"เครื่องที่ {slot}: ลองเชื่อมต่อใหม่ไม่สำเร็จ ({exc})")

                self._wake_event.wait(timeout=1.5)
                self._wake_event.clear()
        finally:
            if printer is not None:
                try:
                    printer.mqtt_stop()
                except Exception:
                    pass

    def _maybe_sync_to_supabase(self, telemetry: PrinterTelemetry, now_mono: float) -> None:
        if not self.sync_client.is_configured():
            return

        payload = map_telemetry_to_supabase_payload(telemetry, self.app_cfg)
        if not self.throttle.should_sync(
            self.printer_cfg.slot_id,
            payload,
            now_mono,
            self.app_cfg.sync_interval_seconds,
        ):
            return

        assert payload is not None
        try:
            self.sync_client.update_printer(self.printer_cfg.slot_id, payload)
            self.throttle.mark_synced(self.printer_cfg.slot_id, payload, now_mono)
            self._last_sync_at = datetime.now().strftime("%H:%M:%S")
            self._last_sync_error = None
        except SupabaseSyncError as err:
            self._last_sync_error = str(err)
            self.emit_log(f"เครื่องที่ {self.printer_cfg.slot_id}: {err}")


class MonitorManager:
    """Coordinates up to 4 concurrent PrinterMonitorWorkers and pushes events to GUI."""

    def __init__(
        self,
        config: AppConfig,
        printer_factory: PrinterFactory = _default_printer_factory,
        on_event: Callable[[MonitorEvent], None] | None = None,
    ) -> None:
        self.config = config
        self.printer_factory = printer_factory
        self._on_event = on_event
        self.events: queue.Queue[MonitorEvent] = queue.Queue()
        self.sync_client = SupabaseSyncClient(config.supabase_url, config.supabase_service_key)
        self.throttle = SyncThrottle()
        self._workers: list[PrinterMonitorWorker] = []
        self._running = False
        self._lock = threading.Lock()

    def _dispatch(self, event: MonitorEvent) -> None:
        self.events.put(event)
        if self._on_event is not None:
            try:
                self._on_event(event)
            except Exception:
                pass

    @property
    def is_running(self) -> bool:
        return self._running

    def _emit_log(self, message: str) -> None:
        stamp = datetime.now().strftime("%H:%M:%S")
        safe_msg = redact_secrets(message, self.config)
        self._dispatch(MonitorEvent(kind="log", message=f"[{stamp}] {safe_msg}"))

    def _emit_snapshot(self, snapshot: SlotSnapshot) -> None:
        self._dispatch(MonitorEvent(kind="snapshot", slot_id=snapshot.slot_id, snapshot=snapshot))

    def update_config(self, config: AppConfig) -> None:
        was_running = self._running
        if was_running:
            self.stop()
        self.config = config
        self.sync_client.configure(config.supabase_url, config.supabase_service_key)
        self.throttle.reset()
        if was_running:
            self.start()

    def start(self) -> None:
        with self._lock:
            if self._running:
                return
            self.sync_client.configure(self.config.supabase_url, self.config.supabase_service_key)
            self.throttle.reset()
            self._running = True
            self._workers = []

            if not self.sync_client.is_configured():
                self._emit_log("คำเตือน: ยังไม่ได้ตั้งค่า Supabase URL หรือ Service Role Key ระบบจะอ่านค่าจากเครือข่ายภายในเท่านั้น")

            for p_cfg in self.config.printers:
                worker = PrinterMonitorWorker(
                    printer_cfg=p_cfg,
                    app_cfg=self.config,
                    sync_client=self.sync_client,
                    throttle=self.throttle,
                    emit_snapshot=self._emit_snapshot,
                    emit_log=self._emit_log,
                    printer_factory=self.printer_factory,
                )
                self._workers.append(worker)
                worker.start()

            self._dispatch(MonitorEvent(kind="running", running=True))
            self._emit_log(f"เริ่มการทำงานระบบติดตามเครื่องพิมพ์ทั้งหมด {len(self.config.printers)} เครื่อง")

    def stop(self) -> None:
        with self._lock:
            if not self._running:
                return
            workers = list(self._workers)
            self._workers = []
            self._running = False

        for worker in workers:
            worker.stop()

        for p_cfg in self.config.printers:
            self._emit_snapshot(
                SlotSnapshot(
                    slot_id=p_cfg.slot_id,
                    enabled=p_cfg.enabled,
                    configured=p_cfg.has_credentials(),
                    name=p_cfg.name,
                    ip=p_cfg.ip,
                    connection_label="หยุดติดตามสถานะ" if p_cfg.enabled else "ปิดใช้งาน",
                    telemetry=PrinterTelemetry(slot_id=p_cfg.slot_id, gcode_state="IDLE"),
                )
            )
        self._dispatch(MonitorEvent(kind="running", running=False))
        self._emit_log("หยุดการทำงานระบบติดตามเครื่องพิมพ์แล้ว")

    def shutdown(self) -> None:
        self.stop()
        self.sync_client.close()
