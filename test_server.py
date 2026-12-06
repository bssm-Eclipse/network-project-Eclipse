import sqlite3
import unittest
from unittest.mock import patch
import server


class Sensors(unittest.TestCase):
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
