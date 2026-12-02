"""Summarize Birdscape's timed Electron NDJSON samples without assuming a pass."""

import argparse
import json
from pathlib import Path
from statistics import mean, median


def read_samples(path):
    rows = [json.loads(line) for line in path.read_text().splitlines()]
    completed = rows[-1] if rows and rows[-1].get("result") == "PASS" else None
    return [row for row in rows if "seconds" in row], completed


def rss(row):
    return sum(item["rssKiB"] for item in row["metrics"]) / 1024


def account(rows):
    return {"samples": len(rows), "rss_mib_min": round(min(map(rss, rows)), 1),
            "rss_mib_median": round(median(map(rss, rows)), 1), "rss_mib_max": round(max(map(rss, rows)), 1),
            "heap_mib_median": round(median(row["heap"] for row in rows) / 1048576, 2)}


def summarize(rows, result):
    latest = rows[-1]["latest"]
    times = [row["seconds"] for row in rows]
    cpu = [sum(item["cpu"] for item in row["metrics"]) for row in rows[1:] or rows]
    report = {
        "result": result or "NOT_VERIFIED", "sampled_seconds": round(times[-1], 1), "samples": len(rows),
        "cpu_percent_mean": round(mean(cpu), 2), "cpu_percent_peak": round(max(cpu), 2),
        "rss_mib_first": round(rss(rows[0]), 1), "rss_mib_last": round(rss(rows[-1]), 1),
        "half_hour_windows": [], "seen": list(dict.fromkeys(row["latest"]["id"] for row in rows)),
        "sampled_exhibit_changes": sum(a["latest"]["id"] != b["latest"]["id"] for a, b in zip(rows, rows[1:])),
        "pcm": {key: latest[key] for key in ("recorded", "physical", "overlap", "peak", "clipped", "pcmNonfinite",
                                               "mismatch", "panning", "maxSampleNodes", "maxLead", "maxDecoding")},
    }
    for start in range(0, int(times[-1]) + 1, 1800):
        window = [row for row in rows if start <= row["seconds"] < start + 1800]
        if window:
            report["half_hour_windows"].append({"start_min": start // 60, "sampled_minutes": round(window[-1]["seconds"] / 60, 1), **account(window)})
    report["processes"] = {}
    for process_type in sorted({item["type"] for row in rows for item in row["metrics"]}):
        sizes = [sum(item["rssKiB"] for item in row["metrics"] if item["type"] == process_type) / 1024 for row in rows]
        report["processes"][process_type] = dict(zip(("first_mib", "last_mib", "max_mib"), map(lambda value: round(value, 1), (sizes[0], sizes[-1], max(sizes)))))
    if "memory" in rows[-1]:
        report["main_private_mib"] = [round(row["memory"]["private"] / 1024, 1) for row in (rows[0], rows[-1])]
    owned = [row["latest"]["owned"] for row in rows if "owned" in row["latest"]]
    if owned:
        report["owned_max"] = {
            "images": {key: max(row["images"][key] for row in owned) for key in ("visible", "preload", "timers")},
            "audio": {key: max(row["audio"][key] for row in owned) for key in ("samples", "worklets", "nodes", "voices", "scheduled")},
            "cache": {key: max((row["audio"]["cache"] or {}).get(key, 0) for row in owned) for key in ("buffers", "bytes", "loading")},
        }
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("samples", type=Path)
    options = parser.parse_args()
    samples, completed = read_samples(options.samples)
    if not samples:
        parser.error("No Electron samples available")
    print(json.dumps(summarize(samples, completed), ensure_ascii=False, indent=2))
