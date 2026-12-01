import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const path = process.argv[2] ?? 'artifacts/v032/electron-endurance.ndjson';
const rows = readFileSync(path, 'utf8').trim().split('\n').map(JSON.parse);
const readings = rows.filter(({ elapsed }) => Number.isFinite(elapsed));
const result = rows.at(-1);
assert.ok(result.result === 'PASS' && result.audioSeconds >= 1800 && !result.native);
const teardown = rows.find((row) => row.teardown)?.teardown;
assert.equal(teardown.contexts, 1);
assert.equal(teardown.ports, readings.at(-1).result.nodes);
const measured = readings.filter((reading) => reading.elapsed >= 15);
const byType = ({ processes }, types) => processes.filter(({ type }) => types.includes(type));
const mib = (bytes) => bytes / 1024 ** 2;
const rss = (reading) => reading.processes.reduce((sum, row) => sum + row.rssKiB, 0) / 1024;
const cpu = (reading) => reading.processes.reduce((sum, row) => sum + row.cpu, 0);
const fixed = (value) => Number(value.toFixed(2));
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const windowed = (from, to) => readings.filter((reading) => reading.elapsed >= from && reading.elapsed < to);
const memoryAt = (reading) => ({ elapsed: fixed(reading.elapsed), processes: reading.processes.length,
  rssMiB: fixed(rss(reading)), gpuRSSMiB: fixed(byType(reading, ['GPU']).reduce((sum, row) => sum + row.rssKiB, 0) / 1024),
  tabsRSSMiB: fixed(byType(reading, ['Tab']).reduce((sum, row) => sum + row.rssKiB, 0) / 1024),
  pageV8MiB: fixed(mib(reading.heap.usedSize)), domNodes: reading.dom.nodes });
const near = (seconds) => readings.reduce((selected, reading) =>
  Math.abs(reading.elapsed - seconds) < Math.abs(selected.elapsed - seconds) ? reading : selected);
const initial = memoryAt(readings[0]);
const last = memoryAt(readings.at(-1));
const finalTen = windowed(1200, Infinity);
const midway = windowed(600, 1200);
console.log(JSON.stringify({ audioSeconds: result.audioSeconds, teardown, first: initial, minuteFive: memoryAt(near(300)),
  middle: memoryAt(near(900)), last, maxRSSMiB: fixed(Math.max(...readings.map(rss))),
  averageCPU: fixed(mean(measured.map(cpu))), peakCPU: fixed(Math.max(...measured.map(cpu))),
  pageV8MaxMiB: fixed(mib(Math.max(...readings.map(({ heap }) => heap.usedSize)))),
  tenToTwentyRSSMiB: fixed(mean(midway.map(rss))), finalTenRSSMiB: fixed(mean(finalTen.map(rss))),
  tenToTwentyV8MiB: fixed(mib(mean(midway.map(({ heap }) => heap.usedSize)))),
  finalTenV8MiB: fixed(mib(mean(finalTen.map(({ heap }) => heap.usedSize)))),
  audio: readings.at(-1).result }, null, 2));
