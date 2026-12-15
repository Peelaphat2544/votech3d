"""Votech 3D Bambu Lab Printer Monitor — Desktop GUI matching the Votech 3D web theme."""

from __future__ import annotations

import argparse
import ctypes
import sys
import threading
import tkinter as tk
from pathlib import Path
from typing import Callable

import customtkinter as ctk
from PIL import Image, ImageDraw

from _paths import ensure_bambulabs_api_on_path, resource_path

ensure_bambulabs_api_on_path()

from config import (  # noqa: E402
    DEFAULT_PRINTER_NAMES,
    AppConfig,
    PrinterConfig,
    get_default_config_path,
    load_config,
    save_config,
)
from mapper import PrinterTelemetry  # noqa: E402
from tray import SystemTrayController, set_windows_startup  # noqa: E402
from worker import MonitorManager, SlotSnapshot  # noqa: E402


# Votech 3D Web Palette (from src/styles/theme.css & PrinterGrid.tsx)
CANVAS_BG = "#F8FAFC"
CARD_BG = "#FFFFFF"
SUBTLE_BG = "#F1F5F9"
STAGE_IDLE_BG = "#F8FAFC"
STAGE_PRINT_BG = "#EFF6FF"
STAGE_WARN_BG = "#FFF1F2"
BORDER_SUBTLE = "#E2E8F0"
BORDER_STRONG = "#CBD5E1"
BORDER_BLUE = "#BFDBFE"
BORDER_ROSE = "#FECDD3"
ACCENT_BLUE = "#2563EB"
ACCENT_BLUE_HOVER = "#1D4ED8"
ACCENT_ROSE = "#E11D48"
ACCENT_ROSE_HOVER = "#BE123C"
TEXT_PRIMARY = "#0F172A"
TEXT_BODY = "#334155"
TEXT_MUTED = "#64748B"

STATUS_STYLES: dict[str, tuple[str, str, str, str]] = {
    "available": ("● ว่าง", "#ECFDF5", "#047857", "#A7F3D0"),
    "printing": ("● กำลังพิมพ์", "#EFF6FF", "#1D4ED8", "#BFDBFE"),
    "maintenance": ("● ปิดปรับปรุง", "#FFF1F2", "#BE123C", "#FECDD3"),
    "disabled": ("● ปิดใช้งาน", "#F1F5F9", "#64748B", "#E2E8F0"),
}

TIER_BADGES: dict[int, str] = {
    1: "งานด่วน ≤ 2 ชม.",
    2: "งานด่วน ≤ 2 ชม.",
    3: "งานกลาง 2–5 ชม.",
    4: "งานยาว > 5 ชม.",
}

GCODE_THAI: dict[str, str] = {
    "IDLE": "พร้อมพิมพ์",
    "PREPARE": "กำลังเตรียมเครื่อง",
    "RUNNING": "กำลังพิมพ์",
    "PAUSE": "หยุดชั่วคราว",
    "FINISH": "พิมพ์เสร็จแล้ว",
    "FAILED": "หยุด/ไม่สำเร็จ",
    "OFFLINE": "ออฟไลน์",
    "UNKNOWN": "รอข้อมูล",
}


def _pick_ui_font() -> str:
    if sys.platform == "win32":
        return "Leelawadee UI"
    return "TkDefaultFont"


UI_FONT = _pick_ui_font()


def _load_brand_logo_image(size: tuple[int, int] = (34, 34)) -> ctk.CTkImage:
    candidates = [
        resource_path("assets/votech3d-icon.png"),
        resource_path("../public/votech3d-logo-icon.png"),
    ]
    for path in candidates:
        if path.exists():
            try:
                with Image.open(path) as img:
                    rgba = img.convert("RGBA")
                    return ctk.CTkImage(light_image=rgba, dark_image=rgba, size=size)
            except OSError:
                continue

    fallback = Image.new("RGBA", (64, 64), (255, 255, 255, 0))
    draw = ImageDraw.Draw(fallback)
    draw.rounded_rectangle([(2, 2), (62, 62)], radius=16, fill=(239, 246, 255, 255), outline=(37, 99, 235, 255), width=3)
    draw.polygon([(14, 18), (32, 46), (50, 18), (41, 18), (32, 34), (23, 18)], fill=(37, 99, 235, 255))
    return ctk.CTkImage(light_image=fallback, dark_image=fallback, size=size)


class MiniPrinterCanvas(tk.Canvas):
    """Lightweight schematic 3D printer gantry matching Printer3DSvg proportions."""

    def __init__(self, master: tk.Misc, **kwargs: object) -> None:
        super().__init__(
            master,
            width=92,
            height=64,
            bg=STAGE_IDLE_BG,
            highlightthickness=0,
            bd=0,
            **kwargs,
        )
        self._nozzle_x = 46
        self._nozzle_dir = 1
        self._state = "available"
        self._draw_printer("available")

    def set_visual_state(self, state: str, stage_bg: str) -> None:
        self.configure(bg=stage_bg)
        self._state = state
        if state == "printing":
            self._nozzle_x += self._nozzle_dir * 4
            if self._nozzle_x >= 62:
                self._nozzle_x = 62
                self._nozzle_dir = -1
            elif self._nozzle_x <= 30:
                self._nozzle_x = 30
                self._nozzle_dir = 1
        else:
            self._nozzle_x = 46
        self._draw_printer(state)

    def _draw_printer(self, state: str) -> None:
        self.delete("all")
        accent = (
            "#2563EB"
            if state == "printing"
            else "#E11D48"
            if state == "maintenance"
            else "#10B981"
            if state == "available"
            else "#94A3B8"
        )
        fill_soft = (
            "#DBEAFE"
            if state == "printing"
            else "#FFE4E6"
            if state == "maintenance"
            else "#D1FAE5"
            if state == "available"
            else "#E2E8F0"
        )

        # Base bed platform
        self.create_rectangle(14, 52, 78, 58, fill="#E2E8F0", outline="#94A3B8", width=1)
        # Gantry frame uprights & top beam
        self.create_line(20, 52, 20, 10, fill="#475569", width=2.5, capstyle=tk.ROUND)
        self.create_line(72, 52, 72, 10, fill="#475569", width=2.5, capstyle=tk.ROUND)
        self.create_line(18, 10, 74, 10, fill="#334155", width=3, capstyle=tk.ROUND)
        # X-axis gantry rail
        self.create_line(20, 22, 72, 22, fill="#CBD5E1", width=2)
        # Moving extruder carriage + nozzle tip
        nx = self._nozzle_x
        self.create_rectangle(nx - 7, 16, nx + 7, 27, fill=fill_soft, outline=accent, width=1.6)
        self.create_polygon(nx - 3, 27, nx + 3, 27, nx, 34, fill=accent, outline=accent)
        # Printed contour arc on build bed
        self.create_arc(28, 39, 64, 62, start=0, extent=180, style=tk.PIESLICE, fill=fill_soft, outline=accent, width=1.4)
        # Glow dot when printing
        if state == "printing":
            self.create_oval(nx - 2.5, 34, nx + 2.5, 39, fill="#38BDF8", outline="")


class PrinterCardFrame(ctk.CTkFrame):
    """Status card for 1 printer matching the Votech 3D web PrinterGrid cards."""

    def __init__(self, master: ctk.CTkBaseClass, slot_id: int) -> None:
        super().__init__(
            master,
            fg_color=CARD_BG,
            border_color=BORDER_SUBTLE,
            border_width=1,
            corner_radius=18,
        )
        self.slot_id = slot_id
        self.grid_columnconfigure(0, weight=1)

        # Row 0: Header (Printer Name + Tier Badge + Live Pill)
        header = ctk.CTkFrame(self, fg_color="transparent")
        header.grid(row=0, column=0, sticky="ew", padx=16, pady=(14, 10))
        header.grid_columnconfigure(0, weight=1)

        title_wrap = ctk.CTkFrame(header, fg_color="transparent")
        title_wrap.grid(row=0, column=0, sticky="w")

        self.title_lbl = ctk.CTkLabel(
            title_wrap,
            text=f"เครื่องที่ {slot_id}",
            font=ctk.CTkFont(family=UI_FONT, size=15, weight="bold"),
            text_color=TEXT_PRIMARY,
        )
        self.title_lbl.pack(anchor="w")

        self.sub_lbl = ctk.CTkLabel(
            title_wrap,
            text=f"{TIER_BADGES.get(slot_id, '')} • ยังไม่ได้ตั้งค่า IP",
            font=ctk.CTkFont(family=UI_FONT, size=11),
            text_color=TEXT_MUTED,
        )
        self.sub_lbl.pack(anchor="w")

        self.status_badge = ctk.CTkLabel(
            header,
            text="● ปิดใช้งาน",
            font=ctk.CTkFont(family=UI_FONT, size=11, weight="bold"),
            fg_color="#F1F5F9",
            text_color="#64748B",
            corner_radius=999,
            padx=10,
            pady=4,
        )
        self.status_badge.grid(row=0, column=1, sticky="ne")

        # Row 1: Visual Stage + Live Progress / Temps
        self.stage = ctk.CTkFrame(
            self,
            fg_color=STAGE_IDLE_BG,
            border_color=BORDER_SUBTLE,
            border_width=1,
            corner_radius=14,
        )
        self.stage.grid(row=1, column=0, sticky="ew", padx=16, pady=(0, 10))
        self.stage.grid_columnconfigure(1, weight=1)

        self.schematic = MiniPrinterCanvas(self.stage)
        self.schematic.grid(row=0, column=0, rowspan=3, padx=(12, 10), pady=10, sticky="w")

        self.gcode_lbl = ctk.CTkLabel(
            self.stage,
            text="สถานะ LAN: ปิดใช้งาน",
            font=ctk.CTkFont(family=UI_FONT, size=12, weight="bold"),
            text_color=TEXT_PRIMARY,
            anchor="w",
        )
        self.gcode_lbl.grid(row=0, column=1, sticky="ew", padx=(0, 12), pady=(10, 2))

        self.progress_bar = ctk.CTkProgressBar(
            self.stage,
            height=8,
            corner_radius=999,
            fg_color="#E2E8F0",
            progress_color=ACCENT_BLUE,
        )
        self.progress_bar.set(0)
        self.progress_bar.grid(row=1, column=1, sticky="ew", padx=(0, 12), pady=4)

        self.metrics_lbl = ctk.CTkLabel(
            self.stage,
            text="ความคืบหน้า - • เวลาคงเหลือ -",
            font=ctk.CTkFont(family=UI_FONT, size=11),
            text_color=TEXT_BODY,
            anchor="w",
        )
        self.metrics_lbl.grid(row=2, column=1, sticky="ew", padx=(0, 12), pady=(0, 10))

        # Row 2: Telemetry Pills (Temps + Sync Time)
        temp_row = ctk.CTkFrame(self, fg_color=SUBTLE_BG, corner_radius=10)
        temp_row.grid(row=2, column=0, sticky="ew", padx=16, pady=(0, 8))
        temp_row.grid_columnconfigure(0, weight=1)

        self.temp_lbl = ctk.CTkLabel(
            temp_row,
            text="หัวพิมพ์ - °C • ฐานพิมพ์ - °C",
            font=ctk.CTkFont(family=UI_FONT, size=11),
            text_color=TEXT_BODY,
            anchor="w",
        )
        self.temp_lbl.grid(row=0, column=0, sticky="w", padx=10, pady=5)

        self.sync_lbl = ctk.CTkLabel(
            temp_row,
            text="ยังไม่เคยซิงก์",
            font=ctk.CTkFont(family=UI_FONT, size=10),
            text_color=TEXT_MUTED,
            anchor="e",
        )
        self.sync_lbl.grid(row=0, column=1, sticky="e", padx=10, pady=5)

        # Row 3: Job Filename Footer
        self.footer_lbl = ctk.CTkLabel(
            self,
            text="ยังไม่มีชิ้นงานที่กำลังพิมพ์",
            font=ctk.CTkFont(family=UI_FONT, size=11),
            text_color=TEXT_MUTED,
            anchor="w",
            fg_color="#FFFFFF",
        )
        self.footer_lbl.grid(row=3, column=0, sticky="ew", padx=18, pady=(0, 12))

    def apply_snapshot(
        self,
        snap: SlotSnapshot,
        *,
        map_failed_to_maintenance: bool = False,
        map_offline_to_maintenance: bool = False,
    ) -> None:
        tel: PrinterTelemetry = snap.telemetry
        tier_text = TIER_BADGES.get(snap.slot_id, "")
        ip_text = snap.ip if snap.ip else "ยังไม่ได้ตั้งค่า IP"
        self.title_lbl.configure(text=f"เครื่องที่ {snap.slot_id} • {snap.name}")
        self.sub_lbl.configure(text=f"{tier_text} • {ip_text}")

        # Determine effective status look
        if not snap.enabled:
            visual_status = "disabled"
        elif not tel.connected:
            visual_status = "maintenance" if map_offline_to_maintenance else "available"
        elif tel.gcode_state in ("PREPARE", "RUNNING", "PAUSE"):
            visual_status = "printing"
        elif tel.gcode_state == "FAILED" and map_failed_to_maintenance:
            visual_status = "maintenance"
        else:
            visual_status = "available"

        badge_text, badge_bg, badge_fg, _ = STATUS_STYLES[visual_status]
        self.status_badge.configure(text=badge_text, fg_color=badge_bg, text_color=badge_fg)

        if visual_status == "printing":
            stage_bg, stage_border, bar_color = STAGE_PRINT_BG, BORDER_BLUE, ACCENT_BLUE
        elif visual_status == "maintenance":
            stage_bg, stage_border, bar_color = STAGE_WARN_BG, BORDER_ROSE, ACCENT_ROSE
        else:
            stage_bg, stage_border, bar_color = STAGE_IDLE_BG, BORDER_SUBTLE, "#94A3B8"

        self.stage.configure(fg_color=stage_bg, border_color=stage_border)
        self.progress_bar.configure(progress_color=bar_color)
        self.schematic.set_visual_state(visual_status, stage_bg)

        gcode_th = GCODE_THAI.get(tel.gcode_state, tel.gcode_state)
        self.gcode_lbl.configure(text=f"{snap.connection_label} • {gcode_th}")

        pct = tel.progress_percent
        if visual_status == "printing" and pct is not None:
            self.progress_bar.set(max(0.0, min(1.0, pct / 100.0)))
            rem_text = f"เหลือประมาณ {tel.remaining_minutes} นาที" if tel.remaining_minutes is not None else "กำลังคำนวณเวลา"
            layer_text = f" • ชั้น {tel.layer_num}/{tel.total_layers}" if tel.total_layers > 0 else ""
            self.metrics_lbl.configure(text=f"ความคืบหน้า {pct}% • {rem_text}{layer_text}")
        elif tel.gcode_state == "FINISH":
            self.progress_bar.set(1.0)
            self.metrics_lbl.configure(text="พิมพ์เสร็จสมบูรณ์ 100% • พร้อมนำชิ้นงานออก")
        else:
            self.progress_bar.set(0.0)
            self.metrics_lbl.configure(text="ความคืบหน้า - • เวลาคงเหลือ -")

        nozzle_txt = f"{tel.nozzle_temp:.0f}°C" if tel.nozzle_temp is not None else "-"
        bed_txt = f"{tel.bed_temp:.0f}°C" if tel.bed_temp is not None else "-"
        self.temp_lbl.configure(text=f"หัวพิมพ์ {nozzle_txt} • ฐานพิมพ์ {bed_txt}")

        if snap.last_sync_error:
            self.sync_lbl.configure(text="ซิงก์ผิดพลาด", text_color=ACCENT_ROSE)
            self.footer_lbl.configure(text=snap.last_sync_error, text_color=ACCENT_ROSE)
        else:
            self.sync_lbl.configure(
                text=f"ซิงก์ล่าสุด {snap.last_sync_at}" if snap.last_sync_at else "ยังไม่เคยซิงก์",
                text_color=TEXT_MUTED,
            )
            if tel.job_name and visual_status == "printing":
                self.footer_lbl.configure(text=f"ไฟล์ที่พิมพ์: {tel.job_name}", text_color=ACCENT_BLUE)
            elif tel.job_name and tel.gcode_state == "FINISH":
                self.footer_lbl.configure(text=f"งานล่าสุด: {tel.job_name}", text_color="#047857")
            else:
                self.footer_lbl.configure(text="ยังไม่มีชิ้นงานที่กำลังพิมพ์", text_color=TEXT_MUTED)


class VotechMonitorApp(ctk.CTk):
    """Main Votech 3D Bambu Monitor application window."""

    def __init__(self, *, start_minimized: bool = False) -> None:
        super().__init__(fg_color=CANVAS_BG)
        ctk.set_appearance_mode("light")

        self.config_data: AppConfig = load_config()
        self.manager = MonitorManager(self.config_data)
        self._tray_notified = False
        self._exiting = False
        self._active_tab = "dashboard"

        self.title("Votech 3D • ระบบติดตามเครื่องพิมพ์ 3 มิติ")
        self.geometry("1120x780")
        self.minsize(900, 650)

        self.after(250, self._apply_window_icon)
        self.protocol("WM_DELETE_WINDOW", self._handle_close_to_tray)

        self.grid_columnconfigure(0, weight=1)
        self.grid_rowconfigure(1, weight=1)

        self._build_navbar()
        self._build_pages()
        self._load_config_into_form()
        self._render_initial_slots()

        self.tray = SystemTrayController(
            on_show=lambda: self.after(0, self.show_window),
            on_toggle_sync=lambda: self.after(0, self.toggle_sync),
            on_quit=lambda: self.after(0, self.quit_app),
            is_syncing=lambda: self.manager.is_running,
        )
        self.tray.start()

        self.after(150, self._poll_events)

        if start_minimized or self.config_data.start_minimized:
            self.withdraw()
            if self.config_data.supabase_url and self.config_data.supabase_service_key:
                self.after(300, self.manager.start)

    def _apply_window_icon(self) -> None:
        ico = resource_path("assets/votech3d.ico")
        if ico.exists():
            try:
                self.iconbitmap(str(ico))
            except Exception:
                pass

    def _build_navbar(self) -> None:
        nav = ctk.CTkFrame(
            self,
            fg_color=CARD_BG,
            border_color=BORDER_SUBTLE,
            border_width=1,
            corner_radius=0,
            height=68,
        )
        nav.grid(row=0, column=0, sticky="ew")
        nav.grid_columnconfigure(1, weight=1)

        # Left Brand
        brand = ctk.CTkFrame(nav, fg_color="transparent")
        brand.grid(row=0, column=0, padx=(20, 12), pady=12, sticky="w")

        logo_img = _load_brand_logo_image((34, 34))
        self.nav_logo = ctk.CTkLabel(brand, text="", image=logo_img)
        self.nav_logo.grid(row=0, column=0, rowspan=2, padx=(0, 10))

        ctk.CTkLabel(
            brand,
            text="Votech 3D",
            font=ctk.CTkFont(family=UI_FONT, size=18, weight="bold"),
            text_color=TEXT_PRIMARY,
        ).grid(row=0, column=1, sticky="sw")

        ctk.CTkLabel(
            brand,
            text="Bambu Lab LAN Monitor",
            font=ctk.CTkFont(family=UI_FONT, size=11),
            text_color=ACCENT_BLUE,
        ).grid(row=1, column=1, sticky="nw")

        # Center Pill Tabs
        self.tab_buttons: dict[str, ctk.CTkButton] = {}
        tabs_wrap = ctk.CTkFrame(nav, fg_color=SUBTLE_BG, corner_radius=12, border_color=BORDER_SUBTLE, border_width=1)
        tabs_wrap.grid(row=0, column=1, pady=12)

        for idx, (tab_id, label) in enumerate(
            [
                ("dashboard", "สถานะเครื่องพิมพ์"),
                ("settings", "ตั้งค่าระบบ"),
                ("logs", "บันทึกเหตุการณ์"),
            ]
        ):
            btn = ctk.CTkButton(
                tabs_wrap,
                text=label,
                font=ctk.CTkFont(family=UI_FONT, size=13, weight="bold"),
                height=34,
                corner_radius=10,
                command=lambda tid=tab_id: self._switch_tab(tid),
            )
            btn.grid(row=0, column=idx, padx=3, pady=3)
            self.tab_buttons[tab_id] = btn

        # Right Action Buttons
        actions = ctk.CTkFrame(nav, fg_color="transparent")
        actions.grid(row=0, column=2, padx=(12, 20), pady=12, sticky="e")

        self.tray_btn = ctk.CTkButton(
            actions,
            text="ซ่อนลงถาดระบบ",
            font=ctk.CTkFont(family=UI_FONT, size=12, weight="bold"),
            fg_color="#FFFFFF",
            hover_color="#F1F5F9",
            text_color=TEXT_BODY,
            border_color=BORDER_STRONG,
            border_width=1,
            corner_radius=12,
            height=38,
            width=124,
            command=self._handle_close_to_tray,
        )
        self.tray_btn.grid(row=0, column=0, padx=(0, 8))

        self.toggle_btn = ctk.CTkButton(
            actions,
            text="เริ่มซิงก์สถานะ",
            font=ctk.CTkFont(family=UI_FONT, size=12, weight="bold"),
            fg_color=ACCENT_BLUE,
            hover_color=ACCENT_BLUE_HOVER,
            text_color="#FFFFFF",
            corner_radius=12,
            height=38,
            width=138,
            command=self.toggle_sync,
        )
        self.toggle_btn.grid(row=0, column=1)

    def _build_pages(self) -> None:
        self.container = ctk.CTkFrame(self, fg_color="transparent")
        self.container.grid(row=1, column=0, sticky="nsew", padx=20, pady=16)
        self.container.grid_columnconfigure(0, weight=1)
        self.container.grid_rowconfigure(0, weight=1)

        # Page 1: Dashboard
        self.page_dashboard = ctk.CTkFrame(self.container, fg_color="transparent")
        self.page_dashboard.grid_columnconfigure(0, weight=1)
        self.page_dashboard.grid_columnconfigure(1, weight=1)
        self.page_dashboard.grid_rowconfigure(1, weight=1)
        self.page_dashboard.grid_rowconfigure(2, weight=1)

        summary_card = ctk.CTkFrame(
            self.page_dashboard,
            fg_color=CARD_BG,
            border_color=BORDER_SUBTLE,
            border_width=1,
            corner_radius=16,
        )
        summary_card.grid(row=0, column=0, columnspan=2, sticky="ew", pady=(0, 14))
        summary_card.grid_columnconfigure(0, weight=1)

        self.summary_title = ctk.CTkLabel(
            summary_card,
            text="สถานะระบบซิงก์: พร้อมเริ่มการทำงาน",
            font=ctk.CTkFont(family=UI_FONT, size=14, weight="bold"),
            text_color=TEXT_PRIMARY,
        )
        self.summary_title.grid(row=0, column=0, sticky="w", padx=16, pady=(10, 2))

        self.summary_sub = ctk.CTkLabel(
            summary_card,
            text="เชื่อมต่อเครื่องพิมพ์ผ่านเครือข่าย LAN พอร์ต 8883 เพื่ออัปเดตหน้าเว็บ Votech 3D อัตโนมัติ",
            font=ctk.CTkFont(family=UI_FONT, size=11),
            text_color=TEXT_MUTED,
        )
        self.summary_sub.grid(row=1, column=0, sticky="w", padx=16, pady=(0, 10))

        self.test_conn_btn = ctk.CTkButton(
            summary_card,
            text="ทดสอบ Supabase",
            font=ctk.CTkFont(family=UI_FONT, size=12, weight="bold"),
            fg_color="#EFF6FF",
            hover_color="#DBEAFE",
            text_color=ACCENT_BLUE,
            border_color=BORDER_BLUE,
            border_width=1,
            corner_radius=10,
            height=34,
            width=136,
            command=self._run_supabase_test,
        )
        self.test_conn_btn.grid(row=0, column=1, rowspan=2, padx=16, pady=10, sticky="e")

        self.printer_cards: dict[int, PrinterCardFrame] = {}
        positions = {1: (1, 0), 2: (1, 1), 3: (2, 0), 4: (2, 1)}
        for slot_id in range(1, 5):
            r, c = positions[slot_id]
            card = PrinterCardFrame(self.page_dashboard, slot_id)
            padx = (0, 7) if c == 0 else (7, 0)
            pady = (0, 7) if r == 1 else (7, 0)
            card.grid(row=r, column=c, sticky="nsew", padx=padx, pady=pady)
            self.printer_cards[slot_id] = card

        # Page 2: Settings
        self.page_settings = ctk.CTkScrollableFrame(
            self.container,
            fg_color="transparent",
            scrollbar_button_color="#CBD5E1",
            scrollbar_button_hover_color="#94A3B8",
        )
        self.page_settings.grid_columnconfigure(0, weight=1)
        self._build_settings_widgets()

        # Page 3: Logs
        self.page_logs = ctk.CTkFrame(
            self.container,
            fg_color=CARD_BG,
            border_color=BORDER_SUBTLE,
            border_width=1,
            corner_radius=18,
        )
        self.page_logs.grid_columnconfigure(0, weight=1)
        self.page_logs.grid_rowconfigure(1, weight=1)

        logs_header = ctk.CTkFrame(self.page_logs, fg_color="transparent")
        logs_header.grid(row=0, column=0, sticky="ew", padx=18, pady=(14, 8))
        logs_header.grid_columnconfigure(0, weight=1)

        ctk.CTkLabel(
            logs_header,
            text="บันทึกเหตุการณ์ระบบซิงก์",
            font=ctk.CTkFont(family=UI_FONT, size=15, weight="bold"),
            text_color=TEXT_PRIMARY,
        ).grid(row=0, column=0, sticky="w")

        ctk.CTkButton(
            logs_header,
            text="ล้างบันทึก",
            font=ctk.CTkFont(family=UI_FONT, size=11, weight="bold"),
            fg_color=SUBTLE_BG,
            hover_color="#E2E8F0",
            text_color=TEXT_BODY,
            corner_radius=10,
            height=30,
            width=90,
            command=self._clear_logs,
        ).grid(row=0, column=1, sticky="e")

        self.log_box = ctk.CTkTextbox(
            self.page_logs,
            fg_color="#F8FAFC",
            text_color=TEXT_BODY,
            border_color=BORDER_SUBTLE,
            border_width=1,
            corner_radius=12,
            font=ctk.CTkFont(family="Consolas" if sys.platform == "win32" else UI_FONT, size=12),
            state="disabled",
        )
        self.log_box.grid(row=1, column=0, sticky="nsew", padx=18, pady=(0, 16))

        self._switch_tab("dashboard")

    def _build_settings_widgets(self) -> None:
        # Card A: Supabase Connection
        supa_card = ctk.CTkFrame(
            self.page_settings,
            fg_color=CARD_BG,
            border_color=BORDER_SUBTLE,
            border_width=1,
            corner_radius=18,
        )
        supa_card.grid(row=0, column=0, sticky="ew", pady=(0, 14))
        supa_card.grid_columnconfigure(1, weight=1)

        ctk.CTkLabel(
            supa_card,
            text="การเชื่อมต่อฐานข้อมูล Supabase",
            font=ctk.CTkFont(family=UI_FONT, size=15, weight="bold"),
            text_color=TEXT_PRIMARY,
        ).grid(row=0, column=0, columnspan=3, sticky="w", padx=18, pady=(14, 8))

        ctk.CTkLabel(
            supa_card, text="Supabase URL", font=ctk.CTkFont(family=UI_FONT, size=12, weight="bold"), text_color=TEXT_BODY
        ).grid(row=1, column=0, sticky="w", padx=18, pady=6)
        self.supabase_url_entry = ctk.CTkEntry(
            supa_card,
            placeholder_text="https://<project-ref>.supabase.co",
            height=36,
            corner_radius=10,
            border_color=BORDER_STRONG,
        )
        self.supabase_url_entry.grid(row=1, column=1, columnspan=2, sticky="ew", padx=(8, 18), pady=6)

        ctk.CTkLabel(
            supa_card, text="Service Role Key", font=ctk.CTkFont(family=UI_FONT, size=12, weight="bold"), text_color=TEXT_BODY
        ).grid(row=2, column=0, sticky="w", padx=18, pady=6)
        self.service_key_entry = ctk.CTkEntry(
            supa_card,
            placeholder_text="eyJhbGciOi... หรือ sb_secret_...",
            show="*",
            height=36,
            corner_radius=10,
            border_color=BORDER_STRONG,
        )
        self.service_key_entry.grid(row=2, column=1, sticky="ew", padx=(8, 8), pady=6)

        self._show_key = False
        self.toggle_key_btn = ctk.CTkButton(
            supa_card,
            text="แสดง",
            width=72,
            height=36,
            corner_radius=10,
            fg_color=SUBTLE_BG,
            hover_color="#E2E8F0",
            text_color=TEXT_BODY,
            command=self._toggle_service_key_visibility,
        )
        self.toggle_key_btn.grid(row=2, column=2, padx=(0, 18), pady=6)

        # Timing & Behavior Row
        timing_row = ctk.CTkFrame(supa_card, fg_color="transparent")
        timing_row.grid(row=3, column=0, columnspan=3, sticky="ew", padx=18, pady=(4, 14))

        ctk.CTkLabel(
            timing_row, text="ความถี่ซิงก์อัตโนมัติในหน่วยวินาที", font=ctk.CTkFont(family=UI_FONT, size=12), text_color=TEXT_BODY
        ).pack(side="left", padx=(0, 8))
        self.sync_interval_entry = ctk.CTkEntry(timing_row, width=70, height=34, corner_radius=8)
        self.sync_interval_entry.pack(side="left", padx=(0, 18))

        ctk.CTkLabel(
            timing_row, text="รอก่อนถือว่าออฟไลน์ในหน่วยวินาที", font=ctk.CTkFont(family=UI_FONT, size=12), text_color=TEXT_BODY
        ).pack(side="left", padx=(0, 8))
        self.offline_grace_entry = ctk.CTkEntry(timing_row, width=70, height=34, corner_radius=8)
        self.offline_grace_entry.pack(side="left")

        # Card B: Mapping & Startup Options
        opt_card = ctk.CTkFrame(
            self.page_settings,
            fg_color=CARD_BG,
            border_color=BORDER_SUBTLE,
            border_width=1,
            corner_radius=18,
        )
        opt_card.grid(row=1, column=0, sticky="ew", pady=(0, 14))
        opt_card.grid_columnconfigure(0, weight=1)
        opt_card.grid_columnconfigure(1, weight=1)

        ctk.CTkLabel(
            opt_card,
            text="ตัวเลือกสถานะและเปิดโปรแกรมอัตโนมัติ",
            font=ctk.CTkFont(family=UI_FONT, size=15, weight="bold"),
            text_color=TEXT_PRIMARY,
        ).grid(row=0, column=0, columnspan=2, sticky="w", padx=18, pady=(14, 8))

        self.var_failed_maint = tk.BooleanVar(value=False)
        self.var_offline_maint = tk.BooleanVar(value=False)
        self.var_start_min = tk.BooleanVar(value=False)
        self.var_win_boot = tk.BooleanVar(value=False)

        ctk.CTkCheckBox(
            opt_card,
            text="เปลี่ยนสถานะเป็น ปิดปรับปรุง เมื่อพิมพ์ล้มเหลวหรือหยุดกลางคัน",
            variable=self.var_failed_maint,
            font=ctk.CTkFont(family=UI_FONT, size=12),
            fg_color=ACCENT_BLUE,
        ).grid(row=1, column=0, sticky="w", padx=18, pady=6)

        ctk.CTkCheckBox(
            opt_card,
            text="เปลี่ยนสถานะเป็น ปิดปรับปรุง เมื่อปิดเครื่องพิมพ์ออฟไลน์",
            variable=self.var_offline_maint,
            font=ctk.CTkFont(family=UI_FONT, size=12),
            fg_color=ACCENT_BLUE,
        ).grid(row=1, column=1, sticky="w", padx=18, pady=6)

        ctk.CTkCheckBox(
            opt_card,
            text="เปิดโปรแกรมอัตโนมัติเมื่อเปิดเครื่อง Windows",
            variable=self.var_win_boot,
            font=ctk.CTkFont(family=UI_FONT, size=12),
            fg_color=ACCENT_BLUE,
        ).grid(row=2, column=0, sticky="w", padx=18, pady=(6, 14))

        ctk.CTkCheckBox(
            opt_card,
            text="พับหน้าต่างลงถาดระบบทันทีเมื่อเปิดโปรแกรม",
            variable=self.var_start_min,
            font=ctk.CTkFont(family=UI_FONT, size=12),
            fg_color=ACCENT_BLUE,
        ).grid(row=2, column=1, sticky="w", padx=18, pady=(6, 14))

        # Card C: 4 Printer Slots
        printers_card = ctk.CTkFrame(
            self.page_settings,
            fg_color=CARD_BG,
            border_color=BORDER_SUBTLE,
            border_width=1,
            corner_radius=18,
        )
        printers_card.grid(row=2, column=0, sticky="ew", pady=(0, 14))
        printers_card.grid_columnconfigure(0, weight=1)

        ctk.CTkLabel(
            printers_card,
            text="ตั้งค่าเครื่องพิมพ์ Bambu Lab ในเครือข่าย LAN พอร์ต 8883 ทั้ง 4 เครื่อง",
            font=ctk.CTkFont(family=UI_FONT, size=15, weight="bold"),
            text_color=TEXT_PRIMARY,
        ).grid(row=0, column=0, sticky="w", padx=18, pady=(14, 10))

        self.printer_form_vars: dict[int, dict[str, object]] = {}
        for idx, slot_id in enumerate(range(1, 5), start=1):
            row_box = ctk.CTkFrame(
                printers_card,
                fg_color=STAGE_IDLE_BG,
                border_color=BORDER_SUBTLE,
                border_width=1,
                corner_radius=14,
            )
            row_box.grid(row=idx, column=0, sticky="ew", padx=18, pady=(0, 10))
            row_box.grid_columnconfigure(1, weight=1)
            row_box.grid_columnconfigure(2, weight=1)
            row_box.grid_columnconfigure(3, weight=1)

            enabled_var = tk.BooleanVar(value=False)
            sw = ctk.CTkSwitch(
                row_box,
                text=f"เครื่องที่ {slot_id} • {TIER_BADGES[slot_id]}",
                variable=enabled_var,
                font=ctk.CTkFont(family=UI_FONT, size=12, weight="bold"),
                progress_color=ACCENT_BLUE,
            )
            sw.grid(row=0, column=0, columnspan=4, sticky="w", padx=12, pady=(10, 6))

            name_entry = ctk.CTkEntry(row_box, placeholder_text="ชื่อเครื่องพิมพ์", height=34, corner_radius=8)
            ip_entry = ctk.CTkEntry(row_box, placeholder_text="IP เช่น 192.168.1.101", height=34, corner_radius=8)
            serial_entry = ctk.CTkEntry(row_box, placeholder_text="Serial Number", height=34, corner_radius=8)
            access_entry = ctk.CTkEntry(row_box, placeholder_text="LAN Access Code 8 หลัก", show="*", height=34, corner_radius=8)

            name_entry.grid(row=1, column=0, sticky="ew", padx=(12, 6), pady=(0, 10))
            ip_entry.grid(row=1, column=1, sticky="ew", padx=6, pady=(0, 10))
            serial_entry.grid(row=1, column=2, sticky="ew", padx=6, pady=(0, 10))
            access_entry.grid(row=1, column=3, sticky="ew", padx=(6, 12), pady=(0, 10))

            self.printer_form_vars[slot_id] = {
                "enabled": enabled_var,
                "name": name_entry,
                "ip": ip_entry,
                "serial": serial_entry,
                "access_code": access_entry,
            }

        # Footer Save Bar
        save_bar = ctk.CTkFrame(self.page_settings, fg_color="transparent")
        save_bar.grid(row=3, column=0, sticky="ew", pady=(0, 10))
        save_bar.grid_columnconfigure(0, weight=1)

        self.save_status_lbl = ctk.CTkLabel(
            save_bar,
            text=f"บันทึกการตั้งค่าไว้ที่เครื่องนี้: {get_default_config_path()}",
            font=ctk.CTkFont(family=UI_FONT, size=11),
            text_color=TEXT_MUTED,
        )
        self.save_status_lbl.grid(row=0, column=0, sticky="w")

        ctk.CTkButton(
            save_bar,
            text="บันทึกการตั้งค่า",
            font=ctk.CTkFont(family=UI_FONT, size=13, weight="bold"),
            fg_color=ACCENT_BLUE,
            hover_color=ACCENT_BLUE_HOVER,
            corner_radius=12,
            height=40,
            width=164,
            command=self._save_form_config,
        ).grid(row=0, column=1, sticky="e")

    def _switch_tab(self, tab_id: str) -> None:
        self._active_tab = tab_id
        for tid, btn in self.tab_buttons.items():
            if tid == tab_id:
                btn.configure(fg_color=CARD_BG, hover_color=CARD_BG, text_color=ACCENT_BLUE)
            else:
                btn.configure(fg_color="transparent", hover_color="#E2E8F0", text_color=TEXT_BODY)

        self.page_dashboard.grid_forget()
        self.page_settings.grid_forget()
        self.page_logs.grid_forget()

        if tab_id == "dashboard":
            self.page_dashboard.grid(row=0, column=0, sticky="nsew")
        elif tab_id == "settings":
            self.page_settings.grid(row=0, column=0, sticky="nsew")
        else:
            self.page_logs.grid(row=0, column=0, sticky="nsew")

    def _toggle_service_key_visibility(self) -> None:
        self._show_key = not self._show_key
        self.service_key_entry.configure(show="" if self._show_key else "*")
        self.toggle_key_btn.configure(text="ซ่อน" if self._show_key else "แสดง")

    def _load_config_into_form(self) -> None:
        cfg = self.config_data
        self.supabase_url_entry.delete(0, tk.END)
        self.supabase_url_entry.insert(0, cfg.supabase_url)

        self.service_key_entry.delete(0, tk.END)
        self.service_key_entry.insert(0, cfg.supabase_service_key)

        self.sync_interval_entry.delete(0, tk.END)
        self.sync_interval_entry.insert(0, str(cfg.sync_interval_seconds))

        self.offline_grace_entry.delete(0, tk.END)
        self.offline_grace_entry.insert(0, str(cfg.offline_grace_seconds))

        self.var_failed_maint.set(cfg.map_failed_to_maintenance)
        self.var_offline_maint.set(cfg.map_offline_to_maintenance)
        self.var_start_min.set(cfg.start_minimized)
        self.var_win_boot.set(cfg.start_on_windows_boot)

        for p_cfg in cfg.printers:
            widgets = self.printer_form_vars[p_cfg.slot_id]
            widgets["enabled"].set(p_cfg.enabled)  # type: ignore[attr-defined]
            for field_name, val in (
                ("name", p_cfg.name or DEFAULT_PRINTER_NAMES[p_cfg.slot_id]),
                ("ip", p_cfg.ip),
                ("serial", p_cfg.serial),
                ("access_code", p_cfg.access_code),
            ):
                entry = widgets[field_name]
                entry.delete(0, tk.END)  # type: ignore[attr-defined]
                entry.insert(0, val)  # type: ignore[attr-defined]

    def _save_form_config(self) -> None:
        printers: list[PrinterConfig] = []
        for slot_id in range(1, 5):
            widgets = self.printer_form_vars[slot_id]
            printers.append(
                PrinterConfig(
                    slot_id=slot_id,
                    enabled=bool(widgets["enabled"].get()),  # type: ignore[attr-defined]
                    name=widgets["name"].get().strip() or DEFAULT_PRINTER_NAMES[slot_id],  # type: ignore[attr-defined]
                    ip=widgets["ip"].get().strip(),  # type: ignore[attr-defined]
                    serial=widgets["serial"].get().strip(),  # type: ignore[attr-defined]
                    access_code=widgets["access_code"].get().strip(),  # type: ignore[attr-defined]
                )
            )

        try:
            sync_sec = int(self.sync_interval_entry.get().strip() or 8)
        except ValueError:
            sync_sec = 8
        try:
            grace_sec = int(self.offline_grace_entry.get().strip() or 30)
        except ValueError:
            grace_sec = 30

        new_cfg = AppConfig(
            supabase_url=self.supabase_url_entry.get().strip(),
            supabase_service_key=self.service_key_entry.get().strip(),
            sync_interval_seconds=sync_sec,
            offline_grace_seconds=grace_sec,
            map_failed_to_maintenance=bool(self.var_failed_maint.get()),
            map_offline_to_maintenance=bool(self.var_offline_maint.get()),
            start_minimized=bool(self.var_start_min.get()),
            start_on_windows_boot=bool(self.var_win_boot.get()),
            printers=printers,
        ).normalize()

        saved_path = save_config(new_cfg)
        self.config_data = new_cfg
        self.manager.update_config(new_cfg)
        self._render_initial_slots()

        ok_boot, msg_boot = set_windows_startup(new_cfg.start_on_windows_boot)
        self.save_status_lbl.configure(
            text=f"บันทึกการตั้งค่าเรียบร้อยแล้ว: {saved_path}",
            text_color="#047857",
        )
        self._append_log(f"บันทึกการตั้งค่าเรียบร้อย ({msg_boot if ok_boot else saved_path})")

    def _render_initial_slots(self) -> None:
        for p_cfg in self.config_data.printers:
            snap = SlotSnapshot(
                slot_id=p_cfg.slot_id,
                enabled=p_cfg.enabled,
                configured=p_cfg.has_credentials(),
                name=p_cfg.name,
                ip=p_cfg.ip,
                connection_label="หยุดติดตามสถานะ" if p_cfg.enabled else "ปิดใช้งาน",
                telemetry=PrinterTelemetry(slot_id=p_cfg.slot_id, gcode_state="IDLE"),
            )
            self.printer_cards[p_cfg.slot_id].apply_snapshot(
                snap,
                map_failed_to_maintenance=self.config_data.map_failed_to_maintenance,
                map_offline_to_maintenance=self.config_data.map_offline_to_maintenance,
            )

    def _run_supabase_test(self) -> None:
        self.test_conn_btn.configure(state="disabled", text="กำลังทดสอบ...")
        url = self.supabase_url_entry.get().strip() or self.config_data.supabase_url
        key = self.service_key_entry.get().strip() or self.config_data.supabase_service_key

        def _worker() -> None:
            client = self.manager.sync_client
            client.configure(url, key)
            ok, msg, _rows = client.test_connection()
            self.after(0, lambda: self._finish_supabase_test(ok, msg))

        threading.Thread(target=_worker, daemon=True).start()

    def _finish_supabase_test(self, ok: bool, msg: str) -> None:
        self.test_conn_btn.configure(state="normal", text="ทดสอบ Supabase")
        self.summary_title.configure(
            text=msg,
            text_color="#047857" if ok else ACCENT_ROSE,
        )
        self._append_log(msg)

    def toggle_sync(self) -> None:
        if self.manager.is_running:
            self.manager.stop()
        else:
            self.manager.start()

    def show_window(self) -> None:
        self.deiconify()
        self.lift()
        self.focus_force()

    def _handle_close_to_tray(self) -> None:
        if self._exiting:
            return
        if not self.tray.is_active:
            self.iconify()
            return
        self.withdraw()
        if not self._tray_notified:
            self._tray_notified = True
            self.tray.notify(
                "Votech 3D Monitor",
                "โปรแกรมยังคงทำงานเบื้องหลังอยู่ในถาดระบบ คลิกขวาที่ไอคอนเพื่อปิดถาวร",
            )

    def quit_app(self) -> None:
        self._exiting = True
        try:
            self.manager.shutdown()
        finally:
            self.tray.stop()
            self.destroy()

    def _append_log(self, line: str) -> None:
        self.log_box.configure(state="normal")
        self.log_box.insert(tk.END, line + "\n")
        self.log_box.see(tk.END)
        self.log_box.configure(state="disabled")

    def _clear_logs(self) -> None:
        self.log_box.configure(state="normal")
        self.log_box.delete("1.0", tk.END)
        self.log_box.configure(state="disabled")

    def _poll_events(self) -> None:
        if self._exiting:
            return

        processed = 0
        while processed < 40:
            try:
                ev = self.manager.events.get_nowait()
            except Exception:
                break
            processed += 1

            if ev.kind == "snapshot" and ev.snapshot is not None and ev.slot_id in self.printer_cards:
                self.printer_cards[ev.slot_id].apply_snapshot(
                    ev.snapshot,
                    map_failed_to_maintenance=self.config_data.map_failed_to_maintenance,
                    map_offline_to_maintenance=self.config_data.map_offline_to_maintenance,
                )
            elif ev.kind == "log" and ev.message:
                self._append_log(ev.message)
            elif ev.kind == "running":
                running = bool(ev.running)
                if running:
                    self.toggle_btn.configure(
                        text="หยุดซิงก์สถานะ",
                        fg_color=ACCENT_ROSE,
                        hover_color=ACCENT_ROSE_HOVER,
                    )
                    enabled_count = sum(1 for p in self.config_data.printers if p.enabled)
                    self.summary_title.configure(
                        text=f"สถานะระบบซิงก์: กำลังเชื่อมต่อและติดตาม {enabled_count}/4 เครื่อง",
                        text_color=ACCENT_BLUE,
                    )
                else:
                    self.toggle_btn.configure(
                        text="เริ่มซิงก์สถานะ",
                        fg_color=ACCENT_BLUE,
                        hover_color=ACCENT_BLUE_HOVER,
                    )
                    self.summary_title.configure(
                        text="สถานะระบบซิงก์: หยุดการทำงานชั่วคราว",
                        text_color=TEXT_PRIMARY,
                    )

        self.after(200, self._poll_events)


def main() -> None:
    if sys.platform == "win32":
        try:
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("Votech3D.PrinterMonitor.App")
        except Exception:
            pass

    parser = argparse.ArgumentParser(description="Votech 3D Bambu Lab LAN Printer Monitor")
    parser.add_argument("--minimized", action="store_true", help="เริ่มโปรแกรมแบบพับลงถาดระบบทันที")
    args = parser.parse_args()

    app = VotechMonitorApp(start_minimized=args.minimized)
    app.mainloop()


if __name__ == "__main__":
    main()
