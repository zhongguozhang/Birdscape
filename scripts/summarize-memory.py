"""Summarize Electron memory samples and write an offline trend chart."""

import argparse
import csv
from html import escape
import json
from pathlib import Path
from statistics import mean, median

MIB = 1024 * 1024
COLORS = ('#386a53', '#385d95', '#a05235', '#783f7e', '#737373')


def read_run(path):
    rows = [json.loads(line) for line in path.read_text().splitlines() if line]
    samples = [row for row in rows if 'metrics' in row]
    if not samples:
        raise ValueError(f'No memory samples in {path}')
    return {'label': path.stem, 'result': rows[-1] if 'result' in rows[-1] else {'result': 'IN_PROGRESS'},
            'samples': [sample(row) for row in samples]}


def sample(row):
    processes = row['metrics']
    tabs = [p for p in processes if p['type'] == 'Tab']
    renderer = next((p for p in tabs if p.get('pid') == row.get('rendererPid')), tabs[0])
    heap = row['heap']
    owned = row.get('owned', row.get('latest', {}).get('owned', {}))
    audio = owned.get('audio', {})
    cache = audio.get('cache') or {}
    images = owned.get('images') or {}
    return {
        'seconds': row['seconds'], 'rss': sum(p['rssKiB'] for p in processes) / 1024,
        'main_rss': sum(p['rssKiB'] for p in processes if p['type'] == 'Browser') / 1024,
        'tab_rss': renderer['rssKiB'] / 1024, 'tab_footprint': renderer['footprint'] / MIB if 'footprint' in renderer else None,
        'main_private': (row.get('privateMain') or row.get('memory') or {}).get('private', 0) / 1024 or None,
        'gpu_rss': sum(p['rssKiB'] for p in processes if p['type'] == 'GPU') / 1024,
        'cpu': sum(p['cpu'] for p in processes), 'gpu_device': row.get('gpuDevice'), 'free_percent': row.get('freePercent'),
        'heap': (heap['usedSize'] if isinstance(heap, dict) else heap) / MIB,
        'buffers': cache.get('buffers', 0), 'buffer_bytes': cache.get('bytes', 0), 'nodes': audio.get('nodes', 0),
        'worklets': audio.get('worklets', 0), 'voices': audio.get('voices', 0), 'pending': audio.get('scheduled', 0),
        'preloaded_plates': images.get('preload', 0), 'displayed_plates': images.get('visible', 0),
        'decodes': row.get('counts', {}).get('decodes'), 'sources': row.get('counts', {}).get('sources'),
        'disconnected_sources': row.get('counts', {}).get('disconnectedSources'),
    }


def summary(run):
    rows = run['samples']
    measures = {}
    for key in rows[0]:
        values = [row[key] for row in rows if row[key] is not None]
        if values:
            measures[key] = {name: round(value, 3) for name, value in
                             zip(('first', 'last', 'min', 'peak', 'mean'), (values[0], values[-1], min(values), max(values), mean(values)))}
    end = rows[-1]['seconds']
    windows = []
    for start in range(0, int(end), 300):
        segment = [row for row in rows if start <= row['seconds'] < start + 300]
        if len(segment) < 3:
            continue
        foot = [row['tab_footprint'] for row in segment if row['tab_footprint'] is not None]
        windows.append({'from_min': start // 60, 'rss': round(median(row['rss'] for row in segment), 2),
                        'tab_footprint': round(median(foot), 2) if foot else None,
                        'heap': round(median(row['heap'] for row in segment), 2)})
    return {'label': run['label'], 'result': run['result'], 'samples': len(rows), 'measures': measures, 'five_minute_medians': windows}


def chart(runs, destination):
    width, height = 1120, 765
    left, plot_width = 90, 960
    points = [item for run in runs for item in run['samples']]
    end = max(item['seconds'] for item in points) / 60
    minute_step = 5 if end <= 31 else 20
    end = max(minute_step, ((int(end + 0.5) + minute_step - 1) // minute_step) * minute_step)
    elements = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
                '<rect width="100%" height="100%" fill="#fafbf9"/>',
                '<g font-family="system-ui, sans-serif" fill="#15291e">',
                '<text x="90" y="38" font-size="26" font-weight="600">Birdscape · Memory during playback</text>']
    for i, run in enumerate(runs):
        x = left + i * 190
        y = 73
        elements.extend([f'<path d="M{x} {y-5}h22" stroke="{COLORS[i % len(COLORS)]}" stroke-width="3"/>',
                         f'<text x="{x + 29}" y="{y}" font-size="15">{escape(run["label"])}</text>'])
    for key, title, y, axis_step in [('rss', 'Combined process RSS (MiB)', 112, 150),
                                      ('tab_footprint', 'Renderer physical footprint (MiB)', 435, 75)]:
        plot_height = 250
        maximum = max((item[key] or 0) for item in points)
        maximum = max(axis_step, (int(maximum / axis_step) + 1) * axis_step)
        elements.append(f'<text x="{left}" y="{y-12}" font-size="17" font-weight="600">{title}</text>')
        for tick in range(0, maximum + 1, axis_step):
            pos = y + plot_height * (1 - tick / maximum)
            elements.extend([f'<path d="M{left} {pos:.2f}h{plot_width}" stroke="#dce4dd"/>',
                             f'<text x="{left-9}" y="{pos+5:.2f}" text-anchor="end" font-size="13">{tick}</text>'])
        for tick in range(0, end + 1, minute_step):
            x = left + plot_width * tick / end
            elements.append(f'<text x="{x:.2f}" y="{y + plot_height + 21}" text-anchor="middle" font-size="13">{tick}</text>')
        for index, run in enumerate(runs):
            line = ' '.join(f'{left + plot_width * min(item["seconds"] / 60 / end, 1):.2f},{y+plot_height*(1-item[key]/maximum):.2f}'
                            for item in run['samples'] if item[key] is not None)
            elements.append(f'<polyline points="{line}" fill="none" stroke="{COLORS[index % len(COLORS)]}" stroke-width="2"/>')
    elements.extend(['<text x="90" y="732" font-size="14">Elapsed minutes. Combined RSS includes shared pages. Missing footprint measurements are omitted.</text>', '</g></svg>'])
    destination.write_text('\n'.join(elements) + '\n', encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('runs', type=Path, nargs='+')
    parser.add_argument('--chart', type=Path)
    parser.add_argument('--csv', type=Path)
    args = parser.parse_args()
    runs = [read_run(path) for path in args.runs]
    if args.chart:
        chart(runs, args.chart)
    if args.csv:
        with args.csv.open('w', newline='', encoding='utf-8') as output:
            writer = csv.DictWriter(output, fieldnames=['run', *runs[0]['samples'][0].keys()])
            writer.writeheader()
            for run in runs:
                writer.writerows({'run': run['label'], **point} for point in run['samples'])
    print(json.dumps([summary(run) for run in runs], indent=2))
