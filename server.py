"""Eclipse — local single-station game server."""
import argparse
import json
import secrets
import sqlite3
import time
from contextlib import closing
from http.server import HTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parent
DB = ROOT / 'eclipse.sqlite'
PATTERNS = {'room': '100010010', 'store': '100010001', 'relay': '011010001'}
CLUES = {'room': ('clock', 'desk'), 'store': ('left', 'right'),
         'duty': ('roster', 'radio'), 'relay': ('film', 'mirror')}
UNLOCKED = {'room': 'hall', 'relay': 'yard'}
NEXT = {'news': 'eclipse', 'eclipse': 'room', 'hall': 'inspect',
        'inspect': 'voice', 'voice': 'dorm', 'dorm': 'briefing',
        'briefing': 'duty', 'duty-answered': 'choose',
        'yard': 'compare', 'compare': 'accuse', 'double': 'hidden'}
ENDS = ('true', 'hidden', 'bad')


def read_board():
    try:
        import spidev
        values = []
        for ce, count in enumerate((8, 1)):
            spi = spidev.SpiDev()
            spi.open(0, ce)
            try:
                spi.max_speed_hz = 500000
                for ch in range(count):
                    samples = []
                    for _ in range(5):
                        _, high, low = spi.xfer2([1, (8 + ch) << 4, 0])
                        samples.append(((high & 3) << 8) | low)
                    values.append(median(samples))
            finally:
                spi.close()
        return values
    except (ImportError, OSError) as e:
        raise ValueError('센서 연결 실패. 파이의 SPI와 spidev를 확인하세요.') from e


def board_mask(run):
    if 'threshold' not in run:
        raise ValueError('메뉴의 설정에서 센서판을 먼저 보정해 주세요.')
    return ''.join('1' if v < t else '0'
                   for v, t in zip(read_board(), run['threshold']))


def advance(r, a, value):
    s = r['scene']
    if a == 'next' and s in NEXT:
        r['scene'] = NEXT[s]
    elif a == 'find' and value in CLUES.get(s, ()):
        if value not in r['clues']:
            r['clues'].append(value)
    elif a == 'radio' and s == 'duty' and set(CLUES[s]) <= set(r['clues']):
        if value != '271':
            raise ValueError('호출 순서가 틀렸어요. 근무표의 번호를 녹음 순서대로 입력하세요.')
        r['scene'] = 'duty-answered'
    elif a == 'partner' and s == 'choose' and value in ('민재', '도윤'):
        r.update(scene='store', partner=value, clues=[])
    elif a == 'pick' and s == 'accuse' and value in ('태성', '민재', '도윤'):
        r['scene'] = 'true' if value == '도윤' else 'bad'
    elif a == 'unlock' and s in PATTERNS and set(CLUES[s]) <= set(r['clues']):
        if r['mode'] == 'sensor':
            value = board_mask(r)
            for _ in range(4):
                time.sleep(.10)
                if board_mask(r) != value:
                    raise ValueError('그림자가 흔들렸어요. 잠시 고정해 주세요.')
        if value != PATTERNS[s]:
            raise ValueError('잠금이 풀리지 않았어요. 두 단서를 겹쳐 보세요.')
        r['scene'] = UNLOCKED[s] if s in UNLOCKED else (
            'double' if r['partner'] == '도윤' else 'relay')
    if s != r['scene'] and r['scene'] in CLUES:
        r['clues'] = []


def calibration(db, action):
    row = db.execute("SELECT data FROM station WHERE key='calibration'").fetchone()
    settings = json.loads(row[0]) if row else {}
    if action == 'calibration-bright':
        settings['bright'] = read_board()
    elif action == 'calibration-dark':
        if 'bright' not in settings:
            raise ValueError('밝은 상태를 먼저 측정해 주세요.')
        pairs = list(zip(settings['bright'], read_board()))
        weak = [str(i+1) for i,(b,d) in enumerate(pairs) if b-d < 40]
        if weak:
            raise ValueError('밝기 차이 부족 · ' + ', '.join(weak) + '번 센서 확인')
        settings['threshold'] = [(b+d)/2 for b,d in pairs]
        del settings['bright']
    if action != 'calibration':
        db.execute('INSERT OR REPLACE INTO station VALUES (?,?)',
                   ('calibration', json.dumps(settings)))
    return settings


def api(db, p):
    a, v = p.get('action'), p.get('value')
    if a in ('calibration', 'calibration-bright', 'calibration-dark'):
        settings = calibration(db, a)
        return {'ready': 'threshold' in settings, 'pending': 'bright' in settings}
    if a == 'rank':
        return db.execute('SELECT name,ms FROM scores WHERE mode=? ORDER BY ms,rowid LIMIT 10',(v,)).fetchall()
    if a == 'new':
        if v not in ('screen','sensor'):
            raise ValueError('입력 모드를 선택하세요.')
        r = dict(id=secrets.token_hex(16), mode=v, name=str(p.get('name','')).strip()[:12] or '무명',
                 scene='news', start=time.time(), clues=[], rev=0)
        if v == 'sensor':
            settings = calibration(db, 'calibration')
            if 'threshold' not in settings:
                raise ValueError('메뉴의 설정에서 센서판을 먼저 보정해 주세요.')
            read_board()
            r['threshold'] = settings['threshold']
    else:
        row = db.execute('SELECT data FROM runs WHERE id=?',(p.get('id'),)).fetchone()
        if not row:
            raise ValueError('저장된 기록이 없습니다.')
        r = json.loads(row[0])
        if r['mode'] == 'sensor':
            settings = calibration(db, 'calibration')
            if 'threshold' in settings:
                r['threshold'] = settings['threshold']
        if a == 'load':
            return r
        if p.get('rev') != r['rev']:
            raise ValueError('진행 상황이 변경됐어요. 메뉴에서 이어하기를 눌러 주세요.')
        if a == 'sample' and r['mode']=='sensor' and r['scene'] in PATTERNS:
            return board_mask(r)
        advance(r,a,v)
        r['rev'] += 1
        if r['scene'] in ENDS:
            r['ms'] = max(0,round((time.time()-r['start'])*1000))
            if r['scene']=='true':
                db.execute('INSERT INTO scores VALUES(?,?,?,?)',(r['id'],r['name'],r['mode'],r['ms']))
    db.execute('INSERT OR REPLACE INTO runs VALUES(?,?)',(r['id'],json.dumps(r)))
    return r


def init(db):
    db.executescript('CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY,data TEXT);'
                     'CREATE TABLE IF NOT EXISTS scores(id TEXT PRIMARY KEY,name TEXT,mode TEXT,ms INTEGER);'
                     'CREATE TABLE IF NOT EXISTS station(key TEXT PRIMARY KEY,data TEXT);')


class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(ROOT/'web'),**kwargs)

    def do_POST(self):
        if self.path != '/api' or self.headers.get_content_type() != 'application/json':
            return self.send_error(400)
        status = 200
        try:
            length = int(self.headers.get('Content-Length','0'))
            if not 0 < length <= 4096:
                raise ValueError('잘못된 요청입니다.')
            p = json.loads(self.rfile.read(length))
            if not isinstance(p,dict):
                raise ValueError('잘못된 요청입니다.')
            with closing(sqlite3.connect(DB)) as db, db:
                db.execute('BEGIN IMMEDIATE')
                data = api(db,p)
        except (ValueError,TypeError) as e:
            status,data = 400,str(e)
        except sqlite3.Error:
            status,data = 500,'기록을 저장하지 못했습니다.'
        self.send_response(status)
        self.send_header('Content-Type','application/json')
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())


if __name__ == '__main__':
    from http.server import ThreadingHTTPServer
    parser = argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=8080)
    args = parser.parse_args()
    with closing(sqlite3.connect(DB)) as db:
        init(db)
    print(f'http://127.0.0.1:{args.port}',flush=True)
    ThreadingHTTPServer(('127.0.0.1',args.port),Handler).serve_forever()
