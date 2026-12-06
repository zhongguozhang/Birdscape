# Third-party licenses · 第三方许可

| Scope | License and record |
| --- | --- |
| Lyrebird code and hand-authored synthesis parameters | CC BY-NC-SA 4.0. Retains the pinned source, notice, citation and license in `vendor/lyrebird/`. |
| Birdscape code and its Lyrebird integration | CC BY-NC-SA 4.0. [License](LICENSE). |
| Eurasian Hoopoe fitted voice pack | CC BY-SA 3.0, under the recording's independent terms. See [Audio credits](AUDIO_CREDITS.md) and the pack credits. |
| Historical plates and application icon | Public-domain originals with plate-level credits and source links. See [Artwork credits](ARTWORK_CREDITS.md). |
| Fonts | The interface selects operating-system fonts. No font file is bundled. |
| Electron 43.8.13 and its runtime | Electron uses MIT. The application bundle includes the upstream Electron and Chromium notices in `Contents/Resources`. |
| Frontend and build dependencies | Svelte, SvelteKit, adapter-static, the Svelte Vite plugin, Svelte Check and Vite use MIT. TypeScript and Playwright use Apache-2.0. The lockfile pins exact versions. The application preserves the bundled web dependencies’ complete notices in `build/DEPENDENCY_LICENSES.md`. |

The five included field-recorded voices use edited excerpts distributed under their original CC BY-SA 3.0 or 4.0 terms as separate assets. All other development collections are outside this candidate. See [Audio credits](AUDIO_CREDITS.md) for attribution and editing details.

上游代码和手工合成参数按 CC BY-NC-SA 4.0 保留署名和许可。戴胜拟合包独立采用 CC BY-SA 3.0。历史图版及图标原作属公有领域。应用使用系统字体。Electron 与 Chromium 的第三方许可随包提供。随附的 5 种实地录音鸣句采用各自的 CC BY-SA 3.0 或 4.0 许可。开发环境中的其余个人馆藏与试制资源不随候选包分发。

See [Lyrebird notice](vendor/lyrebird/NOTICE.md) and [Electron license](https://github.com/electron/electron/blob/v43.8.13/LICENSE).

## Living Plate 3D

Living Plate bundles Three.js under its MIT license. The bundled notice is beside the renderer under `static/living-plates/<revision>/engine/vendor/three/LICENSE` and is copied into the app build. The local relief textures use public-domain historical plates. [3D artwork and video credits](docs/LIVING_PLATE.md)
