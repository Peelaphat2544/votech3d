"""Persistent local configuration stored in %APPDATA%\\Votech3DMonitor\\config.json."""

from __future__ import annotations

import json
import os
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any


DEFAULT_PRINTER_NAMES: dict[int, str] = {
    1: "เครื่องพิมพ์ 1 งานด่วน ≤ 2 ชม.",
    2: "เครื่องพิมพ์ 2 งานด่วน ≤ 2 ชม.",
    3: "เครื่องพิมพ์ 3 งานกลาง 2–5 ชม.",
    4: "เครื่องพิมพ์ 4 งานยาว > 5 ชม.",
}


@dataclass
class PrinterConfig:
    slot_id: int
    enabled: bool = False
    name: str = ""
    ip: str = ""
    serial: str = ""
    access_code: str = ""

    def __post_init__(self) -> None:
        self.slot_id = int(self.slot_id)
        if not self.name:
            self.name = DEFAULT_PRINTER_NAMES.get(self.slot_id, f"เครื่องพิมพ์ {self.slot_id}")
        self.ip = self.ip.strip()
        self.serial = self.serial.strip()
        self.access_code = self.access_code.strip()

    def has_credentials(self) -> bool:
        return bool(self.ip and self.serial and self.access_code)


def _default_printers() -> list[PrinterConfig]:
    return [PrinterConfig(slot_id=i, name=DEFAULT_PRINTER_NAMES[i]) for i in range(1, 5)]


@dataclass
class AppConfig:
    supabase_url: str = ""
    supabase_service_key: str = ""
    sync_interval_seconds: int = 8
    offline_grace_seconds: int = 30
    map_failed_to_maintenance: bool = False
    map_offline_to_maintenance: bool = False
    start_minimized: bool = False
    start_on_windows_boot: bool = False
    printers: list[PrinterConfig] = field(default_factory=_default_printers)

    def normalize(self) -> "AppConfig":
        self.supabase_url = self.supabase_url.strip().rstrip("/")
        self.supabase_service_key = self.supabase_service_key.strip()
        self.sync_interval_seconds = max(3, min(60, int(self.sync_interval_seconds or 8)))
        self.offline_grace_seconds = max(10, min(300, int(self.offline_grace_seconds or 30)))

        by_slot: dict[int, PrinterConfig] = {}
        for item in self.printers:
            if 1 <= int(item.slot_id) <= 4:
                by_slot[int(item.slot_id)] = item

        normalized: list[PrinterConfig] = []
        for slot in range(1, 5):
            if slot in by_slot:
                p = by_slot[slot]
                normalized.append(
                    PrinterConfig(
                        slot_id=slot,
                        enabled=bool(p.enabled),
                        name=p.name or DEFAULT_PRINTER_NAMES[slot],
                        ip=p.ip,
                        serial=p.serial,
                        access_code=p.access_code,
                    )
                )
            else:
                normalized.append(PrinterConfig(slot_id=slot, name=DEFAULT_PRINTER_NAMES[slot]))
        self.printers = normalized
        return self


def get_default_config_path() -> Path:
    appdata = os.environ.get("APPDATA", "").strip()
    if appdata:
        return Path(appdata) / "Votech3DMonitor" / "config.json"
    return Path.home() / ".config" / "Votech3DMonitor" / "config.json"


def _printer_from_dict(raw: dict[str, Any], slot_hint: int) -> PrinterConfig:
    return PrinterConfig(
        slot_id=int(raw.get("slot_id", slot_hint)),
        enabled=bool(raw.get("enabled", False)),
        name=str(raw.get("name", DEFAULT_PRINTER_NAMES.get(slot_hint, ""))),
        ip=str(raw.get("ip", "")),
        serial=str(raw.get("serial", "")),
        access_code=str(raw.get("access_code", "")),
    )


def load_config(path: Path | None = None) -> AppConfig:
    target = path or get_default_config_path()
    if not target.exists():
        return AppConfig().normalize()

    try:
        raw = json.loads(target.read_text(encoding="utf-8"))
        if not isinstance(raw, dict):
            return AppConfig().normalize()
    except (OSError, ValueError):
        return AppConfig().normalize()

    raw_printers = raw.get("printers")
    printers: list[PrinterConfig] = []
    if isinstance(raw_printers, list):
        for idx, item in enumerate(raw_printers, start=1):
            if isinstance(item, dict):
                printers.append(_printer_from_dict(item, idx))

    config = AppConfig(
        supabase_url=str(raw.get("supabase_url", "")),
        supabase_service_key=str(raw.get("supabase_service_key", "")),
        sync_interval_seconds=int(raw.get("sync_interval_seconds", 8)),
        offline_grace_seconds=int(raw.get("offline_grace_seconds", 30)),
        map_failed_to_maintenance=bool(raw.get("map_failed_to_maintenance", False)),
        map_offline_to_maintenance=bool(raw.get("map_offline_to_maintenance", False)),
        start_minimized=bool(raw.get("start_minimized", False)),
        start_on_windows_boot=bool(raw.get("start_on_windows_boot", False)),
        printers=printers or _default_printers(),
    )
    return config.normalize()


def save_config(config: AppConfig, path: Path | None = None) -> Path:
    target = path or get_default_config_path()
    config.normalize()
    target.parent.mkdir(parents=True, exist_ok=True)
    payload = asdict(config)
    target.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return target


def redact_secrets(text: str, config: AppConfig) -> str:
    redacted = text
    if config.supabase_service_key:
        redacted = redacted.replace(config.supabase_service_key, "***SERVICE_KEY***")
    for p in config.printers:
        if p.access_code:
            redacted = redacted.replace(p.access_code, "***ACCESS***")
    return redacted
