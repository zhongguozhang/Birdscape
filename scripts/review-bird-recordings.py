"""Prepare new fit and holdout stores from versioned, locally attributed recordings."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfiltfilt
from lyrebird_pipeline.harvest import HarvestStore, decode, species_id_for
from lyrebird_pipeline.learn import extract_syllables


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("review", type=Path)
    parser.add_argument("recordings", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    review = json.loads(args.review.read_text())
    inputs = json.loads(Path(review["sourceManifest"]).read_text())
    assert inputs["upstream"] == review["upstream"]
    recordings = {row["id"]: row for row in inputs["recordings"]}
    args.output.mkdir(parents=True, exist_ok=False)

    for part in ("fit", "holdout"):
        store = HarvestStore(args.output / part, seed=0)
        for species, recipe in review["species"].items():
            fit = recordings[recipe["fit"]]
            holdout = recordings[recipe["holdout"]]
            assert fit["sha256"] != holdout["sha256"] and fit["recordist"] != holdout["recordist"]
            row = recordings[recipe[part]]
            assert species_id_for(row["scientific"]) == species
            source = args.recordings / row["file"]
            assert hashlib.sha256(source.read_bytes()).hexdigest() == row["sha256"]
            audio, rate = decode(source)
            audio = audio[: int(rate * row["maxSeconds"])]
            band = tuple(recipe["bandHz"])
            filtered = sosfiltfilt(butter(4, band, btype="bandpass", output="sos", fs=rate), audio)
            raw = extract_syllables(audio, rate, species, row["id"])
            candidates = extract_syllables(filtered, rate, species, row["id"], segment_band=band)
            kept = []
            for item in candidates:
                start = round(rate * item.start)
                segment = audio[start:start + round(rate * item.dur)]
                pitch = np.median([hz for _, hz in item.contour])
                if (item.snr < review["minimumSnrDb"] or segment.size == 0 or
                        (np.abs(segment) >= 0.999).mean() > 0.003 or not band[0] <= pitch <= band[1]):
                    continue
                kept.append(item)
            # Preserve original inter-note timing after rejected segments.
            last_end = 0.0
            for item in kept:
                item.gap_before = round(max(0.0, item.start - last_end), 4)
                last_end = item.start + item.dur
                if item.descriptor:
                    store.offer(np.asarray(item.descriptor), {
                        "speciesId": species, "recordingId": row["id"], "duration": item.dur, "source": "reviewed-syllable"
                    })
            store.note_recording(row["id"], {**row, "speciesId": species, "licence": row["license"], "url": row["source"]})
            store.add_syllables(kept)
            print(json.dumps({
                "part": part, "bird": species, "source": row["id"], "raw": len(raw),
                "rawOutsideBand": sum(not band[0] <= np.median([f for _, f in n.contour]) <= band[1] for n in raw),
                "rawMedianSnrDb": float(np.median([n.snr for n in raw])) if raw else None,
                "candidates": len(candidates), "kept": len(kept),
                "keptMedianSnrDb": float(np.median([n.snr for n in kept])) if kept else None,
            }))
        store.save()


if __name__ == "__main__":
    main()
