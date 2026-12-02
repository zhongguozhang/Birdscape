import processor from '../../vendor/lyrebird/app/src/lib/audio/worklets/syrinx-processor.js?url';
import catalog from '../../data/catalog.generated.json';

type NoteMessage = { type: 'note'; when: number; syllable: { calibrated?: boolean }; gain: number; pan: number };

export async function loadSyrinx(context: AudioContext) {
  await Promise.all([context.resume(), context.audioWorklet.addModule(processor)]);
}

function createSyrinxNode(context: AudioContext) {
  const synth = new AudioWorkletNode(context, 'syrinx-processor', { outputChannelCount: [2] });
  // The upstream processor emits status every 40 ms.
  synth.port.start();
  return synth;
}

export function createSyrinx(context: AudioContext, output: AudioNode) {
  const regular = createSyrinxNode(context);
  regular.connect(output);
  let calibrated: AudioWorkletNode | undefined;

  return {
    get activeNodes() { return calibrated ? 2 : 1; },
    note(message: NoteMessage) {
      if (!message.syllable.calibrated) {
        regular.port.postMessage(message);
        return;
      }
      // Each processor applies its calibration to every voice on that node.
      if (!calibrated) {
        if (!catalog.syrinxCalibration) throw new Error('Missing production syrinx calibration');
        calibrated = createSyrinxNode(context);
        calibrated.port.postMessage({ type: 'calibration', calibration: catalog.syrinxCalibration });
        calibrated.connect(output);
      }
      calibrated.port.postMessage(message);
    },
    reset() {
      regular.port.postMessage({ type: 'panic' });
      calibrated?.port.postMessage({ type: 'panic' });
    },
    close() {
      this.reset();
      for (const node of [regular, calibrated]) {
        node?.disconnect();
        node?.port.close();
      }
    }
  };
}
