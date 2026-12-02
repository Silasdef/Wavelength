#!/usr/bin/env python3
"""Résout songs.txt (cat|artiste|titre) en extraits iTunes et génère ../songs.js.
Incrémental : les titres déjà présents dans songs.json ne sont pas re-cherchés.
Usage : python3 resolve.py   (--js : régénère seulement songs.js ; --feats : récupère les featurings)"""
import json, os, re, sys, time, unicodedata, urllib.request, urllib.parse, urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(HERE, 'songs.json')
FAILS = os.path.join(HERE, 'failed.txt')
OUT = os.path.join(HERE, '..', 'songs.js')

def norm(s):
    s = unicodedata.normalize('NFD', s.lower().replace('&', ' et '))
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()

BAD = re.compile(r'\b(live|remix|karaoke|instrumental|instrumentale|acoustic|acoustique|version longue|extended|cover|tribute|demo|symphonique|edit\s+mix|sped up|slowed|mixed|a cappella|orchestral|rock version|originals version|k mix|odyssey mix|cash cash|everbots|68 version|crowd noise|french version|20[12]\d)\b')
key = lambda a, t: norm(a) + '|' + norm(t)

def fetch(url):
    for attempt in range(6):
        try:
            return json.load(urllib.request.urlopen(url, timeout=20))
        except urllib.error.HTTPError as e:
            wait = 60 if e.code in (403, 429) else 10
        except Exception:
            wait = 10
        print(f'  … pause {wait}s', file=sys.stderr); time.sleep(wait)
    return None

def resolve(artist, title):
    # Le catalogue FR masque les titres explicites : on retente sur US puis GB.
    for cc in ('fr', 'us', 'gb'):
        r, why = resolve_in(artist, title, cc)
        if r:
            r['_cc'] = cc
            return r, why
        if why == 'http': return None, why
        time.sleep(3.5)  # ménage la limite de requêtes d'iTunes
    # L'index de recherche d'iTunes est troué : on parcourt le catalogue de l'artiste.
    for cc in ('fr', 'us'):
        r, why = resolve_by_artist(artist, title, cc)
        if r:
            r['_cc'] = cc
            return r, why
        if why == 'http': return None, why
    return None, why

ARTISTS = {}
def resolve_by_artist(artist, title, cc):
    main = re.split(r',| & | et | feat\.? ', artist)[0].strip()
    k = (norm(main), cc)
    if k not in ARTISTS:
        data = fetch('https://itunes.apple.com/search?' + urllib.parse.urlencode(
            {'term': main, 'entity': 'musicArtist', 'country': cc, 'limit': 5}))
        time.sleep(3.5)
        if data is None: return None, 'http'
        aids = [a['artistId'] for a in data.get('results', []) if norm(a['artistName']) == norm(main)][:2]
        songs = []
        for aid in aids:
            d = fetch(f'https://itunes.apple.com/lookup?id={aid}&entity=song&limit=200&country={cc}')
            time.sleep(3.5)
            if d: songs += [r for r in d.get('results', []) if r.get('wrapperType') == 'track']
        ARTISTS[k] = songs
    return pick(ARTISTS[k], artist, title), 'nomatch'

def resolve_in(artist, title, cc):
    data = fetch('https://itunes.apple.com/search?' + urllib.parse.urlencode(
        {'term': f'{artist} {title}', 'entity': 'song', 'country': cc, 'limit': 25, 'explicit': 'Yes'}))
    if data is None: return None, 'http'
    return pick(data.get('results', []), artist, title), 'nomatch'

def pick(results, artist, title):
    na, nt = norm(artist), norm(title)
    awords = [w for w in re.split(r'\s+', norm(re.split(r',| & | et ', artist)[0]))
              if len(w) > 2 and w not in ('the', 'les', 'des', 'and', 'los', 'las')]
    best, bs = None, -1
    for r in results:
        if not r.get('previewUrl'): continue
        ra, rt, rc = norm(r['artistName']), norm(r['trackName']), norm(r.get('collectionName', ''))
        # artiste exact, ou au moins la moitié de ses mots significatifs (évite Frank Ocean → Billy Ocean)
        if not (na in ra or (awords and sum(w in ra.split() for w in awords) * 2 >= len(awords)
                             and (len(awords) == 1 or awords[0] in ra.split()))): continue
        if BAD.search(rt) and not BAD.search(nt): continue
        if re.search(r'\b(live|karaoke)\b', rc): continue
        if rt == nt: s = 10
        elif rt.startswith(nt + ' '): s = 7
        elif re.search(r'\b' + re.escape(nt) + r'\b', rt): s = 3  # mot entier : « dieu » ≠ « adieux »
        else: continue
        if na == ra: s += 2
        if s > bs: best, bs = r, s
    return best

FEAT = re.compile(r'[(\[]\s*(?:feat\.?|featuring|ft\.?|avec|with)\s+([^)\]]+)[)\]]', re.I)
def feat_of(track_name):
    m = FEAT.search(track_name)
    return m.group(1).strip() if m else None

def backfill_feats(db):
    """Récupère le nom de piste iTunes de chaque titre pour en extraire le featuring."""
    by_cc = {}
    for s in db: by_cc.setdefault(s.get('cc', 'fr'), []).append(s)
    for cc, songs in by_cc.items():
        for i in range(0, len(songs), 150):
            chunk = songs[i:i + 150]
            d = fetch(f'https://itunes.apple.com/lookup?id={",".join(str(s["id"]) for s in chunk)}&country={cc}')
            names = {r['trackId']: r['trackName'] for r in (d or {}).get('results', []) if r.get('trackId')}
            for s in chunk:
                if s['id'] in names:
                    f = feat_of(names[s['id']])
                    if f: s['feat'] = f
                    else: s.pop('feat', None)
            print(f'  {cc} {i + len(chunk)}/{len(songs)}', file=sys.stderr)
            time.sleep(3.5)

def display_title(s):
    f = s.get('feat')
    if not f or norm(f) in norm(s['title']): return s['title']
    # featuring déjà crédité comme artiste principal (« Vitaa & Slimane ») : inutile de le répéter
    if all(norm(p) in norm(s['artist']) for p in re.split(r',| & | et ', f) if p.strip()): return s['title']
    return f"{s['title']} (feat. {f})"

def main():
    db = json.load(open(DB)) if os.path.exists(DB) else []
    have = {key(s['artist'], s['title']) for s in db}
    ids = {s['id'] for s in db}
    todo = []
    for line in open(os.path.join(HERE, 'songs.txt'), encoding='utf-8'):
        p = line.strip().split('|')
        if len(p) == 3 and key(p[1], p[2]) not in have:
            todo.append(p); have.add(key(p[1], p[2]))
    prev_fail = set()
    if os.path.exists(FAILS):
        for l in open(FAILS, encoding='utf-8'):
            p = l.split('  #')[0].strip().split('|')
            if len(p) == 3: prev_fail.add(key(p[1], p[2]))
    todo.sort(key=lambda p: key(p[1], p[2]) in prev_fail)
    print(f'{len(db)} déjà résolus, {len(todo)} à chercher', file=sys.stderr)
    fails = []
    for i, (cat, artist, title) in enumerate(todo, 1):
        r, why = resolve(artist, title)
        if not r or r['trackId'] in ids:
            fails.append(f'{cat}|{artist}|{title}  # {why if not r else "doublon"}')
            print(f'[{i}/{len(todo)}] ✗ {artist} — {title}', file=sys.stderr)
        else:
            ids.add(r['trackId'])
            db.append({'id': r['trackId'], 'cat': cat, 'artist': artist, 'title': title,
                       'preview': r['previewUrl'], 'art': r.get('artworkUrl100', '').replace('100x100', '300x300'),
                       'year': r.get('releaseDate', '')[:4], 'link': r.get('trackViewUrl', ''),
                       **({'feat': f} if (f := feat_of(r['trackName'])) else {}), **({'cc': r['_cc']} if r['_cc'] != 'fr' else {})})
            print(f'[{i}/{len(todo)}] ✓ {artist} — {title}  →  {r["artistName"]} — {r["trackName"]}', file=sys.stderr)
        if i % 10 == 0: json.dump(db, open(DB, 'w'), ensure_ascii=False, indent=1)
        time.sleep(3)
    json.dump(db, open(DB, 'w'), ensure_ascii=False, indent=1)
    open(FAILS, 'w').write('\n'.join(fails) + '\n')
    write_js(db)
    print(f'{len(fails)} échecs', file=sys.stderr)

MIN_YEAR = '1985'  # les titres plus anciens restent dans songs.json mais sortent du jeu

def write_js(db):
    fixes = json.load(open(os.path.join(HERE, 'years.json')))
    songs = []
    for s in db:
        y = fixes.get(str(s['id']), s['year'])
        if y and y >= MIN_YEAR:
            songs.append({k: v for k, v in {**s, 'year': y, 'title': display_title(s)}.items() if k != 'feat'})
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write("// Généré par tools/resolve.py — ne pas modifier à la main\nwindow.SONGS = ")
        json.dump(songs, f, ensure_ascii=False, separators=(',', ':'))
        f.write(';\n')
    print(f'songs.js : {len(songs)} chansons ({sum(s["cat"]=="fr" for s in songs)} FR), '
          f'{len(db) - len(songs)} avant {MIN_YEAR} écartées', file=sys.stderr)

if __name__ == '__main__':
    if '--feats' in sys.argv:  # complète les featurings des titres déjà résolus
        db = json.load(open(DB)); backfill_feats(db)
        json.dump(db, open(DB, 'w'), ensure_ascii=False, indent=1); write_js(db)
    elif '--js' in sys.argv:  # régénère seulement songs.js depuis songs.json
        write_js(json.load(open(DB)))
    else:
        main()
