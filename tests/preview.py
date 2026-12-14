"""Single-player loopback rehearsal. Never uses the Pi or the station database."""
import argparse
import json
import sys
from http.server import ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server

mask = '000000000'
ENDINGS = {'true': ('true-epilogue', '진엔딩'), 'hidden': ('double', '히든 엔딩'),
           'bad': ('bad-accusation', '배드 엔딩')}


class Preview(server.Handler):
    def do_POST(self):
        global mask
        if self.path != '/preview-board':
            return super().do_POST()
        if self.headers.get('Content-Type') != 'application/json' or self.headers.get('Content-Length') != '11':
            return self.send_error(400)
        value = self.rfile.read(11).decode('ascii', errors='replace')
        if value[0] != '"' or value[-1] != '"' or set(value[1:-1]) - set('01'):
            return self.send_error(400)
        mask = value[1:-1]
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        if self.path not in ('/', '/index.html'):
            return super().do_GET()
        html = (server.ROOT / 'web/index.html').read_text()
        script = Path(__file__).with_name('preview.js').read_text()
        body = html.replace('</html>', '<script>' + script + '</script></html>').encode()
        self.send_response(200)
        if args.yard:
            body = body.replace('모의 센서  /  연습용'.encode(), '연병장 추격  /  연습용'.encode())
        if args.ending:
            label = ENDINGS[args.ending][1] + '  /  연습용'
            body = body.replace('모의 센서  /  연습용'.encode(), label.encode())
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.end_headers()
        self.wfile.write(body)


if __name__ == '__main__':
    server.read_board = lambda: [100 if bit == '1' else 800 for bit in mask]
    parser = argparse.ArgumentParser()
    parser.add_argument('port', nargs='?', default=8769, type=int)
    start = parser.add_mutually_exclusive_group()
    start.add_argument('--ending', choices=ENDINGS, help='Rehearse an ending with a temporary save')
    start.add_argument('--yard', action='store_true', help='Start each rehearsal at the parade ground chase')
    args = parser.parse_args()
    port = args.port
    if args.yard or args.ending:
        # Scoped to this loopback process and its temporary database.
        game_api = server.api

        def rehearse(db, payload):
            state = game_api(db, payload)
            if payload.get('action') == 'new':
                if args.yard:
                    state.update(scene='yard-chase', reserve=True)
                else:
                    state['scene'] = ENDINGS[args.ending][0]
                    if args.ending == 'bad':
                        state['accused'] = '태성'
                    elif args.ending == 'true':
                        state['ms'] = 0
                db.execute('UPDATE runs SET data=? WHERE id=?', (json.dumps(state), state['id']))
            return state

        server.api = rehearse
    with TemporaryDirectory() as folder:
        server.DB = Path(folder) / 'preview.sqlite'
        with server.closing(server.sqlite3.connect(server.DB)) as db, db:
            server.init(db)
            db.execute('INSERT INTO station VALUES (?,?)',
                       ('calibration', json.dumps({'threshold': [450]*9})))
        print(f'Preview at http://127.0.0.1:{port}', flush=True)
        ThreadingHTTPServer(('127.0.0.1', port), Preview).serve_forever()
