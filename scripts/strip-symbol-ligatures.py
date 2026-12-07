"""Make the app's copies of Manrope without its symbol ligatures.

Manrope's standard ligatures turn "(c)" into a copyright sign, "->" and "<-" into arrows,
"--" into a dash, "(>)" into a play button and " <3 " into a heart. In app text those change
what the words say: "21 CFR 101.36(c)" reads "101.36©", and label text read from a photo could
gain arrows. React Native can't switch ligatures off (iOS drops `fontVariant:
['no-common-ligatures']`), so this removes those ligatures from the font files themselves and
keeps the letter ones (fi, fl, ff, ffl, tt).

Run it after updating @expo-google-fonts/manrope, then commit the files it writes:

    python3 scripts/strip-symbol-ligatures.py

Needs fontTools (pip install fonttools). Manrope is under the SIL Open Font License 1.1 with
no reserved font name, which allows modified copies; its licence is copied next to the fonts.
"""

import shutil
import sys
from pathlib import Path

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'node_modules' / '@expo-google-fonts' / 'manrope'
TARGET = ROOT / 'assets' / 'fonts'
WEIGHTS = ['600SemiBold', '700Bold', '800ExtraBold']


def is_letter(glyph: str) -> bool:
    return len(glyph) == 1 and glyph.isalpha()


def strip(font: TTFont) -> list[str]:
    """Removes every ligature in the `liga` feature that isn't made only of letters."""
    gsub = font['GSUB'].table
    lookups = {i for r in gsub.FeatureList.FeatureRecord if r.FeatureTag == 'liga' for i in r.Feature.LookupListIndex}
    removed = []
    for index in sorted(lookups):
        for subtable in gsub.LookupList.Lookup[index].SubTable:
            subtable = getattr(subtable, 'ExtSubTable', subtable)
            ligatures = getattr(subtable, 'ligatures', None)
            if not ligatures:
                continue
            for first in list(ligatures):
                keep = []
                for lig in ligatures[first]:
                    if is_letter(first) and all(is_letter(c) for c in lig.Component):
                        keep.append(lig)
                    else:
                        removed.append(f"{' '.join([first, *lig.Component])} -> {lig.LigGlyph}")
                if keep:
                    ligatures[first] = keep
                else:
                    del ligatures[first]
    return removed


def main() -> int:
    TARGET.mkdir(parents=True, exist_ok=True)
    for weight in WEIGHTS:
        name = f'Manrope_{weight}.ttf'
        font = TTFont(SOURCE / weight / name)
        removed = strip(font)
        if not removed:
            print(f'{name}: no symbol ligatures found; is this a new Manrope?', file=sys.stderr)
            return 1
        font.save(TARGET / name)
        print(f'{name}: removed {len(removed)}: {"; ".join(removed)}')
    shutil.copyfile(SOURCE / 'LICENSE_FONT', TARGET / 'Manrope-OFL.txt')
    return 0


if __name__ == '__main__':
    sys.exit(main())
