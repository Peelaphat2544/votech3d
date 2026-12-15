"""Unit tests for Bambu Lab MQTT state mapping, write throttling, config persistence, and Supabase REST sync."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

MONITOR_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = MONITOR_DIR.parent
for path_str in (str(MONITOR_DIR), str(REPO_ROOT / "bambulabs_api-main")):
    if path_str not in sys.path:
        sys.path.insert(0, path_str)

import bambulabs_api as bl  # noqa: E402
import httpx  # noqa: E402

from config import AppConfig, PrinterConfig, load_config, redact_secrets, save_config  # noqa: E402
from mapper import (  # noqa: E402
    SyncThrottle,
    extract_telemetry_from_mqtt_client,
    map_telemetry_to_supabase_payload,
)
from supabase_sync import SupabaseSyncClient  # noqa: E402


class TestBambuStateMapping(unittest.TestCase):
    def setUp(self) -> None:
        self.cfg = AppConfig(
            supabase_url="https://example.supabase.co",
            supabase_service_key="secret-role-key-123",
            sync_interval_seconds=8,
        ).normalize()

    def _make_mqtt(self, print_doc: dict) -> bl.PrinterMQTTClient:
        mqtt = bl.PrinterMQTTClient(hostname="192.168.1.101", access="12345678", printer_serial="SN001")
        mqtt.manual_update({"print": print_doc})
        return mqtt

    def test_state_lifecycle_idle_prepare_running_pause_finish_failed(self) -> None:
        # 1. IDLE -> available
        idle_mqtt = self._make_mqtt({"gcode_state": "IDLE", "nozzle_temper": 28.4, "bed_temper": 27.1})
        idle_tel = extract_telemetry_from_mqtt_client(1, idle_mqtt, connected=True)
        idle_payload = map_telemetry_to_supabase_payload(idle_tel, self.cfg, now_iso="2026-12-16T01:00:00Z")
        self.assertEqual(idle_payload["status"], "available")
        self.assertEqual(idle_payload["bambu_state"], "IDLE")
        self.assertEqual(idle_payload["remaining_minutes"], 0)
        self.assertIsNone(idle_payload["current_gcode_file"])

        # 2. PREPARE -> printing
        prep_mqtt = self._make_mqtt(
            {
                "gcode_state": "PREPARE",
                "mc_percent": 0,
                "mc_remaining_time": 45,
                "nozzle_temper": 140.0,
                "bed_temper": 55.2,
                "subtask_name": "sensor_case_v2.gcode.3mf",
            }
        )
        prep_tel = extract_telemetry_from_mqtt_client(1, prep_mqtt, connected=True)
        prep_payload = map_telemetry_to_supabase_payload(prep_tel, self.cfg, now_iso="2026-12-16T01:01:00Z")
        self.assertEqual(prep_payload["status"], "printing")
        self.assertEqual(prep_payload["print_progress"], 0)
        self.assertEqual(prep_payload["remaining_minutes"], 45)
        self.assertEqual(prep_payload["current_gcode_file"], "sensor_case_v2.gcode.3mf")

        # 3. RUNNING -> printing (minutes verified per basic_subscription.py)
        run_mqtt = self._make_mqtt(
            {
                "gcode_state": "RUNNING",
                "mc_percent": "68",
                "mc_remaining_time": "22",
                "nozzle_temper": 220.4,
                "bed_temper": 60.0,
                "subtask_name": "sensor_case_v2",
                "layer_num": 54,
                "total_layer_num": 80,
            }
        )
        run_tel = extract_telemetry_from_mqtt_client(1, run_mqtt, connected=True)
        run_payload = map_telemetry_to_supabase_payload(run_tel, self.cfg, now_iso="2026-12-16T01:20:00Z")
        self.assertEqual(run_payload["status"], "printing")
        self.assertEqual(run_payload["print_progress"], 68)
        self.assertEqual(run_payload["remaining_minutes"], 22)
        self.assertEqual(run_payload["nozzle_temp"], 220.4)
        self.assertEqual(run_payload["bed_temp"], 60.0)
        self.assertEqual(run_tel.layer_num, 54)
        self.assertEqual(run_tel.total_layers, 80)

        # 4. PAUSE -> stays printing so another queue cannot book active bed
        pause_mqtt = self._make_mqtt({"gcode_state": "PAUSE", "mc_percent": 68, "mc_remaining_time": 22})
        pause_tel = extract_telemetry_from_mqtt_client(1, pause_mqtt, connected=True)
        pause_payload = map_telemetry_to_supabase_payload(pause_tel, self.cfg, now_iso="2026-12-16T01:25:00Z")
        self.assertEqual(pause_payload["status"], "printing")
        self.assertEqual(pause_payload["bambu_state"], "PAUSE")

        # 5. FINISH -> available with 100% progress and 0 remaining minutes
        finish_mqtt = self._make_mqtt(
            {"gcode_state": "FINISH", "mc_percent": 100, "mc_remaining_time": 0, "subtask_name": "sensor_case_v2"}
        )
        finish_tel = extract_telemetry_from_mqtt_client(1, finish_mqtt, connected=True)
        finish_payload = map_telemetry_to_supabase_payload(finish_tel, self.cfg, now_iso="2026-12-16T01:45:00Z")
        self.assertEqual(finish_payload["status"], "available")
        self.assertEqual(finish_payload["print_progress"], 100)
        self.assertEqual(finish_payload["remaining_minutes"], 0)

        # 6. FAILED -> available by default (optional maintenance toggle supported)
        failed_mqtt = self._make_mqtt({"gcode_state": "FAILED", "mc_percent": 31, "print_error": 50331651})
        failed_tel = extract_telemetry_from_mqtt_client(2, failed_mqtt, connected=True)
        failed_default = map_telemetry_to_supabase_payload(failed_tel, self.cfg, now_iso="2026-12-16T01:50:00Z")
        self.assertEqual(failed_default["status"], "available")
        self.assertEqual(failed_default["bambu_state"], "FAILED")

        cfg_strict = AppConfig(map_failed_to_maintenance=True).normalize()
        failed_strict = map_telemetry_to_supabase_payload(failed_tel, cfg_strict, now_iso="2026-12-16T01:50:00Z")
        self.assertEqual(failed_strict["status"], "maintenance")

    def test_sync_throttle_sends_immediately_on_state_change_and_throttles_progress(self) -> None:
        throttle = SyncThrottle()
        p1 = {
            "status": "printing",
            "bambu_state": "RUNNING",
            "current_gcode_file": "gear.3mf",
            "print_progress": 10,
            "remaining_minutes": 40,
            "nozzle_temp": 220.0,
            "bed_temp": 60.0,
            "last_telemetry_at": "2026-12-16T01:00:00Z",
        }
        self.assertTrue(throttle.should_sync(1, p1, 100.0, 8))
        throttle.mark_synced(1, p1, 100.0)

        # Progress bumps after 3s (< 8s) -> throttled
        p2 = {**p1, "print_progress": 11, "remaining_minutes": 39}
        self.assertFalse(throttle.should_sync(1, p2, 103.0, 8))

        # Identical values even at 12s -> skipped to reduce DB writes
        self.assertFalse(throttle.should_sync(1, p1, 112.0, 8))

        # Changed progress at 109s (>= 8s) -> allowed
        self.assertTrue(throttle.should_sync(1, p2, 109.0, 8))
        throttle.mark_synced(1, p2, 109.0)

        # State change even 1s later -> immediate bypass
        p_finish = {**p2, "status": "available", "bambu_state": "FINISH", "print_progress": 100, "remaining_minutes": 0}
        self.assertTrue(throttle.should_sync(1, p_finish, 110.0, 8))


class TestSupabaseSyncAndConfig(unittest.TestCase):
    def test_supabase_patch_endpoint_and_headers(self) -> None:
        captured: list[dict] = []

        def handler(request: httpx.Request) -> httpx.Response:
            captured.append(
                {
                    "method": request.method,
                    "url": str(request.url),
                    "apikey": request.headers.get("apikey"),
                    "auth": request.headers.get("Authorization"),
                    "prefer": request.headers.get("Prefer"),
                    "body": json.loads(request.content.decode("utf-8")) if request.content else None,
                }
            )
            if request.method == "GET":
                return httpx.Response(200, json=[{"id": 1, "status": "available"}])
            return httpx.Response(204)

        client = SupabaseSyncClient(
            "https://demo.supabase.co/",
            "sb-service-secret",
            transport=httpx.MockTransport(handler),
        )
        ok, msg, rows = client.test_connection()
        self.assertTrue(ok)
        self.assertIn("สำเร็จ", msg)
        self.assertEqual(len(rows), 1)

        client.update_printer(3, {"status": "printing", "print_progress": 55, "remaining_minutes": 18})
        client.close()

        patch_req = captured[1]
        self.assertEqual(patch_req["method"], "PATCH")
        self.assertEqual(patch_req["url"], "https://demo.supabase.co/rest/v1/printers?id=eq.3")
        self.assertEqual(patch_req["apikey"], "sb-service-secret")
        self.assertEqual(patch_req["auth"], "Bearer sb-service-secret")
        self.assertEqual(patch_req["prefer"], "return=minimal")
        self.assertEqual(patch_req["body"], {"status": "printing", "print_progress": 55, "remaining_minutes": 18})

    def test_config_roundtrip_and_secret_redaction(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            cfg_file = Path(tmp) / "Votech3DMonitor" / "config.json"
            original = AppConfig(
                supabase_url="https://demo.supabase.co/",
                supabase_service_key="super-secret-jwt",
                sync_interval_seconds=2,  # clamped to >= 3
                printers=[
                    PrinterConfig(slot_id=1, enabled=True, ip="192.168.1.50", serial="01P00A", access_code="87654321"),
                ],
            )
            save_config(original, cfg_file)
            loaded = load_config(cfg_file)

            self.assertEqual(loaded.supabase_url, "https://demo.supabase.co")
            self.assertEqual(loaded.sync_interval_seconds, 3)
            self.assertEqual(len(loaded.printers), 4)
            self.assertTrue(loaded.printers[0].enabled)
            self.assertEqual(loaded.printers[0].ip, "192.168.1.50")

            masked = redact_secrets("Auth super-secret-jwt code 87654321", loaded)
            self.assertNotIn("super-secret-jwt", masked)
            self.assertNotIn("87654321", masked)


if __name__ == "__main__":
    unittest.main()
