#!/usr/bin/env python3
"""Generate original STREET RUSH 3D catalog JSON."""
from __future__ import annotations

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "assets" / "data"
ROOT.mkdir(parents=True, exist_ok=True)


def dump(name: str, payload) -> None:
    path = ROOT / name
    path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {path}")


cars = [
    # id, name, category, price, rank, hp, tq, mass, drag, df, grip, brake, steer, wb, wf, gears, fd, nitro, off, drift, unlock
    ("city_hatch", "City Hatch", "starter", 0, "rookie", 92, 140, 1080, 0.34, 0.04, 0.92, 0.85, 1.00, 2.45, 0.61, [3.4, 2.1, 1.45, 1.1, 0.88], 3.9, 40, 0.15, 0.35, "starter"),
    ("street_mini", "Street Mini", "starter", 4500, "rookie", 104, 150, 1020, 0.33, 0.05, 0.95, 0.88, 1.08, 2.40, 0.60, [3.5, 2.15, 1.48, 1.12, 0.90], 4.0, 42, 0.12, 0.40, "rank"),
    ("compact_racer", "Compact Racer", "starter", 7200, "street_driver", 128, 175, 1040, 0.32, 0.07, 1.00, 0.95, 1.10, 2.48, 0.58, [3.3, 2.05, 1.42, 1.08, 0.86], 4.1, 48, 0.14, 0.42, "race"),
    ("urban_sprint", "Urban Sprint", "starter", 9800, "street_driver", 142, 190, 1100, 0.31, 0.08, 1.02, 0.98, 1.06, 2.52, 0.57, [3.2, 2.0, 1.40, 1.07, 0.85], 4.05, 50, 0.16, 0.38, "credits"),
    ("falcon_gt", "Falcon GT", "sport", 18000, "amateur_racer", 210, 280, 1280, 0.30, 0.12, 1.10, 1.10, 1.12, 2.62, 0.54, [3.1, 2.0, 1.45, 1.12, 0.90, 0.76], 3.7, 60, 0.10, 0.40, "credits"),
    ("velocity_s", "Velocity S", "sport", 22000, "amateur_racer", 236, 300, 1240, 0.29, 0.14, 1.14, 1.14, 1.16, 2.60, 0.53, [3.05, 1.98, 1.42, 1.10, 0.88, 0.74], 3.75, 62, 0.10, 0.42, "race"),
    ("apex_r", "Apex R", "sport", 26500, "skilled_racer", 258, 320, 1210, 0.28, 0.16, 1.18, 1.18, 1.20, 2.58, 0.52, [3.0, 1.95, 1.40, 1.08, 0.86, 0.72], 3.8, 66, 0.09, 0.45, "credits"),
    ("storm_coupe", "Storm Coupe", "sport", 30000, "skilled_racer", 274, 340, 1260, 0.285, 0.17, 1.16, 1.20, 1.14, 2.64, 0.54, [3.0, 1.92, 1.38, 1.07, 0.85, 0.71], 3.72, 68, 0.11, 0.40, "championship"),
    ("phantom_x", "Phantom X", "super", 48000, "professional_racer", 410, 480, 1380, 0.27, 0.22, 1.24, 1.28, 1.18, 2.70, 0.50, [2.9, 1.9, 1.40, 1.10, 0.90, 0.76, 0.66], 3.5, 78, 0.08, 0.38, "credits"),
    ("vortex_gt", "Vortex GT", "super", 54000, "professional_racer", 445, 510, 1360, 0.265, 0.24, 1.26, 1.30, 1.20, 2.72, 0.49, [2.85, 1.88, 1.38, 1.08, 0.88, 0.74, 0.64], 3.52, 80, 0.08, 0.40, "race"),
    ("eclipse_r", "Eclipse R", "super", 61000, "elite_racer", 472, 540, 1340, 0.26, 0.26, 1.28, 1.34, 1.22, 2.68, 0.48, [2.8, 1.85, 1.36, 1.07, 0.87, 0.73, 0.63], 3.55, 84, 0.07, 0.42, "credits"),
    ("thunder_s", "Thunder S", "super", 68000, "elite_racer", 498, 560, 1400, 0.262, 0.25, 1.27, 1.36, 1.16, 2.74, 0.51, [2.82, 1.86, 1.37, 1.08, 0.88, 0.74, 0.64], 3.48, 86, 0.09, 0.36, "championship"),
    ("titan_x", "Titan X", "hyper", 98000, "master_racer", 720, 780, 1420, 0.25, 0.32, 1.34, 1.42, 1.20, 2.78, 0.47, [2.7, 1.8, 1.34, 1.06, 0.86, 0.72, 0.62, 0.54], 3.3, 96, 0.06, 0.34, "credits"),
    ("nova_hyper", "Nova Hyper", "hyper", 112000, "master_racer", 760, 810, 1380, 0.245, 0.34, 1.36, 1.45, 1.24, 2.76, 0.46, [2.65, 1.78, 1.32, 1.05, 0.85, 0.71, 0.61, 0.53], 3.32, 100, 0.06, 0.36, "race"),
    ("inferno_v12", "Inferno V12", "hyper", 128000, "legend", 810, 860, 1450, 0.248, 0.33, 1.35, 1.48, 1.18, 2.82, 0.48, [2.68, 1.79, 1.33, 1.05, 0.85, 0.71, 0.61, 0.53], 3.28, 102, 0.07, 0.32, "credits"),
    ("velocity_one", "Velocity One", "hyper", 150000, "legend", 860, 900, 1360, 0.238, 0.38, 1.40, 1.52, 1.26, 2.74, 0.45, [2.6, 1.74, 1.30, 1.03, 0.84, 0.70, 0.60, 0.52], 3.25, 110, 0.05, 0.38, "championship"),
    ("trail_beast", "Trail Beast", "offroad", 16000, "street_driver", 188, 340, 1680, 0.40, 0.06, 1.05, 1.00, 0.92, 2.80, 0.52, [3.6, 2.2, 1.5, 1.15, 0.92], 4.3, 55, 0.85, 0.30, "credits"),
    ("desert_runner", "Desert Runner", "offroad", 24000, "amateur_racer", 220, 380, 1620, 0.39, 0.07, 1.08, 1.04, 0.95, 2.85, 0.51, [3.5, 2.15, 1.48, 1.12, 0.90], 4.25, 58, 0.90, 0.32, "race"),
    ("mountain_x", "Mountain X", "offroad", 32000, "skilled_racer", 250, 420, 1700, 0.38, 0.08, 1.12, 1.08, 0.94, 2.90, 0.53, [3.55, 2.18, 1.50, 1.14, 0.91], 4.35, 60, 0.92, 0.28, "credits"),
    ("dune_raider", "Dune Raider", "offroad", 41000, "professional_racer", 290, 460, 1580, 0.37, 0.09, 1.15, 1.12, 0.98, 2.88, 0.50, [3.4, 2.1, 1.46, 1.10, 0.88], 4.2, 64, 0.95, 0.34, "championship"),
    ("slide_king", "Slide King", "drift", 15000, "street_driver", 230, 310, 1180, 0.31, 0.10, 1.04, 1.02, 1.22, 2.55, 0.48, [3.2, 2.05, 1.46, 1.12, 0.90], 4.2, 58, 0.12, 0.85, "credits"),
    ("drift_v", "Drift V", "drift", 21000, "amateur_racer", 255, 335, 1160, 0.30, 0.11, 1.06, 1.05, 1.26, 2.54, 0.47, [3.15, 2.02, 1.44, 1.10, 0.88], 4.25, 60, 0.12, 0.90, "race"),
    ("sideway_r", "Sideway R", "drift", 28000, "skilled_racer", 278, 360, 1140, 0.295, 0.12, 1.08, 1.08, 1.30, 2.52, 0.46, [3.1, 2.00, 1.42, 1.09, 0.87], 4.3, 64, 0.11, 0.94, "credits"),
    ("turbo_slide", "Turbo Slide", "drift", 36000, "professional_racer", 310, 390, 1120, 0.29, 0.13, 1.10, 1.10, 1.32, 2.50, 0.46, [3.05, 1.96, 1.40, 1.08, 0.86], 4.35, 68, 0.11, 0.98, "championship"),
]

paints = {
    "starter": ["#D9DEE7", "#2B3340", "#C44536", "#3D7EA6"],
    "sport": ["#F2F4F8", "#1C2430", "#E23B3B", "#F0B429"],
    "super": ["#0E1116", "#C0C7D1", "#1F6FEB", "#B10F2E"],
    "hyper": ["#111111", "#F5F7FA", "#7C3AED", "#FF6A00"],
    "offroad": ["#4B5A3C", "#C2A36B", "#2F3A2A", "#8C4A2F"],
    "drift": ["#F7F7F7", "#20242C", "#FF4D8D", "#22D3EE"],
}

dump(
    "cars.json",
    {
        "cars": [
            {
                "id": c[0],
                "name": c[1],
                "category": c[2],
                "price": c[3],
                "requiredRank": c[4],
                "unlock": c[20],
                "stats": {
                    "powerHp": c[5],
                    "torqueNm": c[6],
                    "massKg": c[7],
                    "dragCd": c[8],
                    "downforce": c[9],
                    "grip": c[10],
                    "brakePower": c[11],
                    "steerSpeed": c[12],
                    "wheelbase": c[13],
                    "weightFront": c[14],
                    "gearRatios": c[15],
                    "finalDrive": c[16],
                    "nitroCapacity": c[17],
                    "offroad": c[18],
                    "driftBias": c[19],
                },
                "paints": paints[c[2]],
                "blurb": f"Original {c[2]} machine built for STREET RUSH 3D.",
            }
            for c in cars
        ]
    },
)

ranks = [
    ("rookie", "Rookie", 0),
    ("street_driver", "Street Driver", 400),
    ("amateur_racer", "Amateur Racer", 1000),
    ("skilled_racer", "Skilled Racer", 2000),
    ("professional_racer", "Professional Racer", 3500),
    ("elite_racer", "Elite Racer", 5500),
    ("master_racer", "Master Racer", 8000),
    ("legend", "Legend", 12000),
]
dump("ranks.json", {"ranks": [{"id": a, "name": b, "reputation": c} for a, b, c in ranks]})


def oval(cx, cz, rx, rz, n, y=0.4):
    pts = []
    for i in range(n):
        t = (i / n) * math.tau
        pts.append({"x": cx + math.cos(t) * rx, "y": y, "z": cz + math.sin(t) * rz})
    return pts


def polyline_track(points, closed=True):
    return {"closed": closed, "points": points}


cities = [
    {
        "id": "neon_bay",
        "name": "Neon Bay",
        "tagline": "Coastal glass, wet asphalt, midnight bridges.",
        "unlockRank": "rookie",
        "theme": "coastal_metro",
        "defaultSurface": "asphalt",
        "offroadSurface": "wet",
        "weather": ["sunset", "night", "rain"],
        "fog": {"color": "#1a2740", "near": 40, "far": 280},
        "sky": {"top": "#0b1530", "bottom": "#f08a4b"},
        "ground": "#1b2430",
        "water": True,
        "roadWidth": 12,
        "height": "neon",
    },
    {
        "id": "dust_valley",
        "name": "Dust Valley",
        "tagline": "Heat shimmer, mesa cuts, sand in the teeth.",
        "unlockRank": "street_driver",
        "theme": "desert",
        "defaultSurface": "asphalt",
        "offroadSurface": "sand",
        "weather": ["clear", "dust"],
        "fog": {"color": "#c4a574", "near": 50, "far": 320},
        "sky": {"top": "#4ea0d9", "bottom": "#f3d2a2"},
        "ground": "#c2a36b",
        "water": False,
        "roadWidth": 13,
        "height": "dust",
    },
    {
        "id": "green_hills",
        "name": "Green Hills",
        "tagline": "Fog, forests, and roads that never stay flat.",
        "unlockRank": "amateur_racer",
        "theme": "countryside",
        "defaultSurface": "asphalt",
        "offroadSurface": "dirt",
        "weather": ["fog", "clear"],
        "fog": {"color": "#9aaf9a", "near": 30, "far": 220},
        "sky": {"top": "#8fb7d6", "bottom": "#d7e6c9"},
        "ground": "#4f7a45",
        "water": True,
        "roadWidth": 11,
        "height": "hills",
    },
    {
        "id": "frost_peak",
        "name": "Frost Peak",
        "tagline": "Thin air, black ice, alpine night.",
        "unlockRank": "professional_racer",
        "theme": "alpine",
        "defaultSurface": "snow",
        "offroadSurface": "ice",
        "weather": ["snow", "clear"],
        "fog": {"color": "#c9d7e6", "near": 28, "far": 200},
        "sky": {"top": "#7ea0c4", "bottom": "#e8eef5"},
        "ground": "#dfe7ef",
        "water": True,
        "roadWidth": 11,
        "height": "frost",
    },
    {
        "id": "industrial_district",
        "name": "Industrial District",
        "tagline": "Sodium light, container canyons, no runoff.",
        "unlockRank": "skilled_racer",
        "theme": "industrial",
        "defaultSurface": "asphalt",
        "offroadSurface": "gravel",
        "weather": ["night", "rain"],
        "fog": {"color": "#2a241c", "near": 24, "far": 180},
        "sky": {"top": "#14110e", "bottom": "#5a4630"},
        "ground": "#2b2a28",
        "water": True,
        "roadWidth": 10,
        "height": "industrial",
    },
]
dump("cities.json", {"cities": cities})

tracks = []
races = []


def add_track(tid, city, name, kind, pts, surface=None):
    tracks.append(
        {
            "id": tid,
            "cityId": city,
            "name": name,
            "kind": kind,
            "surface": surface,
            "spline": polyline_track(pts, closed=(kind != "sprint")),
        }
    )


# Distinct layouts
add_track("nb_harbor_loop", "neon_bay", "Harbor Loop", "circuit", oval(0, 0, 180, 110, 28, 0.5))
add_track(
    "nb_bridge_sprint",
    "neon_bay",
    "Bridge Sprint",
    "sprint",
    [{"x": -220, "y": 0.5, "z": -40}, {"x": -80, "y": 2.5, "z": -10}, {"x": 40, "y": 6.0, "z": 20}, {"x": 160, "y": 2.0, "z": 10}, {"x": 260, "y": 0.5, "z": -20}],
)
add_track("nb_tunnel_tt", "neon_bay", "Tunnel Clock", "circuit", oval(40, -30, 140, 90, 24, 0.4), "wet")
add_track("dv_mesa_run", "dust_valley", "Mesa Run", "sprint", [{"x": -260, "y": 2, "z": 0}, {"x": -120, "y": 6, "z": 40}, {"x": 20, "y": 10, "z": -20}, {"x": 160, "y": 4, "z": 30}, {"x": 280, "y": 2, "z": 0}])
add_track("dv_bowl", "dust_valley", "Dust Bowl", "circuit", oval(0, 0, 200, 130, 30, 1.5), "sand")
add_track("gh_ridge", "green_hills", "Ridge Circuit", "circuit", oval(0, 0, 170, 120, 28, 4.0))
add_track("gh_village", "green_hills", "Village Drop", "sprint", [{"x": -200, "y": 12, "z": 40}, {"x": -60, "y": 8, "z": -20}, {"x": 40, "y": 3, "z": 10}, {"x": 180, "y": 1, "z": -30}])
add_track("fp_lake", "frost_peak", "Mirror Lake", "circuit", oval(0, 0, 160, 100, 26, 0.3), "ice")
add_track("fp_pass", "frost_peak", "White Pass", "sprint", [{"x": -180, "y": 8, "z": -40}, {"x": -40, "y": 14, "z": 20}, {"x": 80, "y": 10, "z": -10}, {"x": 200, "y": 4, "z": 30}])
add_track("id_yard", "industrial_district", "Yard Circuit", "circuit", oval(0, 0, 130, 80, 24, 0.3))
add_track("id_canal", "industrial_district", "Canal Sprint", "sprint", [{"x": -180, "y": 0.4, "z": 20}, {"x": -40, "y": 0.4, "z": -30}, {"x": 60, "y": 0.4, "z": 25}, {"x": 190, "y": 0.4, "z": -10}])

dump("tracks.json", {"tracks": tracks})


def race(rid, name, city, track, mode, rank, purse, rep, laps=1, opponents=5, difficulty="amateur", time_limit=0, rival=None, unlock_car=None):
    races.append(
        {
            "id": rid,
            "name": name,
            "cityId": city,
            "trackId": track,
            "mode": mode,
            "requiredRank": rank,
            "laps": laps,
            "opponents": opponents,
            "difficulty": difficulty,
            "timeLimitSec": time_limit,
            "purse": purse,
            "reputation": rep,
            "rivalId": rival,
            "unlockCarId": unlock_car,
            "medals": {"gold": 1, "silver": 2, "bronze": 3} if mode != "drift" else {"gold": 8000, "silver": 5000, "bronze": 2500},
        }
    )


race("nb_intro_sprint", "Bayfront Dash", "neon_bay", "nb_bridge_sprint", "sprint", "rookie", 800, 40, opponents=3, difficulty="beginner", unlock_car="street_mini")
race("nb_harbor_circuit", "Harbor Lights", "neon_bay", "nb_harbor_loop", "circuit", "rookie", 1100, 55, laps=2, opponents=5, difficulty="beginner")
race("nb_tunnel_tt", "Tunnel Time Trial", "neon_bay", "nb_tunnel_tt", "time_trial", "rookie", 700, 35, laps=2, opponents=0, difficulty="beginner")
race("nb_checkpoint", "Pier Checkpoints", "neon_bay", "nb_harbor_loop", "checkpoint", "street_driver", 1200, 60, laps=1, opponents=0, time_limit=90)
race("nb_duel_mira", "Duel: Mira Voss", "neon_bay", "nb_harbor_loop", "rival_duel", "street_driver", 1600, 80, laps=2, opponents=1, difficulty="amateur", rival="mira_voss", unlock_car="compact_racer")
race("nb_elim", "Bay Elimination", "neon_bay", "nb_harbor_loop", "elimination", "amateur_racer", 1800, 90, laps=4, opponents=5, difficulty="amateur")
race("dv_sprint", "Mesa Dash", "dust_valley", "dv_mesa_run", "sprint", "street_driver", 1500, 70, opponents=4, difficulty="amateur")
race("dv_offroad", "Dune Scramble", "dust_valley", "dv_bowl", "offroad", "amateur_racer", 1900, 85, laps=2, opponents=5, difficulty="pro", unlock_car="desert_runner")
race("dv_hill", "Mesa Climb", "dust_valley", "dv_mesa_run", "sprint", "amateur_racer", 1700, 75, opponents=4, difficulty="pro")
race("dv_check", "Dust Gates", "dust_valley", "dv_bowl", "checkpoint", "amateur_racer", 1600, 70, time_limit=100)
race("gh_sprint", "Ridge Sprint", "green_hills", "gh_village", "sprint", "amateur_racer", 1800, 80, opponents=4, difficulty="pro")
race("gh_drift", "Lakeside Drift", "green_hills", "gh_ridge", "drift", "skilled_racer", 2000, 90, laps=2, opponents=0, unlock_car="drift_v")
race("gh_tt", "Fog Clock", "green_hills", "gh_ridge", "time_trial", "skilled_racer", 1500, 70, laps=2, opponents=0)
race("gh_hill", "Village Descent", "green_hills", "gh_village", "sprint", "skilled_racer", 1900, 85, opponents=5, difficulty="elite")
race("id_circuit", "Yard Night", "industrial_district", "id_yard", "circuit", "skilled_racer", 2100, 95, laps=3, opponents=5, difficulty="elite")
race("id_sprint", "Canal Sprint", "industrial_district", "id_canal", "sprint", "skilled_racer", 2000, 90, opponents=4, difficulty="elite")
race("id_tech", "Technical Cut", "industrial_district", "id_yard", "circuit", "professional_racer", 2400, 110, laps=3, opponents=6, difficulty="expert")
race("id_rival", "Duel: Knox Hale", "industrial_district", "id_yard", "rival_duel", "professional_racer", 2600, 120, laps=3, opponents=1, difficulty="elite", rival="knox_hale")
race("fp_sprint", "White Pass Dash", "frost_peak", "fp_pass", "sprint", "professional_racer", 2500, 115, opponents=4, difficulty="elite")
race("fp_ice", "Ice Challenge", "frost_peak", "fp_lake", "circuit", "professional_racer", 2700, 120, laps=2, opponents=5, difficulty="elite")
race("fp_circuit", "Alpine Loop", "frost_peak", "fp_lake", "circuit", "elite_racer", 3000, 140, laps=3, opponents=6, difficulty="expert")
race("fp_tt", "Winter Time Trial", "frost_peak", "fp_pass", "time_trial", "elite_racer", 2200, 100, laps=1, opponents=0)
race("elite_cup_final", "Elite City Final", "neon_bay", "nb_harbor_loop", "circuit", "elite_racer", 5000, 220, laps=3, opponents=7, difficulty="expert", unlock_car="storm_coupe")

dump("races.json", {"races": races})

dump(
    "rivals.json",
    {
        "rivals": [
            {"id": "mira_voss", "name": "Mira Voss", "cityId": "neon_bay", "carId": "urban_sprint", "personality": "technical", "difficulty": "amateur", "bark": "Keep up, rookie."},
            {"id": "jax_reed", "name": "Jax Reed", "cityId": "dust_valley", "carId": "trail_beast", "personality": "aggressive", "difficulty": "pro", "bark": "Sand doesn't care about your paint."},
            {"id": "lena_cho", "name": "Lena Cho", "cityId": "green_hills", "carId": "slide_king", "personality": "balanced", "difficulty": "pro", "bark": "The fog hides mistakes. I don't."},
            {"id": "knox_hale", "name": "Knox Hale", "cityId": "industrial_district", "carId": "apex_r", "personality": "defensive", "difficulty": "elite", "bark": "Narrow roads. Narrow chances."},
            {"id": "iva_nord", "name": "Iva Nord", "cityId": "frost_peak", "carId": "mountain_x", "personality": "technical", "difficulty": "expert", "bark": "Ice tells the truth."},
        ]
    },
)

dump(
    "championships.json",
    {
        "championships": [
            {"id": "neon_rookie_cup", "name": "Neon Rookie Cup", "cityId": "neon_bay", "requiredRank": "rookie", "raceIds": ["nb_intro_sprint", "nb_harbor_circuit", "nb_tunnel_tt"], "rewardCredits": 2500, "rewardRep": 120},
            {"id": "coastal_sprint_series", "name": "Coastal Sprint Series", "cityId": "neon_bay", "requiredRank": "street_driver", "raceIds": ["nb_checkpoint", "nb_duel_mira", "nb_elim"], "rewardCredits": 4000, "rewardRep": 180},
            {"id": "desert_challenge", "name": "Desert Challenge", "cityId": "dust_valley", "requiredRank": "street_driver", "raceIds": ["dv_sprint", "dv_offroad", "dv_hill", "dv_check"], "rewardCredits": 5500, "rewardRep": 220},
            {"id": "mountain_masters", "name": "Mountain Masters", "cityId": "green_hills", "requiredRank": "amateur_racer", "raceIds": ["gh_sprint", "gh_drift", "gh_tt", "gh_hill"], "rewardCredits": 6500, "rewardRep": 260},
            {"id": "industrial_street", "name": "Industrial Street Championship", "cityId": "industrial_district", "requiredRank": "skilled_racer", "raceIds": ["id_circuit", "id_sprint", "id_tech", "id_rival"], "rewardCredits": 8000, "rewardRep": 320},
            {"id": "elite_city_cup", "name": "Elite City Cup", "cityId": "neon_bay", "requiredRank": "elite_racer", "raceIds": ["fp_circuit", "id_tech", "elite_cup_final"], "rewardCredits": 15000, "rewardRep": 500},
        ]
    },
)

dump(
    "upgrades.json",
    {
        "levelRanks": ["rookie", "rookie", "street_driver", "amateur_racer", "skilled_racer"],
        "categories": [
            {"id": "engine", "name": "Engine", "maxLevel": 5, "baseCost": 600, "costStep": 450, "effects": {"powerHp": 0.06, "torqueNm": 0.05}},
            {"id": "transmission", "name": "Transmission", "maxLevel": 5, "baseCost": 500, "costStep": 380, "effects": {"shiftTime": -0.08, "finalDrive": 0.015}},
            {"id": "tires", "name": "Tires", "maxLevel": 5, "baseCost": 550, "costStep": 400, "effects": {"grip": 0.035, "driftBias": 0.02}},
            {"id": "brakes", "name": "Brakes", "maxLevel": 5, "baseCost": 480, "costStep": 340, "effects": {"brakePower": 0.05}},
            {"id": "suspension", "name": "Suspension", "maxLevel": 5, "baseCost": 520, "costStep": 360, "effects": {"grip": 0.015, "offroad": 0.04}},
            {"id": "nitro", "name": "Nitro", "maxLevel": 5, "baseCost": 700, "costStep": 500, "effects": {"nitroCapacity": 0.12, "nitroPower": 0.04}},
            {"id": "weight", "name": "Weight", "maxLevel": 5, "baseCost": 640, "costStep": 470, "effects": {"massKg": -0.025}},
        ]
    },
)

dump(
    "customization.json",
    {
        "paints": ["#F4F7FB", "#1A1F29", "#E23B3B", "#3DA9FC", "#FFB020", "#22C55E", "#A855F7", "#F97316"],
        "wheels": [
            {"id": "stock", "name": "Stock", "price": 0},
            {"id": "mesh", "name": "Mesh Five", "price": 800},
            {"id": "deep", "name": "Deep Dish", "price": 1400},
            {"id": "rally", "name": "Rally Steel", "price": 1100},
        ],
        "spoilers": [
            {"id": "none", "name": "None", "price": 0, "massKg": 0, "downforce": 0},
            {"id": "lip", "name": "Lip", "price": 600, "massKg": 4, "downforce": 0.02},
            {"id": "gt", "name": "GT Wing", "price": 1600, "massKg": 9, "downforce": 0.05},
        ],
        "kits": [
            {"id": "stock", "name": "Stock", "price": 0, "massKg": 0, "dragCd": 0},
            {"id": "street", "name": "Street Kit", "price": 2200, "massKg": 12, "dragCd": -0.01},
            {"id": "wide", "name": "Widebody", "price": 3800, "massKg": 18, "dragCd": 0.01},
        ],
        "neon": ["#000000", "#3DA9FC", "#FF3B4A", "#22D3EE", "#A855F7"],
        "plates": ["RUSH", "LBRC", "NEON", "DUST", "PEAK"],
        "tints": [
            {"id": "clear", "name": "Clear"},
            {"id": "smoke", "name": "Smoke"},
            {"id": "limo", "name": "Limo Black"},
            {"id": "ice", "name": "Ice Blue"},
            {"id": "amber", "name": "Amber"},
        ],
    },
)

dump(
    "missions.json",
    {
        "missions": [
            {"id": "m_first_win", "name": "First Blood", "desc": "Win any race.", "type": "wins", "target": 1, "credits": 500, "rep": 30},
            {"id": "m_no_nitro", "name": "Clean Launch", "desc": "Finish a race without using nitro.", "type": "no_nitro", "target": 1, "credits": 700, "rep": 40},
            {"id": "m_drift", "name": "Sideways Intro", "desc": "Score 2500 drift points in one event.", "type": "drift", "target": 2500, "credits": 800, "rep": 45},
            {"id": "m_dust", "name": "Into the Dust", "desc": "Finish a Dust Valley race.", "type": "city_finish", "target": 1, "cityId": "dust_valley", "credits": 900, "rep": 50},
            {"id": "m_collect", "name": "Bay Tokens", "desc": "Collect 3 Neon Bay tokens in free drive.", "type": "collect", "target": 3, "cityId": "neon_bay", "credits": 400, "rep": 20},
        ],
        "dailies": [
            {"id": "d_finish", "name": "Show Up", "desc": "Finish any race today.", "type": "finish", "target": 1, "credits": 350, "rep": 15},
            {"id": "d_podium", "name": "Podium Hunt", "desc": "Finish top 3.", "type": "podium", "target": 1, "credits": 500, "rep": 25},
            {"id": "d_drive", "name": "Free Roam", "desc": "Drive 2 km in free drive.", "type": "distance", "target": 2000, "credits": 300, "rep": 10},
        ],
    },
)

dump(
    "achievements.json",
    {
        "achievements": [
            {"id": "a_rookie", "name": "Keys in Hand", "desc": "Create a profile.", "credits": 100},
            {"id": "a_win", "name": "Checkered", "desc": "Win a race.", "credits": 200},
            {"id": "a_city", "name": "Open Road", "desc": "Unlock a second city.", "credits": 300},
            {"id": "a_eight", "name": "Collector", "desc": "Own 8 cars.", "credits": 800},
            {"id": "a_legend", "name": "Street Legend", "desc": "Reach Legend.", "credits": 2500},
        ]
    },
)

dump(
    "handling.json",
    {
        "presets": [
            {"id": "beginner", "name": "Beginner", "steerAssist": 0.55, "stability": 0.7, "abs": 0.8, "tcs": 0.8, "driftHelp": 0.2},
            {"id": "balanced", "name": "Balanced", "steerAssist": 0.3, "stability": 0.4, "abs": 0.5, "tcs": 0.45, "driftHelp": 0.35},
            {"id": "sport", "name": "Sport", "steerAssist": 0.15, "stability": 0.2, "abs": 0.3, "tcs": 0.25, "driftHelp": 0.45},
            {"id": "drift", "name": "Drift", "steerAssist": 0.1, "stability": 0.05, "abs": 0.2, "tcs": 0.05, "driftHelp": 0.85},
            {"id": "offroad", "name": "Off-road", "steerAssist": 0.25, "stability": 0.35, "abs": 0.4, "tcs": 0.2, "driftHelp": 0.3},
            {"id": "professional", "name": "Professional", "steerAssist": 0.0, "stability": 0.0, "abs": 0.0, "tcs": 0.0, "driftHelp": 0.5},
        ],
        "surfaces": {
            "asphalt": {"grip": 1.0, "rolling": 0.015},
            "wet": {"grip": 0.78, "rolling": 0.018},
            "sand": {"grip": 0.62, "rolling": 0.045},
            "gravel": {"grip": 0.70, "rolling": 0.032},
            "snow": {"grip": 0.58, "rolling": 0.028},
            "ice": {"grip": 0.38, "rolling": 0.012},
            "dirt": {"grip": 0.74, "rolling": 0.03},
        },
    },
)

print("catalog complete")
