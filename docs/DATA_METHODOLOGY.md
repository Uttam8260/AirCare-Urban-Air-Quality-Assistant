# Data and AQI methodology

## Sources and labels

| Data | Source | Display treatment |
|---|---|---|
| Current and hourly pollutants | Open-Meteo Air Quality API / CAMS | Model-based estimate; not official station data |
| City coordinates | Open-Meteo Geocoding API | Search result chosen by user |
| Current weather | Open-Meteo Forecast API | Weather estimate |
| Map background | OpenStreetMap | Map tiles with attribution |

AirCare does not invent nearby stations, monitor readings, reports, or environmental-impact metrics. The marker is the user's selected coordinate over model data.

## CPCB-style index

For concentration `C`, concentration breakpoints `BPLo` and `BPHi`, and AQI breakpoints `ILo` and `IHi`, the sub-index is:

`Ip = ((IHi - ILo) / (BPHi - BPLo)) * (C - BPLo) + ILo`

AirCare rounds the model concentration to an integer, maps it to the pollutant's published CPCB bands, rounds the resulting index to an integer, and reports the maximum valid sub-index. Concentrations exceeding the supplied breakpoint range and missing/negative values do not produce a sub-index.

Current bands used (concentration in µg/m³ except CO in mg/m³):

| AQI band | PM2.5 | PM10 | NO2 | O3 | SO2 | CO |
|---|---:|---:|---:|---:|---:|---:|
| Good, 0–50 | 0–30 | 0–50 | 0–40 | 0–50 | 0–40 | 0–1 |
| Satisfactory, 51–100 | 31–60 | 51–100 | 41–80 | 51–100 | 41–80 | 1.1–2 |
| Moderate, 101–200 | 61–90 | 101–250 | 81–180 | 101–168 | 81–380 | 2.1–10 |
| Poor, 201–300 | 91–120 | 251–350 | 181–280 | 169–208 | 381–800 | 10.1–17 |
| Very poor, 301–400 | 121–250 | 351–430 | 281–400 | 209–748 | 801–1600 | 17.1–34 |
| Severe, 401–500 | 251–500 | 431–600 | 401–1000 | 749–1000 | 1601–2000 | 34.1–50 |

At least three pollutant sub-indices and at least one of PM2.5 or PM10 are required. The index is unavailable otherwise. Hourly estimates use the same sub-index logic on the available hourly modeled concentrations.

## Important limitations

These are CPCB-style calculations on CAMS model-grid values, not regulatory CPCB readings. Official Indian AQI methodology uses prescribed averaging periods (including multi-hour particulate averages); this app currently applies the published bands to model current/hourly concentrations and does not claim to implement that regulatory averaging. Model output may not reflect local street conditions, monitor calibration, or individual exposure. Forecasts are uncertain. Readings are environmental context, not a diagnosis or health recommendation.
