"""Run from the staging repository root after building the two pinned worktrees."""
from pathlib import Path
from shutil import copytree, copyfile
from subprocess import check_output
import sys

for lab, tree, commit in [
    ('physics', Path(sys.argv[1]), '644714793eeca05068b49a4b1e3cc710b28b8b8f'),
    ('photo', Path(sys.argv[2]), '44ddd93758db60016ace6287f6ceeb7e216b9936'),
]:
    assert check_output(['git','rev-parse','HEAD'], cwd=tree, text=True).strip() == commit
    out = Path(f'public/play/{lab}-lab-v2')
    if lab == 'physics':
        source = tree / 'public/play/physics-lab/index.html'
        assert source.read_bytes() == (tree/'dist-lab/index.html').read_bytes()
        out.mkdir(exist_ok=True)
        copyfile(source, out/'index.html')
    else:
        copytree(tree/'dist-lab/site/play/photo-lab',out,dirs_exist_ok=True)
    page = out/'index.html'
    html = page.read_text().replace('</title>', ' 2 · 실험판</title>')
    badge = f'<nav style="position:fixed;right:max(12px,env(safe-area-inset-right));top:calc(60px + env(safe-area-inset-top));padding:5px 9px;background:#141b25ed;color:#ffcb32;font:bold 12px/1.5 Arial;border-radius:7px">{lab.upper()} LAB 2 실험판　<a style="color:white" href="../{lab}-lab/">기존판</a>　<a style="color:white" href="../lab-versions/">목록</a></nav>'
    if lab == 'photo':
        html = html.replace('EXPERIMENT 13', 'PHOTO LAB 2 실험판　<a style="color:white" href="../photo-lab/">기존판</a>　<a style="color:white" href="../lab-versions/">목록</a>')
        badge = '<style>body:not(.match) nav{display:none}</style>' + badge
    page.write_text(html.replace('</header>', '</header>'+badge))
