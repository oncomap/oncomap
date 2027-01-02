"""Validate and expand the read-only OncoMap snapshot. Requires only Python 3.10+."""
import argparse
import gzip
import hashlib
import json
import re
import shutil
import tempfile
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent
PROTEIN = {'120','153','234','125','127','204','221','270'}
PHOSPHO = {'121','149','232','271'}
SECTIONS = PROTEIN | PHOSPHO | set(
    'catalog-records cohorts assaylinks studies values single markers sp info regions matched unmatched histograms assays'.split())
ASSETS = {'atlas.css','atlas.js','routes.js','index.html'}
ROUTES = {
    '/catalog', '/dataset/:id', '/about', '/contact', '/stats', '/statistics',
    '/explore', '/reference', '/cohorts', '/assays', '/statistics/cptac',
    '/statistics/protein-benchmark', '/statistics/pan-cancer-rna', '/statistics/single-cell',
    '/statistics/spatial-proteins', '/statistics/tcga-rna', '/statistics/molecular-profiles',
    '/statistics/relationships',
}
COUNTS = {'catalog':12916,'rna':648449,'protein':84707,'phosphosite':135080}
CATALOG_SHA = '60039b7accef3a8874db7fb5dd81d91331e8dc0f31ed833eda93018b755dc2a5'
RELEASE = '09f7e5b23117d297736bb6da9319d7100d882cbf49389ccbfbf1cf16c69612e4'
FORBIDDEN = re.compile(rb'(?i)workspace|/api/|localStorage|sessionStorage|csrf|saveQuery|type=["\x27]?file\b|importMatrix|mountReviews|mountAccount|/Users/|sourceMappingURL=')
SENSITIVE = re.compile(rb'TCGA-[a-zA-Z0-9]{2}-[a-zA-Z0-9]{4}|/Users/|github\.com/tendayi|BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_[a-zA-Z0-9]{30,}|AKIA[A-Z0-9]{16}|postgres(?:ql)?://|@gmail\.com')


def require(ok, message):
    if not ok:
        raise ValueError(message)


def checked(content, digest, label):
    require(hashlib.sha256(content).hexdigest() == digest, f'Integrity failure for {label}')
    require(not SENSITIVE.search(content), f'Unexpected private identifier in {label}')
    return content


def validate_catalog(records, catalog):
    require(len(set(row['id'] for row in records)) == len(records), 'Duplicate record ID')
    require(all(urlsplit(row['url']).scheme == 'https' and urlsplit(row['url']).hostname
                for row in records), 'Invalid source URL')
    spatial = [row for row in records if row['source'] == 'OncoMap']
    require(len(spatial) == 247 and len(records) - len(spatial) == 12669, 'Unexpected record mix')
    require(Counter(row['curation_status'] for row in spatial) ==
            {'verified':200,'machine_draft':45,'human_reviewed':2}, 'Unexpected curation mix')
    fields = ['id','title','accession','paper_doi','curation_status','last_verified']
    def identity(rows):
        return sorted(tuple(row.get(k) for k in fields) for row in rows)
    require(identity(spatial) == identity(catalog['datasets']), 'Spatial catalog differs from site.json')


def assemble(folder, compare=None):
    manifest = json.loads((BASE / 'manifest.json').read_bytes())
    require(manifest['release'] == RELEASE, 'Wrong release')
    require(manifest['sections'].keys() == SECTIONS and manifest['assets'].keys() == ASSETS, 'Wrong inventory')
    for name, digest in manifest['assets'].items():
        asset = checked((BASE / name).read_bytes(), digest, name)
        require(not FORBIDDEN.search(asset), f'Unexpected capability in {name}')
        (folder / name).write_bytes(asset)
    script = (folder / 'atlas.js').read_bytes()
    # Only declared public paths may serve the app shell on a direct request.
    rules = [line.split() for line in (BASE / '_redirects').read_text().splitlines() if line.strip()]
    require(sorted(rules) == sorted([[path,'/index.html','200'] for path in ROUTES]),
            'Missing public route or unexpected rewrite')
    for path in ROUTES - {'/catalog','/dataset/:id','/stats'}:
        require(("'" + path + "'").encode() in script, 'Missing browser path '+path)
    for name in ('index.html','atlas.js','routes.js'):
        require(not re.search(rb"""href\s*[:=]\s*['"]#[A-Za-z]""",(folder / name).read_bytes()),
                'Found a fragment link in '+name)
    compatibility = checked(gzip.decompress((BASE / 'site.json.gz').read_bytes()), CATALOG_SHA, 'site.json')
    if compare:
        require(compatibility == compare.read_bytes(), 'Re-export the Atlas with the latest spatial records')
    (folder / 'site.json').write_bytes(compatibility)
    (folder / 'data').mkdir()
    totals = Counter()
    consumed = set()
    for key, digest in manifest['sections'].items():
        chunks = sorted((BASE / 'data').glob(key+'.json.gz.*'))
        require(chunks and all(part.name == f'{key}.json.gz.{n:03d}' and not part.is_symlink()
                               and part.stat().st_size <= 512*1024 for n,part in enumerate(chunks)),
                'Invalid chunk set for '+key)
        consumed.update(chunks)
        content = checked(gzip.decompress(b''.join(chunk.read_bytes() for chunk in chunks)), digest, key)
        value = json.loads(content)
        if key == 'catalog-records':
            validate_catalog(value, json.loads(compatibility))
            totals['catalog'] = len(value)
        elif key in PROTEIN:
            totals['protein'] += len(value)
        elif key in PHOSPHO:
            totals['phosphosite'] += len(value)
        elif key == 'values':
            totals['rna'] = sum(len(profiles) for profiles in value.values())
        elif key == 'studies':
            require(len(value) == 32, 'Unexpected TCGA RNA study count')
        elif key == 'assaylinks':
            require(len(value['datasets']) == 847, 'Unexpected assay count')
        filename = f'{key}-{digest[:16]}.json'
        require(filename.encode() in script, 'Browser file map differs for '+key)
        (folder / 'data' / filename).write_bytes(content)
        del value
    require(set((BASE / 'data').iterdir()) == consumed, 'Unexpected data files')
    require(totals == manifest['counts'] == COUNTS, f'Unexpected release counts {dict(totals)}')
    shutil.copyfile(BASE / 'manifest.json', folder / 'atlas-manifest.json')
    for name in ('_headers','_redirects'):
        shutil.copyfile(BASE / name, folder / name)
    print('Validated Atlas', RELEASE[:12], dict(totals), '247 spatial (200 verified), 12669 external')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--compare', type=Path, help='Check the compiled spatial catalog byte for byte')
    parser.add_argument('--check', action='store_true', help='Validate without publishing')
    args = parser.parse_args()
    target = ROOT / '_site'
    with tempfile.TemporaryDirectory(dir=ROOT) as temp:
        new = Path(temp) / 'publish'
        new.mkdir()
        assemble(new,args.compare)
        if args.check:
            return
        if target.exists():
            require(not target.is_symlink() and (target / 'atlas-manifest.json').is_file(),
                    'Move the existing non-Atlas output before building')
            target.rename(Path(temp) / 'previous')
        try:
            new.rename(target)
        except OSError:
            previous = Path(temp) / 'previous'
            if previous.exists():
                previous.rename(target)
            raise


if __name__ == '__main__':
    main()
