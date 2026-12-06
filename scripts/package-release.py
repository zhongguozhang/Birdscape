"""Build the public Birdscape artifacts with checksum-verified Electron runtimes."""

import argparse
import hashlib
import json
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
from urllib.request import Request, urlopen
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
TARGETS = ("darwin-arm64", "darwin-x64", "win32-x64")
BUNDLE_ID = "org.birdscape.desktop"
DATA_FILES = ("catalog.generated.json", "forest-defaults.json", "i18n.json", "museum-defaults.json")
PUBLIC_DOCS = ("LICENSE", "THIRD_PARTY_LICENSES.md", "UPSTREAM_PROVENANCE.md", "docs/USER_GUIDE.md", "docs/BIRD_ICON.md", "docs/LIVING_PLATE.md")
RELEASE_CREDITS = ("NOTICE.md", "AUDIO_CREDITS.md", "ARTWORK_CREDITS.md", "COLLECTION.md")
MEDIA_SUFFIXES = {".wav", ".m4a", ".ogg", ".mp3", ".flac"}


def run(*args):
    subprocess.run(args, check=True, cwd=ROOT)


def checksum(path):
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def download(path, url):
    if path.is_file():
        return
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as temporary:
        staged = Path(temporary.name)
        try:
            request = Request(url, headers={"User-Agent": "Birdscape release build"})
            with urlopen(request, timeout=45) as response:
                shutil.copyfileobj(response, temporary, 1024 * 1024)
            temporary.close()
            staged.replace(path)
        finally:
            staged.unlink(missing_ok=True)


def electron_archive(cache, version, target):
    cache.mkdir(parents=True, exist_ok=True)
    base_url = f"https://github.com/electron/electron/releases/download/v{version}"
    manifest = cache / "SHASUMS256.txt"
    download(manifest, f"{base_url}/{manifest.name}")
    name = f"electron-v{version}-{target}.zip"
    rows = dict((file.lstrip("*"), digest) for digest, file in
                (line.split(maxsplit=1) for line in manifest.read_text().splitlines() if line.strip()))
    expected = rows[name]
    if not re.fullmatch(r"[a-f0-9]{64}", expected):
        raise ValueError("Invalid Electron SHA-256 receipt")
    archive = cache / name
    download(archive, f"{base_url}/{name}")
    if checksum(archive) != expected:
        raise ValueError(f"Electron SHA-256 mismatch: {archive}")
    return archive


def copy_asset(relative, destination):
    target = destination / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(ROOT / relative, target)


def app_files(destination, package, source=ROOT):
    destination.mkdir(parents=True)
    keys = ("name", "productName", "description", "version", "main", "license")
    (destination / "package.json").write_text(json.dumps({key: package[key] for key in keys}) + "\n", encoding="utf-8")
    files = [*(f"desktop/{name}" for name in ("main.cjs", "preload.cjs", "tray.png", "trayTemplate.png", "trayTemplate@2x.png")),
             *(f"data/{name}" for name in DATA_FILES),
             *(f"vendor/lyrebird/{name}" for name in ("LICENSE", "NOTICE.md", "CITATION.cff"))]
    for relative in files:
        target = destination / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source / relative, target)
    for name in PUBLIC_DOCS:
        copy_asset(name, destination)
    for name in RELEASE_CREDITS:
        if (ROOT / name).is_file():
            copy_asset(name, destination)
    shutil.copytree(source / "build", destination / "build", ignore=shutil.ignore_patterns(".DS_Store", "*.map"))


def app_payload(destination, package):
    app_files(destination, package)
    for credits in (ROOT / "data/collections").glob("**/*credits.json"):
        copy_asset(credits.relative_to(ROOT), destination)
    recording_manifest = ROOT / "data/distribution-recordings/manifest.json"
    approved_audio = {}
    if recording_manifest.is_file():
        copy_asset(recording_manifest.relative_to(ROOT), destination)
        for row in json.loads(recording_manifest.read_text())["species"]:
            for clip in row["clips"]:
                digest = clip["sha256"]
                file = f"recorded-{row['id']}-{clip['id']}-{digest[:12]}.ogg"
                approved_audio[f"build/collection-assets/{file}"] = digest
    present_audio = {}
    for path in destination.rglob("*"):
        if path.name.startswith(".env"):
            raise ValueError(f"Unexpected release asset: {path.relative_to(destination)}")
        if path.suffix.lower() in MEDIA_SUFFIXES:
            present_audio[path.relative_to(destination).as_posix()] = checksum(path)
    if present_audio != approved_audio:
        raise ValueError("The released audio files differ from the reviewed Distribution assets")


def public_catalog():
    catalog = json.loads((ROOT / "data/catalog.generated.json").read_text())
    if catalog["personalMuseum"] or catalog["personalSpecies"] or any(
            voice["trial"] or not voice.get("distribution") for voice in catalog.get("recordings", {}).values()):
        raise ValueError("Only the public Distribution catalog can be packaged")
    return len(catalog["birds"]), len(catalog["exhibits"])


def mac_app(work, archive, app, package, arch, payload=app_payload, bundle_id=BUNDLE_ID, icon=None, bundle_version=None):
    run("ditto", "-x", "-k", str(archive), str(work))
    (work / "Electron.app").rename(app)
    contents = app / "Contents"
    plist = contents / "Info.plist"
    info = plistlib.loads(plist.read_bytes())
    electron_binary = contents / "MacOS" / info["CFBundleExecutable"]
    executable = electron_binary.with_name("Birdscape")
    electron_binary.rename(executable)
    short_version, build_version = bundle_version or (package["version"], package["version"])
    info.update(CFBundleIdentifier=bundle_id, CFBundleDisplayName="Birdscape",
                CFBundleName="Birdscape", CFBundleExecutable=executable.name,
                CFBundleShortVersionString=short_version, CFBundleVersion=build_version,
                LSApplicationCategoryType="public.app-category.education")
    info.pop("ElectronAsarIntegrity", None)  # Applies to the replaced default_app.asar.
    if icon:
        info["CFBundleIconFile"] = "Birdscape.icns"
        shutil.copyfile(icon, contents / "Resources/Birdscape.icns")
    plist.write_bytes(plistlib.dumps(info))
    for helper in (contents / "Frameworks").glob("Electron Helper*.app/Contents/Info.plist"):
        metadata = plistlib.loads(helper.read_bytes())
        metadata["CFBundleName"] = metadata["CFBundleName"].replace("Electron", "Birdscape", 1)
        metadata["CFBundleDisplayName"] = metadata["CFBundleName"]
        metadata["CFBundleIdentifier"] = metadata["CFBundleIdentifier"].replace("com.github.Electron", bundle_id, 1)
        helper.write_bytes(plistlib.dumps(metadata))
    bundle_arch = subprocess.check_output(("lipo", "-archs", str(executable)), text=True).strip()
    if bundle_arch != {"arm64": "arm64", "x64": "x86_64"}[arch]:
        raise ValueError(f"Unexpected macOS architecture: {bundle_arch}")
    resources = contents / "Resources"
    (resources / "default_app.asar").unlink(missing_ok=True)
    payload(resources / "app", package)
    for name in ("LICENSE", "LICENSES.chromium.html"):
        shutil.copyfile(work / name, resources / f"Electron-{name}")
    run("codesign", "--force", "--deep", "--sign", "-", str(app))
    run("codesign", "--verify", "--deep", "--strict", str(app))
    return info["LSMinimumSystemVersion"]


def package_mac(work, archive, output, package, arch):
    volume = work / "image"
    volume.mkdir()
    minimum = mac_app(work, archive, volume / "Birdscape.app", package, arch,
                      icon=ROOT / "desktop/Birdscape.icns", bundle_version=package.get("macBundleVersions"))
    (volume / "Applications").symlink_to("/Applications", target_is_directory=True)
    run("hdiutil", "create", "-volname", f"Birdscape {package['version']}", "-format", "UDZO", "-srcfolder", str(volume), str(output))
    run("hdiutil", "verify", str(output))
    return minimum


def package_windows(work, archive, output, package):
    folder = work / "Birdscape"
    with ZipFile(archive) as runtime:
        runtime.extractall(folder)
    binary = folder / "Birdscape.exe"
    (folder / "electron.exe").rename(binary)
    crash_reporter = folder / "electron_wer.dll"
    if crash_reporter.exists():
        crash_reporter.rename(folder / "Birdscape_wer.dll")
    with binary.open("rb") as image:
        if image.read(2) != b"MZ":
            raise ValueError("Invalid Windows executable")
        image.seek(60)
        header = int.from_bytes(image.read(4), "little")
        image.seek(header)
        if image.read(6) != b"PE\0\0\x64\x86":
            raise ValueError("Expected a Windows x64 executable")
    resources = folder / "resources"
    (resources / "default_app.asar").unlink(missing_ok=True)
    app_payload(resources / "app", package)
    copy_asset("docs/USER_GUIDE.md", folder)
    with ZipFile(output, "w", ZIP_DEFLATED, compresslevel=5) as release:
        for path in sorted(folder.rglob("*")):
            if path.is_file():
                release.write(path, path.relative_to(work).as_posix())
    with ZipFile(output) as release:
        if release.testzip() is not None:
            raise ValueError("Windows package could not be decoded")


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--target", choices=TARGETS, action="append")
    args.add_argument("--output", type=Path)
    args.add_argument("--node", default="node", help="Node.js 24 executable")
    options = args.parse_args()
    targets = tuple(dict.fromkeys(options.target or TARGETS))
    if sys.platform != "darwin" and any(target.startswith("darwin") for target in targets):
        args.error("Run macOS disk-image packaging on macOS, or select --target win32-x64")
    package = json.loads((ROOT / "package.json").read_text())
    electron = package["devDependencies"]["electron"]
    if not re.fullmatch(r"\d+\.\d+\.\d+", electron):
        raise ValueError("Package metadata must pin Electron to an exact stable build")
    run(options.node, "scripts/collections.mjs")
    run(options.node, "node_modules/vite/bin/vite.js", "build")
    print(f"Distribution: {public_catalog()}", flush=True)
    output = (options.output or ROOT / "artifacts" / f"release-{package['version']}").resolve()
    cache = output / "runtime" / f"v{electron}"
    dist = output / "dist"
    dist.mkdir(parents=True, exist_ok=True)
    for target in targets:
        archive = electron_archive(cache, electron, target)
        platform, arch = target.split("-")
        name = f"Birdscape-{package['version']}-{'macos' if platform == 'darwin' else 'windows'}-{arch}"
        extension = "dmg" if platform == "darwin" else "zip"
        with tempfile.TemporaryDirectory(dir=output) as temporary:
            work = Path(temporary)
            artifact = work / f"{name}.{extension}"
            if platform == "darwin":
                print(f"{target}: macOS {package_mac(work, archive, artifact, package, arch)}+", flush=True)
            else:
                package_windows(work, archive, artifact, package)
            artifact.replace(dist / artifact.name)
    artifacts = sorted(path for path in dist.glob(f"Birdscape-{package['version']}-*")
                       if path.suffix in {".dmg", ".zip"})
    (dist / "SHA256SUMS.txt").write_text("".join(f"{checksum(path)}  {path.name}\n" for path in artifacts), encoding="utf-8")
    for path in artifacts:
        print(path)


if __name__ == "__main__":
    main()
