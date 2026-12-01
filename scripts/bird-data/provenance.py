"""Recover recording metadata for the fixed Lyrebird production snapshot."""
import argparse
from collections import Counter, defaultdict
import csv
from datetime import datetime, timezone
import hashlib
from io import StringIO
import json
import os
from pathlib import Path
import re
import runpy
from tempfile import NamedTemporaryFile
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[2]
PIN = '37fa8b1bad4b6012013182fa1f78ac3288aa1a77'
SITE = 'https://lyrebird.variable.gallery/lyrebird'
GIT = f'https://api.github.com/repos/sha5b/Lyrebird/git/trees/{PIN}?recursive=1'
XC = 'https://xeno-canto.org/api/3/recordings'
INAT_SHA = '85a88f5990e1e62adadd548e659fb277196b7e9d707e23b96750d475df377804'
PREVIOUS = ROOT / 'artifacts/audio-expansion-pilot/route-a/public-audit'
OUTPUT = ROOT / os.environ.get('BIRDSCAPE_DATA_OUTPUT', 'artifacts/v032')
PILOT = runpy.run_path(str(ROOT / 'experiments/bird-audio-expansion/audit-upstream.py'))
RECORDING_LICENCES = {'CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-3.0', 'CC-BY-SA-4.0', 'CC-BY-NC-4.0', 'CC-BY-NC-SA-4.0'}


class NoRedirect(HTTPRedirectHandler):
    # The key is only ever sent to the published API endpoint.
    def redirect_request(self, *_):
        return None


def sha(data):
    return hashlib.sha256(data).hexdigest()


def atomic(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as temp:
        temp.write(data)
    os.replace(temp.name, path)


def put(path, value):
    atomic(path, (json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode())


def fetch(url, limit):
    try:
        with build_opener(NoRedirect()).open(Request(url, headers={'User-Agent': 'Birdscape/0.3.2 noncommercial metadata research'}), timeout=30) as response:
            data = response.read(limit + 1)
            if len(data) <= limit:
                return data, None
            return None, 'RESPONSE_TOO_LARGE'
    except HTTPError as error:
        return None, f'HTTP_{error.code}'
    except (URLError, OSError, ValueError):
        return None, 'NETWORK_FAILED'


def public_asset(cache, name, url, online, expected=None, fallback=None):
    path = cache / name
    if path.is_file():
        data = path.read_bytes()
    elif (PREVIOUS / name).is_file():
        data = (PREVIOUS / name).read_bytes()
    elif online:
        data, error = fetch(url, 40 << 20)
        if fallback and (error or PILOT['git_blob'](data) != expected):
            data, error = fetch(fallback, 40 << 20)
        if error:
            raise ValueError(f'{name}: {error}')
    else:
        raise ValueError(f'{name}: MISSING_INPUT (see --fetch-public)')
    if expected and PILOT['git_blob'](data) != expected:
        raise ValueError(f'{name}: PINNED_GIT_BLOB_MISMATCH')
    if path != PREVIOUS / name and not path.is_file():
        atomic(path, data)
    return data


def xc_key():
    if value := os.environ.get('XC_API_KEY', '').strip():
        return value
    default = Path(os.environ.get('XDG_CONFIG_HOME', Path.home() / '.config')) / 'birdscape/xc-api-key'
    path = Path(os.environ.get('BIRDSCAPE_XC_KEY_FILE', default)).expanduser()
    if path.is_file():
        if path.stat().st_mode & 0o077:
            raise ValueError('XC_KEY_FILE_PERMISSIONS (use chmod 600)')
        return path.read_text().strip()
    return ''


def spdx(url):
    try:
        link = urlsplit(url)
    except (ValueError, AttributeError):
        return None
    if link.hostname != 'creativecommons.org' or link.scheme not in {'http', 'https'}:
        return None
    if link.path.rstrip('/') == '/publicdomain/zero/1.0':
        return 'CC0-1.0'
    match = re.fullmatch(r'/licenses/([a-z-]+)/([0-9.]+)/?', link.path)
    result = f'CC-{match[1].upper()}-{match[2]}' if match else None
    return result if result in RECORDING_LICENCES else None


def sanitize_xc(data, identifier):
    response = json.loads(data)
    if not isinstance(response, dict) or not isinstance(response.get('recordings'), list):
        raise ValueError('INVALID_XC_RESPONSE')
    rows = [row for row in response['recordings'] if str(row.get('id')) == identifier[2:]]
    if len(rows) != 1:
        raise ValueError('RECORDING_NOT_FOUND')
    row = rows[0]
    license_url = (row.get('lic') or '').replace('http://', 'https://', 1)
    if license_url.startswith('//'):
        license_url = 'https:' + license_url
    scientific = ' '.join(str(row.get(key, '')).strip() for key in ('gen', 'sp')).strip()
    name = str(row.get('rec') or '').strip()
    if not name or not re.fullmatch(r'[A-Z][a-z]+ [a-z-]+', scientific):
        raise ValueError('INCOMPLETE_XC_METADATA')
    return {'id': identifier, 'recordist': name, 'scientific': scientific, 'licenseUrl': license_url,
            'license': spdx(license_url), 'originalSource': 'https://xeno-canto.org/' + identifier[2:],
            'originalSourceVerified': True, 'retrievedAt': datetime.now(timezone.utc).isoformat(timespec='seconds')}


def xc_metadata(identifier, cache, acquire, key):
    path = cache / 'xc' / f'{identifier}.json'
    if path.is_file():
        return json.loads(path.read_bytes()), None
    if not acquire or not key:
        return None, 'XC_API_KEY_MISSING' if not key else 'XC_FETCH_NOT_REQUESTED'
    data, error = fetch(XC + '?' + urlencode({'query': 'nr:' + identifier[2:], 'key': key}), 2 << 20)
    if error:
        return None, error
    try:
        metadata = sanitize_xc(data, identifier)
    except (ValueError, TypeError, AttributeError, KeyError) as exc:
        error = str(exc) if type(exc) is ValueError else 'INVALID_XC_RESPONSE'
        return None, error if error in {'RECORDING_NOT_FOUND', 'INCOMPLETE_XC_METADATA'} else 'INVALID_XC_RESPONSE'
    # Never persist the response envelope, request URL, or authentication errors.
    if key in json.dumps(metadata, ensure_ascii=False):
        return None, 'UNSAFE_XC_RESPONSE'
    put(path, metadata)
    return metadata, None


def main():
    started = time.monotonic()
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('species', nargs='*', help='quoted scientific names')
    parser.add_argument('--pilot-roster', action='store_true', help='all 12 targets from the provenance pilot')
    parser.add_argument('--fetch-public', action='store_true', help='fill missing fixed public cache inputs')
    parser.add_argument('--fetch-xc', action='store_true', help='query uncached recording IDs using the local key')
    args = parser.parse_args()
    if args.pilot_roster:
        args.species.extend(identifier.replace('_', ' ').capitalize() for identifier in PILOT['SPECIES'])
    names = list(dict.fromkeys(' '.join(name.split()) for name in args.species))
    if not names or not all(re.fullmatch(r'[A-Z][a-z]+ [a-z-]+', name) for name in names):
        parser.error('provide scientific binomials or --pilot-roster')
    cache = OUTPUT / 'cache'
    git = json.loads(public_asset(cache, 'git.json', GIT, args.fetch_public))
    if git['sha'] != PIN or git['truncated']:
        raise ValueError('UNEXPECTED_GIT_TREE')
    tree = {row['path']: row['sha'] for row in git['tree']}

    def load(relative, local):
        path = 'app/static/lyrebird/' + relative
        return public_asset(cache, local, f'{SITE}/{relative}', args.fetch_public, tree[path],
                            f'https://raw.githubusercontent.com/sha5b/Lyrebird/{PIN}/{path}')

    index = json.loads(load('inventory/index.json', 'live-index.json'))
    points = json.loads(load('points.json', 'response-points.json'))
    calibration = load('syrinx-calibration.json', 'live-calibration.json')
    ids = {name.lower().replace(' ', '_'): name for name in names}
    indexed = {entry['id'] for entry in index['species']}
    groups = defaultdict(Counter)
    types = defaultdict(Counter)
    points_columns = [points[key] for key in ('speciesId', 'syllableId', 'songId', 'source')]
    if len({len(column) for column in points_columns}) != 1:
        raise ValueError('POINT_COLUMNS_LENGTH_MISMATCH')
    for species, note, recording, source in zip(*points_columns):
        if source == 'field' and species in ids:
            groups[species][recording] += 1
            types[(species, note)][recording] += 1
    wanted = {int(r[4:]) for group in groups.values() for r in group if re.fullmatch(r'INAT\d+', r)}
    metadata = {}
    if wanted:
        archive = cache / 'inat-train-verified.tar.gz'
        data = public_asset(cache, archive.name, PILOT['ARCHIVE'], args.fetch_public)
        if sha(data) != INAT_SHA:
            raise ValueError('INAT_METADATA_SHA_MISMATCH')
        metadata = PILOT['inat_metadata'](archive, wanted)
    key = xc_key()
    authorization_failure = None
    summaries = []
    ledger = StringIO()
    columns = ['species', 'recording', 'observations', 'status', 'recordist', 'license', 'source_index', 'original_verified']
    table = csv.DictWriter(ledger, fieldnames=columns, delimiter='\t', lineterminator='\n')
    table.writeheader()
    for species, name in ids.items():
        start = time.monotonic()
        if species not in indexed:
            summaries.append({'name': name, 'state': 'NO_UPSTREAM_PRODUCTION_SHARD'})
            continue
        try:
            shard = load(f'inventory/{species}.json', f'live-{species}.json')
        except ValueError as error:
            summaries.append({'name': name, 'state': str(error)})
            continue
        bird = json.loads(shard)
        if (bird['id'], bird['scientific']) != (species, name):
            summaries.append({'name': name, 'state': 'CLASSIFICATION_REVIEW_REQUIRED'})
            continue
        per_type = {note['id']: dict(types[(species, note['id'])]) for note in bird['syllables']}
        expected = re.search(r'from ([\d,]+) field recordings.* from ([\d,]+) segmented syllables', bird['summary'])
        counts = groups[species]
        exact = bool(expected) and [len(counts), sum(counts.values())] == [int(s.replace(',', '')) for s in expected.groups()]
        exact &= all(sum(per_type[note['id']].values()) == note['learned']['members'] for note in bird['syllables'])
        rows = []
        for identifier, observations in sorted(counts.items()):
            status = 'OK'
            evidence = None
            if identifier in metadata:
                record = metadata[identifier]
                license_url = record['licence'].replace('http://', 'https://', 1) if record.get('licence') else None
                direct = record['source'] if record['source'] != PILOT['INAT_SOURCE'] else None
                evidence = {'id': identifier, 'recordist': record['recordist'], 'scientific': record['species'],
                            'license': spdx(license_url), 'licenseUrl': license_url, 'originalSource': direct,
                            'originalSourceVerified': bool(direct), 'archivePath': record['file'],
                            'metadataSource': record['metadata'], 'archiveMetadataSha256': INAT_SHA}
            elif re.fullmatch(r'XC\d+', identifier):
                xc_cached = (cache / 'xc' / f'{identifier}.json').is_file()
                if authorization_failure and not xc_cached:
                    status = authorization_failure
                else:
                    evidence, error = xc_metadata(identifier, cache, args.fetch_xc, key)
                    if args.fetch_xc and key and not xc_cached:
                        time.sleep(1)
                    if error:
                        status = error
                    if error in {'HTTP_401', 'HTTP_403', 'HTTP_429'}:
                        authorization_failure = error
            else:
                status = 'NO_MATCH_IN_PINNED_ARCHIVE'
            if evidence:
                if evidence['scientific'] != name:
                    status = 'CLASSIFICATION_REVIEW_REQUIRED'
                elif not evidence['license'] or not evidence['recordist']:
                    status = 'LICENCE_OR_CREDIT_REVIEW_REQUIRED'
            row = {'id': identifier, 'scientific': name, 'observations': observations, 'status': status,
                   'sourceIndex': 'https://xeno-canto.org/' + identifier[2:] if identifier.startswith('XC') else PILOT['INAT_SOURCE']}
            if evidence:
                row.update(evidence=evidence, metadataSha256=sha(
                    json.dumps(evidence, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()))
            rows.append(row)
            table.writerow(dict(species=name, recording=identifier, observations=observations, status=status,
                                recordist=evidence['recordist'] if evidence else '', license=evidence['license'] if evidence else '',
                                source_index=row['sourceIndex'], original_verified=bool(evidence and evidence['originalSourceVerified'])))
        audit = {'schema': 1, 'upstream': PIN, 'species': name, 'id': species, 'shardSha256': sha(shard),
                 'calibrationSha256': sha(calibration), 'pointCountsMatch': exact, 'members': per_type, 'recordings': rows}
        put(OUTPUT / 'audits' / f'{species}.json', audit)
        summaries.append({'name': name, 'observations': sum(counts.values()), 'mapped': len(rows),
                          'metadataVerified': sum(row['status'] == 'OK' for row in rows),
                          'originalLinksVerified': sum(row['status'] == 'OK' and row['evidence']['originalSourceVerified'] for row in rows),
                          'states': dict(Counter(row['status'] for row in rows)), 'pointCountsMatch': exact,
                          'machineSeconds': round(time.monotonic() - start, 4)})
    summary = {'keyConfigured': bool(key), 'machineSeconds': round(time.monotonic() - started, 4), 'species': summaries}
    atomic(OUTPUT / 'recordings.tsv', ledger.getvalue().encode())
    put(OUTPUT / 'provenance-summary.json', summary)
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError) as error:
        raise SystemExit(str(error)) from None
