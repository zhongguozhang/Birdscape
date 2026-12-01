"""Join the published Lyrebird field points to public recording metadata without copying audio."""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import re
import tarfile

SPECIES = {
    'pica_serica': '东方喜鹊', 'passer_montanus': '树麻雀', 'garrulax_canorus': '画眉',
    'alauda_arvensis': '云雀', 'spilopelia_chinensis': '珠颈斑鸠', 'pycnonotus_sinensis': '白头鹎',
    'oriolus_chinensis': '黑枕黄鹂', 'copsychus_saularis': '鹊鸲', 'urocissa_erythroryncha': '红嘴蓝鹊',
    'alcedo_atthis': '普通翠鸟', 'dendrocopos_major': '大斑啄木鸟', 'hirundo_rustica': '家燕',
}
FIRST_COMPARE = ('spilopelia_chinensis', 'pica_serica', 'pycnonotus_sinensis', 'alcedo_atthis', 'urocissa_erythroryncha')
INAT_SOURCE = 'https://github.com/visipedia/inat_sounds/tree/main/2024'
ARCHIVE = 'https://ml-inat-competition-datasets.s3.amazonaws.com/sounds/2024/train.json.tar.gz'


def read(path):
    return json.loads(path.read_bytes())


def git_blob(data):
    return hashlib.sha1(f'blob {len(data)}\0'.encode() + data).hexdigest()


def inat_metadata(path, wanted):
    if not path:
        return {}
    with tarfile.open(path) as archive:
        meta = json.load(archive.extractfile('train.json'))
    categories = {item['id']: item for item in meta['categories']}
    licences = {item['id']: item for item in meta['licenses']}
    annotations = {item['audio_id']: item['category_id'] for item in meta['annotations'] if item['audio_id'] in wanted}
    output = {}
    for item in meta['audio']:
        if item['id'] not in wanted:
            continue
        category = categories.get(annotations.get(item['id']), {})
        licence = licences.get(item['license'], {})
        direct_url = item.get('url') or item.get('observation_url')
        output[f"INAT{item['id']}"] = dict(id=f"INAT{item['id']}", archive='iNatSounds 2024 train',
            species=category.get('name'), recordist=item.get('rights_holder'), licenceLabel=licence.get('name'),
            licence=licence.get('url'), file=item['file_name'], source=direct_url or INAT_SOURCE,
            metadata=ARCHIVE, publisherFlag=item['license'], verifiedType='archive attribution snapshot')
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('audit', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--inat', type=Path)
    parser.add_argument('--calibration', type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    tree_info = read(args.audit / 'git.json')
    assert not tree_info['truncated']
    tree = {row['path']: row['sha'] for row in tree_info['tree']}
    assets = {'points.json': 'response-points.json', 'manifest.json': 'live-manifest.json', 'inventory/index.json': 'live-index.json'}
    matched_assets = {}
    for upstream, local in assets.items():
        path = args.audit / local
        data = path.read_bytes()
        sha = git_blob(data)
        assert sha == tree['app/static/lyrebird/' + upstream], upstream
        matched_assets[upstream] = dict(bytes=len(data), blobSha=sha, sha256=hashlib.sha256(data).hexdigest())

    if args.calibration:
        data = args.calibration.read_bytes()
        sha = git_blob(data)
        assert sha == tree['app/static/lyrebird/syrinx-calibration.json']
        matched_assets['syrinx-calibration.json'] = dict(bytes=len(data), blobSha=sha, sha256=hashlib.sha256(data).hexdigest())

    points = read(args.audit / 'response-points.json')
    group = defaultdict(Counter)
    types = defaultdict(Counter)
    for species, name, recording, source in zip(*(points[key] for key in ('speciesId', 'syllableId', 'songId', 'source'))):
        if source == 'field' and species in SPECIES:
            group[species][recording] += 1
            types[(species, name)][recording] += 1
    wanted = {int(r[4:]) for species in group.values() for r in species if r.startswith('INAT')}
    credits = inat_metadata(args.inat, wanted)
    rows = {}
    for sid, zh in SPECIES.items():
        path = args.audit / f'live-{sid}.json'
        bird = read(path)
        data = path.read_bytes()
        blob = git_blob(data)
        assert blob == tree[f'app/static/lyrebird/inventory/{sid}.json']
        assert bird['id'] == sid and bird.get('songs')
        expected = re.search(r'from ([\d,]+) field recordings.* from ([\d,]+) segmented syllables', bird['summary'])
        counts = group[sid]
        sources = []
        for identifier, observations in sorted(counts.items()):
            fallback = dict(id=identifier, source='https://xeno-canto.org/' + identifier[2:]
                            if identifier.startswith('XC') else INAT_SOURCE,
                            verifiedType='recordist and licence unresolved')
            sources.append({**credits.get(identifier, fallback), 'observations': observations})
        by_type = {note['id']: dict(members=note['learned']['members'], rows=sum(types[(sid, note['id'])].values()),
                                   sources=dict(types[(sid, note['id'])])) for note in bird['syllables']}
        fit_members_match = all(t['members'] == t['rows'] for t in by_type.values())
        exact_counts = bool(expected) and len(counts) == int(expected[1].replace(',', '')) and sum(counts.values()) == int(expected[2].replace(',', ''))
        complete = exact_counts and fit_members_match and all(s.get('recordist') and s.get('licence') and
                  s.get('publisherFlag') in {0, 1, 3, 4, 6} and s.get('species') == bird['scientific'] for s in sources)
        rows[sid] = dict(id=sid, zh=zh, scientific=bird['scientific'], path=str(path.resolve()),
                         blobSha=blob, bytes=len(data), observations=sum(counts.values()),
                         expected=expected.groups() if expected else None, countMatches=exact_counts, membersMatch=fit_members_match,
                         grammar=sorted(bird.get('grammar', {})), songs=len(bird['songs']), types=by_type,
                         complete=complete, recordings=sources)
    result = dict(upstream=tree_info['sha'], assets=matched_assets, foundSpecies=len(read(args.audit / 'live-index.json')['species']),
                  species=rows)
    (args.output / 'route-a-audit.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    if args.calibration:
        picked = [rows[sid] for sid in FIRST_COMPARE if rows[sid]['complete']]
        (args.output / 'route-a-ready.json').write_text(json.dumps(
            dict(calibration=str(args.calibration.resolve()), species=picked), ensure_ascii=False, indent=2) + '\n')
        print(f"Complete attribution: {sum(row['complete'] for row in rows.values())}/12. Listening set: {len(picked)}")
    for row in rows.values():
        n = sum(bool(r.get('licence') and r.get('recordist')) for r in row['recordings'])
        print(row['id'], row['observations'], f"{n}/{len(row['recordings'])}", row['countMatches'], row['membersMatch'], row['complete'])


if __name__ == '__main__':
    main()
