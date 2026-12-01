import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright';
import { readCollections } from './collections.mjs';

const { exhibits, birds } = readCollections();
const voices = Object.fromEntries(exhibits.map((exhibit) => {
  const bird = birds.find(({ id }) => id === exhibit.synthesisId);
  assert.equal(bird.scientific, exhibit.scientific);
  return [exhibit.id, bird.syllables.map(({ id, dur, contour }) => JSON.stringify({ id, dur, contour }))];
}));
const profile = await mkdtemp(join(tmpdir(), 'birdscape-museum-preview-'));
await writeFile(join(profile, 'settings.json'), JSON.stringify({ language: 'en', auto: false, forestScene: 'solo' }));
const app = await _electron.launch({ args: ['.', '--user-data-dir=' + profile] });
try {
  await app.evaluate(({ app, session }) => {
    app.on('browser-window-created', (_, window) => window.webContents.setAudioMuted(true));
    session.defaultSession.enableNetworkEmulation({ offline: true });
  });
  let settings = await app.firstWindow();
  await settings.context().addInitScript(({ voices }) => {
    // Draw the first candidate each time. An independent draw from the full deck would repeat it.
    Math.random = () => 0;
    window.foreground = [];
    const Worklet = window.AudioWorkletNode;
    window.AudioWorkletNode = class extends Worklet {
      constructor(...args) {
        super(...args);
        const send = this.port.postMessage.bind(this.port);
        this.port.postMessage = (message) => {
          if (message.type === 'note') {
            const exhibit = document.querySelector('[data-exhibit]')?.dataset.exhibit;
            const { id, dur, contour } = message.syllable;
            window.foreground.push({ exhibit, match: voices[exhibit]?.includes(JSON.stringify({ id, dur, contour })) });
          }
          send(message);
        };
      }
    };
  }, { voices });
  await settings.getByRole('button', { name: 'Preview screensaver' }).waitFor({ state: 'visible' });

  async function preview(expectedId) {
    const button = settings.getByRole('button', { name: 'Preview screensaver' });
    await app.evaluate(({ app, BrowserWindow }) => {
      app.focus({ steal: true });
      BrowserWindow.getAllWindows().find((window) => window.isVisible())?.focus();
    });
    const opened = app.waitForEvent('window');
    await button.click();
    const page = await opened;
    await page.waitForFunction(() => {
      const plate = document.querySelector('[data-exhibit] img');
      return plate?.naturalWidth > 0 && window.foreground?.length > 0;
    });
    const exhibit = exhibits.find(({ id }) => id === expectedId);
    const article = page.locator('[data-exhibit]');
    assert.equal(await article.getAttribute('data-exhibit'), expectedId);
    assert.equal(await article.locator('img').getAttribute('src'), exhibit.plate.file);
    assert.equal(await article.locator('h1').textContent(), exhibit.chinese);
    assert.equal(await article.locator('.latin').textContent(), exhibit.scientific);
    const notes = await page.evaluate(() => window.foreground);
    assert.ok(notes.every(({ exhibit, match }) => exhibit === expectedId && match));
    const closed = page.waitForEvent('close');
    await app.evaluate(({ BrowserWindow }) => {
      const saver = BrowserWindow.getAllWindows().find((window) => window.webContents.getURL().endsWith('/?saver'));
      saver.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    });
    await closed;
    const reopened = app.waitForEvent('window');
    await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items[0].submenu.items[0].click());
    settings = await reopened;
    await settings.getByRole('group', { name: 'Bird Museum' }).waitFor();
    return expectedId;
  }

  assert.equal(await settings.getByLabel('Rotation').inputValue(), 'random');
  const random = [
    await preview(exhibits[0].id),
    await preview(exhibits[1].id),
    await preview(exhibits[0].id)
  ];
  await settings.getByLabel('Rotation').selectOption('sequence');
  const sequence = await preview(exhibits[0].id);
  await settings.getByLabel('Rotation').selectOption('fixed');
  await settings.getByRole('group', { name: 'Bird Museum' }).locator('select:not([multiple])')
    .filter({ has: settings.getByRole('option', { name: exhibits[2].english, exact: true }) }).selectOption(exhibits[2].id);
  const fixed = await preview(exhibits[2].id);
  console.log(JSON.stringify({ random, sequence, fixed, foregroundMatches: true }));
} finally {
  await app.close();
  await rm(profile, { recursive: true, force: true });
}
