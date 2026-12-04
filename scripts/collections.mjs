import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addRecordedCollection } from './recorded-collection.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const basePath = resolve(root, 'data/collections/base.json');
const idPattern = /^[a-z][a-z0-9_-]*$/;
const allowedRecordings = new Set(['CC0-1.0', 'CC-BY-4.0', 'CC-BY-NC-4.0', 'CC-BY-SA-3.0', 'CC-BY-SA-4.0', 'CC-BY-NC-SA-4.0']);
const allowedPlates = new Set(['Public Domain', 'CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0']);
const productionCommit = '37fa8b1bad4b6012013182fa1f78ac3288aa1a77';
const productionTableSha = 'ad4ae530beb1eb15002f62d111c4b83965993481ff1d4749ef0a82e8adb451f2';
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const nonempty = (value) => typeof value === 'string' && value.trim().length > 0;
const https = (value) => {
  try { return new URL(value).protocol === 'https:'; }
  catch { return false; }
};
const bounds = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const bilingual = (value) => value && nonempty(value.zh) && nonempty(value.en);

function localAsset(directory, asset) {
  assert.ok(asset && nonempty(asset.path) && /^[a-f0-9]{64}$/.test(asset.sha256), 'Expected a file and its SHA-256');
  const path = realpathSync(resolve(directory, asset.path));
  assert.ok(path.startsWith(realpathSync(directory) + sep), `Asset outside collection: ${asset.path}`);
  assert.equal(digest(readFileSync(path)), asset.sha256, `SHA-256 mismatch: ${asset.path}`);
  return path;
}

function checkBird(bird, production = false) {
  assert.ok(idPattern.test(bird.id) && nonempty(bird.scientific) && nonempty(bird.common), 'Incomplete species identity');
  assert.ok(bird.syllables.length && bird.songs.length, `Missing syllables or phrases for ${bird.id}`);
  const ids = new Set(bird.syllables.map(({ id }) => id));
  assert.equal(ids.size, bird.syllables.length, `Duplicate syllable in ${bird.id}`);
  for (const note of bird.syllables) {
    assert.ok(!Object.hasOwn(note, 'calibrated'), 'Calibration routing is derived from the pack');
    assert.ok(nonempty(note.id) && bounds(note.dur, 0.01, 4) && bounds(note.level, 0, production ? 1.35 : 1), `Invalid level or duration in ${bird.id}`);
    assert.ok(note.contour.length > 1 && note.contour[0][0] === 0 && note.contour.at(-1)[0] === 1);
    assert.ok(note.contour.every(([time, hz], i) => bounds(time, 0, 1) && bounds(hz, 50, 18000) &&
      (i === 0 || time > note.contour[i - 1][0])));
  }
  for (const song of bird.songs) {
    assert.ok(song.sequence.length > 0 && song.sequence.length <= 64 && song.sequence.every((id) => ids.has(id)));
    assert.ok(song.gaps.length === song.sequence.length - 1 && song.gaps.every((gap) => bounds(gap, 0, 15)));
  }
  if (bird.grammar) {
    assert.ok(bird.grammar.start.length && bird.grammar.start.every((id) => ids.has(id)));
    for (const [id, choices] of Object.entries(bird.grammar.transitions)) {
      assert.ok(ids.has(id));
      assert.ok(Object.entries(choices).every(([next, weight]) => (ids.has(next) || next === 'end') && bounds(weight, Number.EPSILON, 1)));
      assert.ok(Math.abs(Object.values(choices).reduce((sum, value) => sum + value, 0) - 1) < 0.002);
    }
    for (const [pair, gap] of Object.entries(bird.grammar.gaps ?? {})) {
      const [from, to, extra] = pair.split('>');
      assert.ok(ids.has(from) && ids.has(to) && extra === undefined && bounds(gap, 0, 15), `Invalid learned gap: ${pair}`);
    }
  }
}

function manifestsIn(directory) {
  return readdirSync(directory, { withFileTypes: true }).filter((entry) => entry.isDirectory())
    .map(({ name }) => resolve(directory, name, 'manifest.json')).filter(existsSync).sort();
}

function checkProductionEvidence(bird, audit, raw, sources) {
  assert.ok(audit.upstream === productionCommit && audit.species === bird.scientific && audit.pointCountsMatch === true,
    `Missing upstream evidence for ${bird.id}`);
  assert.equal(digest(raw), audit.shardSha256, 'Pinned species shard differs from provenance');
  assert.deepEqual(JSON.parse(raw), bird, 'Inventory must preserve the fixed production shard');
  assert.equal(new Set(sources.map(({ id }) => id)).size, audit.recordings.length);
  assert.equal(sources.length, audit.recordings.length);
  const observations = new Map();
  for (const note of bird.syllables) {
    const subset = Object.entries(audit.members[note.id]);
    assert.equal(subset.reduce((sum, [, count]) => sum + count, 0), note.learned.members);
    for (const [id, count] of subset) {
      assert.ok(Number.isInteger(count) && count > 0);
      observations.set(id, (observations.get(id) ?? 0) + count);
    }
  }
  assert.equal(observations.size, sources.length);
  for (const { id, metadataSha256, evidence, status, observations: count } of audit.recordings) {
    const record = sources.find((entry) => entry.id === id);
    const sorted = Object.fromEntries(Object.entries(evidence).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
    assert.ok(status === 'OK' && count === observations.get(id) && digest(JSON.stringify(sorted)) === metadataSha256 &&
      record?.metadataSha256 === metadataSha256 && record.license === evidence.license &&
      record.recordist === evidence.recordist && record.originalSourceVerified === evidence.originalSourceVerified &&
      record.source === (evidence.originalSource ?? evidence.metadataSource), `Recording evidence differs for ${id}`);
  }
}

function checkCuratedEvidence(bird, audit, fitted, typing, sources) {
  assert.ok(audit.upstream === productionCommit && audit.scientific === bird.scientific && fitted.scientific === bird.scientific,
    'Curated voice requires the pinned fit and matching species');
  assert.ok(!bird.grammar && audit.grammar === 'omitted', 'Curated voice must not retain the pooled grammar');
  assert.deepEqual(sources.map(({ id }) => id).sort(), audit.recordings.map(({ id }) => id).sort());
  const sourceIds = new Set(sources.map(({ id }) => id));
  assert.equal(sourceIds.size, sources.length);
  assert.ok(typing.version === 1 && typing.entries.every((row) =>
    row.speciesId === bird.id && sourceIds.has(row.recordingId) && fitted.syllables.some(({ id }) => id === row.typeId)),
  'Curated fit has unreviewed observations');
  for (const row of sources) {
    assert.ok(https(row.originalSource) && row.originalSourceVerified === true,
      'Curated voice recordings require verified original links');
    const record = audit.recordings.find(({ id }) => id === row.id);
    assert.deepEqual(record, { id: row.id, source: row.originalSource, sha256: row.sha256, license: row.license });
  }
  assert.deepEqual(Object.keys(audit.syllables).sort(), bird.syllables.map(({ id }) => id).sort());
  for (const { id, ...parameters } of bird.syllables) {
    const selected = audit.syllables[id];
    const { id: _fitId, ...original } = fitted.syllables.find(({ id }) => id === selected.fitId) ?? {};
    assert.deepEqual(parameters, original, 'Curated voice changed a fitted parameter');
    const members = typing.entries.filter(({ typeId }) => typeId === selected.fitId);
    assert.equal(members.length, original.learned.members, 'Curated cluster size differs from its fitted observations');
    assert.deepEqual([...new Set(members.map(({ recordingId }) => recordingId))].sort(), selected.recordings.slice().sort(),
      'Missing cluster recording dependencies');
  }
  assert.deepEqual(Object.keys(audit.phrases).sort(), bird.songs.map(({ id }) => id).sort());
  for (const song of bird.songs) {
    const phrase = audit.phrases[song.id];
    assert.ok(sourceIds.has(phrase.recording) && phrase.peaks.length === song.sequence.length, 'Missing phrase timing source');
    const gaps = phrase.peaks.slice(1).map((peak, index) => {
      const duration = bird.syllables.find(({ id }) => id === song.sequence[index]).dur;
      return Math.round((peak - phrase.peaks[index] - duration) * 1000) / 1000;
    });
    assert.deepEqual(song.gaps, gaps, 'Phrase differs from the reviewed timing');
  }
}

export function readCollections(base = basePath, directory = resolve(root, 'data/collections'), { previewDirectory, previewManifest, personalDirectory, sampleManifest } = {}) {
  assert.ok(!personalDirectory || !(previewDirectory || previewManifest), 'Choose personal playback or experimental preview');
  assert.ok(!sampleManifest || personalDirectory, 'Recorded audition packs require an isolated Personal build');
  const previews = new Set(previewDirectory ? manifestsIn(previewDirectory) : []);
  if (previewManifest) previews.add(previewManifest);
  const personalPacks = new Set(personalDirectory && existsSync(personalDirectory) ? manifestsIn(personalDirectory) : []);
  const birds = [], exhibits = [], copies = [], manifests = [], personalSpecies = [];
  const regions = Object.create(null);
  const distributionRegions = Object.create(null);
  const speciesIds = new Set(), scientificNames = new Set(), packIds = new Set();
  let syrinxCalibration = null;
  for (const file of [base, ...manifestsIn(directory), ...personalPacks, ...previews]) {
    const pack = read(file);
    const inherited = file === base;
    const preview = previews.has(file);
    const personal = personalPacks.has(file);
    const production = pack.sourceKind === 'lyrebird-production';
    const curated = pack.sourceKind === 'birdscape-curated';
    const calibrated = production || curated;
    assert.ok(pack.schema === 1 && pack.parameterFormat === 'lyrebird-inventory-v1' &&
      pack.status === (preview ? 'private-preview' : personal ? 'personal' : 'released') &&
      (!personal || calibrated) && (!curated || personal || preview) &&
      nonempty(pack.id) && idPattern.test(pack.id) &&
      /^\d+\.\d+\.\d+$/.test(pack.version) && https(pack.source) && nonempty(pack.attribution));
    assert.ok(!packIds.has(pack.id) && (inherited || allowedRecordings.has(pack.license)), `Invalid collection or license: ${pack.id}`);
    packIds.add(pack.id);
    const directory = inherited ? root : dirname(file);
    const asset = (key) => read(localAsset(directory, pack.files[key]));
    const inventory = asset('inventory');
    const names = asset('names').entries;
    const gains = asset('calibration');
    const plates = asset('exhibits');
    const credits = asset('credits');
    let fittedEvidence;
    if (calibrated) {
      assert.equal(pack.files.syrinxCalibration?.sha256, productionTableSha, 'Fitted pack requires the fixed upstream calibration');
      const table = localAsset(directory, pack.files.syrinxCalibration);
      syrinxCalibration ??= read(table);
      fittedEvidence = asset('provenance');
    }
    assert.deepEqual(pack.species, inventory.species.map(({ id }) => id), `Species index does not match ${pack.id}`);
    assert.ok(inventory.species.length && plates.length);
    for (const bird of inventory.species) {
      checkBird(bird, calibrated);
      const scientific = bird.scientific.trim().replace(/\s+/g, ' ').toLowerCase();
      assert.ok(!speciesIds.has(bird.id) && !scientificNames.has(scientific), `Duplicate bird ${bird.id}`);
      speciesIds.add(bird.id);
      scientificNames.add(scientific);
      const name = names.find(({ id, scientific }) => id === bird.id && scientific === bird.scientific);
      assert.ok(name && https(name.source) && nonempty(name.english) && nonempty(name.version) && (inherited || nonempty(name.chinese)));
      assert.ok(bounds(gains[bird.id], 0.5, 2.8), `Invalid gain in ${bird.id}`);
      const plate = plates.find((item) => item.synthesisId === bird.id);
      if (!inherited) {
        const sources = credits.recordings.filter((row) => row.scientific === bird.scientific);
        assert.ok(plate && bilingual(plate.range) && bilingual(plate.habitat) && plate.sources?.length &&
          plate.sources.every(https) && nonempty(plate.order) && nonempty(plate.family), `Missing exhibit facts for ${bird.id}`);
        assert.ok(sources.length && sources.every((row) => https(row.source) && nonempty(row.recordist) && nonempty(row.rightsHolder)
          && /^[a-f0-9]{64}$/.test(production ? row.metadataSha256 : row.sha256) && allowedRecordings.has(row.license)),
        `Missing recording attribution for ${bird.id}`);
        const review = credits.quality?.[bird.id];
        assert.ok(review?.evidence && (preview ? calibrated && review.privatePreview === true :
          personal ? review.personalApproved === true : review.approved === true),
          `Missing ${preview ? 'private preview' : personal ? 'personal' : 'release'} review for ${bird.id}`);
        localAsset(directory, review.evidence);
        if (calibrated) {
          assert.equal(inventory.species.length, 1, 'Use a separate versioned fitted pack per species');
          if (production) checkProductionEvidence(bird, fittedEvidence, readFileSync(localAsset(directory, pack.files.originalShard)), sources);
          else {
            const fit = asset('fitInventory');
            assert.ok(fit.species.length === 1 && sources.every(({ license }) => license === pack.license),
              'Curated pack must retain the original recording license');
            checkCuratedEvidence(bird, fittedEvidence, fit.species[0], asset('fitTyping'), sources);
            localAsset(directory, fittedEvidence.fitLog);
          }
          const decision = credits.rights?.[bird.id];
          assert.equal(decision?.[preview ? 'privatePreview' : personal ? 'personalUse' : 'publicDistribution'], 'approved', 'Production rights require explicit scope approval');
          if (personal) {
            assert.ok(nonempty(decision.reviewedBy) && !Number.isNaN(Date.parse(decision.reviewedAt)), 'Missing personal use reviewer and date');
            localAsset(directory, decision.evidence);
            const hearing = review.product?.hearing ?? review.hearing;
            if (curated || review.product) {
              assert.ok(review.product?.standard === 'birdscape-personal-v1' && review.product.continuous === true &&
                ['natural', 'accepted'].includes(hearing?.result), 'Missing product listening and continuous playback review');
            } else assert.ok(hearing?.sameCall === true && hearing.result === 'accepted', 'Missing listening and same-call review');
            assert.ok(nonempty(hearing.reviewedBy) && !Number.isNaN(Date.parse(hearing.reviewedAt)), 'Missing listening reviewer and date');
            localAsset(directory, hearing.evidence);
          } else if (!preview) {
            assert.ok(sources.every((row) => row.originalSourceVerified === true && https(row.originalSource)), 'Missing original recording links');
            assert.ok(nonempty(decision.reviewedBy) && !Number.isNaN(Date.parse(decision.reviewedAt)), 'Missing distribution reviewer and date');
            localAsset(directory, decision.evidence);
          }
        }
      }
      if (calibrated) bird.syllables = bird.syllables.map((note) => ({ ...note, calibrated: true }));
      birds.push({ ...bird, pack: pack.id, names: name, gainCorrection: gains[bird.id] });
      if (personal) personalSpecies.push(bird.id);
    }
    const exhibitIds = new Set();
    for (const exhibit of plates) {
      const bird = birds.find((item) => item.id === exhibit.synthesisId && item.pack === pack.id);
      assert.ok(bird && bird.id === exhibit.id && bird.scientific === exhibit.scientific &&
        exhibit.chinese === bird.names.chinese && exhibit.english === bird.names.english && !exhibitIds.has(exhibit.id));
      exhibitIds.add(exhibit.id);
      assert.ok(allowedPlates.has(exhibit.plate.license) && https(exhibit.plate.licenseSource) &&
        https(exhibit.plate.source) && nonempty(exhibit.plate.author));
      const image = localAsset(directory, pack.images[exhibit.id]);
      const ext = extname(image);
      assert.ok(['.jpg', '.jpeg', '.png', '.webp'].includes(ext), `Unsupported image format: ${ext}`);
      if (inherited) {
        assert.equal(image, resolve(root, 'static' + exhibit.plate.file));
        exhibits.push(exhibit);
      } else {
        const name = `${pack.id}-${exhibit.id}-${pack.images[exhibit.id].sha256.slice(0, 12)}${ext}`;
        copies.push({ image, name });
        exhibits.push({ ...exhibit, plate: { ...exhibit.plate, file: '/collection-assets/' + name } });
      }
    }
    if (pack.files.forest) {
      for (const [region, scenes] of Object.entries(asset('forest'))) {
        assert.ok(idPattern.test(region));
        const group = regions[region] ??= { day: [], afternoon: [], valley: [], night: [] };
        const distribution = personal ? undefined : distributionRegions[region] ??= { day: [], afternoon: [], valley: [], night: [] };
        for (const scene of Object.keys(group)) {
          const ids = scenes[scene] ?? [];
          assert.ok(Array.isArray(ids) && ids.every((id) => preview || personal ? speciesIds.has(id) : pack.species.includes(id)), `Unregistered forest voice in ${region}`);
          group[scene] = [...new Set([...group[scene], ...ids])];
          if (distribution) distribution[scene] = [...new Set([...distribution[scene], ...ids])];
        }
      }
    }
    manifests.push(pack);
  }
  const releaseDirectory = resolve(root, 'data/distribution-recordings');
  const releaseIndex = resolve(releaseDirectory, 'release.json');
  const distribution = !personalDirectory && !previewDirectory && !previewManifest && directory === resolve(root, 'data/collections') && existsSync(releaseIndex);
  const distributionManifest = distribution ? localAsset(releaseDirectory, read(releaseIndex)) : undefined;
  const recordings = addRecordedCollection(distributionManifest ?? sampleManifest,
    { birds, exhibits, copies, regions, personalSpecies }, localAsset, distribution);
  if (distribution) {
    for (const [region, scenes] of Object.entries(regions)) distributionRegions[region] = scenes;
  }
  return { birds, exhibits, copies, manifests, regions, distributionRegions, syrinxCalibration, personalSpecies, recordings };
}

export function buildCollections(options) {
  const { birds, exhibits, copies, regions, distributionRegions, syrinxCalibration, personalSpecies, recordings } = readCollections(undefined, undefined, options);
  const assets = resolve(root, 'static/collection-assets');
  mkdirSync(assets, { recursive: true });
  const current = new Set(copies.map(({ name }) => name));
  for (const { image, name } of copies) {
    const path = resolve(assets, name);
    const temporary = `${path}.${process.pid}.tmp`;
    copyFileSync(image, temporary);
    renameSync(temporary, path);
  }
  const catalog = resolve(root, 'data/catalog.generated.json');
  const temporary = `${catalog}.${process.pid}.tmp`;
  const personalMuseum = Boolean(options?.personalDirectory);
  writeFileSync(temporary, JSON.stringify({ birds, exhibits, regions, distributionRegions, syrinxCalibration, personalMuseum, personalSpecies, recordings }) + '\n');
  renameSync(temporary, catalog);
  for (const file of readdirSync(assets)) {
    if (!current.has(file) && /-[a-f0-9]{12}\.(webp|jpe?g|png|ogg)$/.test(file)) rmSync(resolve(assets, file), { force: true });
  }
  console.log(`Verified offline collection: ${birds.filter((bird) => bird.songs.length).length} synthesizable entries, ${Object.keys(recordings).length} recorded voices, ${exhibits.length} exhibits`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) buildCollections();
