"""Stage individually audited local recordings with the pinned Lyrebird pipeline."""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.parse import urlparse

from lyrebird_pipeline.harvest import HarvestReport, HarvestStore, species_id_for
from lyrebird_pipeline.sources import _ingest_staged

LICENSES = {
    "https://creativecommons.org/publicdomain/zero/1.0/",
    "https://creativecommons.org/licenses/by/4.0/",
    "https://creativecommons.org/licenses/by-nc/4.0/",
    "https://creativecommons.org/licenses/by-sa/3.0/",
    "https://creativecommons.org/licenses/by-sa/4.0/",
    "https://creativecommons.org/licenses/by-nc-sa/4.0/",
}
UPSTREAM = "37fa8b1bad4b6012013182fa1f78ac3288aa1a77"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("recordings", type=Path, help="directory of local, reviewed originals")
    parser.add_argument("store", type=Path, help="new scratch store, outside the app")
    args = parser.parse_args()
    document = json.loads(args.manifest.read_text())
    rows = document["recordings"]
    if document["upstream"] != UPSTREAM or not rows:
        parser.error("manifest must identify the pinned upstream and at least one recording")

    sources = []
    seen = set()
    for row in rows:
        name = row["file"]
        species = species_id_for(row["scientific"])
        if (name != Path(name).name or row["id"] in seen or
                len(row["scientific"].split()) != 2 or not species or
                not all(row[key].strip() for key in ("id", "recordist", "rightsHolder", "english", "review")) or
                not all(urlparse(row[key]).scheme == "https" and urlparse(row[key]).netloc
                        for key in ("source", "media")) or row["license"] not in LICENSES or
                row["type"] not in {"song", "call", "contact call", "display call"} or not 0 < row["maxSeconds"] <= 180):
            parser.error(f"invalid recording provenance: {name}")
        path = args.recordings / name
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != row["sha256"]:
            parser.error(f"missing recording or checksum differs: {name}")
        sources.append((row, species, path))
        seen.add(row["id"])

    args.store.mkdir(parents=True, exist_ok=False)
    store = HarvestStore(args.store, seed=0)
    report = HarvestReport()
    for row, species, path in sources:
        observations = len(store.syllables)
        ok = _ingest_staged(store, path, species, row["id"], {
            "speciesId": species, "scientific": row["scientific"], "english": row["english"],
            "recordist": row["recordist"], "licence": row["license"], "url": row["source"],
            "source": "birdscape-reviewed-local"
        }, row["maxSeconds"], report)
        if not ok:
            raise SystemExit(f"failed to stage {row['id']}")
        print(f"{row['id']}: {len(store.syllables) - observations} syllable observations")
    store.save()
    (args.store / "recording-provenance.json").write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
