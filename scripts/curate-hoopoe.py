"""Preserve the repeatable three-note calls observed in the attributed Hoopoe takes."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
from statistics import median


SPECIES = 'upupa_epops'
SOURCE_MATCHES = 'https://commons.wikimedia.org/wiki/File:Upupa_epops_%C2%B7_XC135728.ogg'


def species_phrases(store):
    phrases = []
    for line in (store / 'syllables.jsonl').read_text().splitlines():
        row = json.loads(line)
        if row['species_id'] != SPECIES:
            continue
        if not phrases or row['gap_before'] > 0.3:
            phrases.append([])
        phrases[-1].append(row)
    return phrases


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('fitted', type=Path)
    parser.add_argument('fit_store', type=Path)
    parser.add_argument('holdout_store', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    bird = next(bird for bird in json.loads(args.fitted.read_text())['species'] if bird['id'] == SPECIES)
    typing = json.loads((args.fit_store / 'typing.json').read_text())['entries']
    labels = {(row['recordingId'], row['order']): row['typeId'] for row in typing if row['speciesId'] == SPECIES}
    fit = species_phrases(args.fit_store)
    holdout = species_phrases(args.holdout_store)
    assert Counter(map(len, fit)) == {3: 26} and Counter(map(len, holdout)) == {3: 4}
    patterns = defaultdict(list)
    for phrase in fit:
        pattern = tuple(labels[(row['recording_id'], row['order'])] for row in phrase)
        patterns[pattern].append([row['gap_before'] for row in phrase[1:]])
    # These observed motifs only use types with stable pitch in the shipped Worklet path.
    selected = [('L01', 'L04', 'L05'), ('L00', 'L04', 'L05')]
    songs = []
    for sequence in selected:
        observations = patterns[sequence]
        assert observations, f'Unobserved motif: {sequence}'
        songs.append(dict(id=f'triplet-{len(songs) + 1}', label='Three-note call', sequence=sequence,
                          gaps=[round(median(values), 4) for values in zip(*observations)],
                          refs=[SOURCE_MATCHES]))
    bird['syllables'] = [note for note in bird['syllables'] if any(note['id'] in song['sequence'] for song in songs)]
    bird['songs'] = songs
    bird.pop('grammar')  # The automatic six-note template merged distinct calls in this recording.
    args.output.write_text(json.dumps({'species': [bird]}, indent=2, ensure_ascii=False) + '\n')
    print(json.dumps(dict(fitTriplets=len(fit), holdoutTriplets=len(holdout),
                          matchedMotifs={'>'.join(key): len(patterns[key]) for key in selected},
                          fitGaps=[min(row['gap_before'] for phrase in fit for row in phrase[1:]),
                                   max(row['gap_before'] for phrase in fit for row in phrase[1:])],
                          holdoutGaps=[min(row['gap_before'] for phrase in holdout for row in phrase[1:]),
                                       max(row['gap_before'] for phrase in holdout for row in phrase[1:])]), indent=2))


if __name__ == '__main__':
    main()
