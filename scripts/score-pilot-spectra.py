"""Compare the actual Worklet output with source-observation spectra from Lyrebird."""
import argparse
from collections import defaultdict
import json
from pathlib import Path
from statistics import median

import numpy as np
from scipy.io import wavfile
from lyrebird_pipeline import features
from lyrebird_pipeline.learn import SyllableObservation, mel_target_term


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("store", type=Path)
    parser.add_argument("renders", type=Path)
    args = parser.parse_args()
    labels = json.loads((args.store / "typing.json").read_text())["entries"]
    by_observation = {
        (row["speciesId"], row["recordingId"], row["order"]): row["typeId"] for row in labels
    }
    groups = defaultdict(list)
    with (args.store / "syllables.jsonl").open() as stream:
        for line in stream:
            row = SyllableObservation.from_dict(json.loads(line))
            key = (row.species_id, row.recording_id, row.order)
            if key in by_observation and row.mel_path:
                groups[(row.species_id, by_observation[key])].append(row)

    summary = defaultdict(list)
    for (bird, type_id), members in sorted(groups.items()):
        render = args.renders / "syllables" / f"{bird}-{type_id}.wav"
        if not render.exists():
            continue  # Some unlabelled candidates are absent from the fitted inventory.
        rate, samples = wavfile.read(render)
        if rate != features.SAMPLE_RATE or samples.dtype != np.int16 or samples.ndim != 1:
            raise ValueError(f"Expected Lyrebird's 48 kHz mono Worklet WAV: {render}")
        reference = mel_target_term(members, weight=1)
        score = reference.similarity(samples.astype(np.float64) / 32768)
        summary[bird].append(dict(type=type_id, members=len(members), mel_similarity=score))
    if not summary:
        raise ValueError("No Worklet renders matched source-observation types")
    for bird, rows in summary.items():
        scores = [row["mel_similarity"] for row in rows]
        print(json.dumps(dict(bird=bird, median=median(scores), worst=min(scores), types=rows)))


if __name__ == "__main__":
    main()
