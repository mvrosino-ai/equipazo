#!/usr/bin/env python3
"""Arma los archivos de datos de Equipazo (public/data/*.json) a partir de las fuentes en scripts/sources.

Fuentes:
  curated.json            jugadores cargados a mano (con títulos, clubes, pie hábil, etc.)
  arg_futbol_seleccion.txt   todos los jugadores de la Selección Argentina (Wikipedia)
  lpf_2026.txt            planteles 2026 de la Liga Profesional (Wikipedia, 27 de 30 clubes)
  lnb_2026_27.txt         planteles 2026/27 de la Liga Nacional de Básquet (La Capital MdP)
  lnb_hist.txt            figuras históricas de la Liga Nacional (Wikipedia)
  olymp.json              jugadores olímpicos de deportes de equipo (Olympedia)
  ar_clubs.json           censo de clubes argentinos por liga (fútbol y básquet)
  clubs_ff.json           clubes de fútbol del mundo (openfootball)

Uso:  python3 scripts/build_data.py
"""
import json, os, re, unicodedata
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'sources')
OUT = os.path.join(HERE, '..', 'public', 'data')
os.makedirs(OUT, exist_ok=True)


def norm(s):
    s = unicodedata.normalize('NFD', s)
    s = ''.join(ch for ch in s if unicodedata.category(ch) != 'Mn')
    return re.sub(r'[^a-z ]', '', s.lower()).strip()


def era(year):
    return str(int(year) // 10 * 10)


NAT = {'ARG': 'Argentina', 'URU': 'Uruguay', 'COL': 'Colombia', 'PAR': 'Paraguay', 'CHI': 'Chile', 'USA': 'EE.UU.',
       'SYR': 'Siria', 'ECU': 'Ecuador', 'SUI': 'Suiza', 'IRL': 'Irlanda', 'JPN': 'Japón', 'ARM': 'Armenia', 'ITA': 'Italia',
       'Syria': 'Siria', 'Brazil': 'Brasil', 'Armenia': 'Armenia', 'Puerto Rico': 'Puerto Rico'}
POS_F = {'GK': 'ARQ', 'DF': 'DEF', 'MF': 'MED', 'FW': 'DEL'}

curated = json.load(open(os.path.join(SRC, 'curated.json')))
maps = curated['maps']


class Book:
    def __init__(self, sport):
        self.sport = sport
        self.items = []
        self.by_name = {}

    def find(self, name):
        return self.by_name.get(norm(name))

    def add(self, p, merge=True):
        k = norm(p['n'])
        if merge and k in self.by_name:
            return self.by_name[k]
        self.items.append(p)
        self.by_name.setdefault(k, p)
        return p


def base(n, c, pos='', h='', a='', pr=None, e='2020', price=6, t=None, g='M', **x):
    p = {'n': n, 'c': c, 'p': pos, 'h': h, 'a': a, 'pr': pr or [], 'e': e, '$': price, 't': t or [], 'g': g}
    x = {k: v for k, v in x.items() if v not in (None, '', [], 0)}
    if x:
        p['x'] = x
    return p


def merge_into(dst, src):
    for k in ('p', 'h', 'a', 'c'):
        if not dst.get(k) and src.get(k):
            dst[k] = src[k]
    if src.get('pr'):
        dst['pr'] = list(dict.fromkeys(dst.get('pr', []) + src['pr']))
    if src.get('x'):
        dst.setdefault('x', {}).update({k: v for k, v in src['x'].items() if k not in dst.get('x', {})})
    srcs = set(filter(None, (dst.get('x', {}).get('src', '') + ',' + src.get('x', {}).get('src', '')).split(',')))
    if srcs:
        dst.setdefault('x', {})['src'] = ','.join(sorted(srcs))


books = {'futbol': Book('futbol'), 'basket': Book('basket')}

# 1. Curated
for sp in ('futbol', 'basket'):
    for q in curated[sp]:
        x = {'src': 'manual'}
        if sp == 'futbol' and q['n'] in maps['LEFT']:
            x['foot'] = 'Zurdo'
        elif sp == 'futbol' and q['n'] in maps['RIGHT']:
            x['foot'] = 'Diestro'
        if q['n'] in maps['NUM']:
            x['num'] = maps['NUM'][q['n']]
        if q['n'] in maps['NOTE']:
            x['note'] = maps['NOTE'][q['n']]
        p = base(q['n'], q['c'], q['p'], q['h'], q['a'], q['pr'], q['e'], q['$'], q['t'], q['g'], **x)
        books[sp].add(p, merge=False)

# 2. Selección Argentina (fútbol)
fb = books['futbol']
for line in open(os.path.join(SRC, 'arg_futbol_seleccion.txt'), encoding='utf-8'):
    name, caps, goals, y1, y2 = line.strip().split('|')
    caps, goals, y1, y2 = int(caps), int(goals), int(y1), int(y2)
    x = {'caps': caps, 'goals': goals, 'nt': f'{y1}–{y2}' if y1 != y2 else str(y1), 'src': 'seleccion'}
    ex = fb.find(name)
    if ex and (ex['c'] == 'Argentina'):
        ex.setdefault('x', {}).update({k: v for k, v in x.items() if k != 'src'})
        merge_into(ex, {'x': {'src': 'seleccion'}})
        continue
    price = min(22, 5 + caps // 8 + goals // 6)
    fb.add(base(name, 'Argentina', '', '', 'R' if y2 < 2015 else '', [], era((y1 + y2) // 2), price, [], 'M', **x), merge=False)

# 3. Liga Profesional 2026
club = coach = None
for line in open(os.path.join(SRC, 'lpf_2026.txt'), encoding='utf-8'):
    line = line.strip()
    if not line:
        continue
    if line.startswith('#'):
        club, coach = line[1:].split('|')
        fb.add(base(coach, 'Argentina', 'DT', '', club, [], '2020', 7, [], 'M', src='lpf2026', league='Liga Profesional'), merge=False)
        continue
    name, pos, nat = line.split('|')
    nat = NAT.get(nat, nat)
    pos = POS_F.get(pos, pos)
    ex = fb.find(name)
    if ex and (ex.get('x', {}).get('nt', '9999')[-4:] >= '2015' or 'manual' in ex.get('x', {}).get('src', '')) and ex['c'] == nat:
        ex['a'] = club
        if not ex['p']:
            ex['p'] = pos
        merge_into(ex, {'x': {'src': 'lpf2026'}})
        continue
    fb.add(base(name, nat, pos, '', club, [], '2020', 6, [], 'M', src='lpf2026', league='Liga Profesional'), merge=False)

# 4. Liga Nacional de Básquet 2026/27 + históricos
bb = books['basket']
# Liga Argentina 2026/27 (segunda división): planteles completos
LLA_POS = {'base': 'Base', 'escolta': 'Escolta', 'alero': 'Alero', 'ala pivote': 'Ala-pívot', 'pivote': 'Pívot', 'pivot': 'Pívot'}
LLA_NAT = {'EEUU': 'EE.UU.', 'Brasil': 'Brasil', 'Paraguay': 'Paraguay', 'Colombia': 'Colombia', 'Ecuador': 'Ecuador', 'Chile': 'Chile', 'Venezuela': 'Venezuela', 'Cuba': 'Cuba', 'Perú': 'Perú', 'México': 'México', 'Costa Rica': 'Costa Rica', 'Canadá': 'Canadá', 'Panamá': 'Panamá', 'España': 'España', 'Israel': 'Israel'}
_bclubs = [c for c in json.load(open(os.path.join(OUT, 'clubs.json'), encoding='utf-8')) if c['sport'] == 'basket'] if os.path.exists(os.path.join(OUT, 'clubs.json')) else []
_STOP = {'club', 'atletico', 'ca', 'cs', 'fc', 'cd', 'de', 'del', 'la', 'el', 'y', 'social', 'deportivo', 'sportivo', 'and', 'the', 'basket', 'bbc', 'sc', 'cf'}
def _ckey(s):  # igual que clubKey() de la app
    s = unicodedata.normalize('NFD', s)
    s = re.sub(r'[\u0300-\u036f]', '', s).lower()
    s = re.sub(r'[^a-z0-9 ]', ' ', s)
    return ' '.join(w for w in s.split() if w not in _STOP)
def lla_club(name, city):
    cities = {c.get('city', '') for c in _bclubs if _ckey(c['name']) == _ckey(name)}
    m = next((c for c in _bclubs if c['name'] == name and (not city or city in c.get('city', ''))), None)
    if m and len(cities) > 1 and m.get('city'):
        return f"{name} ({m['city']})"
    return name
def is_minor(dob):
  # dd/mm/aa o dd/mm/aaaa; sin fecha -> no se puede asegurar que sea mayor
  import datetime
  m = re.match(r'^\s*(\d{1,2})/(\d{1,2})/(\d{2}|\d{4})\s*$', dob or '')
  if not m: return False if (dob or '').strip() == '' and REQUIRE_DOB is False else True
  d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
  if y < 100: y = 2000 + y if 2000 + y <= datetime.date.today().year else 1900 + y
  t = datetime.date.today()
  age = t.year - y - ((t.month, t.day) < (mo, d))
  return age < 18

REQUIRE_DOB = False  # en LNB/LLA hay DTs y algunos sin fecha: se aceptan; en Liga Federal se exige

def load_roster(fname, srctag, league):
  club = ''
  added = set()
  for line in open(os.path.join(SRC, fname), encoding='utf-8'):
      line = line.rstrip('\n')
      if not line or line.startswith('#'):
          continue
      if line.startswith('@'):
          h = line[1:].split('|')
          club = lla_club(h[0], h[1] if len(h) > 1 else '')
          continue
      f = line.split('|')
      if f[0] == 'DT':
          bb.add(base(f[1], 'Argentina', 'DT', '', club, [], '2020', 6, [], 'M', src=srctag, league=league), merge=False)
          continue
      name, marks, dob, place, h, pos = (f + [''] * 6)[:6]
      if is_minor(dob):  # nunca menores de edad
          continue
      mc = re.search(r'\(([^)]+)\)\s*$', place)
      nat = LLA_NAT.get(mc.group(1), mc.group(1)) if mc else 'Argentina'
      pos = LLA_POS.get(pos.strip().lower(), pos.strip())
      h = h.replace('.', ',').strip()
      yy = dob[-2:]
      year = (2000 + int(yy)) if yy.isdigit() and 2000 + int(yy) <= 2012 else (1900 + int(yy) if yy.isdigit() else '')
      born = ' · '.join(str(v) for v in (year, re.sub(r'\s*\([^)]*\)\s*$', '', place)) if v)
      tags = [t.strip() for t in marks.split(',') if t.strip()]
      note = 'Juvenil' if 'J' in tags else ('Sub-21' if 'U21' in tags or '21' in tags else '')
      ex = bb.find(name)
      if ex and ex['c'] == nat and id(ex) not in added:
          added.add(id(ex))
          ex['a'] = club
          if not ex.get('h') and h: ex['h'] = h
          if not ex.get('p'): ex['p'] = pos
          merge_into(ex, {'x': {'src': srctag, 'born': born}})
          continue
      bb.add(base(name, nat, pos, h, club, [], '2020', 5 if note else 6, [], 'M', src=srctag, league=league, born=born, note=note), merge=False)

load_roster('lnb_2026_27_full.txt', 'lnb2026', 'Liga Nacional')
load_roster('lla_2026_27.txt', 'lla2026', 'Liga Argentina')

# Liga Federal 2026 (CAB): se convierte del formato crudo al de planteles. Solo mayores.
def lfb_convert():
  import unicodedata
  raw = open(os.path.join(SRC, 'lfb_2026_raw.txt'), encoding='utf-8').read().split('\n')
  ti, ri = raw.index('TEAMS'), raw.index('ROWS')
  teams = [t for t in raw[ti + 1:ri] if t.strip()]
  ABBR = {'ATL.': 'Atlético', 'SP.': 'Sportivo', 'DEP.': 'Deportivo', 'JRS.': 'Juniors', 'PTE.': 'Presidente', 'ASOC.': 'Asociación', 'GRAL.': 'General'}
  SMALL = {'de', 'del', 'la', 'y', 'el', 'los', 'da', 'das', 'di', 'von', 'van'}
  def tc(t):
    out = []
    for i, w in enumerate(t.split()):
      if w in ABBR: out.append(ABBR[w]); continue
      lw = w.lower()
      out.append(lw if (i and lw in SMALL) else ('-'.join(x[:1].upper() + x[1:] for x in lw.split('-'))))
    s = ' '.join(out)
    return re.sub(r"(['’])([a-z])", lambda m: m.group(1) + m.group(2).upper(), s)
  KEEP_UP = {'APV', 'CEPA', 'GEVP', 'CASA'}
  lines = ['# generado desde lfb_2026_raw.txt']
  by = {}
  for r in raw[ri + 1:]:
    if not r.strip(): continue
    i, name, dob = r.split('|')
    by.setdefault(int(i), []).append((name, dob))
  parsed = []
  for t in teams:
    m = re.match(r'^(.*?)\s*\((.*)\)\s*$', t)
    club, city = (m.group(1), m.group(2)) if m else (t, '')
    parsed.append((club if club in KEEP_UP else tc(club), tc(city) if city else ''))
  from collections import Counter
  dup = Counter(_ckey(c) for c, _ in parsed)
  for i, (club, city) in enumerate(parsed):
    ccities = {c.get('city', '') for c in _bclubs if _ckey(c['name']) == _ckey(club) and c.get('city')}
    if city and (dup[_ckey(club)] > 1 or len(ccities) > 1):
      ck = _ckey(city)
      best = next((c for c in ccities if _ckey(c).startswith(ck) or ck.startswith(_ckey(c))), city)
      lines.append(f'@{club} ({best})')
    else:
      lines.append('@' + club + ('|' + city if city else ''))
    for name, dob in by.get(i, []):
      last, _, first = name.partition(',')
      first = first.strip().split()
      full = tc(((first[0] + ' ') if first else '') + last.strip())
      lines.append(f'{full}||{dob}|||')
  open(os.path.join(SRC, 'lfb_2026.txt'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
lfb_convert()
load_roster('lfb_2026.txt', 'lfb2026', 'Liga Federal')

for line in open(os.path.join(SRC, 'lnb_hist.txt'), encoding='utf-8'):
    name, nat, clubs, e = line.strip().split('|')
    ex = bb.find(name)
    if ex:
        merge_into(ex, {'pr': [c for c in clubs.split(';') if c], 'x': {'src': 'lnbhist'}})
        continue
    bb.add(base(name, nat, '', '', 'R' if int(e) < 2020 else '', [c for c in clubs.split(';') if c], e, 9, [], 'M', src='lnbhist', league='Liga Nacional'), merge=False)

# 5. Olympedia (fútbol y básquet)
for name, country, sp, g, h, e, medals, games, by, bc in json.load(open(os.path.join(SRC, 'olymp.json'))):
    if sp not in books:
        continue
    book = books[sp]
    titles = [m.replace('Plata olímpico', 'Plata olímpica') for m in medals.split(';')] if medals else []
    ex = book.find(name)
    if ex and ex['g'] == g and (ex['c'] == country or not ex['c']):
        if not ex['h'] and h:
            ex['h'] = h
        x = ex.setdefault('x', {})
        x.setdefault('games', games)
        if by or bc:
            x.setdefault('born', ' · '.join(filter(None, [by, bc])))
        if not any('límpic' in t for t in ex['t']):
            ex['t'] = ex['t'] + titles
        merge_into(ex, {'x': {'src': 'olympedia'}})
        continue
    gold = sum(1 for t in titles if t.startswith('Oro'))
    price = min(20, 5 + gold * 4 + (len(titles) - gold) * 2 + len(games.split(',')))
    book.add(base(name, country, '', h, 'R' if int(games.split(',')[-1]) < 2016 else '', [], e, price, titles, g,
                  games=games, born=' · '.join(filter(None, [by, bc])), src='olympedia'), merge=False)

def same_person(ex, country, g='M'):
    return ex is not None and ex['g'] == g and (not ex['c'] or not country or ex['c'] == country)


def opt(name):
    p = os.path.join(SRC, name)
    return json.load(open(p)) if os.path.exists(p) else []


# 6. Mundiales (masculino y femenino) — jfjelstul/worldcup
for name, country, pos, g, years, titles, born in opt('worldcup.json'):
    ys = [int(y) for y in years.split(',')]
    t = [x for x in titles.split(';') if x]
    x = {'wc': years.replace(',', ', '), 'src': 'mundiales'}
    if born:
        x['born'] = born
    ex = fb.find(name)
    if same_person(ex, country, g):
        if not ex['p']:
            ex['p'] = pos
        has = lambda z: any(z[-4:] in y and 'Mundial' in y for y in ex['t'])
        ex['t'] = ex['t'] + [z for z in t if z not in ex['t'] and not has(z)]
        ex.setdefault('x', {}).setdefault('wc', x['wc'])
        merge_into(ex, {'x': {'src': 'mundiales'}})
        continue
    price = min(22, 6 + 2 * len(ys) + 4 * len(t))
    fb.add(base(name, country, pos, '', 'R' if ys[-1] < 2014 else '', [], era((ys[0] + ys[-1]) // 2), price, t, g, **x), merge=False)

# 7. Transfermarkt — jugadores de todo el mundo (actuales e históricos desde ~2004)
for name, country, pos, h, act, prev, e, price, foot, born, peak in opt('transfermarkt.json'):
    pr = [c for c in prev.split(';') if c]
    ex = fb.find(name)
    if same_person(ex, country):
        if not ex['p']:
            ex['p'] = pos
        if not ex['h']:
            ex['h'] = h
        if not ex['a'] and act:
            ex['a'] = act
        ex['$'] = max(ex['$'], price)
        merge_into(ex, {'pr': pr, 'x': {'foot': foot, 'born': born, 'src': 'tm'}})
        continue
    fb.add(base(name, country, pos, h, act, pr, e, price, [], 'M', foot=foot, born=born, src='tm'), merge=False)

# 8. NBA — todos los jugadores 1947-2018 + activos actuales (nba_api)
for name, country, pos, h, act, teams, e, price, span in opt('nba.json'):
    ex = bb.find(name)
    if same_person(ex, country):
        if not ex['p']:
            ex['p'] = pos
        if not ex['h']:
            ex['h'] = h
        merge_into(ex, {'pr': [c for c in teams.split(';') if c], 'x': {'nba': span, 'src': 'nba'}})
        continue
    bb.add(base(name, country, pos, h, act, [c for c in teams.split(';') if c], e, price, [], 'M', nba=span, src='nba'), merge=False)

# 9. NBA y WNBA actuales con país (ESPN) — completa a los activos sin país
for name, country, pos, h, team, g, by in opt('espn_rosters.json'):
    ex = bb.find(name)
    if same_person(ex, country, g):
        if not ex['c']:
            ex['c'] = country
        if not ex['p']:
            ex['p'] = pos
        if not ex['h']:
            ex['h'] = h
        if ex['a'] in ('', None):
            ex['a'] = team
        merge_into(ex, {'x': {'src': 'espn'}})
        continue
    bb.add(base(name, country, pos, h, team, [], '2020', 7, [], g, born=by if by.isdigit() else '', src='espn',
                league='WNBA' if g == 'F' else 'NBA'), merge=False)

# 10. Selecciones FIBA 2012-2026 (todas las confederaciones)
for name, country, pos, h, by, seasons in opt('fiba.json'):
    ys = seasons.split(',')
    ex = bb.find(name)
    x = {'fiba': f'{ys[0]}–{ys[-1]}' if len(ys) > 1 else ys[0], 'src': 'fiba'}
    if same_person(ex, country):
        if not ex['c']:
            ex['c'] = country
        if not ex['p']:
            ex['p'] = pos
        if not ex['h']:
            ex['h'] = h
        ex.setdefault('x', {}).setdefault('fiba', x['fiba'])
        merge_into(ex, {'x': {'src': 'fiba'}})
        continue
    bb.add(base(name, country, pos, h, '' if ys[-1] >= '2020' else 'R', [], '2020' if ys[-1] >= '2018' else '2010',
                min(14, 5 + len(ys)), [], 'M', born=by, **x), merge=False)

# 11. Clubes: historia de EuroLiga / Liga ACB (basketball-reference) y de clubes de la Liga Nacional (es.wikipedia)
def add_club_history(path, default_country, league_of):
    if not os.path.exists(path):
        return []
    league, season, seen = '', '', []
    for line in open(path, encoding='utf-8'):
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        if line.startswith('@'):
            league, season = line[1:].split('|')
            continue
        club, names = line.split(':', 1)
        club = club.strip()
        seen.append((club, league or league_of))
        for name in [n.strip() for n in names.split(';') if len(n.strip().split()) >= 2]:
            ex = bb.find(name)
            if ex and ex['g'] == 'M':
                if club != ex['a'] and club not in ex['pr']:
                    ex['pr'] = ex['pr'] + [club]
                merge_into(ex, {'x': {'src': 'clubes'}})
                continue
            e = era(int(season[:4]) + 1) if season else ''
            bb.add(base(name, default_country, '', '', 'R' if season and season < '2023' else '', [club], e, 6, [], 'M',
                        src='clubes', league=league or league_of), merge=False)
    return seen


def born_year(p):
    b = str(p.get('x', {}).get('born', ''))[:4]
    return int(b) if b.isdigit() else 0


def match(book, name, country, by, g='M'):
    ex = book.find(name)
    if ex is None or ex['g'] != g:
        return None
    eb = born_year(ex)
    if eb and by and abs(eb - by) > 1:
        return None
    if eb and by:
        return ex
    return ex if (not ex['c'] or not country or ex['c'] == country) else None


# 12. Fútbol: planteles por temporada de 35 ligas, Mundiales, Euros, Copa América y Copa Africana (footballsquads)
for name, country, pos, h, by, clubs_s, y1, y2, nts, g in opt('squads.json'):
    clubs = [c for c in clubs_s.split(';') if c]
    nt = [t for t in nts.split(';') if t]
    ex = match(fb, name, country, by, g)
    if ex:
        for k, v in (('p', pos), ('h', h), ('c', country)):
            if not ex[k] and v:
                ex[k] = v
        merge_into(ex, {'pr': [c for c in clubs if c != ex['a']], 'x': {'src': 'squads'}})
        if nt and 'torneos' not in ex.get('x', {}):
            ex['x']['torneos'] = ', '.join(nt[-6:])
        if by and not born_year(ex):
            ex['x']['born'] = str(by)
        continue
    act = clubs[-1] if y2 >= 2024 and clubs else ('R' if y2 < 2021 else '')
    price = min(18, 5 + len(clubs) // 2 + 2 * len(nt) + (y2 - y1) // 4)
    x = {'src': 'squads'}
    if by:
        x['born'] = str(by)
    if nt:
        x['torneos'] = ', '.join(nt[-6:])
    fb.add(base(name, country, pos, h, act, [c for c in clubs if c != act], era((y1 + y2) // 2), price, [], g, **x), merge=False)

# 13. Fútbol: todos los jugadores de la historia de clubes argentinos, grandes de Sudamérica y de Europa (worldfootball.net)
for name, country, pos, by, clubs_s in opt('club_history.json'):
    clubs = [c for c in clubs_s.split(';') if c]
    ex = match(fb, name, country, by)
    if ex:
        if not ex['p']:
            ex['p'] = pos
        merge_into(ex, {'pr': [c for c in clubs if c != ex['a'] and c not in ex['pr']], 'x': {'src': 'historia'}})
        if by and not born_year(ex):
            ex['x']['born'] = str(by)
        continue
    x = {'src': 'historia'}
    if by:
        x['born'] = str(by)
    fb.add(base(name, country, pos, '', 'R' if by and by < 1992 else '', clubs, era(by + 27) if by else '', 6, [], 'M', **x), merge=False)

# 14. Básquet: 49 ligas del mundo 1999-2020 (RealGM vía jacobbaruch)
for name, country, h, by, ligas, y1, y2 in opt('basket_leagues.json'):
    ex = match(bb, name, country, by)
    if ex:
        for k, v in (('h', h), ('c', country)):
            if not ex[k] and v:
                ex[k] = v
        ex.setdefault('x', {}).setdefault('ligas', ligas.replace(';', ', '))
        if by and not born_year(ex):
            ex['x']['born'] = str(by)
        merge_into(ex, {'x': {'src': 'ligas'}})
        continue
    x = {'src': 'ligas', 'ligas': ligas.replace(';', ', ')}
    if by:
        x['born'] = str(by)
    bb.add(base(name, country, '', h, '' if y2 >= 2020 else 'R', [], era((y1 + y2) // 2), 6, [], 'M', **x), merge=False)

# 15. Básquet: registro de jugadores y jugadoras FIBA de 199 países
for name, country, h, by, g, sel in opt('fiba_registry.json'):
    ex = match(bb, name, country, by, g)
    if ex:
        for k, v in (('h', h), ('c', country)):
            if not ex[k] and v:
                ex[k] = v
        if by and not born_year(ex):
            ex.setdefault('x', {})['born'] = str(by)
        merge_into(ex, {'x': {'src': 'registro'}})
        continue
    x = {'src': 'registro'}
    if by:
        x['born'] = str(by)
    if sel:
        x['note'] = f'Juega para la selección de {sel}'
    bb.add(base(name, country, '', h, 'R' if by and by < 1986 else '', [], era(by + 27) if by else '', 5, [], g, **x), merge=False)

euro_clubs = add_club_history(os.path.join(SRC, 'europa_clubes.txt'), '', '')
arg_hist = add_club_history(os.path.join(SRC, 'arg_basquet_clubes.txt'), '', 'Liga Nacional')

# Salida
CORE_SRC = {'manual', 'seleccion', 'lpf2026', 'lnb2026', 'lla2026', 'lnbhist', 'mundiales', 'tm', 'olympedia', 'nba', 'espn', 'fiba'}


def clean_prev(p):
    # "Independiente" + "Independiente del Valle" en la misma lista: queda solo el nombre largo
    pr = p['pr']
    p['pr'] = [c for c in pr if not any(o != c and o.startswith(c + ' ') for o in pr + [p['a'] or ''])]


def compact(items):
    strings, idx = [], {}

    def si(v):
        if v not in idx:
            idx[v] = len(strings); strings.append(v)
        return idx[v]
    rows = []
    for p in items:
        clean_prev(p)
        x = dict(p.get('x', {}))
        rows.append([p['n'], si(p['c']), p['p'], p['h'], si(p['a']), [si(c) for c in p['pr']], p['e'], p['$'], p['t'], p['g'], x or 0])
    return {'v': 2, 's': strings, 'r': rows}


import datetime
MAX_BORN = datetime.date.today().year - 18  # nacidos después: posibles menores
def adult(p):
    b = str(p.get('x', {}).get('born', ''))
    m = re.match(r'(\d{4})', b)
    if not m: return True
    return int(m.group(1)) < MAX_BORN  # el año límite se excluye entero por las dudas

PARTS = {}
for sp, book in books.items():
    before = len(book.items)
    items = [p for p in book.items if adult(p)]
    print(sp, 'menores excluidos:', before - len(items))
    TOP = {'manual', 'seleccion', 'lpf2026', 'lnb2026', 'lla2026', 'lfb2026', 'lnbhist'}
    def fame(p):
        s = set(p.get('x', {}).get('src', '').split(','))
        return (bool(TOP & s), bool(CORE_SRC & s), p['$'], len(p['t']))
    ranked = sorted(items, key=fame, reverse=True)
    core, extra = ranked[:12000], ranked[12000:]
    for f in os.listdir(OUT):  # borra partes viejas
        if f.startswith(f'players-{sp}'):
            os.remove(os.path.join(OUT, f))
    json.dump(compact(core), open(os.path.join(OUT, f'players-{sp}.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    # El resto en partes de ~12.000 jugadores (archivos chicos: GitHub web y móviles los manejan mejor)
    CH = 12000
    parts = [extra[i:i + CH] for i in range(0, len(extra), CH)]
    for i, part in enumerate(parts, 1):
        json.dump(compact(part), open(os.path.join(OUT, f'players-{sp}-{i}.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    PARTS[sp] = len(parts)
    print(sp, 'base', len(core), 'extra', len(extra))
    print(sp, len(items), Counter(p['g'] for p in items), Counter(p.get('x', {}).get('src', '?').split(',')[0] for p in items).most_common())

# Clubes
ar = json.load(open(os.path.join(SRC, 'ar_clubs.json')))
world = [{'name': n, 'city': city.replace(' › ', ', '), 'country': 'EE.UU.' if c == 'Estados Unidos' else c, 'sport': 'futbol', 'league': '', 'level': 9, 'g': 'M'}
         for n, c, city in json.load(open(os.path.join(SRC, 'clubs_ff.json'))) if c != 'Argentina']
for c in ar:
    c['country'] = 'Argentina'
ar_names = {norm(c['name']) for c in ar}
ar_ff = [{'name': n, 'city': city.replace(' › ', ', '), 'country': 'Argentina', 'sport': 'futbol', 'league': 'Otros clubes de Argentina', 'level': 8, 'g': 'M'}
         for n, c, city in json.load(open(os.path.join(SRC, 'clubs_ff.json'))) if c == 'Argentina' and norm(n) not in ar_names]
eu = {}
for club, league in euro_clubs:
    eu.setdefault(club, league)
euro_b = [{'name': c, 'city': '', 'country': 'Europa', 'sport': 'basket', 'league': l, 'level': 9, 'g': 'M'} for c, l in eu.items()]
ar_b_names = {norm(c['name']) for c in ar if c['sport'] == 'basket'}
ar_hist_b = [{'name': c, 'city': '', 'country': 'Argentina', 'sport': 'basket', 'league': 'Históricos de la Liga Nacional', 'level': 4, 'g': 'M'}
             for c, _ in arg_hist if norm(c.split(' (')[0]) not in ar_b_names]
clubs = ar + ar_hist_b + ar_ff + world + euro_b
json.dump(clubs, open(os.path.join(OUT, 'clubs.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('clubs', len(clubs), Counter(c['country'] == 'Argentina' for c in clubs))
meta = {'updated': __import__('datetime').date.today().isoformat(),
        'counts': {sp: len(b.items) for sp, b in books.items()}, 'clubs': len(clubs), 'parts': PARTS}
json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w'), ensure_ascii=False)
