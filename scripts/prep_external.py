#!/usr/bin/env python3
"""Convierte bases abiertas grandes en archivos compactos dentro de scripts/sources.

Fuentes (descargar en una carpeta y pasarla como argumento):
  wc_players.csv, wc_squads.csv, wc_tournaments.csv   github.com/jfjelstul/worldcup (data-csv/)
  tm_profiles.csv, tm_player_market_value.csv,
  tm_transfers.csv                                     github.com/salimt/football-datasets (datalake/transfermarkt/)
  nbalover_players.rda                                 github.com/cran/NBAloveR (data/players.rda)
  nba_static.py                                        github.com/swar/nba_api (src/nba_api/stats/library/data.py)

Uso: python3 scripts/prep_external.py /ruta/a/descargas
"""
import ast, json, os, re, sys
from collections import defaultdict
import pandas as pd
import pycountry
from babel import Locale

SRC = sys.argv[1] if len(sys.argv) > 1 else '.'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sources')
ES = Locale('es').territories

OVR = {
    'England': 'Inglaterra', 'Scotland': 'Escocia', 'Wales': 'Gales', 'Northern Ireland': 'Irlanda del Norte',
    'United States': 'EE.UU.', 'USA': 'EE.UU.', 'West Germany': 'Alemania Occidental', 'East Germany': 'Alemania Oriental',
    'Soviet Union': 'Unión Soviética', 'Yugoslavia': 'Yugoslavia', 'Czechoslovakia': 'Checoslovaquia',
    'Serbia and Montenegro': 'Serbia y Montenegro', 'FR Yugoslavia': 'Yugoslavia', 'Dutch East Indies': 'Indias Orientales Neerlandesas',
    'Zaire': 'Zaire', 'Türkiye': 'Turquía', 'Turkey': 'Turquía', 'Korea, South': 'Corea del Sur', 'South Korea': 'Corea del Sur',
    'Korea, North': 'Corea del Norte', 'North Korea': 'Corea del Norte', "Cote d'Ivoire": 'Costa de Marfil', 'Ivory Coast': 'Costa de Marfil',
    'Czech Republic': 'Chequia', 'Russia': 'Rusia', 'Iran': 'Irán', 'Saudi Arabia': 'Arabia Saudí', 'DR Congo': 'R. D. del Congo',
    'Congo DR': 'R. D. del Congo', 'Republic of Ireland': 'Irlanda', 'Ireland': 'Irlanda', 'Bosnia-Herzegovina': 'Bosnia y Herzegovina',
    'Bosnia and Herzegovina': 'Bosnia y Herzegovina', 'Cape Verde': 'Cabo Verde', 'Kosovo': 'Kosovo', 'Curacao': 'Curazao',
    'The Gambia': 'Gambia', 'Chinese Taipei': 'Taiwán', 'China PR': 'China', 'Venezuela': 'Venezuela', 'Bolivia': 'Bolivia',
    'Vietnam': 'Vietnam', 'Syria': 'Siria', 'Tanzania': 'Tanzania', 'Moldova': 'Moldavia', 'Macedonia': 'Macedonia del Norte',
    'North Macedonia': 'Macedonia del Norte', 'St. Kitts & Nevis': 'San Cristóbal y Nieves', 'Trinidad and Tobago': 'Trinidad y Tobago',
    'Netherlands': 'Países Bajos', 'Neukaledonien': 'Nueva Caledonia', 'Palestine': 'Palestina', 'Laos': 'Laos',
}


def es_country(name):
    name = (name or '').strip()
    if not name or name in ('nan', 'N/A'):
        return ''
    if name in OVR:
        return OVR[name]
    try:
        c = pycountry.countries.lookup(name)
        return ES.get(c.alpha_2, name)
    except LookupError:
        try:
            c = pycountry.countries.search_fuzzy(name)[0]
            return ES.get(c.alpha_2, name)
        except LookupError:
            return name


def era_of(year):
    y = max(1930, min(2020, int(year) // 10 * 10))
    return str(y)


# ---------- Mundiales (masculino y femenino) ----------
sq = pd.read_csv(os.path.join(SRC, 'wc_squads.csv'))
pl = pd.read_csv(os.path.join(SRC, 'wc_players.csv')).set_index('player_id')
tn = pd.read_csv(os.path.join(SRC, 'wc_tournaments.csv'))
winners = {r.tournament_id: r.winner for r in tn.itertuples()}
POSW = {'GK': 'ARQ', 'DF': 'DEF', 'MF': 'MED', 'FW': 'DEL'}
wc = {}
for r in sq.itertuples():
    pid = r.player_id
    p = pl.loc[pid] if pid in pl.index else None
    given = '' if str(r.given_name) in ('not applicable', 'nan') else str(r.given_name)
    name = f'{given} {r.family_name}'.strip()
    year = int(str(r.tournament_id)[3:7])
    e = wc.setdefault(pid, {'n': name, 'c': es_country(r.team_name), 'p': POSW.get(r.position_code, ''), 'g': 'F' if 'Women' in r.tournament_name else 'M',
                            'years': [], 't': [], 'num': int(r.shirt_number) if r.shirt_number else 0, 'born': ''})
    e['years'].append(year)
    if winners.get(r.tournament_id) == r.team_name:
        e['t'].append(f'Campeón del Mundo {year}' if e['g'] == 'M' else f'Campeona del Mundo {year}')
    if p is not None and isinstance(p.birth_date, str) and p.birth_date[:4].isdigit():
        e['born'] = p.birth_date[:4]
wc_rows = []
for e in wc.values():
    ys = sorted(set(e['years']))
    wc_rows.append([e['n'], e['c'], e['p'], e['g'], ','.join(map(str, ys)), ';'.join(e['t']), e['born']])
json.dump(wc_rows, open(os.path.join(OUT, 'worldcup.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('mundiales', len(wc_rows))

# ---------- Transfermarkt (actuales e históricos desde ~2004) ----------
pr = pd.read_csv(os.path.join(SRC, 'tm_profiles.csv'), low_memory=False)
mv = pd.read_csv(os.path.join(SRC, 'tm_player_market_value.csv'))
peak = mv.groupby('player_id').value.max()
pr['peak'] = pr.player_id.map(peak).fillna(0)
pr['ctry_en'] = pr.citizenship.astype(str).str.split(r'\s{2,}').str[0].str.strip()
SUD = {'Argentina', 'Uruguay', 'Brazil', 'Chile', 'Colombia', 'Paraguay', 'Peru', 'Ecuador', 'Bolivia', 'Venezuela', 'Mexico'}
sel = pr[(pr.peak >= 1_000_000) | ((pr.ctry_en == 'Argentina') & (pr.peak >= 100_000)) | (pr.ctry_en.isin(SUD) & (pr.peak >= 300_000))].copy()
ids = set(sel.player_id)
clubs = defaultdict(list)
SKIP = re.compile(r'^(Retired|Without Club|Career break|Unknown|---|\?\?\?|Ban|Pause)', re.I)
for chunk in pd.read_csv(os.path.join(SRC, 'tm_transfers.csv'), usecols=['player_id', 'transfer_date', 'to_team_name'], chunksize=300_000):
    chunk = chunk[chunk.player_id.isin(ids)].sort_values('transfer_date')
    for pid, team in zip(chunk.player_id, chunk.to_team_name):
        team = str(team).strip()
        if team and team != 'nan' and not SKIP.match(team) and team not in clubs[pid]:
            clubs[pid].append(team)
YOUTH = re.compile(r'\bU\d{2}\b|Youth|Yth\.|Jugend|Juniors? |\bII\b|\bB$|\bC$|Reserves?|Sub-?\d{2}|Primavera|Academy', re.I)
POST = {'Goalkeeper': 'ARQ', 'Defender': 'DEF', 'Midfield': 'MED', 'Attack': 'DEL'}
FOOT = {'left': 'Zurdo', 'right': 'Diestro', 'both': 'Ambidiestro'}


def price(v):
    for lim, pts in [(100e6, 22), (60e6, 19), (30e6, 16), (15e6, 13), (5e6, 10), (1e6, 8), (3e5, 6)]:
        if v >= lim:
            return pts
    return 5


tm_rows = []
for r in sel.itertuples():
    name = re.sub(r'\s*\(\d+\)$', '', str(r.player_name)).strip()
    cur = str(r.current_club_name)
    act = 'R' if cur == 'Retired' else ('' if SKIP.match(cur) or cur == 'nan' else re.sub(r'\s*\(\d+\)$', '', cur))
    by = str(r.date_of_birth)[:4]
    era = '2020' if act != 'R' else (era_of(int(by) + 28) if by.isdigit() else '2010')
    h = f'{r.height / 100:.2f}'.replace('.', ',') if r.height and r.height > 140 else ''
    prev = [c for c in clubs.get(r.player_id, []) if c != act and not YOUTH.search(c)][-8:]
    born = ' · '.join(x for x in [by if by.isdigit() else '', str(r.place_of_birth) if str(r.place_of_birth) != 'nan' else ''] if x)
    tm_rows.append([name, es_country(r.ctry_en), POST.get(r.main_position, ''), h, act, ';'.join(prev), era, price(r.peak),
                    FOOT.get(str(r.foot), ''), born, int(r.peak)])
json.dump(tm_rows, open(os.path.join(OUT, 'transfermarkt.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('transfermarkt', len(tm_rows))

# ---------- NBA ----------
import pyreadr
nb = pyreadr.read_r(os.path.join(SRC, 'nbalover_players.rda'))['players']
COUNTRIES_EN = sorted({c.name for c in pycountry.countries} | set(OVR) | {'United States', 'Russia', 'Turkey', 'Iran', 'Venezuela', 'Bolivia'}, key=len, reverse=True)


def first_nat(s):
    s = str(s)
    for c in COUNTRIES_EN:
        if s.startswith(c):
            return c
    return s


def ht(s):
    m = re.match(r'(\d+)-(\d+)', str(s))
    return f'{(int(m.group(1)) * 12 + int(m.group(2))) * 0.0254:.2f}'.replace('.', ',') if m else ''


POSB = {'PG': 'Base', 'SG': 'Escolta', 'G': 'Escolta', 'SF': 'Alero', 'F': 'Alero', 'GF': 'Alero', 'G-F': 'Alero', 'PF': 'Ala-pívot', 'FC': 'Ala-pívot', 'F-C': 'Ala-pívot', 'C': 'Pívot'}
TEAMS = {'ATL': 'Atlanta Hawks', 'BOS': 'Boston Celtics', 'BKN': 'Brooklyn Nets', 'BRK': 'Brooklyn Nets', 'NJN': 'New Jersey Nets', 'CHA': 'Charlotte Hornets', 'CHH': 'Charlotte Hornets',
         'CHO': 'Charlotte Hornets', 'CHI': 'Chicago Bulls', 'CLE': 'Cleveland Cavaliers', 'DAL': 'Dallas Mavericks', 'DEN': 'Denver Nuggets', 'DET': 'Detroit Pistons', 'GSW': 'Golden State Warriors',
         'HOU': 'Houston Rockets', 'IND': 'Indiana Pacers', 'LAC': 'LA Clippers', 'LAL': 'Los Angeles Lakers', 'MEM': 'Memphis Grizzlies', 'VAN': 'Vancouver Grizzlies', 'MIA': 'Miami Heat',
         'MIL': 'Milwaukee Bucks', 'MIN': 'Minnesota Timberwolves', 'NOP': 'New Orleans Pelicans', 'NOH': 'New Orleans Hornets', 'NYK': 'New York Knicks', 'OKC': 'Oklahoma City Thunder',
         'SEA': 'Seattle SuperSonics', 'ORL': 'Orlando Magic', 'PHI': 'Philadelphia 76ers', 'PHO': 'Phoenix Suns', 'PHX': 'Phoenix Suns', 'POR': 'Portland Trail Blazers', 'SAC': 'Sacramento Kings',
         'SAS': 'San Antonio Spurs', 'TOR': 'Toronto Raptors', 'UTA': 'Utah Jazz', 'WAS': 'Washington Wizards', 'WSB': 'Washington Bullets', 'KCK': 'Kansas City Kings', 'SDC': 'San Diego Clippers',
         'BUF': 'Buffalo Braves', 'MNL': 'Minneapolis Lakers', 'SYR': 'Syracuse Nationals', 'STL': 'St. Louis Hawks', 'CIN': 'Cincinnati Royals', 'SFW': 'San Francisco Warriors', 'PHW': 'Philadelphia Warriors'}
agg = {}
for r in nb.itertuples():
    e = agg.setdefault(r.Player, {'nat': first_nat(r.Nationality), 'pos': r.Pos, 'ht': r.HT, 'years': [], 'gp': 0, 'teams': []})
    e['years'].append(int(r.Year)); e['gp'] += int(r.GP or 0)
    for t in re.split(r'[,/ ]+', str(r.Teams)):
        nm = TEAMS.get(t)
        if nm and nm not in e['teams']:
            e['teams'].append(nm)
    if r.Pos:
        e['pos'] = r.Pos
nba_rows = []
for name, e in agg.items():
    y1, y2 = min(e['years']), max(e['years'])
    act = 'R' if y2 < 2017 else ''
    nba_rows.append([name, es_country(e['nat']), POSB.get(str(e['pos']).upper(), ''), ht(e['ht']), act, ';'.join(e['teams'][-8:]),
                     era_of((y1 + y2) // 2), min(20, 5 + e['gp'] // 120), f'{y1}–{y2}'])
# Jugadores activos posteriores a 2018 (lista oficial nba_api): sin país conocido
src = open(os.path.join(SRC, 'nba_static.py')).read()
known = set(agg)
for m in re.finditer(r'\[(\d+), "([^"]*)", "([^"]*)", "([^"]*)", True\]', src):
    full = m.group(4)
    if full not in known:
        nba_rows.append([full, '', '', '', '', '', '2020', 7, 'NBA actual'])
json.dump(nba_rows, open(os.path.join(OUT, 'nba.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('nba', len(nba_rows))
