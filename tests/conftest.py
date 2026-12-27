"""Pengaturan bersama untuk semua tes."""
import copy
import os
import sys
from datetime import datetime, timedelta

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def buat_data_contoh():
    """Data tiruan berbentuk seperti respons Open-Meteo dengan past_days=7 (tanpa internet)."""
    awal = datetime(2026, 10, 18, 0, 0)
    jam = [(awal + timedelta(hours=i)).strftime("%Y-%m-%dT%H:%M") for i in range(14 * 24)]
    hari = [(awal + timedelta(days=i)).strftime("%Y-%m-%d") for i in range(14)]
    hujan_lalu = [14.0, 6.0, 0.6, 0.0, 0.3, 0.0, 0.0]
    return {
        "timezone": "Asia/Pontianak",
        "timezone_abbreviation": "WIB",
        "current": {
            "time": "2026-10-25T14:15",
            "interval": 900,
            "temperature_2m": 33.1,
            "relative_humidity_2m": 62,
            "precipitation": 0.0,
            "weather_code": 1,
            "wind_speed_10m": 12.4,
            "wind_direction_10m": 112.5,
            "wind_gusts_10m": 20.5,
            "pressure_msl": 1012.0,
            "dew_point_2m": 25.0,
            "uv_index": 4.2,
        },
        "hourly": {
            "time": jam,
            "temperature_2m": [25.0 + (i % 24) / 3 for i in range(len(jam))],
            "precipitation_probability": [(i * 5) % 100 for i in range(len(jam))],
            "precipitation": [0.0] * len(jam),
            "relative_humidity_2m": [62] * len(jam),
            "weather_code": [1 if (i % 24) in range(6, 18) else 0 for i in range(len(jam))],
            "uv_index": [4.0] * len(jam),
            "dew_point_2m": [25.0] * len(jam),
            "pressure_msl": [1012.0] * len(jam),
            "wind_direction_10m": [112.5] * len(jam),
            "wind_gusts_10m": [20.5] * len(jam),
        },
        "daily": {
            "time": hari,
            "weather_code": [3, 3, 61, 2, 1, 1, 2] + [1, 2, 61, 63, 65, 3, 0],
            "temperature_2m_max": [33, 32, 31, 33, 34, 34, 33] + [34, 34, 33, 32, 31, 33, 34],
            "temperature_2m_min": [24] * 7 + [25, 25, 24, 24, 24, 24, 25],
            "precipitation_probability_max": [60, 50, 40, 20, 10, 10, 10] + [10, 20, 40, 60, 70, 30, 20],
            "precipitation_sum": hujan_lalu + [0.0, 0.2, 3.0, 8.5, 20.1, 1.0, 0.0],
            "wind_speed_10m_max": [8, 9, 10, 7, 8, 9, 10] + [12.4, 15.0, 20.0, 18.0, 10.0, 9.0, 8.0],
            "sunrise": [f"{tgl}T05:30" for tgl in hari],
            "sunset": [f"{tgl}T17:58" for tgl in hari],
            "uv_index_max": [8.0] * len(hari),
        },
    }


@pytest.fixture
def data_contoh():
    return copy.deepcopy(buat_data_contoh())