"""Controlled browser layout: actual AR03 CSS, DOM from actual BsPageColumns
component source executed against Department replay TSX. Not a native app run."""
import json,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
css=(root.parent/'BootstrapSource/client/packages/my-bs-controls/src/page-framework/layout/BsPageColumns.css').read_text()
evidence=Path(sys.argv[1]); results=[]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for case,count in [('A-original',1),('B-two-sections',2)]:
        dom=(evidence/case/'layout-dom.html').read_text()
        for width in [1440,1200,1199,1000,390]:
            page=browser.new_page(viewport={'width':width,'height':900})
            page.set_content('<style>'+css+'\nbody{margin:0} section{border:1px solid #888;padding:8px}</style>'+dom)
            rects=page.locator('.scope > .bs-page-columns > .bs-page-column').evaluate_all('(els)=>els.map(e=>({x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,width:e.getBoundingClientRect().width,span:getComputedStyle(e).gridColumnStart}))')
            assert len(rects)==count
            assert all(r['span']==('span 6' if width>=1200 else 'span 12') for r in rects),rects
            assert abs(rects[0]['width']-( (width-12)/2 if width>=1200 else width))<1,rects
            if count==2:
                if width>=1200: assert rects[1]['y']==rects[0]['y'] and rects[1]['x']>rects[0]['x']
                else: assert rects[1]['x']==rects[0]['x'] and rects[1]['y']>rects[0]['y']
            results.append({'case':case,'viewport':width,'columns':rects,'pass':True});page.close()
    browser.close()
(evidence/'browser-layout-results.json').write_text(json.dumps(results,indent=2)+'\n')
print(f'PASS {len(results)} Chromium geometry checks using AR03 layout CSS and component-produced DOM; desktop half widths; below 1200px full-width stacking')
