# Third-party components and source code

xSuperAgent is an independent Windows workbench. Its [Apache-2.0 license](LICENSE) covers original project contributions. Each dependency, model, data file and upstream UI retains its own terms. See [NOTICE](NOTICE). The application uses the **Super Agent** label. The DeepSeek name and interface identify the upstream software.

The [Windows release](https://github.com/xupeigan/xSuperAgent/releases/tag/v0.8.0) includes readable notices beside the portable executable. The companion `xSuperAgent-0.8.0-third-party-sources.zip` contains selected original source archives. [Source filenames, URLs, sizes and SHA-256 hashes](tools/source-archives.json) allow independent verification. The [application source](https://github.com/xupeigan/xSuperAgent/tree/v0.8.0) and its [build instructions](BUILD.md) are available at no charge.

## Application and language runtimes

| Component | Distribution and source |
|---|---|
| DeepSeek Harness 0.3.0-rc.4 | [Source](https://github.com/deepseek-ai/deepseek-harness) · [MIT](licenses/deepseek-harness-MIT.txt). Includes the chat UI, tools, and the upstream preset's two example templates. The native upstream UI-CUA helper and optional LibreOffice engine are excluded from the Windows archive. |
| JavaScript packages | The complete versioned dependency graph is in [pnpm-lock.yaml](pnpm-lock.yaml). The Windows ZIP includes `components.txt` with installed paths, `licenses/npm-notices.txt` with the package notices, and [supplementary notices](licenses/javascript-supplement.txt) including pi, xterm.js, Koffi and saxes. The node-pty package includes [ConPTY](licenses/ConPTY-NOTICE.txt). |
| Node.js 24.22.3 x64 | [Node.js source and component notices](https://github.com/nodejs/node/tree/v24.22.3) · Full Node license in `licenses/Node-LICENSE.txt` in the Windows ZIP. |
| WebView2 SDK 1.0.4443.33 | [Package](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4443.33) · [License](licenses/WebView2.txt) · [Notices](licenses/WebView2-NOTICE.txt). The browser runtime itself is supplied by Windows or the administrator. |
| CPython 3.12.16 | [CPython source](https://github.com/python/cpython/tree/v3.12.16) · [Astral build 20261215](https://github.com/astral-sh/python-build-standalone/releases/tag/20261215) · [Runtime notices](licenses/Python-runtime.txt). The companion archive includes the python-build-standalone recipes. |
| LibreOffice Kit adapter 0.2.5 | [Exact source](https://github.com/deepseek-ai/dsh-libreoffice-kit/tree/103dba4b8ac104f1fed096b6adc534057419f56a) · [MPL-2.0](licenses/MPL-2.0.txt) and [included notices](licenses/dsh-libreoffice-kit-NOTICE.txt). The companion archive includes the adapter source. |
| Certifi 2026.11.20 | [MPL-2.0](licenses/MPL-2.0.txt) · [Original source distribution](https://pypi.org/project/certifi/2026.11.20/#files) in the companion archive. |

## MiniSkydive and speech recognition

- [MiniSkydive Windows Preview v0.2.1](https://github.com/MiG-NJU/MiniSkydive/releases/tag/v0.2.1-windows-preview) by MiG-NJU, [Apache-2.0](licenses/MiniSkydive-Apache-2.0.txt). Seven original Python files are used. The actions, audio and context package initializers are replaced with inert initializers to avoid loading unused services. The Windows host, permissions and confirmation UI are provided by xSuperAgent.
- **SenseVoiceSmall by FunAudioLLM / FunASR, Alibaba Group.** [Original weights](https://huggingface.co/FunAudioLLM/SenseVoiceSmall) · [model terms and clarification](licenses/SenseVoiceSmall-MODEL-LICENSE.md) · [upstream terms](https://github.com/QwenAudio/SenseVoice/blob/995f3f014d60436dd3f0272b1cad4daa6a46d35c/MODEL_LICENSE.md). This distribution uses the INT8 ONNX conversion and token file in the MiniSkydive Windows archive. [Conversion reference](https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17).
- [Python wheel versions](tools/MiniSkydive-components.txt) · [original download URLs and hashes](tools/inputs.lock.json) · [speech dependency notices](licenses/speech-dependencies.txt) · [ONNX Runtime notices](licenses/ONNX-Runtime-third-party.txt). The Windows package contains `licenses/python-package-notices.txt`. Only the standard Windows x64 PortAudio library is selected. ASIO variants are excluded.

## sharp and libvips

The Windows program uses `@img/sharp-win32-x64` 0.35.5, declared Apache-2.0 AND LGPL-3.0-or-later. It loads libvips 8.18.7 with its own library dependencies. See [library versions](licenses/libvips-windows-versions.json), [third-party notices](licenses/libvips-third-party.md), [packaging scripts license](licenses/sharp-libvips.txt), [upstream LGPL-2.1 text](licenses/libvips-LGPL-2.1.txt), [LGPL-3.0](licenses/LGPL-3.0.txt) and [GPL-3.0](licenses/GPL-3.0.txt).

The following links provide source and the build recipes for the Windows binaries.

1. [libvips 8.18.7 source](https://github.com/libvips/libvips/releases/download/v8.18.7/vips-8.18.7.tar.xz) and [Windows x64 web build](https://github.com/libvips/build-win64-mxe/releases/tag/v8.18.7). The companion source ZIP also contains the libvips archive.
2. [Windows build scripts, source references and patches](https://github.com/libvips/build-win64-mxe/tree/v8.18.7), [downloadable scripts](https://codeload.github.com/libvips/build-win64-mxe/tar.gz/refs/tags/v8.18.7) and [MXE build inputs](https://github.com/kleisauke/mxe/tree/llvm-mingw-20260924). The original binary is the x64 web static variant.
3. [sharp-libvips 1.3.4 packaging](https://github.com/lovell/sharp-libvips/tree/v1.3.4) and [sharp 0.35.5 native wrapper](https://github.com/lovell/sharp/tree/51a990faa26ade5586a4934ac9673c98d8893326). The companion archive includes the sharp-libvips scripts.

After first launch the DLLs are separate files under `%LOCALAPPDATA%\SuperAgentRuntime\rt-*\node_modules\@img\sharp-win32-x64\lib`. To use an interface-compatible library of your own, exit the window and tray, locate the active runtime by its `release.json` layer prefix and substitute your compatible `libvips-42.dll` and, if necessary, `libvips-cpp-8.18.7.dll`. The launcher does not pin these two library files at startup. An update or explicit repair may select a different cache. The [source build](BUILD.md) also lets you replace these libraries before packaging. Modification and reverse engineering for debugging modifications to the LGPL-covered parts are permitted under the applicable terms.

## Redistribution

Keep the original licenses, copyright notices, required source access, and modification notices with your distribution. Refer to the relevant upstream terms for details. Projects with similar names are not affiliated with this workbench.
