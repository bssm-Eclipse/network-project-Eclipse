import sqlite3
import unittest
from contextlib import closing
from unittest.mock import patch
import server


class Accounts(unittest.TestCase):
    @patch('server.read_board', return_value=[800] * 9)
    def test_account_owns_save_and_session_can_be_revoked(self, read_board):
        with closing(sqlite3.connect(':memory:')) as db:
            server.init(db)
            server.calibration(db, 'calibration-bright')
            read_board.return_value = [100] * 9
            server.calibration(db, 'calibration-dark')
            credentials = {'username': 'Player_1', 'password': 'a-test-password'}
            account, token = server.account_api(db, 'register', credentials, None)
            self.assertEqual(account['username'], 'player_1')
            run = server.api(db, {'action': 'new', 'name': '테스트'}, account)
            request = {'action': 'load', 'id': run['id']}
            with self.assertRaisesRegex(ValueError, '저장된 기록'):
                server.api(db, request)
            with self.assertRaisesRegex(ValueError, '저장된 기록'):
                server.api(db, request, {'username': 'another_player'})
            with self.assertRaises(PermissionError):
                server.account_api(db, 'login', {**credentials, 'password': 'wrong-password'}, None)
            server.account_api(db, 'logout', {}, token)
            self.assertIsNone(server.account_for_session(db, token))
            account, token = server.account_api(db, 'login', credentials, None)
            self.assertEqual(account['runId'], run['id'])
            self.assertEqual(server.api(db, request, account)['scene'], 'news')
            self.assertIsNone(db.execute('SELECT 1 FROM sessions WHERE token_hash=?', (token,)).fetchone())


class Sensors(unittest.TestCase):
    @patch('server.stable_mask')
    def test_radio_reads_one_sensor_and_requires_release(self, read):
        run = dict(scene='duty', clues=['radio', 'roster'])
        read.return_value = '100000000'
        with self.assertRaisesRegex(ValueError, '호출 순서'):
            server.advance(run, 'radio', '271')
        read.return_value = '010000000'
        server.advance(run, 'radio', None)
        self.assertEqual(run['radio_step'], 1)
        read.return_value = '000000100'
        with self.assertRaisesRegex(ValueError, '모두 드러내'):
            server.advance(run, 'radio', None)
        for mask in ('000000000', '000000100', '000000000', '100000000'):
            read.return_value = mask
            server.advance(run, 'radio', None)
        self.assertEqual(run['scene'], 'duty-answered')

    @patch('server.stable_mask')
    def test_yard_uses_board_for_aim_and_pick(self, read):
        run = dict(scene='compare')
        with self.assertRaisesRegex(ValueError, '현재 장면'):
            server.advance(run, 'next', None)
        read.return_value = '001000000'
        server.advance(run, 'aim', None)
        self.assertEqual(run['beam'], 'right')
        server.advance(run, 'aim', None)
        self.assertEqual(run['scene'], 'compare')
        with self.assertRaises(ValueError):
            server.advance(run, 'pick', None)
        read.return_value = '100000000'
        server.advance(run, 'aim', None)
        self.assertEqual(run['scene'], 'accuse')
        read.return_value = '000100000'
        server.advance(run, 'pick', '도윤')
        self.assertEqual(run['scene'], 'bad-accusation')
        self.assertEqual(run['accused'], '태성')

    @patch('server.stable_mask', return_value='000001000')
    def test_right_accusation_scores_only_at_true_ending(self, read):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        server.init(db)
        initial = dict(id='yard-test', name='시험', mode='sensor', scene='accuse',
                       rev=0, start=server.time.time() - 2)
        db.execute('INSERT INTO runs VALUES (?,?)', (initial['id'], server.json.dumps(initial)))

        def step(run, action):
            return server.api(db, {'id':run['id'], 'rev':run['rev'], 'action':action})

        reveal = step(initial, 'pick')
        self.assertEqual(reveal['scene'], 'yard-reveal')
        self.assertFalse(server.api(db, {'action':'rank', 'value':'sensor'}))
        chase = step(reveal, 'next')
        with self.assertRaisesRegex(ValueError, '현재 장면'):
            step(chase, 'escape-yard')
        sprint = step(chase, 'yard-lamp')
        epilogue = step(sprint, 'escape-yard')
        self.assertEqual(epilogue['scene'], 'true-epilogue')
        self.assertFalse(server.api(db, {'action':'rank', 'value':'sensor'}))
        signal = step(epilogue, 'next')
        self.assertEqual(signal['scene'], 'true-signal')
        self.assertFalse(server.api(db, {'action':'rank', 'value':'sensor'}))
        ending = step(signal, 'next')
        self.assertEqual(ending['scene'], 'true')
        self.assertEqual(ending['ms'], epilogue['ms'])
        self.assertEqual(server.api(db, {'action':'rank', 'value':'sensor'}),
                         [('시험', epilogue['ms'])])

    def test_other_endings_do_not_score_and_legacy_epilogue_can_finish(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        server.init(db)
        for scene, expected in [('bad-radio', 'bad'), ('hidden-gate', 'hidden'),
                                ('true-epilogue', 'true')]:
            run = dict(id=scene, name=scene, mode='sensor', scene=scene,
                       rev=0, start=server.time.time())
            if scene == 'true-epilogue':
                run['ms'] = 312
                db.execute('INSERT INTO scores VALUES (?,?,?,?)',
                           (run['id'], run['name'], run['mode'], run['ms']))
            db.execute('INSERT INTO runs VALUES (?,?)', (run['id'], server.json.dumps(run)))
            interlude = server.api(db, {'id':scene, 'rev':0, 'action':'next'})
            loaded = server.api(db, {'id':scene, 'action':'load'})
            self.assertEqual(loaded, interlude)
            ending = server.api(db, {'id':scene, 'rev':loaded['rev'], 'action':'next'})
            self.assertEqual(ending['scene'], expected)
        self.assertEqual(server.api(db, {'action':'rank', 'value':'sensor'}),
                         [('true-epilogue', 312)])

    @patch('server.read_board', side_effect=AssertionError('unexpected SPI read'))
    def test_touch_without_board(self, read):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        server.init(db)
        run = server.api(db, {'action':'new', 'value':'touch'})
        for action, value in [('next', None), ('next', None), ('find', 'clock'), ('find', 'desk')]:
            run = server.api(db, dict(action=action, value=value, id=run['id'], rev=run['rev']))
        request = dict(action='unlock', id=run['id'], rev=run['rev'])
        for invalid in [None, '100', '11111111x', '000000000']:
            with self.assertRaises(ValueError):
                server.api(db, dict(request, value=invalid))
        result = server.api(db, dict(request, value='100010010'))
        self.assertEqual(result['scene'], 'hall')
        self.assertEqual(result['mode'], 'touch')
        read.assert_not_called()

    @patch('server.read_board')
    def test_calibrate_and_unlock(self, read):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        server.init(db)
        start = {'action':'new', 'value':'sensor'}
        with self.assertRaisesRegex(ValueError,'설정'):
            server.api(db,start)
        read.return_value = [800]*9
        self.assertEqual(server.api(db,{'action':'calibration-bright'}),
                         {'ready':False,'pending':True})
        with self.assertRaises(ValueError):
            server.api(db,{'action':'calibration-dark'})
        read.return_value = [100]*9
        self.assertEqual(server.api(db,{'action':'calibration-dark'}),
                         {'ready':True,'pending':False})
        r = server.api(db,start)
        self.assertEqual(r['threshold'],[450]*9)
        r.update(scene='room',clues=['clock','desk'])
        with self.assertRaises(ValueError):
            server.advance(r,'unlock','100010010')
        read.return_value = [100,800,800,800,100,800,800,100,800]
        server.advance(r,'unlock',None)
        self.assertEqual(r['scene'],'hall')

    @patch('server.board_mask',side_effect=['100010001','100010000'])
    def test_unstable(self, read):
        with self.assertRaisesRegex(ValueError,'흔들'):
            server.advance(dict(scene='store',mode='sensor',clues=['left','right']),'unlock',None)


    @patch('server.stable_mask')
    def test_rollcall_stays_until_correct_shadow(self, read):
        run = dict(scene='duty-answered')
        server.advance(run, 'next', None)
        target = run['late']
        with self.assertRaises(ValueError):
            server.advance(run, 'next', None)
        read.return_value = '000000000'
        with self.assertRaises(ValueError):
            server.advance(run, 'isolate', target)
        self.assertEqual(run['misses'], 0)
        read.return_value = '100000000' if target != 1 else '010000000'
        for _ in range(2):
            server.advance(run, 'isolate', target)
        self.assertNotEqual(target, run['late'])
        read.return_value = '0'*(run['late']-1)+'1'+'0'*(9-run['late'])
        server.advance(run, 'isolate', None)
        self.assertFalse(run['reserve'])
        self.assertEqual(run['scene'], 'rollcall-clear')

    @patch('server.stable_mask', return_value='000000001')
    def test_reserve_and_checkpoint(self, read):
        run = dict(scene='rollcall', late=9, misses=0)
        server.advance(run, 'isolate', None)
        self.assertTrue(run['reserve'])
        run['scene']='yard-chase'
        server.advance(run, 'yard-lamp', 1)
        self.assertEqual(run['power'], 1)

    @patch('server.stable_mask', return_value='000100000')
    def test_shuffle_and_mirror(self, read):
        run = dict(scene='accuse', lineup=['도윤', '태성', '민재'])
        server.advance(run, 'pick', 6)
        self.assertEqual(run['scene'], 'yard-reveal')
        self.assertEqual(server.lock_pattern(dict(scene='relay',film='001110010')), '100011010')
        self.assertEqual(server.lock_pattern(dict(scene='relay')), '011010001')
