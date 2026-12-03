#!/usr/bin/env python3
"""Actualiza scripts/sources/lpf_2026.txt desde API-Football (plan gratis: 100 pedidos/día alcanza).
Requiere la variable API_FOOTBALL_KEY. Liga Profesional Argentina = league 128.
Uso: API_FOOTBALL_KEY=xxx python3 scripts/sync_api_football.py
"""
import os, sys, time, requests
KEY = os.environ.get('API_FOOTBALL_KEY')
if not KEY: sys.exit('Falta API_FOOTBALL_KEY')
H = {'x-apisports-key': KEY}
API = 'https://v3.football.api-sports.io'
SEASON = os.environ.get('SEASON', '2026')
POS = {'Goalkeeper': 'GK', 'Defender': 'DF', 'Midfielder': 'MF', 'Attacker': 'FW'}
OUT = os.path.join(os.path.dirname(__file__), 'sources', 'lpf_2026.txt')

teams = requests.get(f'{API}/teams', headers=H, params={'league': 128, 'season': SEASON}).json()['response']
lines = []
for t in teams:
    tid, name = t['team']['id'], t['team']['name']
    coach = requests.get(f'{API}/coachs', headers=H, params={'team': tid}).json()['response']
    lines.append(f"#{name}|{coach[0]['name'] if coach else ''}")
    sq = requests.get(f'{API}/players/squads', headers=H, params={'team': tid}).json()['response']
    for p in (sq[0]['players'] if sq else []):
        lines.append(f"{p['name']}|{POS.get(p['position'], '')}|ARG")  # nacionalidad: completar con /players si hace falta
    time.sleep(7)  # respetar el límite del plan gratis
if len(lines) > 300:  # solo pisa el archivo si la respuesta es razonable
    open(OUT, 'w').write('\n'.join(lines) + '\n')
    print('OK', len(lines))
else:
    sys.exit('Respuesta incompleta, no se tocó el archivo')
