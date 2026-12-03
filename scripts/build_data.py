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
for line in open(os.path.join(SRC, 'lnb_2026_27.txt'), encoding='utf-8'):
    clubname, name, pos, nat = line.strip().split('|')
    ex = bb.find(name)
    if ex and ex['c'] == nat:
        ex['a'] = clubname
        merge_into(ex, {'x': {'src': 'lnb2026'}})
        continue
    bb.add(base(name, nat, pos, '', clubname, [], '2020', 7 if pos == 'DT' else 6, [], 'M', src='lnb2026', league='Liga Nacional'), merge=False)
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

# Salida
for sp, book in books.items():
    items = book.items
    json.dump(items, open(os.path.join(OUT, f'players-{sp}.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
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
clubs = ar + ar_ff + world
json.dump(clubs, open(os.path.join(OUT, 'clubs.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('clubs', len(clubs), Counter(c['country'] == 'Argentina' for c in clubs))
meta = {'updated': __import__('datetime').date.today().isoformat(),
        'counts': {sp: len(b.items) for sp, b in books.items()}, 'clubs': len(clubs)}
json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w'), ensure_ascii=False)
