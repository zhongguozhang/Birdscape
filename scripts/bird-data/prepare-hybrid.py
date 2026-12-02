"""Reuse the audited pilot phrases in a separate local Opus collection."""
import argparse
from array import array
import hashlib
import json
import math
from pathlib import Path
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[2]
PILOT = ROOT / 'artifacts/audio-expansion-pilot/listening'


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def ffmpeg(*args):
    return subprocess.check_output(['ffmpeg', '-v', 'error', *map(str, args)])


def pcm(file):
    signal = array('f')
    signal.frombytes(ffmpeg('-i', file, '-ar', 48000, '-ac', 1, '-f', 'f32le', '-'))
    return signal


def measure(signal):
    frames = []
    for begin in range(0, len(signal) - 959, 960):
        frames.append(math.sqrt(sum(x*x for x in signal[begin:begin+960]) / 960))
    active = [frame for frame in frames if frame > max(0.001, max(frames)/10)]
    rms = math.sqrt(sum(x*x for x in active) / len(active))
    return rms, max(map(abs, signal))


def encode(source, target):
    original = pcm(source)
    original_rms, _ = measure(original)
    for rate in (64, 80, 96, 128):
        ffmpeg('-y', '-i', source, '-ar', 48000, '-ac', 1, '-map_metadata', '-1', '-fflags', '+bitexact',
               '-c:a', 'libopus', '-b:a', f'{rate}k', target)
        encoded = pcm(target)
        assert abs(len(original) - len(encoded)) <= 480
        rms, peak = measure(encoded)
        difference = sum((x-y)**2 for x, y in zip(original, encoded))
        snr = 10 * math.log10(sum(x*x for x in original) / max(1e-14, difference))
        if snr > 18 and abs(20 * math.log10(rms / original_rms)) < 0.8 and 0.002 < rms < 0.6 and 0 < peak < 0.99:
            break
    else:
        raise ValueError(f'Opus phrase did not pass PCM comparison: {target.name}')
    gain = min(3, max(0.15, min(0.06/rms, 0.65/peak)))
    return {'duration': round(len(encoded) / 48000, 6), 'gain': round(gain, 6)}, {
        'pcmBytes': len(original) * 2, 'opusBytes': target.stat().st_size, 'rms': rms, 'peak': peak,
        'matchedRms': rms*gain, 'matchedPeak': peak*gain, 'codecSnrDb': snr, 'kbps': rate,
    }


def fingerprint(clips):
    lines = [f"{c['id']}:{c['sha256']}:{c['gain']:.6f}:{c['duration']:.6f}:{c['callType']}" for c in clips]
    return hashlib.sha256('\n'.join(lines).encode()).hexdigest()


def add_phrase(destination, entry, origin, original, source, start, end):
    index = len(entry['clips']) + 1
    label = f"{entry['id']}-phrase-{index}"
    temporary = destination/f'.{label}.wav'
    try:
        if source is None:
            ffmpeg('-y', '-ss', start, '-i', original, '-t', end-start, '-ac', 1, '-ar', 48000,
                   '-af', f'afade=t=in:d=0.01,afade=t=out:st={end-start-0.01}:d=0.01', temporary)
            source = temporary
        target = destination/f'{label}.ogg'
        stats, comparison = encode(source, target)
    finally:
        temporary.unlink(missing_ok=True)
    sha256 = digest(target)
    if any(clip['sha256'] == sha256 for clip in entry['clips']):
        target.unlink()
        raise ValueError('Identical decoded take would repeat an existing phrase')
    entry['clips'].append({'id': f'phrase-{index}', 'path': target.name, 'sha256': sha256,
        'recording': origin['id'], 'start': start, 'end': end, 'callType': origin['type'], 'quality': 'technical-pass',
        'edit': f"Contiguous take with short boundary fades, mono at 48 kHz, preserved pitch/cadence, Opus {comparison['kbps']} kbps", **stats})
    return {'species': entry['id'], 'id': f'phrase-{index}', **comparison}


def apply_hearing(destination, entry, receipts):
    species = entry['id']
    receipt = receipts.get(species)
    if receipt and receipt['result'] in {'natural', 'accepted'}:
        assert receipt['species'] == species and receipt['fingerprint'] == fingerprint(entry['clips'])
        assert receipt['reviewedBy'] and receipt['reviewedAt']
        file = destination/f'{species}-hearing.json'
        save(file, receipt)
        entry.update(status='personal', hearing={'path': file.name, 'sha256': digest(file)})


def copy_entry_assets(base, destination, item):
    for asset in [*item['clips'], *(item[k] for k in ('image', 'hearing') if k in item)]:
        source = base/asset['path']
        assert digest(source) == asset['sha256']
        shutil.copyfile(source, destination/asset['path'])


def export_reviewed(base, destination, manifest):
    destination.mkdir(parents=True, exist_ok=True)
    species = [item for item in manifest['species'] if item['status'] == 'personal']
    for item in species:
        copy_entry_assets(base, destination, item)
    used = {clip['recording'] for item in species for clip in item['clips']}
    save(destination/'manifest.json', {**manifest, 'species': species,
         'recordings': [row for row in manifest['recordings'] if row['id'] in used]})
    names = {item['id'] for item in species}
    save(destination/'measurements.json', [row for row in read(base/'measurements.json') if row['species'] in names])


def extend_collection(base, additions, destination, receipts):
    manifest = read(base/'manifest.json')
    measurements = read(base/'measurements.json')
    rejected = []
    plan = read(additions)
    manifest['version'] = plan['version']
    replaces = {item['id'] for item in plan['species'] if item.get('replace')}
    original_ids = {item['id'] for item in manifest['species']}
    assert replaces <= original_ids
    for item in manifest['species']:
        assert item['id'] not in replaces or item['status'] == 'audition', 'Do not replace reviewed material'
        if item['id'] not in replaces:
            copy_entry_assets(base, destination, item)
    manifest['species'] = [item for item in manifest['species'] if item['id'] not in replaces]
    measurements = [item for item in measurements if item['species'] not in replaces]
    for row in plan['species']:
        assert row['id'] not in {item['id'] for item in manifest['species']}
        entry = {key: row[key] for key in ('id', 'scientific', 'chinese', 'english', 'region', 'scenes', 'exhibit')}
        entry.update(status='audition', clips=[])
        source = ROOT/row['image']['path']
        assert digest(source) == row['image']['sha256']
        image = destination/(row['id'] + source.suffix)
        shutil.copyfile(source, image)
        entry['image'] = {'path': image.name, 'sha256': digest(image)}
        observations = []
        for recording in row['recordings']:
            original = ROOT/recording['path']
            assert digest(original) == recording['sha256'] and row['scientific'] == recording['scientific']
            credit = {key: recording[key] for key in ('id', 'scientific', 'recordist', 'rightsHolder', 'source', 'license', 'sha256')}
            manifest['recordings'].append(credit)
            for start, end in recording['spans']:
                try:
                    observations.append(add_phrase(destination, entry, recording, original, None, start, end))
                except ValueError as error:
                    rejected.append({'species': entry['id'], 'recording': recording['id'], 'start': start, 'end': end,
                                     'reason': str(error)})
        if len(entry['clips']) >= 2:
            manifest['species'].append(entry)
            measurements.extend(observations)
        else:
            assert row['id'] not in replaces, 'Replacement must retain at least two viable phrases'
            rejected.append({'species': entry['id'], 'reason': 'Fewer than two viable phrases'})
    for entry in manifest['species']:
        apply_hearing(destination, entry, receipts)
    used = {clip['recording'] for entry in manifest['species'] for clip in entry['clips']}
    manifest['recordings'] = [row for row in manifest['recordings'] if row['id'] in used]
    save(destination/'rejected-phrases.json', rejected)
    return manifest, measurements


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--directory', type=Path, default=ROOT / 'artifacts/v04/samples')
    parser.add_argument('--hearing', type=Path)
    parser.add_argument('--review-existing', action='store_true', help='apply listening receipts without re-encoding the exact takes')
    parser.add_argument('--approved-output', type=Path, help='export only reviewed voices as a separate collection')
    parser.add_argument('--base', type=Path, help='reuse the previous validated sample collection')
    parser.add_argument('--additions', type=Path, help='audited recording spans and historical plates')
    args = parser.parse_args()
    if args.approved_output and (not args.review_existing or args.approved_output.resolve() == args.directory.resolve()):
        parser.error('export reviewed voices to a different directory with --review-existing')
    if bool(args.base) != bool(args.additions) or args.base and args.base.resolve() == args.directory.resolve():
        parser.error('use --base and --additions together with a different destination')
    destination = args.directory.resolve()
    destination.mkdir(parents=True, exist_ok=True)
    receipts = read(args.hearing) if args.hearing else {}
    if args.review_existing:
        if args.base or not args.hearing:
            parser.error('use --review-existing only with --directory and --hearing')
        path = destination/'manifest.json'
        manifest = read(path)
        indexed = {entry['id']: entry for entry in manifest['species']}
        approved = {key: review for key, review in receipts.items() if review['result'] in {'natural', 'accepted'}}
        for species, review in approved.items():
            entry = indexed[species]
            assert review['species'] == species and review['fingerprint'] == fingerprint(entry['clips'])
            assert review['reviewedBy'] and review['reviewedAt']
            assert all(digest(destination/clip['path']) == clip['sha256'] for clip in entry['clips'])
        for species in approved:
            apply_hearing(destination, indexed[species], approved)
        temporary = path.with_suffix('.tmp')
        save(temporary, manifest)
        temporary.replace(path)
        if args.approved_output:
            export_reviewed(destination, args.approved_output.resolve(), manifest)
        print(f'{len(approved)} exact listening receipts applied')
        return
    if args.base:
        manifest, measurements = extend_collection(args.base, args.additions, destination, receipts)
        save(destination/'manifest.json', manifest)
        save(destination/'measurements.json', measurements)
        print(f"{len(manifest['species'])} species, {len(measurements)} Opus phrases, {sum(row['opusBytes'] for row in measurements)} bytes")
        return
    plan = read(ROOT / 'data/pilots/hybrid-v04.json')
    plates = read(ROOT / 'experiments/bird-audio-expansion/plates.json')
    archived = {row['id']: row for row in read(PILOT/'catalog.json')['species']}
    references = read(ROOT / 'artifacts/v033/references/manifest.json')
    manifest = {'schema': 1, 'version': plan['version'], 'scope': 'local-noncommercial', 'recordings': [], 'species': []}
    measurements = []
    for species, details in plan['species'].items():
        if 'recording' in details:
            origin = details['recording']
            reference = next(row for row in references if row['source'] == origin['source'])
            assert reference['license'] == origin['license'] and reference['recordist'] == origin['recordist']
            original = ROOT / origin['path']
            verify = reference['sha256']
            chinese = details['chinese']
            phrases = [(None, start, end) for start, end in origin['spans']]
        else:
            row = archived[species]
            origin = row['origin']
            origin_path = PILOT / origin['path']
            original, verify = origin_path, origin['sha256']
            chinese = row['zh']
            phrases = [(PILOT/clip['path'], clip['start'], clip['end']) for clip in row['sample']]
        assert digest(original) == verify
        credit = {key: origin[key] for key in ['id', 'scientific', 'recordist', 'rightsHolder', 'source', 'license']}
        credit['sha256'] = verify
        manifest['recordings'].append(credit)
        entry = {'id': species, 'scientific': origin['scientific'], 'chinese': chinese, 'english': origin['english'],
                 'region': details['region'], 'scenes': details['scenes'], 'status': 'audition', 'clips': []}
        if 'family' in details:
            plate = plates[species]
            image = PILOT/'plates'/plate['file']
            assert digest(image) == plate['sha256']
            shutil.copyfile(image, destination/image.name)
            entry['image'] = {'path': image.name, 'sha256': plate['sha256']}
            entry['exhibit'] = {'scientific': origin['scientific'], 'order': 'Passeriformes', 'family': details['family'],
                                'range': details['range'], 'habitat': details['habitat'], 'sources': [details['source'], plate['source']],
                                'plate': {'folio': plate['title'], 'author': plate['author'], 'year': plate['year'],
                                          'source': plate['source'], 'license': plate['licence'], 'licenseSource': plate['licenceSource']}}
        for source, start, end in phrases:
            measurements.append(add_phrase(destination, entry, origin, original, source, start, end))
        apply_hearing(destination, entry, receipts)
        manifest['species'].append(entry)
    save(destination/'manifest.json', manifest)
    save(destination/'measurements.json', measurements)
    print(f"{len(manifest['species'])} species, {len(measurements)} Opus phrases, {sum(row['opusBytes'] for row in measurements)} bytes")


if __name__ == '__main__':
    main()
