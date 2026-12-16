"""Download the raw data used to fit and test the traffic forecaster.

Sources (all keyless):
  * NYC Open Data, DOT Traffic Speeds NBE (i4gi-tjb9): 5-minute average speed per road link.
  * NYC Open Data, Motor Vehicle Collisions - Crashes (h9gi-nx95): police-reported crashes.
  * Open-Meteo historical weather API: hourly rain for New York City (CC BY 4.0).

Raw files go to ml/data/raw (gitignored). Every file is recorded with its SHA-256,
row count and the exact query in ml/data_manifest.json so a rerun can be checked.

Usage: python3 ml/download.py
"""
import csv
import hashlib
import io
import json
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "data" / "raw"
MANIFEST = ROOT / "data_manifest.json"

SPEEDS = "https://data.cityofnewyork.us/resource/i4gi-tjb9.csv"
CRASHES = "https://data.cityofnewyork.us/resource/h9gi-nx95.csv"
WEATHER = "https://archive-api.open-meteo.com/v1/archive"
START, END = "2026-01-01T00:00:00", "2026-12-12T00:00:00"
N_LINKS = 30
PICK_FROM = "2026-10-01T00:00:00"
PAGE = 50000


def get(url: str, params: dict) -> str:
    full = url + "?" + urllib.parse.urlencode(params)
    for attempt in range(5):
        try:
            req = urllib.request.Request(full, headers={"User-Agent": "marganetra-ml-download"})
            with urllib.request.urlopen(req, timeout=180) as r:
                return r.read().decode("utf-8")
        except Exception as e:  # network hiccup: back off and retry
            print(f"  retry {attempt + 1}: {e}")
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"failed: {full}")


def paged(url: str, params: dict, out: Path) -> int:
    if out.exists() and out.stat().st_size > 0:  # already downloaded; the manifest checks it
        print(f"  {out.name}: kept existing file")
        return 0
    rows, offset, header = 0, 0, None
    with out.open("w", newline="") as f:
        while True:
            text = get(url, {**params, "$limit": PAGE, "$offset": offset})
            lines = text.splitlines(keepends=True)
            if not lines:
                break
            if header is None:
                header = lines[0]
                f.write(header)
            body = lines[1:]
            f.writelines(body)
            n = sum(1 for _ in csv.reader(io.StringIO("".join(body))))
            rows += n
            offset += PAGE
            print(f"  {out.name}: {rows} rows")
            if n < PAGE:
                break
    return rows


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    files = []

    # 1. Links with the most readings in the last two months (stable choice, ties by id).
    #    (A group-by over the whole year times out on the open data portal.)
    links_q = {
        "$select": "link_id,link_name,borough,count(*) AS n",
        "$where": f"data_as_of >= '{PICK_FROM}' AND data_as_of < '{END}'",
        "$group": "link_id,link_name,borough",
        "$order": "n DESC, link_id",
        "$limit": N_LINKS,
    }
    links_csv = RAW / "links.csv"
    if not links_csv.exists():
        links_csv.write_text(get(SPEEDS, links_q))
    link_ids = [r["link_id"] for r in csv.DictReader(links_csv.open())]
    files.append(("links.csv", SPEEDS, links_q))

    # 1b. One geometry row per link (for the map overlay and crash matching).
    geo_q = {
        "$select": "link_id,link_points",
        "$where": "link_id IN (" + ",".join(f"'{x}'" for x in link_ids) + ")",
        "$order": "data_as_of DESC",
        "$limit": 5000,
    }
    geo_csv = RAW / "link_points.csv"
    if not geo_csv.exists():
        geo_csv.write_text(get(SPEEDS, geo_q))
    files.append(("link_points.csv", SPEEDS, geo_q))

    # 2. Speeds for those links, one small query per link and month (large queries time out),
    #    six at a time. Each link is cached in ml/data/raw/speeds_parts/ so a rerun resumes.
    speeds_csv = RAW / "speeds.csv"
    parts = RAW / "speeds_parts"
    parts.mkdir(exist_ok=True)
    months = [f"2026-{m:02d}-01T00:00:00" for m in range(1, 13)] + [END]

    def fetch_link(link: str) -> None:
        out = parts / f"{link}.csv"
        if out.exists():
            return
        rows = []
        for a, b in zip(months[:-1], months[1:]):
            q = {"$select": "link_id,speed,travel_time,data_as_of",
                 "$where": f"link_id = '{link}' AND data_as_of >= '{a}' AND data_as_of < '{min(b, END)}'",
                 "$order": "data_as_of", "$limit": PAGE}
            rows.extend(get(SPEEDS, q).splitlines(keepends=True)[1:])
        tmp = out.with_suffix(".tmp")
        tmp.write_text("".join(rows))
        tmp.rename(out)
        print(f"  speeds: link {link} done ({len(rows)} rows)")

    if not speeds_csv.exists():
        with ThreadPoolExecutor(max_workers=6) as ex:
            list(ex.map(fetch_link, link_ids))
        with speeds_csv.open("w") as f:
            f.write("link_id,speed,travel_time,data_as_of\n")
            for link in link_ids:
                f.write((parts / f"{link}.csv").read_text())
    speeds_q = {"$select": "link_id,speed,travel_time,data_as_of",
                "$where": "link_id = '<each link in links.csv>' AND data_as_of >= '<month start>' AND data_as_of < '<next month>'",
                "$order": "data_as_of", "range": [START, END]}
    files.append(("speeds.csv", SPEEDS, speeds_q))

    # 3. Crashes with coordinates in the same period.
    crash_q = {
        "$select": "collision_id,crash_date,crash_time,latitude,longitude,on_street_name",
        "$where": f"crash_date >= '{START}' AND crash_date < '{END}' AND latitude IS NOT NULL",
        "$order": "collision_id",
    }
    paged(CRASHES, crash_q, RAW / "crashes.csv")
    files.append(("crashes.csv", CRASHES, crash_q))

    # 4. Hourly rain in New York City (Open-Meteo historical weather, keyless, CC BY 4.0).
    weather_q = {
        "latitude": 40.71, "longitude": -73.94, "start_date": START[:10], "end_date": "2026-12-11",
        "hourly": "precipitation", "timezone": "America/New_York", "format": "csv",
    }
    weather_csv = RAW / "weather.csv"
    if not weather_csv.exists():
        text = get(WEATHER, weather_q)
        # Open-Meteo puts a 3-line location header before the hourly table.
        weather_csv.write_text(text[text.index("time,"):])
    files.append(("weather.csv", WEATHER, weather_q))

    manifest = {
        "retrieved_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "licence": {
            "speeds, links, crashes": "NYC Open Data Terms of Use (free to use; source: NYC OpenData, NYC DOT, NYPD)",
            "weather": "Open-Meteo, CC BY 4.0 (weather data by Open-Meteo.com)",
        },
        "files": [],
    }
    for name, url, q in files:
        p = RAW / name
        with p.open() as f:
            n = sum(1 for _ in csv.reader(f)) - 1
        manifest["files"].append({"path": f"ml/data/raw/{name}", "rows": n, "bytes": p.stat().st_size,
                                  "sha256": sha256(p), "source": url, "query": q})
    MANIFEST.write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"wrote {MANIFEST}")


if __name__ == "__main__":
    main()
