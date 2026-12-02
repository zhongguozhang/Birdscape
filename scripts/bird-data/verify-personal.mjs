import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron } from 'playwright';

const evidence = resolve(process.env.BIRDSCAPE_DATA_OUTPUT ?? 'artifacts/v034');
const read = async (path) => JSON.parse(await readFile(path, 'utf8'));
const { stage } = await read(join(evidence, 'personal-app.json'));
const formal = await read('data/catalog.generated.json');
const local = await read(join(stage, 'data/catalog.generated.json'));
const dove = 'spilopelia_chinensis';
assert.equal(formal.personalMuseum, false);
assert.deepEqual(formal.personalSpecies, []);
assert.equal(local.personalMuseum, true);
assert.ok(local.personalSpecies.includes(dove));
assert.deepEqual(local.distributionRegions, formal.distributionRegions);
assert.deepEqual(local.birds.filter(({ id }) => !local.personalSpecies.includes(id)), formal.birds);
assert.deepEqual(local.exhibits.filter(({ id }) => !local.personalSpecies.includes(id)), formal.exhibits);

const temporary = await mkdtemp(join(tmpdir(), 'birdscape-personal-gallery-'));
let app;
try {
  const profile = join(temporary, 'settings.json');
  const launch = async () => {
    app = await _electron.launch({ executablePath: process.env.BIRDSCAPE_ELECTRON,
      args: [stage, '--user-data-dir=' + temporary] });
    await app.evaluate(({ session }) => session.defaultSession.enableNetworkEmulation({ offline: true }));
    return await app.firstWindow();
  };
  const collection = (page) => page.getByRole('combobox', { name: 'Collection', exact: true });
  const favorites = (page) => page.getByRole('group', { name: 'Bird Museum' }).getByRole('listbox', { name: /^Favorites/ });
  await writeFile(profile, JSON.stringify({ language: 'en', auto: false, muted: true, museum: true, museumOrder: 'favorites' }));
  let page = await launch();
  await collection(page).waitFor();
  assert.equal(await collection(page).inputValue(), 'distribution');
  assert.equal(await favorites(page).locator('option').count(), formal.exhibits.length);
  await collection(page).selectOption('all');
  assert.equal(await favorites(page).locator('option').count(), local.exhibits.length);
  assert.equal(await favorites(page).locator(`option[value="${dove}"]`).textContent(), 'Spotted Dove');
  await collection(page).selectOption('personal');
  await favorites(page).selectOption(dove);
  assert.equal(await favorites(page).locator('option').count(), local.personalSpecies.length);
  assert.equal(await favorites(page).locator(`option[value="${dove}"]`).textContent(), 'Spotted Dove');
  await page.screenshot({ path: join(evidence, 'personal-settings.png') });
  await page.waitForFunction(async (id) => {
    const settings = await window.birdscape.load();
    return settings.museumCollection === 'personal' && settings.museumFavorites.includes(id);
  }, dove);
  await app.close();

  page = await launch();
  assert.equal(await collection(page).inputValue(), 'personal');
  assert.ok((await read(profile)).museumFavorites.includes(dove));
  await app.evaluate(({ app, BrowserWindow }) => {
    app.focus({ steal: true });
    BrowserWindow.getAllWindows().find((window) => window.isVisible())?.focus();
  });
  const opened = app.waitForEvent('window', { timeout: 15000 });
  await page.getByRole('button', { name: 'Preview screensaver', exact: true }).click();
  const saver = await opened;
  const article = saver.locator(`[data-exhibit="${dove}"]`);
  await article.locator('img').waitFor();
  assert.equal(await article.locator('h1').textContent(), '珠颈斑鸠');
  assert.equal(await article.locator('.english').textContent(), 'Spotted Dove');
  assert.ok(await article.locator('img').evaluate((image) => image.naturalWidth > 0));
  await saver.screenshot({ path: join(evidence, 'personal-exhibit.png') });
  console.log('PASS: collection isolation, choice and favorites persist across cold starts; bilingual dove plate rendered offline in real Electron.');
} finally {
  await app?.close();
  await rm(temporary, { recursive: true, force: true });
}
