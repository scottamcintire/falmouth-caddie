#!/usr/bin/env python3
"""Falmouth AI Caddie — assemble the published test site into docs/ (GitHub Pages: branch main, folder /docs).
  python3 -I tools/build_play.py --holes 9 && python3 -I tools/build_site.py
docs/index.html (home: hole status) + docs/play/ (copy of prototype/play). docs/ is generated; never edit it by hand."""
import os, shutil
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); P = lambda *a: os.path.join(ROOT, *a)
out = P('docs')
if os.path.exists(out): shutil.rmtree(out)
os.makedirs(out); shutil.copy2(P('site_src', 'index.html'), os.path.join(out, 'index.html'))
shutil.copytree(P('prototype', 'play'), os.path.join(out, 'play'))
open(os.path.join(out, '.nojekyll'), 'w').close()
print('site built:', out, sorted(os.listdir(out)))
