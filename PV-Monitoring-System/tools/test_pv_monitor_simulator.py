"""Run: python -B -m unittest test_pv_monitor_simulator"""

import re
import unittest
from pathlib import Path

import pv_monitor_simulator as sim

ROOT = Path(__file__).parent.parent
FIRMWARE = ROOT / "lib" / "Task" / "SendDataTask" / "SendDataTask.cpp"
MAIN = ROOT / "src" / "main.cpp"


def parse(line):
    head, fields, ts = line.split(" ")
    return head, dict(f.split("=", 1) for f in fields.split(",")), int(ts)


class SimulatorTest(unittest.TestCase):
    def test_first_device_matches_firmware_device_id_and_others_are_numbered(self):
        firmware_id = re.search(r'kDeviceId\[\] = "([^"]+)"', MAIN.read_text(encoding="utf-8")).group(1)
        self.assertEqual(sim.device_ids(3), [firmware_id, f"{firmware_id}-02", f"{firmware_id}-03"])

    def test_line_has_same_field_names_as_firmware(self):
        firmware = set(re.findall(r'addField\("(\w+)"', FIRMWARE.read_text(encoding="utf-8")))
        _, fields, _ = parse(sim.line_protocol("Kirei-PV", 1_700_000_000.0))
        self.assertEqual(set(fields), firmware)

    def test_line_has_firmware_tags_types_and_ms_timestamp(self):
        head, fields, ts = parse(sim.line_protocol("Kirei-PV-02", 1_700_000_000.5))
        self.assertRegex(head, r"^pv_monitoring,device_id=Kirei-PV-02,charging_status=[0-3]$")
        self.assertEqual(ts, 1_700_000_000_500)
        self.assertEqual(fields["inverter_valid"], "true")
        for name, value in fields.items():
            if name in ("mppt_fault_code", "wifi_rssi"):
                self.assertRegex(value, r"^-?\d+i$", name)
            elif name != "inverter_valid":
                self.assertRegex(value, r"^-?\d+\.\d+$", name)

    def test_backfill_covers_requested_hours_every_minute_for_each_device(self):
        lines = sim.backfill_lines(["a", "b"], hours=2, now=1_700_000_000.0)
        times = sorted({parse(line)[2] for line in lines})
        self.assertEqual(len(lines), 2 * 120)
        self.assertEqual(times[-1] - times[0], 119 * 60_000)
        self.assertLess(times[-1], 1_700_000_000_000)


if __name__ == "__main__":
    unittest.main()
