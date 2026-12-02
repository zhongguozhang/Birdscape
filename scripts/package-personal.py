"""Package a verified Personal collection into an offline ARM64 Birdscape.app."""

import argparse
import json
from pathlib import Path
import runpy
import shutil
import sys
import tempfile

release = runpy.run_path(str(Path(__file__).with_name("package-release.py")))
ROOT = release["ROOT"]
BUNDLE_ID = "org.birdscape.personal"
BUNDLE_VERSIONS = {"0.4.2": ("0.4.2", "0.4.2"), "0.4.2.1": ("0.4.2", "0.4.21")}
SETTING_KEYS = {
    "idleMinutes", "volume", "muted", "density", "maxVoices", "clock", "auto", "language", "mode", "minutes",
    "interval", "loudness", "birdIds", "soloBird", "museum", "museumCollection", "museumDuration", "museumOrder",
    "museumLanguage", "museumLayout", "museumBird", "museumFavorites", "museumInfo", "museumWave", "museumBrightness",
    "forestScene", "forestVoice", "forestActivity", "forestHero", "forestBackground", "forestDepth", "forestVoices"
}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def require(condition, detail):
    if not condition:
        raise ValueError(detail)


def verify_recordings(stage, catalog, manifest):
    authorized = {row["id"]: row for row in manifest["species"] if row["status"] == "personal"}
    require(len(authorized) == len(manifest["species"]) and set(catalog["recordings"]) == set(authorized),
            "The approved recording list must match the packaged voices")
    require(catalog["personalMuseum"] and len(catalog["birds"]) == 41 and len(catalog["exhibits"]) == 40 and
            len(catalog["personalSpecies"]) == 28 and len(authorized) == 21, "Unexpected V0.4.2 Personal collection")
    expected = set()
    for species, voice in catalog["recordings"].items():
        require(not voice["trial"], f"Experimental voice: {species}")
        originals = {clip["id"]: clip for clip in authorized[species]["clips"]}
        require({clip["id"] for clip in voice["clips"]} == set(originals), f"Unapproved phrases: {species}")
        for clip in voice["clips"]:
            file = (stage / "build" / clip["path"].lstrip("/")).resolve()
            require(file.parent == stage / "build/collection-assets" and file.suffix == ".ogg", f"Unexpected asset path: {file}")
            require(release["checksum"](file) == originals[clip["id"]]["sha256"], f"Phrase checksum mismatch: {file}")
            expected.add(file)
    actual = {file for file in (stage / "build").rglob("*") if file.suffix in release["MEDIA_SUFFIXES"]}
    require(actual == expected, "Packaged audio files differ from the approved manifest")
    return len(expected)


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--build-dir", type=Path, default=ROOT / "artifacts/v042/staging")
    args.add_argument("--collection", type=Path, default=ROOT / "artifacts/v041/approved")
    args.add_argument("--settings", type=Path, help="optional one-time settings snapshot")
    args.add_argument("--output", type=Path, default=ROOT / "artifacts/v042/Birdscape.app")
    options = args.parse_args()
    if sys.platform != "darwin" or options.output.name != "Birdscape.app" or options.output.exists():
        args.error("Use a fresh Birdscape.app destination on macOS")
    stage = Path(read(options.build_dir / "hybrid-app.json")["stage"]).resolve()
    package = read(stage / "package.json")
    require(package["version"] in BUNDLE_VERSIONS, "Expected a V0.4.2 or V0.4.2.1 build")
    catalog = read(stage / "data/catalog.generated.json")
    manifest = read(options.collection / "samples/manifest.json")
    count = verify_recordings(stage, catalog, manifest)

    def payload(destination, metadata):
        release["app_files"](destination, metadata, stage)
        media_credits = destination / "licenses"
        media_credits.mkdir()
        write(media_credits / "recordings.json", manifest)
        for path in sorted((options.collection / "personal-packs").glob("*/manifest.json")):
            pack = read(path)
            asset = pack["files"]["credits"]
            source = (path.parent / asset["path"]).resolve()
            require(source.is_relative_to(path.parent.resolve()) and release["checksum"](source) == asset["sha256"],
                    f"Invalid credits file: {path.parent.name}")
            write(media_credits / (path.parent.name + "-credits.json"), read(source))
        settings = read(options.settings) if options.settings else {}
        seed = {key: settings[key] for key in sorted(SETTING_KEYS & settings.keys())}
        write(destination / "data/personal-app.json", {"scope": "personal-local-only", "settings": seed})
        shutil.copyfile(ROOT / "docs/BIRD_ICON.md", media_credits / "BIRD_ICON.md")
        for path in destination.rglob("*"):
            require(not (path.name.startswith(".env") or "api-key" in path.name.lower()), f"Configuration file in payload: {path.name}")

    options.output = options.output.resolve()
    options.output.parent.mkdir(parents=True, exist_ok=True)
    version = package["devDependencies"]["electron"]
    cache = ROOT / "artifacts/release-1.0/runtime" / f"v{version}"
    archive = release["electron_archive"](cache, version, "darwin-arm64")
    with tempfile.TemporaryDirectory(dir=options.output.parent, prefix=".birdscape-") as temporary:
        work = Path(temporary)
        app = work / "Birdscape.app"
        minimum = release["mac_app"](work, archive, app, package, "arm64", payload, BUNDLE_ID,
                                     ROOT / "desktop/Birdscape.icns", BUNDLE_VERSIONS[package["version"]])
        app.rename(options.output)
    print(f"{options.output}\n{BUNDLE_ID} · {package['version']} · ARM64 · macOS {minimum}+ · {count} Opus phrases")


if __name__ == "__main__":
    main()
