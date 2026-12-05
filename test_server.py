import unittest
from unittest.mock import patch
import server


class Sensors(unittest.TestCase):
    @patch('server.read_board')
    def test_calibrate_and_unlock(self, read):
        r = dict(scene='room', mode='sensor', clues=['clock','desk'])
        read.return_value = [800]*9
        server.advance(r,'bright',None)
        with self.assertRaises(ValueError):
            server.advance(r,'dark',None)
        read.return_value = [100]*9
        server.advance(r,'dark',None)
        with self.assertRaises(ValueError):
            server.advance(r,'unlock','100010010')
        read.return_value = [100,800,800,800,100,800,800,100,800]
        server.advance(r,'unlock',None)
        self.assertEqual(r['scene'],'hall')

    @patch('server.board_mask',side_effect=['100010001','100010000'])
    def test_unstable(self, read):
        with self.assertRaisesRegex(ValueError,'흔들'):
            server.advance(dict(scene='store',mode='sensor',clues=['left','right']),'unlock',None)
