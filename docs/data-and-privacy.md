# Data, privacy and licences

What leaves the browser, and where the maps, data and media come from. [Back to the README](../README.md)

## Privacy

Alerts, feedback and your theme choice stay in your browser; `/your-data` shows, downloads or deletes them. There is no tracking and no account. These public services receive only what they need to answer:

| Service | Receives |
|---|---|
| OpenFreeMap, EOX | The map area on screen |
| NYC Open Data | A request for the latest speeds |
| Open-Meteo | The coordinates of the place you open |
| Nominatim | Your search text, or the coordinates you click |
| Overpass | An area around the place you open |

## Sources and licences

| Source | Used for | Terms |
|---|---|---|
| [OpenFreeMap](https://openfreemap.org), [OpenMapTiles](https://openmaptiles.org) | Map styles and tiles | Free, no key; attribution shown on the map |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Map data, roads, place names | ODbL |
| [Sentinel-2 cloudless 2016](https://s2maps.eu) by EOX | Satellite map | CC BY 4.0, contains modified Copernicus Sentinel data 2016 |
| [NYC DOT Traffic Speeds](https://data.cityofnewyork.us/Transportation/DOT-Traffic-Speeds-NBE/i4gi-tjb9), [NYPD crashes](https://data.cityofnewyork.us/Public-Safety/Motor-Vehicle-Collisions-Crashes/h9gi-nx95) | Live speeds, fitting and testing | NYC Open Data terms |
| [PEMS-BAY](https://doi.org/10.5281/zenodo.4264005) (Caltrans PeMS, prepared by Li et al., DCRNN, ICLR 2018) | Training and replaying the graph network | CC BY 4.0, as stated on Zenodo record 4264005 |
| [Open-Meteo](https://open-meteo.com) | Weather | CC BY 4.0; the free API is for non-commercial use |
| Nominatim, Overpass | Place search, nearby roads | ODbL data from public servers with fair-use limits ([Nominatim policy](https://operations.osmfoundation.org/policies/nominatim/): at most one request a second, no heavy use) |
| NASA Blue Marble and topography, from the [three-globe](https://github.com/vasturiano/three-globe) examples (MIT) | Globe textures | Public domain images |
| Pexels videos 3078522 and 2103099 | Highway and intro video | Pexels License. The creators' names could not be looked up |
| Night sky | Globe background | Generated for this project |

[MapLibre GL JS](https://maplibre.org) (BSD-3-Clause) draws the map.

**Before commercial use**, get a paid Open-Meteo plan and your own Nominatim and Overpass service, or agree terms with a provider.
