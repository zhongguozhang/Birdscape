"""Compare actual Worklet renders against a separate field recording per species."""
import argparse
from collections import defaultdict
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import find_peaks
from lyrebird_pipeline import features
from lyrebird_pipeline.harvest import decode


def pitch(samples, duration):
    estimates = []
    for position in (0.32, 0.5, 0.68):
        center = round(position * duration * features.SAMPLE_RATE)
        radius = round(min(0.018, duration * 0.2) * features.SAMPLE_RATE)
        frame = samples[center - radius:center + radius]
        magnitude = np.abs(np.fft.rfft((frame - frame.mean()) * np.hanning(len(frame)), n=16384))
        hz = np.fft.rfftfreq(16384, 1 / features.SAMPLE_RATE)
        peaks = find_peaks(magnitude)[0]
        peaks = peaks[(hz[peaks] >= 120) & (hz[peaks] <= 16000)]
        if not len(peaks):
            raise ValueError('No detectable pitch in rendered frame')
        dominant = peaks[np.argmax(magnitude[peaks])]
        # Report an octave-lower component only if it is a resolved spectral peak.
        octave = peaks[(np.abs(hz[peaks] * 2 / hz[dominant] - 1) < 0.024)
                       & (magnitude[peaks] > 0.08 * magnitude[dominant])]
        estimates.append((float(hz[dominant]), float(hz[octave[np.argmax(magnitude[octave])]]) if len(octave) else None))
    return estimates


def envelope(samples):
    rms = np.array([np.sqrt(np.mean(block**2)) for block in np.array_split(samples, 16)])
    return rms / np.linalg.norm(rms)


def rendered_syllable(renders, bird, syllable):
    rate, samples = wavfile.read(renders / 'syllables' / f"{bird['id']}-{syllable['id']}.wav")
    assert rate == features.SAMPLE_RATE and samples.ndim == 1
    return samples.astype(np.float64) / 32768


def pitch_diagnostic(samples, syllable):
    estimates = pitch(samples, syllable['dur'])
    t, hz = np.array(syllable['contour']).T
    target = np.exp(np.interp([0.32, 0.5, 0.68], t, np.log(hz)))
    observed = [lower if lower and abs(lower / expected - 1) < abs(dominant / expected - 1) else dominant
                for (dominant, lower), expected in zip(estimates, target)]
    errors = np.abs(observed / target - 1) * 100
    return dict(id=syllable['id'], hz=estimates, medianPitchErrorPct=float(np.median(errors)))


def compare(inventory, renders, independently_recorded, recordings):
    for bird in json.loads(inventory.read_text())['species']:
        references = independently_recorded[bird['id']]
        ref_mel = np.array([row['mel_path'] for row in references])
        ref_mel /= np.linalg.norm(ref_mel, axis=1, keepdims=True)
        raw_mfcc = np.array([row['descriptor'][1:13] for row in references])
        # Regularize weakly varying dimensions so small codec differences do not dominate.
        scales = np.maximum(raw_mfcc.std(axis=0), 12)
        ref_durations = np.array([row['dur'] for row in references])
        field = recordings.get(bird['id'])
        field_envelopes = [envelope(field[round(r['start'] * features.SAMPLE_RATE):
                                           round((r['start'] + r['dur']) * features.SAMPLE_RATE)])
                           for r in references] if field is not None else None
        rows = []
        similarity = []
        for syllable in bird['syllables']:
            samples = rendered_syllable(renders, bird, syllable)
            patch = features.mel_path(samples).ravel()
            descriptor = features.descriptor(samples)
            if not np.linalg.norm(patch) or descriptor is None:
                raise ValueError(f"No voiced feature frames in {bird['id']}-{syllable['id']}")
            # Compare like-sized notes, with a duration penalty if the holdout has none nearby.
            duration_error = np.abs(np.log(ref_durations / syllable['dur']))
            closest = np.argmin(np.linalg.norm((raw_mfcc - descriptor[1:13]) / scales, axis=1) + 2 * duration_error)
            scores = ref_mel @ (patch / np.linalg.norm(patch))
            similarity.append(scores)
            rows.append(dict(**pitch_diagnostic(samples, syllable),
                             mfccDistance=float(np.linalg.norm((raw_mfcc[closest] - descriptor[1:13]) / scales)),
                             closestDurationRatio=float(ref_durations[closest] / syllable['dur'])))
            if field_envelopes is not None:
                rows[-1]['envelopeCosine'] = float(envelope(samples[:round(syllable['dur'] * features.SAMPLE_RATE)]) @ field_envelopes[closest])
        standardized = np.array([row['mfccDistance'] for row in rows])
        report = dict(bird=bird['id'], independentRecording=references[0]['recording_id'],
                      independentNotes=len(references), types=len(rows), medianPitchErrorPct=float(np.median([r['medianPitchErrorPct'] for r in rows])),
                      worstTypePitchErrorPct=max(r['medianPitchErrorPct'] for r in rows),
                      medianClosestMfccDistance=float(np.median(standardized)),
                      holdoutCoverageMelCosine=float(np.median(np.max(similarity, axis=0))), measurements=rows)
        if field_envelopes is not None:
            report['medianEnvelopeCosine'] = float(np.median([r['envelopeCosine'] for r in rows]))
        print(json.dumps(report))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('inventory', type=Path)
    parser.add_argument('renders', type=Path)
    parser.add_argument('holdout', type=Path, nargs='?')
    parser.add_argument('--pitch-only', action='store_true')
    parser.add_argument('--review', type=Path)
    parser.add_argument('--originals', type=Path)
    args = parser.parse_args()
    if args.pitch_only:
        for bird in json.loads(args.inventory.read_text())['species']:
            rows = [pitch_diagnostic(rendered_syllable(args.renders, bird, syllable), syllable) for syllable in bird['syllables']]
            print(json.dumps(dict(bird=bird['id'], measurements=rows)))
        return
    if not args.holdout:
        parser.error('provide a holdout store or --pitch-only')
    independent = defaultdict(list)
    for line in (args.holdout / 'syllables.jsonl').read_text().splitlines():
        row = json.loads(line)
        if row['descriptor'] and row['mel_path']:
            independent[row['species_id']].append(row)
    recordings = {}
    if args.review and args.originals:
        plan = json.loads(args.review.read_text())
        sources = {row['id']: row for row in json.loads(Path(plan['sourceManifest']).read_text())['recordings']}
        for bird, recipes in plan['species'].items():
            row = sources[recipes['holdout']]
            path = args.originals / row['file']
            assert hashlib.sha256(path.read_bytes()).hexdigest() == row['sha256']
            samples, rate = decode(path)
            assert rate == features.SAMPLE_RATE
            recordings[bird] = samples
    elif args.review or args.originals:
        parser.error('--review and --originals must be supplied together')
    compare(args.inventory, args.renders, independent, recordings)


if __name__ == '__main__':
    main()
