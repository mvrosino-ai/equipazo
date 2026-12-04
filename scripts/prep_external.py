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


from functools import lru_cache


@lru_cache(maxsize=None)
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
src = src[src.index('players = ['):src.index('wnba_players = [')]
known = set(agg)
for m in re.finditer(r'\[(\d+), "([^"]*)", "([^"]*)", "([^"]*)", True\]', src):
    full = m.group(4)
    if full not in known:
        nba_rows.append([full, '', '', '', '', '', '2020', 7, 'NBA actual'])
json.dump(nba_rows, open(os.path.join(OUT, 'nba.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('nba', len(nba_rows))

# ---------- Básquet internacional: selecciones FIBA 2012-2021 (leoisiah/fiba_bbgm, datos de RealGM) ----------
import glob
POSF = {'PG': 'Base', 'SG': 'Escolta', 'G': 'Escolta', 'GF': 'Alero', 'SF': 'Alero', 'F': 'Alero', 'PF': 'Ala-pívot', 'FC': 'Ala-pívot', 'C': 'Pívot'}
fiba = {}
for f in sorted(glob.glob(os.path.join(SRC, 'fiba', '*.json'))):
    season = os.path.basename(f).split('.')[0]
    d = json.load(open(f))
    teams = {t['tid']: t.get('name') or t.get('region') for t in d['teams']}
    for p in d['players']:
        if p.get('tid', -1) < 0:
            continue
        nm = (p.get('name') or f"{p.get('firstName', '')} {p.get('lastName', '')}").strip()
        ctry = es_country(teams.get(p['tid'], ''))
        e = fiba.setdefault((nm, ctry), {'pos': POSF.get(p.get('pos', ''), ''), 'h': f"{p['hgt'] * 0.0254:.2f}".replace('.', ',') if p.get('hgt') else '',
                                         'by': (p.get('born') or {}).get('year', ''), 'seasons': set()})
        e['seasons'].add('2026' if season == 'Latest' else season[:4])
fiba_rows = [[n, c, e['pos'], e['h'], str(e['by']), ','.join(sorted(e['seasons']))] for (n, c), e in fiba.items()]
json.dump(fiba_rows, open(os.path.join(OUT, 'fiba.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('selecciones FIBA', len(fiba_rows))

# ---------- NBA y WNBA actuales con país de nacimiento (ESPN vía sportsdataverse) ----------
POSE = {'Guard': 'Escolta', 'Point Guard': 'Base', 'Shooting Guard': 'Escolta', 'Forward': 'Alero', 'Small Forward': 'Alero', 'Power Forward': 'Ala-pívot', 'Center': 'Pívot'}
espn = {}
for f in sorted(glob.glob(os.path.join(SRC, 'espn', '*.csv'))):
    lg = os.path.basename(f).split('_')[0]
    for r in pd.read_csv(f).itertuples():
        m = re.match(r"(\d+)' (\d+)", str(r.height))
        espn[(r.full_name, lg)] = [r.full_name, es_country(str(r.birth_place_country)), POSE.get(str(r.position_name), ''),
                                   f'{(int(m.group(1)) * 12 + int(m.group(2))) * 0.0254:.2f}'.replace('.', ',') if m else '',
                                   str(r.team_display_name), 'F' if lg == 'wnba' else 'M', str(r.date_of_birth)[:4]]
json.dump(list(espn.values()), open(os.path.join(OUT, 'espn_rosters.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('NBA/WNBA actuales', len(espn))

# ---------- Fútbol: planteles por temporada (footballcsv/cache.footballsquads) ----------
#   y todos los jugadores de la historia de cada club (NazeemNato/The-Football-Data, datos de worldfootball.net)
import unicodedata
def nkey(s):
    s = unicodedata.normalize('NFD', s); s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z ]', '', s.lower()).strip()

FIFA = {r.team_code: r.team_name for r in sq.drop_duplicates('team_code').itertuples()}
FIFA.update({'USA': 'United States', 'KSA': 'Saudi Arabia', 'CIV': "Cote d'Ivoire", 'COD': 'DR Congo', 'CPV': 'Cape Verde', 'GAM': 'The Gambia',
             'GUI': 'Guinea', 'BFA': 'Burkina Faso', 'EQG': 'Equatorial Guinea', 'GAB': 'Gabon', 'MAD': 'Madagascar', 'MTN': 'Mauritania', 'SLE': 'Sierra Leone',
             'KOS': 'Kosovo', 'MNE': 'Montenegro', 'MKD': 'North Macedonia', 'LUX': 'Luxembourg', 'FIN': 'Finland', 'ISL': 'Iceland', 'ALB': 'Albania',
             'GEO': 'Georgia', 'ARM': 'Armenia', 'AZE': 'Azerbaijan', 'BLR': 'Belarus', 'LTU': 'Lithuania', 'LVA': 'Latvia', 'EST': 'Estonia', 'CYP': 'Cyprus',
             'MLT': 'Malta', 'FRO': 'Faroe Islands', 'VEN': 'Venezuela', 'BOL': 'Bolivia', 'GUA': 'Guatemala', 'CUW': 'Curacao', 'SUR': 'Suriname',
             'UZB': 'Uzbekistan', 'KAZ': 'Kazakhstan', 'SYR': 'Syria', 'JOR': 'Jordan', 'LBN': 'Lebanon', 'THA': 'Thailand', 'VIE': 'Vietnam', 'PHI': 'Philippines',
             'IND': 'India', 'ZIM': 'Zimbabwe', 'NAM': 'Namibia', 'MOZ': 'Mozambique', 'UGA': 'Uganda', 'KEN': 'Kenya', 'TAN': 'Tanzania', 'SUD': 'Sudan',
             'LBY': 'Libya', 'BEN': 'Benin', 'MLI': 'Mali', 'NIG': 'Niger', 'GNB': 'Guinea-Bissau', 'COM': 'Comoros', 'RWA': 'Rwanda', 'BDI': 'Burundi', 'ZAM': 'Zambia',
             'MWI': 'Malawi', 'ANG': 'Angola', 'CGO': 'Congo', 'CTA': 'Central African Republic', 'ETH': 'Ethiopia', 'SVN': 'Slovenia', 'SVK': 'Slovakia',
             'BIH': 'Bosnia and Herzegovina', 'SRB': 'Serbia', 'CRO': 'Croatia', 'CZE': 'Czech Republic', 'RUS': 'Russia', 'UKR': 'Ukraine', 'MDA': 'Moldova',
             'NIR': 'Northern Ireland', 'IRL': 'Ireland', 'WAL': 'Wales', 'SCO': 'Scotland', 'ENG': 'England', 'GRN': 'Grenada', 'JAM': 'Jamaica', 'TRI': 'Trinidad and Tobago',
             'HAI': 'Haiti', 'PAN': 'Panama', 'HON': 'Honduras', 'SLV': 'El Salvador', 'NCA': 'Nicaragua', 'CAN': 'Canada', 'NZL': 'New Zealand', 'CHN': 'China'})
LEAGUE_CTRY = {'arg': 'Argentina', 'brazil': 'Brazil', 'chile': 'Chile', 'colombia': 'Colombia', 'uruguay': 'Uruguay', 'mexico': 'Mexico'}
LOW = {'eng/conf', 'eng/confnat', 'eng/confprem', 'eng/d1', 'eng/d2', 'eng/d3', 'eng/flcham', 'eng/flone', 'eng/fltwo', 'eng/national',
       'france/ligue2', 'ger/bundes2', 'italy/serieb', 'spain/laliga2', 'spain/segunda'}
POSS = {'G': 'ARQ', 'D': 'DEF', 'M': 'MED', 'F': 'DEL'}


def height(s):
    s = s.strip()
    m = re.match(r'(\d)\.(\d\d)$', s)
    if m:
        return f'{m.group(1)},{m.group(2)}'
    m = re.match(r"(\d)'(\d+)", s)
    if m:
        return f'{(int(m.group(1)) * 12 + int(m.group(2))) * 0.0254:.2f}'.replace('.', ',')
    return ''


def season_year(s):
    m = re.findall(r'(\d{4})', s)
    return int(m[-1]) if m else 0


FSQ = os.path.join(SRC, 'fsq')
squad = {}
for f in glob.glob(os.path.join(FSQ, '*', '*', '*', '*.txt')) + glob.glob(os.path.join(FSQ, 'national', '*', '*', '*.txt')):
    rel = os.path.relpath(f, FSQ).split(os.sep)
    nat_t = rel[0] == 'national'
    if not nat_t and f'{rel[0]}/{rel[2]}' in LOW:
        continue
    lines = open(f, encoding='utf-8', errors='replace').read().splitlines()
    if len(lines) < 4 or not lines[0].startswith('='):
        continue
    title = lines[0].strip('= ').strip()
    team, comp = (title.split(' - ', 1) + [''])[:2]
    women = 'Women' in comp or rel[2:3] == ['wsl']
    year = season_year(rel[1] if not nat_t else rel[2])
    hdr = [h.strip() for h in lines[2].split(',')]
    for l in lines[3:]:
        p = [x.strip() for x in l.split(',')]
        if len(p) < 4:
            continue
        d = dict(zip(hdr, p))
        name = (d.get('Name') or d.get('Namea') or '').strip()
        if len(name) < 3:
            continue
        ctry = FIFA.get(d.get('Nat', ''), '') if d.get('Nat') else (team if nat_t else LEAGUE_CTRY.get(rel[0], ''))
        dob = d.get('Date of Birth', '')
        yy = dob[-2:] if re.match(r'\d\d-\d\d-\d\d', dob) else ''
        by = (2000 + int(yy) if 2000 + int(yy) <= year - 15 else 1900 + int(yy)) if yy else 0
        k = (nkey(name), by)
        e = squad.setdefault(k, {'n': name, 'c': ctry, 'p': POSS.get(d.get('Pos', '')[:1], ''), 'h': height(d.get('Height', '')), 'by': by,
                                 'clubs': [], 'y1': year, 'y2': year, 'nt': [], 'g': 'F' if women else 'M', 'seasons': 0})
        if not e['c'] and ctry:
            e['c'] = ctry
        if nat_t:
            e['nt'].append(re.sub(r'\s*\d{4}$', '', comp.replace('FIFA ', '').replace('UEFA ', '')).replace('World Cup', 'Mundial').replace('European Championships', 'Eurocopa').replace('European Championship', 'Eurocopa').replace('Africa Cup of Nations', 'Copa Africana').replace('African Cup of Nations', 'Copa Africana').replace('Confederations Cup', 'Copa Confederaciones') + f' {year}')
            if not e['c']:
                e['c'] = team
        else:
            e['seasons'] += 1
            if team not in e['clubs']:
                e['clubs'].append(team)
        e['y1'] = min(e['y1'], year); e['y2'] = max(e['y2'], year)
fsq_rows = []
for e in squad.values():
    if not (e['nt'] or e['c'] == 'Argentina' or e['seasons'] >= 4):
        continue
    fsq_rows.append([e['n'], es_country(e['c']), e['p'], e['h'], e['by'], ';'.join(e['clubs'][-10:]), e['y1'], e['y2'], ';'.join(sorted(set(e['nt']))), e['g']])
json.dump(fsq_rows, open(os.path.join(OUT, 'squads.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('planteles por temporada', len(fsq_rows))

# Historia completa de clubes (argentinos, grandes de Sudamérica y de Europa)
def fix(s):
    try:
        return s.encode('latin1').decode('utf8')
    except Exception:
        return s


ARC = [nkey(c['name']) for c in json.load(open(os.path.join(OUT, 'ar_clubs.json'))) if c['sport'] == 'futbol']
BIG = ['real madrid', 'barcelona', 'atletico madrid', 'sevilla', 'valencia', 'villarreal', 'athletic', 'manchester united', 'manchester city', 'liverpool',
       'chelsea', 'arsenal', 'tottenham', 'juventus', 'ac milan', 'inter', 'as roma', 'lazio', 'napoli', 'fiorentina', 'bayern', 'dortmund', 'schalke', 'hamburger',
       'werder', 'paris', 'marseille', 'lyon', 'monaco', 'ajax', 'psv', 'feyenoord', 'benfica', 'porto', 'sporting', 'celtic', 'rangers', 'galatasaray', 'fenerbahce',
       'besiktas', 'anderlecht', 'olympiacos', 'panathinaikos', 'dynamo kyiv', 'shakhtar', 'spartak', 'cska', 'zenit', 'red star', 'partizan', 'sampdoria', 'torino',
       'genoa', 'parma', 'atalanta', 'bologna', 'udinese']
SUDC = ['penarol', 'nacional', 'flamengo', 'fluminense', 'vasco', 'botafogo', 'corinthians', 'palmeiras', 'sao paulo', 'santos', 'gremio', 'internacional',
        'cruzeiro', 'atletico mineiro', 'colo colo', 'universidad de chile', 'universidad catolica', 'olimpia', 'cerro porteno', 'atletico nacional',
        'millonarios', 'america de cali', 'liga de quito', 'barcelona sc', 'sporting cristal', 'alianza lima', 'universitario']
TPOS = {'Goalkeeper': 'ARQ', 'Defender': 'DEF', 'Midfielder': 'MED', 'Forward': 'DEL'}
hist = {}
for dname in glob.glob(os.path.join(SRC, 'tfd', '*', '*')):
    grp = os.path.basename(os.path.dirname(dname))
    club = re.sub(r'\s+All.*$', '', fix(os.path.basename(dname))).replace('-', ' ').strip()
    ck = nkey(club)
    if ck.endswith(' ii') or ck.startswith('squad of'):
        continue
    is_ar = 'Conmebol' in grp and any(ck == a or (len(a) > 5 and a in ck) for a in ARC)
    ok = is_ar or ('Conmebol' in grp and any(ck == s or ck.startswith(s) for s in SUDC)) or any(ck == b or b in ck for b in BIG)
    if not ok:
        continue
    for f in (glob.glob(os.path.join(dname, '*.csv')) if os.path.isdir(dname) else [dname]):
        for i, l in enumerate(open(f, encoding='utf-8', errors='replace')):
            if i == 0:
                continue
            p = fix(l.rstrip('\n')).split(',')
            if len(p) < 4 or not p[0]:
                continue
            by = int(p[3][-4:]) if p[3][-4:].isdigit() else 0
            e = hist.setdefault((nkey(p[0]), by), {'n': p[0].strip(), 'c': p[1].strip(), 'p': TPOS.get(p[2].strip(), ''), 'by': by, 'clubs': []})
            if club not in e['clubs']:
                e['clubs'].append(club)
hist_rows = [[e['n'], es_country(e['c']), e['p'], e['by'], ';'.join(e['clubs'][:10])] for e in hist.values()]
json.dump(hist_rows, open(os.path.join(OUT, 'club_history.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('historia de clubes', len(hist_rows))

# ---------- Básquet: base de jugadores registrados en FIBA (~96.000, 199 países) ----------
#   github.com/DuuDyx/FIBA-Federa-o-Internacional-de-Basquetebol (dataset/jogadores.dat, scraping de fiba.basketball)
NOC = {}
for line in open(os.path.join(SRC, 'noc.csv'), encoding='utf-8'):
    p = line.strip().split(',')
    if len(p) >= 2 and len(p[0]) == 3:
        NOC[p[0]] = p[1]
NOC.update({'GER': 'Germany', 'USA': 'United States', 'GBR': 'United Kingdom', 'KOR': 'South Korea', 'TPE': 'Taiwan', 'HKG': 'Hong Kong', 'MAC': 'Macao',
            'BOL': 'Bolivia', 'MKD': 'North Macedonia', 'CIV': "Cote d'Ivoire", 'COD': 'DR Congo', 'CGO': 'Congo', 'SWZ': 'Eswatini', 'ENG': 'England', 'SCO': 'Scotland', 'WAL': 'Wales'})
# Género por nombre de pila, aprendido de bases que sí lo tienen (Olimpíadas, Mundiales, NBA/WNBA)
fn = defaultdict(lambda: [0, 0])
for e in wc.values():
    fn[nkey(e['n']).split(' ')[0]][e['g'] == 'F'] += 1
for r in json.load(open(os.path.join(OUT, 'olymp.json'))):
    if r[0]:
        fn[nkey(r[0]).split(' ')[0]][r[3] == 'F'] += 1
for r in espn.values():
    fn[nkey(r[0]).split(' ')[0]][r[5] == 'F'] += 1
for r in tm_rows:
    fn[nkey(r[0]).split(' ')[0]][0] += 1


def gender(name):
    first = nkey(name).split(' ')[0]
    m, f = fn.get(first, (0, 0))
    if m + f == 0:  # nombre desconocido: terminaciones típicamente femeninas
        return 'F' if re.search(r'(a|ia|ie|ine|ette|elle|anne|een|ynn)$', first) else 'M'
    return 'F' if f >= 1 and f > 2 * m else 'M'


MON = {m: i for i, m in enumerate(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], 1)}
fiba_all = []
for line in open(os.path.join(SRC, 'bb', 'FIBA-Federa-o-Internacional-de-Basquetebol', 'dataset', 'jogadores.dat'), encoding='utf-8', errors='replace'):
    p = line.rstrip('\n').split('|')
    if len(p) < 6 or len(p[0]) < 3:
        continue
    name, dob, hcm, _, team, nat = p[:6]
    by = int(dob[-4:]) if dob[-4:].isdigit() else 0
    h = f'{int(hcm) / 100:.2f}'.replace('.', ',') if hcm.isdigit() and 150 < int(hcm) < 240 else ''
    ctry = es_country(NOC.get(nat, nat)) if nat else ''
    sel = es_country(NOC.get(team, team)) if team and team != nat else ''
    fiba_all.append([name.strip(), ctry, h, by, gender(name), sel])
json.dump(fiba_all, open(os.path.join(OUT, 'fiba_registry.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('registro FIBA', len(fiba_all), 'mujeres estimadas', sum(1 for r in fiba_all if r[4] == 'F'))

# ---------- Básquet: 49 ligas del mundo 1999-2020 (jacobbaruch/NBA_data_scraping_and_analysis, datos de RealGM) ----------
LG = {'NBA': 'NBA', 'Eurocup': 'EuroCup', 'Euroleague': 'EuroLiga', 'Spanish-ACB': 'Liga ACB', 'Australian-NBL': 'NBL Australia', 'German-BBL': 'BBL Alemania',
      'Italian-Lega-Basket-Serie-A': 'Serie A Italia', 'French-Jeep-Elite': 'Pro A Francia', 'Chinese-CBA': 'CBA China', 'FIBA-Europe-Cup': 'FIBA Europe Cup',
      'Argentinian-Liga-A': 'Liga Nacional (ARG)', 'Brazilian-NBB': 'NBB Brasil', 'Turkish-BSL': 'BSL Turquía', 'Greek-HEBA-A1': 'A1 Grecia', 'Mexican-LNBP': 'LNBP México',
      'Israeli-BSL': 'Liga de Israel', 'Japanese-BLeague': 'B.League Japón', 'South-Korean-KBL': 'KBL Corea'}
lg = pd.read_csv(os.path.join(SRC, 'bb', 'NBA_data_scraping_and_analysis', 'Basketball Players Statistics per Season', 'players_stats_by_season_full_details.csv'))
leagues_rows = {}
for r in lg.itertuples():
    e = leagues_rows.setdefault(r.Player, {'c': str(r.nationality), 'h': r.height_cm, 'by': r.birth_year, 'lg': [], 'y1': 9999, 'y2': 0})
    name_lg = LG.get(r.League, r.League.replace('-', ' '))
    if name_lg not in e['lg']:
        e['lg'].append(name_lg)
    y = int(str(r.Season)[:4]); e['y1'] = min(e['y1'], y); e['y2'] = max(e['y2'], y + 1)
lrows = []
for n, e in leagues_rows.items():
    h = f'{e["h"] / 100:.2f}'.replace('.', ',') if e['h'] == e['h'] and e['h'] else ''
    by = int(e['by']) if e['by'] == e['by'] and e['by'] else 0
    lrows.append([n, es_country(e['c'].split(',')[0].split(' / ')[0].strip()) if e['c'] != 'nan' else '', h, by, ';'.join(e['lg']), e['y1'], e['y2']])
json.dump(lrows, open(os.path.join(OUT, 'basket_leagues.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('49 ligas', len(lrows))
