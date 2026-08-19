"""
metrics.py — Per-session latency & cost instrumentation.
Tracks TTFA, turn latency, interruption latency, session duration.
All data is in-memory; set EXPORT_METRICS=1 in .env to also dump JSON to disk.
"""
import time
import json
import os
from typing import Optional


class MetricsCollector:
    def __init__(self, session_id: str, mode: str):
        self.session_id = session_id
        self.mode = mode
        self.session_start = time.monotonic()

        # Per-turn scratch
        self._turn_start: Optional[float] = None
        self._first_audio_ts: Optional[float] = None
        self._interrupt_start: Optional[float] = None

        # Accumulators
        self.turn_count = 0
        self.ttfa_samples: list[float] = []        # ms
        self.turn_latency_samples: list[float] = []  # ms
        self.interrupt_latency_samples: list[float] = []  # ms
        self.total_audio_bytes_sent = 0
        self.total_audio_bytes_received = 0

        # Gemini cost estimate (very rough: $0.35 / 1M audio input tokens, $1.50 / 1M output tokens)
        # 1 second of 16kHz 16-bit PCM ≈ 32000 bytes ≈ ~25 tokens (approx)
        self._gemini_input_tokens_est = 0
        self._gemini_output_tokens_est = 0

    # ── Turn lifecycle ──────────────────────────────────────────────────────

    def turn_started(self):
        """Call when user's speech ends and we start waiting for model response."""
        self._turn_start = time.monotonic()
        self._first_audio_ts = None
        self.turn_count += 1

    def first_audio_received(self):
        """Call when the first audio response byte arrives from the model."""
        now = time.monotonic()
        if self._turn_start is not None and self._first_audio_ts is None:
            self._first_audio_ts = now
            ttfa_ms = (now - self._turn_start) * 1000
            self.ttfa_samples.append(ttfa_ms)

    def turn_completed(self):
        """Call when the agent finishes its full response."""
        now = time.monotonic()
        if self._turn_start is not None:
            latency_ms = (now - self._turn_start) * 1000
            self.turn_latency_samples.append(latency_ms)
            self._turn_start = None

    # ── Interruption ────────────────────────────────────────────────────────

    def interruption_started(self):
        """Call when barge-in signal is received."""
        self._interrupt_start = time.monotonic()

    def interruption_completed(self):
        """Call when agent audio has been fully stopped."""
        if self._interrupt_start is not None:
            latency_ms = (time.monotonic() - self._interrupt_start) * 1000
            self.interrupt_latency_samples.append(latency_ms)
            self._interrupt_start = None

    # ── Audio byte tracking ──────────────────────────────────────────────────

    def record_audio_sent(self, num_bytes: int):
        self.total_audio_bytes_sent += num_bytes
        # Rough token estimate: 32000 bytes/sec → 1 sec ≈ 25 tokens
        self._gemini_input_tokens_est += num_bytes / 32000 * 25

    def record_audio_received(self, num_bytes: int):
        self.total_audio_bytes_received += num_bytes
        self._gemini_output_tokens_est += num_bytes / 48000 * 25  # 24kHz output

    # ── Snapshot ─────────────────────────────────────────────────────────────

    def snapshot(self) -> dict:
        elapsed = (time.monotonic() - self.session_start)

        def avg(lst): return round(sum(lst) / len(lst), 1) if lst else None
        def last(lst): return round(lst[-1], 1) if lst else None

        cost_usd = None
        if self.mode == "gemini":
            input_cost = self._gemini_input_tokens_est / 1_000_000 * 0.35
            output_cost = self._gemini_output_tokens_est / 1_000_000 * 1.50
            cost_usd = round(input_cost + output_cost, 6)

        return {
            "session_id": self.session_id,
            "mode": self.mode,
            "session_duration_s": round(elapsed, 1),
            "turn_count": self.turn_count,
            "ttfa_ms": {
                "last": last(self.ttfa_samples),
                "avg": avg(self.ttfa_samples),
                "all": [round(x, 1) for x in self.ttfa_samples],
            },
            "turn_latency_ms": {
                "last": last(self.turn_latency_samples),
                "avg": avg(self.turn_latency_samples),
            },
            "interrupt_latency_ms": {
                "last": last(self.interrupt_latency_samples),
                "avg": avg(self.interrupt_latency_samples),
            },
            "audio_bytes_sent": self.total_audio_bytes_sent,
            "audio_bytes_received": self.total_audio_bytes_received,
            "estimated_cost_usd": cost_usd,
        }

    def export_if_enabled(self):
        """Dump full session metrics to JSON file if EXPORT_METRICS=1."""
        if os.getenv("EXPORT_METRICS", "0") == "1":
            path = f"metrics_{self.session_id}_{int(time.time())}.json"
            with open(path, "w") as f:
                json.dump(self.snapshot(), f, indent=2)
            print(f"[metrics] Exported to {path}")
