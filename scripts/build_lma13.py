"""Copies the 13-area Regions mock's data into ../data for the Regions tab.

The figures and the map are built in the mockup folder of the CIP-SOC Taxonomy project:
  mockup/lma_geo.py   -> lma_geo.json   (town outlines dissolved into the 2015 areas)
  mockup/tract_map.py -> tract_area.csv (each census tract placed in one area)
  mockup/lma13_data.py -> lma13.json    (jobs, wages, postings, completions per area and credential)
This script keeps only the map keys the tab draws and writes:
  data/lma13.json, data/lma13-geo.json

Run: py scripts/build_lma13.py
"""
import io
import json
import os

MOCK = r"G:\My Drive\Vermont Labor Market Analysis\CIP-SOC Taxonomy\mockup"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")

d = json.load(io.open(os.path.join(MOCK, "lma13.json"), encoding="utf-8"))
g = json.load(io.open(os.path.join(MOCK, "lma_geo.json"), encoding="utf-8"))
geo = {k: g[k] for k in ("w", "h", "lma", "lmaB", "mB", "outer", "medge", "mcent", "town")}

for name, obj in (("lma13.json", d), ("lma13-geo.json", geo)):
    with io.open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
    print("wrote", name, os.path.getsize(os.path.join(OUT, name)), "bytes")
