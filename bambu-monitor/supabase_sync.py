"""Supabase REST API client for syncing Bambu Lab printer status & telemetry."""

from __future__ import annotations

import threading
import time
from typing import Any

import httpx


class SupabaseSyncError(RuntimeError):
    """Raised when Supabase REST API rejects or fails a sync request."""


class SupabaseSyncClient:
    """Thread-safe Supabase PostgREST client authenticated with a Service Role key."""

    def __init__(
        self,
        supabase_url: str = "",
        service_key: str = "",
        *,
        timeout_seconds: float = 10.0,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self._lock = threading.Lock()
        self._timeout = timeout_seconds
        self._transport = transport
        self._supabase_url = ""
        self._service_key = ""
        self._client: httpx.Client | None = None
        self.configure(supabase_url, service_key)

    def configure(self, supabase_url: str, service_key: str) -> None:
        clean_url = supabase_url.strip().rstrip("/")
        clean_key = service_key.strip()
        with self._lock:
            if clean_url == self._supabase_url and clean_key == self._service_key and self._client:
                return
            if self._client is not None:
                self._client.close()
                self._client = None

            self._supabase_url = clean_url
            self._service_key = clean_key

            if clean_url and clean_key:
                kwargs: dict[str, Any] = {
                    "base_url": clean_url,
                    "timeout": self._timeout,
                    "headers": {
                        "apikey": clean_key,
                        "Authorization": f"Bearer {clean_key}",
                        "Content-Type": "application/json",
                    },
                }
                if self._transport is not None:
                    kwargs["transport"] = self._transport
                self._client = httpx.Client(**kwargs)

    def close(self) -> None:
        with self._lock:
            if self._client is not None:
                self._client.close()
                self._client = None

    def is_configured(self) -> bool:
        with self._lock:
            return bool(self._supabase_url and self._service_key and self._client is not None)

    def test_connection(self) -> tuple[bool, str, list[dict[str, Any]]]:
        with self._lock:
            client = self._client
        if client is None:
            return False, "กรุณาระบุ Supabase URL และ Service Role Key ให้ครบถ้วน", []

        try:
            res = client.get(
                "/rest/v1/printers",
                params={"select": "id,name,status,bambu_state,print_progress", "order": "id.asc"},
            )
        except httpx.HTTPError as err:
            return False, f"ไม่สามารถเชื่อมต่อ Supabase ได้: {err.__class__.__name__}", []

        if res.status_code == 401 or res.status_code == 403:
            return False, f"สิทธิ์ไม่ถูกต้อง HTTP {res.status_code} กรุณาตรวจสอบ Service Role Key", []
        if res.status_code >= 400:
            return False, f"เชื่อมต่อไม่สำเร็จ รหัส HTTP {res.status_code}", []

        try:
            rows = res.json()
        except ValueError:
            rows = []

        count = len(rows) if isinstance(rows, list) else 0
        return True, f"เชื่อมต่อ Supabase สำเร็จ พบข้อมูลเครื่องพิมพ์ {count} เครื่อง", rows if isinstance(rows, list) else []

    def update_printer(self, slot_id: int, payload: dict[str, Any]) -> None:
        with self._lock:
            client = self._client
        if client is None:
            raise SupabaseSyncError("ยังไม่ได้ตั้งค่า Supabase URL หรือ Service Role Key")

        last_err: Exception | None = None
        for attempt in range(3):
            try:
                res = client.patch(
                    "/rest/v1/printers",
                    params={"id": f"eq.{int(slot_id)}"},
                    headers={"Prefer": "return=minimal"},
                    json=payload,
                )
            except httpx.HTTPError as err:
                last_err = err
                if attempt < 2:
                    time.sleep(0.4 * (attempt + 1))
                    continue
                raise SupabaseSyncError(f"เชื่อมต่อ Supabase ไม่สำเร็จ: {err.__class__.__name__}") from err

            if res.status_code in (200, 204):
                return

            if res.status_code >= 500 and attempt < 2:
                last_err = SupabaseSyncError(f"HTTP {res.status_code}")
                time.sleep(0.4 * (attempt + 1))
                continue

            snippet = res.text.strip().replace("\n", " ")[:140]
            raise SupabaseSyncError(
                f"อัปเดตสถานะเครื่องที่ {slot_id} ไม่สำเร็จ HTTP {res.status_code}: {snippet}"
            )

        if last_err is not None:
            raise SupabaseSyncError(f"อัปเดตสถานะเครื่องที่ {slot_id} ไม่สำเร็จ") from last_err
