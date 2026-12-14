"""Eclipse — local single-station game server."""
import argparse
import hashlib
import hmac
import json
import re
import secrets
import sqlite3
import time
from contextlib import closing
from http.cookies import CookieError, SimpleCookie
from http.server import HTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from statistics import median
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parent
DB = ROOT / 'eclipse.sqlite'
PATTERNS = {'room': '100010010', 'store': '100010001', 'relay': '011010001'}
CLUES = {'room': ('clock', 'desk'), 'store': ('left', 'right'),
         'duty': ('roster', 'radio'), 'relay': ('film', 'mirror')}
UNLOCKED = {'room': 'hall', 'relay': 'yard'}
NEXT = {'news': 'eclipse', 'eclipse': 'room', 'hall': 'inspect',
        'inspect': 'chase', 'voice': 'dorm', 'dorm': 'briefing',
        'briefing': 'duty', 'duty-answered': 'rollcall', 'rollcall-clear': 'choose',
        'yard': 'compare', 'double': 'theft', 'theft': 'replacement',
        'replacement': 'hidden-gate', 'hidden-gate': 'hidden-store', 'hidden-store': 'hidden',
        'yard-reveal': 'yard-chase', 'true-epilogue': 'true-signal', 'true-signal': 'true',
        'bad-accusation': 'bad-blackout', 'bad-blackout': 'bad-radio', 'bad-radio': 'bad-monitor',
        'bad-monitor': 'bad'}
ENDS = ('true', 'hidden', 'bad')
SENSOR_SCENES = {*PATTERNS, 'rollcall', 'duty', 'compare', 'accuse'}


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


def stable_mask(run):
    mask = board_mask(run)
    for _ in range(4):
        time.sleep(.10)
        if board_mask(run) != mask:
            raise ValueError('그림자가 흔들렸어요. 잠시 고정해 주세요.')
    return mask


def numbered_cell(mask):
    if mask.count('1') != 1:
        raise ValueError('센서 한 칸만 가려 주세요.')
    return mask.index('1') + 1


def radio_signal(run, mask):
    if run.get('radio_release'):
        if '1' in mask:
            raise ValueError('다음 신호 전에 센서를 모두 드러내 주세요.')
        run['radio_release'] = False
        return
    digit = str(numbered_cell(mask))
    index = run.get('radio_step', 0)
    if digit != run.get('call', '271')[index]:
        raise ValueError('호출 순서가 틀렸어요. 근무표와 녹음을 대조해 보세요.')
    run['radio_step'] = index + 1
    if run['radio_step'] == 3:
        run['scene'] = 'duty-answered'
    else:
        run['radio_release'] = True


def lock_pattern(run):
    if run['scene'] == 'relay' and 'film' in run:
        film = run['film']
        return ''.join(film[i:i+3][::-1] for i in (0, 3, 6))
    return PATTERNS[run['scene']]


def puzzle_mask(run, value):
    if run.get('mode') != 'touch':
        return stable_mask(run)
    if not isinstance(value, str) or not re.fullmatch('[01]{9}', value):
        raise ValueError('터치판의 9칸을 확인해 주세요.')
    return value


def advance(r, a, value):
    s = r['scene']
    if a == 'next' and s in NEXT:
        r['scene'] = NEXT[s]
        if r['scene'] == 'rollcall':
            r.update(late=secrets.randbelow(9)+1, misses=0)
    elif a == 'isolate' and s == 'rollcall':
        if numbered_cell(puzzle_mask(r, value)) == r['late']:
            r.update(scene='rollcall-clear', reserve=r['misses'] == 0)
        else:
            r['misses'] += 1
            if r['misses'] % 2 == 0:
                # The feed changes on a blackout. Don't repeat the last anomaly.
                r['late'] = (r['late'] + secrets.randbelow(8)) % 9 + 1
    elif a == 'escape-chase' and s == 'chase':
        r['scene'] = 'voice'
    elif a == 'yard-lamp' and s == 'yard-chase':
        r['scene'] = 'yard-sprint'
        r['power'] = min(1 + int(r.get('reserve', False)), max(0, value)) if type(value) is int else 0
    elif a == 'escape-yard' and s == 'yard-sprint':
        r['scene'] = 'true-epilogue'
    elif a == 'find' and value in CLUES.get(s, ()):
        if value not in r['clues']:
            r['clues'].append(value)
    elif a == 'radio' and s == 'duty' and set(CLUES[s]) <= set(r['clues']):
        radio_signal(r, puzzle_mask(r, value))
    elif a == 'partner' and s == 'choose' and value in ('민재', '도윤'):
        r.update(scene='store', partner=value, clues=[])
    elif a == 'aim' and s in ('compare', 'accuse'):
        cell = numbered_cell(puzzle_mask(r, value))
        if cell not in (1, 3):
            raise ValueError('왼쪽은 1번, 오른쪽은 3번 칸을 가려 주세요.')
        r['beam'] = 'left' if cell == 1 else 'right'
        r['directions'] = sorted(set(r.get('directions', [])) | {cell})
        if len(r['directions']) == 2:
            r['scene'] = 'accuse'
    elif a == 'pick' and s == 'accuse':
        cell = numbered_cell(puzzle_mask(r, value))
        if cell not in (4, 5, 6):
            raise ValueError('지목할 사람에 맞춰 4번, 5번, 6번 중 한 칸을 가려 주세요.')
        name = r.get('lineup', ['태성', '민재', '도윤'])[cell-4]
        r['scene'] = 'yard-reveal' if name == '도윤' else 'bad-accusation'
        if name != '도윤':
            r['accused'] = name
    elif a == 'unlock' and s in PATTERNS and set(CLUES[s]) <= set(r['clues']):
        if puzzle_mask(r, value) != lock_pattern(r):
            raise ValueError('잠금이 풀리지 않았어요. 두 단서를 겹쳐 보세요.')
        r['scene'] = UNLOCKED[s] if s in UNLOCKED else (
            'double' if r['partner'] == '도윤' else 'relay')
    else:
        raise ValueError('현재 장면에서 사용할 수 없는 입력입니다.')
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


def api(db, p, account=None):
    a, v = p.get('action'), p.get('value')
    if a in ('calibration', 'calibration-bright', 'calibration-dark'):
        settings = calibration(db, a)
        return {'ready': 'threshold' in settings, 'pending': 'bright' in settings}
    if a == 'rank':
        return db.execute('SELECT name,ms FROM scores WHERE mode=? ORDER BY ms,rowid LIMIT 10',(v,)).fetchall()
    if a == 'new':
        if v not in (None, 'sensor', 'touch'):
            raise ValueError('센서판으로 게임을 시작해 주세요.')
        r = dict(id=secrets.token_hex(16), mode=v or 'sensor', name=str(p.get('name','')).strip()[:12] or '무명',
                 scene='news', start=time.time(), clues=[], rev=0)
        if r['mode'] == 'sensor':
            settings = calibration(db, 'calibration')
            if 'threshold' not in settings:
                raise ValueError('메뉴의 설정에서 센서판을 먼저 보정해 주세요.')
            read_board()
            r['threshold'] = settings['threshold']
        if account:
            r['account_id'] = account['username']
            db.execute('UPDATE accounts SET last_run_id=? WHERE username=?',
                       (r['id'], account['username']))
        r['call'] = secrets.choice(('271', '719', '382', '694', '813', '427'))
        r['film'] = secrets.choice(('110010100', '001110010', '100011001', '010100011'))
        r['lineup'] = secrets.SystemRandom().sample(['태성', '민재', '도윤'], 3)
    else:
        row = db.execute('SELECT data FROM runs WHERE id=?',(p.get('id'),)).fetchone()
        if not row:
            raise ValueError('저장된 기록이 없습니다.')
        r = json.loads(row[0])
        if r.get('account_id') != (account['username'] if account else None):
            raise ValueError('저장된 기록이 없습니다.')
        if r['mode'] == 'sensor':
            settings = calibration(db, 'calibration')
            if 'threshold' in settings:
                r['threshold'] = settings['threshold']
        if a == 'load':
            return r
        if p.get('rev') != r['rev']:
            raise ValueError('진행 상황이 변경됐어요. 메뉴에서 이어하기를 눌러 주세요.')
        if a == 'sample' and r['scene'] in SENSOR_SCENES:
            if r['mode'] == 'touch':
                raise ValueError('터치 게임입니다.')
            return board_mask(r)
        advance(r,a,v)
        r['rev'] += 1
        if 'ms' not in r and (r['scene'] in ENDS or r['scene'] == 'true-epilogue'):
            r['ms'] = max(0,round((time.time()-r['start'])*1000))
        if r['scene'] == 'true' and r['mode'] in ('sensor', 'touch'):
            # Older runs may already have a score from entering the epilogue.
            db.execute('INSERT INTO scores VALUES (?,?,?,?) ON CONFLICT(id) DO NOTHING',
                       (r['id'], r['name'], r['mode'], r['ms']))
    db.execute('INSERT OR REPLACE INTO runs VALUES(?,?)',(r['id'],json.dumps(r)))
    return r


def init(db):
    db.executescript('CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY,data TEXT);'
                     'CREATE TABLE IF NOT EXISTS scores(id TEXT PRIMARY KEY,name TEXT,mode TEXT,ms INTEGER);'
                     'CREATE TABLE IF NOT EXISTS station(key TEXT PRIMARY KEY,data TEXT);'
                     'CREATE TABLE IF NOT EXISTS accounts('
                     'username TEXT PRIMARY KEY, salt BLOB NOT NULL, password_hash BLOB NOT NULL, last_run_id TEXT);'
                     'CREATE TABLE IF NOT EXISTS sessions('
                     'token_hash TEXT PRIMARY KEY, username TEXT NOT NULL REFERENCES accounts(username),'
                     'expires_at INTEGER NOT NULL);')


SESSION_COOKIE = 'eclipse_session'
SESSION_TTL = 7 * 24 * 60 * 60
ACCOUNT_ACTIONS = {'register', 'login', 'session', 'logout'}


def password_hash(password, salt):
    return hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, 600_000)


def session_digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def account_for_session(db, token):
    if not token:
        return None
    row = db.execute(
        'SELECT a.username, a.last_run_id FROM sessions s JOIN accounts a USING(username) '
        'WHERE s.token_hash=? AND s.expires_at>?',
        (session_digest(token), int(time.time())),
    ).fetchone()
    return {'username': row[0], 'runId': row[1]} if row else None


def account_api(db, action, payload, token):
    if action == 'session':
        return account_for_session(db, token), None
    if action == 'logout':
        if token:
            db.execute('DELETE FROM sessions WHERE token_hash=?', (session_digest(token),))
        return None, ''
    username, password = payload.get('username'), payload.get('password')
    if not isinstance(username, str) or not re.fullmatch(r'[a-zA-Z0-9_]{3,24}', username):
        raise ValueError('아이디는 영문, 숫자, 밑줄로 3~24자 입력해 주세요.')
    if not isinstance(password, str) or not 8 <= len(password) <= 128:
        raise ValueError('비밀번호는 8~128자로 입력해 주세요.')
    username = username.lower()
    if action == 'register':
        if db.execute('SELECT 1 FROM accounts WHERE username=?', (username,)).fetchone():
            raise ValueError('이미 사용 중인 아이디입니다.')
        salt = secrets.token_bytes(16)
        db.execute('INSERT INTO accounts(username,salt,password_hash) VALUES (?,?,?)',
                   (username, salt, password_hash(password, salt)))
    else:
        row = db.execute('SELECT salt,password_hash FROM accounts WHERE username=?', (username,)).fetchone()
        salt, expected = row if row else (bytes(16), bytes(32))
        if not hmac.compare_digest(password_hash(password, salt), expected) or not row:
            raise PermissionError('아이디 또는 비밀번호가 올바르지 않습니다.')
    if token:
        db.execute('DELETE FROM sessions WHERE token_hash=?', (session_digest(token),))
    now = int(time.time())
    db.execute('DELETE FROM sessions WHERE expires_at<=?', (now,))
    token = secrets.token_urlsafe(32)
    db.execute('INSERT INTO sessions VALUES (?,?,?)', (session_digest(token), username, now + SESSION_TTL))
    return account_for_session(db, token), token



API_ROUTES = (
    ('POST', r'/api/accounts', 'register'),
    ('POST', r'/api/session', 'login'),
    ('GET', r'/api/session', 'session'),
    ('DELETE', r'/api/session', 'logout'),
    ('GET', r'/api/calibration', 'calibration'),
    ('PUT', r'/api/calibration/bright', 'calibration-bright'),
    ('PUT', r'/api/calibration/dark', 'calibration-dark'),
    ('POST', r'/api/runs', 'new'),
    ('GET', r'/api/runs/(?P<id>[0-9a-f]{32})', 'load'),
    ('GET', r'/api/runs/(?P<id>[0-9a-f]{32})/sensors', 'sample'),
    ('POST', r'/api/runs/(?P<id>[0-9a-f]{32})/advance', 'next'),
    ('POST', r'/api/runs/(?P<id>[0-9a-f]{32})/clues', 'find'),
    ('POST', r'/api/runs/(?P<id>[0-9a-f]{32})/unlock', 'unlock'),
    ('POST', r'/api/runs/(?P<id>[0-9a-f]{32})/chase/escape', 'escape-chase'),
    ('POST', r'/api/runs/(?P<id>[0-9a-f]{32})/radio/signals', 'radio'),
    ('POST', r'/api/runs/(?P<id>[0-9a-f]{32})/rollcall/isolate', 'isolate'),
    ('PATCH', r'/api/runs/(?P<id>[0-9a-f]{32})/partner', 'partner'),
    ('PATCH', r'/api/runs/(?P<id>[0-9a-f]{32})/flashlight', 'aim'),
    ('POST', r'/api/runs/(?P<id>[0-9a-f]{32})/accusations', 'pick'),
    ('POST', r'/api/runs/(?P<id>[0-9a-f]{32})/yard/lamp', 'yard-lamp'),
    ('POST', r'/api/runs/(?P<id>[0-9a-f]{32})/yard/escape', 'escape-yard'),
    ('GET', r'/api/leaderboard', 'rank'),
)


class Handler(SimpleHTTPRequestHandler):
    touch_only = False

    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(ROOT/'web'),**kwargs)

    def do_GET(self):
        if urlsplit(self.path).path.startswith('/api/'):
            self.handle_api()
        else:
            super().do_GET()

    def do_POST(self):
        self.handle_api()

    do_PUT = do_PATCH = do_DELETE = do_POST

    def session_token(self):
        cookies = SimpleCookie()
        try:
            cookies.load(self.headers.get('Cookie', ''))
        except CookieError:
            return None
        cookie = cookies.get(SESSION_COOKIE)
        return cookie.value if cookie else None

    def read_payload(self):
        if self.headers.get_content_type() != 'application/json':
            raise ValueError('JSON 요청이 필요합니다.')
        length = int(self.headers.get('Content-Length', '0'))
        if not 0 < length <= 4096:
            raise ValueError('잘못된 요청입니다.')
        payload = json.loads(self.rfile.read(length))
        if not isinstance(payload, dict):
            raise ValueError('잘못된 요청입니다.')
        return payload

    def handle_api(self):
        url = urlsplit(self.path)
        status = 200
        allowed = []
        new_token = None
        try:
            if self.command == 'POST' and url.path == '/api':
                # Keep existing clients working during the rollout.
                payload = self.read_payload()
                if payload.get('action') in ACCOUNT_ACTIONS:
                    raise ValueError('계정 API 경로를 사용해 주세요.')
            else:
                for method, route, action in API_ROUTES:
                    match = re.fullmatch(route, url.path)
                    if match:
                        allowed.append(method)
                        if method == self.command:
                            break
                else:
                    self.send_response(405 if allowed else 404)
                    if allowed:
                        self.send_header('Allow', ', '.join(allowed))
                    self.send_header('Content-Type', 'application/json')
                    self.end_headers()
                    self.wfile.write(json.dumps('지원하지 않는 메서드입니다.' if allowed else 'API 경로를 찾을 수 없습니다.').encode())
                    return
                if method == 'GET':
                    query = parse_qs(url.query)
                    payload = {}
                    if action == 'sample':
                        payload['rev'] = int(query.get('rev', ['-1'])[0])
                    if action == 'rank':
                        payload['value'] = query.get('mode', ['sensor'])[0]
                elif method == 'DELETE':
                    payload = {}
                else:
                    payload = self.read_payload()
                payload.update(match.groupdict(), action=action)
            with closing(sqlite3.connect(DB)) as db, db:
                db.execute('BEGIN IMMEDIATE')
                token = self.session_token()
                action = payload.get('action')
                if self.touch_only and action == 'session':
                    data = {'touchOnly': True}
                elif self.touch_only and (action in ACCOUNT_ACTIONS or action in
                        ('sample', 'calibration', 'calibration-bright', 'calibration-dark')
                        or (action == 'new' and payload.get('value') != 'touch')):
                    raise ValueError('터치 전용 게임입니다.')
                elif action in ACCOUNT_ACTIONS:
                    data, new_token = account_api(db, payload['action'], payload, token)
                    if payload['action'] == 'register':
                        status = 201
                else:
                    data = api(db, payload, account_for_session(db, token))
        except PermissionError as e:
            status,data = 401,str(e)
        except (ValueError,TypeError) as e:
            status,data = 400,str(e)
        except sqlite3.Error:
            status,data = 500,'기록을 저장하지 못했습니다.'
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Cache-Control', 'no-store')
        if new_token is not None:
            max_age = SESSION_TTL if new_token else 0
            self.send_header('Set-Cookie',
                             f'{SESSION_COOKIE}={new_token}; Path=/; Max-Age={max_age}; HttpOnly; SameSite=Lax')
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())


if __name__ == '__main__':
    from http.server import ThreadingHTTPServer
    parser = argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=8080)
    parser.add_argument('--touch-host', help='터치 전용 게스트 서버를 실행할 IP')
    args = parser.parse_args()
    host = args.touch_host or '127.0.0.1'
    if args.touch_host:
        Handler.touch_only = True
        DB = ROOT / 'touch.sqlite'
    with closing(sqlite3.connect(DB)) as db:
        init(db)
    print(f'http://{host}:{args.port}',flush=True)
    ThreadingHTTPServer((host,args.port),Handler).serve_forever()
