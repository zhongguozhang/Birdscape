"""Summarize the measured lab sessions. Keep the raw samples in the artifacts directory."""
import argparse
import csv
import json
import math
from pathlib import Path
import re
import statistics
import struct
import subprocess
import wave

FIELDS = (
    'route', 'case', 'environment', 'wall_s', 'audio_s', 'cpu_average_percent',
    'peak_process_tree_rss_mib', 'end_process_tree_rss_mib', 'audio_payload_bytes',
    'decoded_cache_bytes', 'active_frame_rms_dbfs', 'whole_run_rms_dbfs', 'active_frame_percent',
    'peak_amplitude', 'clipped_samples', 'invalid_samples', 'physical_phrases', 'recorded_phrases',
    'max_simultaneous_phrases', 'mixed_overlaps', 'max_pending_notes', 'dropped_notes',
    'phrase_duration_s', 'active_envelope_span_s', 'median_active_centroid_hz', 'notes',
)


def read_json(path):
    return json.loads(path.read_bytes())


def db(amplitude):
    return round(20 * math.log10(amplitude), 3)


def render_row(base):
    log = (base / 'route-a/timed-worklet.log').read_text()
    elapsed = float(re.search(r'^real\s+([0-9.]+)', log, flags=re.M)[1])
    size = (base / 'route-a/inventory.json').stat().st_size
    return dict(route='A', case='pinned 5-species Worklet render', environment='Node 24 / 48kHz Worklet test host',
                wall_s=elapsed, audio_payload_bytes=size,
                notes='29 syllables and 5 source songs; parameter JSON only; rendering time excludes licensing, lookup and playback')


def rows_for_refit(base):
    for variant in ('control', 'spectrum'):
        log = (base / f'refit/{variant}.log').read_text()
        elapsed = float(re.search(r'^real\s+([0-9.]+)', log, flags=re.M)[1])
        yield dict(route='B', case=variant, environment='Pinned Lyrebird CPU learn / 2 species',
                   wall_s=elapsed, audio_payload_bytes=(base / f'refit/{variant}.json').stat().st_size,
                   notes='Fit wall time only. Original audio, manual preparation and deployment are excluded.')


def phrase_rows(base):
    folder = base / 'listening'
    for bird in read_json(folder / 'catalog.json')['species']:
        paths = {'recorded': bird['sample'][0]['matched'], 'synth': bird['synth'][0]['path']}
        for mode, relative in paths.items():
            path = folder / relative
            with wave.open(str(path), 'rb') as audio:
                assert (audio.getframerate(), audio.getnchannels(), audio.getsampwidth()) == (48000, 1, 2)
                signal = [sample / 32768 for (sample,) in struct.iter_unpack('<h', audio.readframes(audio.getnframes()))]
            hop = 1024
            blocks = [signal[start:start + hop] for start in range(0, len(signal), hop)]
            power = [sum(sample ** 2 for sample in block) / len(block) for block in blocks]
            gate = max(0.0000001, max(power) / 100)
            active = [index for index, block_power in enumerate(power) if block_power >= gate]
            analysis = subprocess.run([
                'ffmpeg', '-nostdin', '-v', 'error', '-i', str(path), '-af',
                'aspectralstats=win_size=2048,ametadata=print:key=lavfi.aspectralstats.1.centroid:file=-',
                '-f', 'null', '-'
            ], check=True, capture_output=True, text=True)
            spectra = [float(value) for value in re.findall(r'centroid=([^\n]+)', analysis.stdout)]
            centroids = [spectra[index] for index in active if index < len(spectra) and math.isfinite(spectra[index])]
            yield dict(route='solo-comparison', case=f"{bird['id']}/{mode}", environment='Local matched 48 kHz PCM16 WAV',
                       audio_payload_bytes=path.stat().st_size, active_frame_rms_dbfs=db(math.sqrt(statistics.mean(power[i] for i in active))),
                       peak_amplitude=round(max(map(abs, signal)), 6), phrase_duration_s=round(len(signal) / 48000, 3),
                       active_envelope_span_s=round((min(len(signal), (active[-1] + 1) * hop) - active[0] * hop) / 48000, 3),
                       median_active_centroid_hz=round(statistics.median(centroids), 1),
                       notes='First audible phrase per route; original and fitted phrases may differ. Centroid describes spectral balance, not fundamental pitch.')


def forest_rows(base):
    catalogue = read_json(base / 'listening/catalog.json')
    for mode in ('synth', 'recorded', 'hybrid'):
        data = [json.loads(line) for line in (base / f'benchmark/{mode}.ndjson').read_text().splitlines()]
        samples, result = data[:-1], data[-1]
        assert result['result'] == 'PASS' and result['mode'] == mode and result['audioSeconds'] >= 1800
        state = samples[-1]['state']
        metered = state['meter']
        use_recorded = lambda b: mode == 'recorded' or (mode == 'hybrid' and b['id'] in {'erithacus_rubecula', 'phylloscopus_collybita'})
        size = sum(sum((base / 'listening' / c['path']).stat().st_size for c in bird['sample'])
                   if use_recorded(bird) else len(json.dumps(
                       [{key: c[key] for key in ('notes', 'gaps', 'gain')} for c in bird['synth']],
                       separators=(',', ':')).encode())
                   for bird in catalogue['species'] if bird['forest'])
        yield dict(route='C-comparison', case=mode, environment='Isolated real Chrome / 48 kHz / local-only / speaker muted',
                   wall_s=round(result['wallSeconds'], 3), audio_s=round(result['audioSeconds'], 3),
                   cpu_average_percent=round(result['averageCpuPercent'], 3),
                   peak_process_tree_rss_mib=round(max(row['rssMiB'] for row in samples), 3),
                   end_process_tree_rss_mib=round(result['rssMiB'], 3), audio_payload_bytes=size,
                   decoded_cache_bytes=state['cacheBytes'], active_frame_rms_dbfs=db(metered['activeRms']),
                   whole_run_rms_dbfs=db(metered['rms']), active_frame_percent=round(metered['active'] / metered['frames'] * 100, 3),
                   peak_amplitude=round(metered['peak'], 6), clipped_samples=metered['clipped'], invalid_samples=metered['invalid'],
                   physical_phrases=state['physical'], recorded_phrases=state['recorded'], max_simultaneous_phrases=state['peakVoices'],
                   mixed_overlaps=state['both'], max_pending_notes=state['maxQueue'], dropped_notes=state['dropped'],
                   notes='Four identical species. Mode-specific assets exclude full recordings, plate/screen and application code. RSS sums processes and may include shared pages.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('artifacts', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    rows = [render_row(args.artifacts), *rows_for_refit(args.artifacts), *phrase_rows(args.artifacts), *forest_rows(args.artifacts)]
    with args.output.open('w', newline='') as output:
        writer = csv.DictWriter(output, delimiter='\t', fieldnames=FIELDS, restval='NOT_MEASURED', lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


if __name__ == '__main__':
    main()
