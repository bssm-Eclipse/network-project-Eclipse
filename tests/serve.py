"""Run the real HTTP server with file-backed sensor readings for browser tests only."""
import sys
from http.server import ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server


def run():
    sensor_file = Path(sys.argv[1])
    port = int(sys.argv[2]) if len(sys.argv) > 2 else 8766

    def read_board():
        mask = sensor_file.read_text().strip()
        if len(mask) != 9 or any(bit not in '01' for bit in mask):
            raise ValueError('A test board needs nine binary digits.')
        return [100 if bit == '1' else 800 for bit in mask]

    server.read_board = read_board
    with TemporaryDirectory() as folder:
        server.DB = Path(folder) / 'browser.sqlite'
        with server.closing(server.sqlite3.connect(server.DB)) as db:
            server.init(db)
        with ThreadingHTTPServer(('127.0.0.1', port), server.Handler) as game:
            print(f'Test game at http://127.0.0.1:{port}', flush=True)
            game.serve_forever()


if __name__ == '__main__':
    run()
