"""
session_manager.py — Per-WebSocket session state container.
Holds references to the active Gemini handler and metrics collector.
"""
import uuid
import time
from metrics import MetricsCollector


class SessionManager:
    def __init__(self):
        self.session_id = str(uuid.uuid4())[:8]
        self.start_time = time.monotonic()
        self.metrics = MetricsCollector(session_id=self.session_id, mode="gemini")
        self.active = False

    def activate(self):
        self.active = True

    def deactivate(self):
        self.active = False
        self.metrics.export_if_enabled()

    def elapsed(self) -> float:
        return time.monotonic() - self.start_time
