"""Run with Python Playwright and Chromium installed. All requests are intercepted."""
from pathlib import Path
from urllib.parse import urlparse
import os
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
assets = {f.name: f for f in [root / 'index.html', *root.glob('*.js')]}

def serve(route):
    url = urlparse(route.request.url)
    file = assets.get(url.path.lstrip('/') or 'index.html')
    if url.hostname == 'golfrecon.invalid' and file:
        route.fulfill(path=str(file))
    else:
        route.abort()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for size in [(390, 844), (1440, 900)]:
        page = browser.new_page(viewport=dict(zip(('width','height'),size)), service_workers='block')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.route('**/*', serve)
        page.goto('https://golfrecon.invalid/')
        page.wait_for_function('typeof window.grGroupsView === "function"')
        labels = page.evaluate("""() => {
          const shell=document.createElement('div');
          shell.innerHTML=window.grGroupsView();
          return shell.querySelector('.gr-platoon-subnav').textContent;
        }""")
        assert all(label in labels for label in ('Home','Calendar','Locker')), labels
        assert not errors, errors
        print('Navigation rendered',size)

        page.evaluate("""() => {
          const c={id:'demo',name:'Test Club',pars:[4,3],holeNumbers:[1,2],handicaps:[1,2]};
          db.courses=[c];
          db.rounds=Array.from({length:10},(_,i)=>({
            id:'r'+i,courseId:c.id,date:'2026-10-'+(20+i),scores:[i===9?null:3+i%3,3],
            putts:[i===8?0:i%3,1],fairways:[i%2, null],gir:[0,1],
            fairwayDirections:[i%2?'hit':i===8?'right':'left',null],
            girDirections:[i%2?'long':null,'hit']
          }));
          applyParsedDirectionsToRound(db.rounds[8],{round:{holes_detail:[
            {hole:1,gir_direction:'short',fairway_direction:'right'}]}});
          const p=platoonDefault();
          p.name='Test Club';
          const dt=new Date(),date=dt.getFullYear()+'-'+String(dt.getMonth()+1).padStart(2,'0')+'-12';
          const base={status:'planned',type:'battle',date,results:[],participants:[],locationName:'Test Club'};
          p.missions=[{...base,type:'war',id:'war1',title:'Winter Cup'},
            {...base,id:'kid',title:'Cup round',notes:'[[GR_WAR:war1]]'},
            {...base,id:'solo',title:'Saturday'},
            {...base,id:'orphan',title:'Other round',notes:'[[GR_WAR:missing]]'}];
          writePlatoonLocal(p);
          document.getElementById('appShell').style.display='block';
          const header=document.querySelector('header.topbar');
          document.body.replaceChildren(header);
          const host=document.createElement('main');
          host.style.cssText='margin:0 auto;width:calc(100% - 36px);max-width:560px';
          document.body.append(host);
          host.innerHTML=pregameHoleInsightsHtml(c)+window.grGroupsView();
        }""")
        assert page.locator('.topbar #syncPill,.topbar .brand-meta').count()==0
        assert 'V16.4' not in page.locator('.topbar').inner_text()
        history=page.locator('.hole-history')
        assert history.locator('thead th').all_text_contents()==['Date']+['10/'+str(i) for i in range(21,29)]
        assert history.locator('tbody tr').all_text_contents()==['Score45345345','Putts12012010','Fairway✓←✓←✓←✓→','Green↑×↑×↑×↑↓'], history.inner_text()
        assert history.evaluate('t=>t.querySelector("tr th:last-child").getBoundingClientRect().right<=t.parentElement.getBoundingClientRect().right+1')
        assert page.evaluate("holeLastRound('demo',1).score")==5
        assert 'Fairway' not in page.evaluate("holeHistoryHtml(holeMemory('demo')[1])")
        assert page.locator('[data-mission-id="kid"]').count()==1
        assert page.locator('#grUpcomingMissions [data-mission-id]').count()==2
        assert not page.locator('[data-mission-id="kid"]').is_visible()
        page.locator('.gr-war-schedule summary').click()
        assert page.locator('[data-mission-id="kid"]').is_visible()
        assert page.evaluate("""() => {
            const p=loadPlatoonLocal();
            p.missions=p.missions.filter(m=>['kid','war1'].includes(m.id));
            writePlatoonLocal(p);
            return !window.grGroupsView().includes('id="grUpcomingMissions"') &&
              window.grWarChildMissions(loadPlatoonLocal(),p.missions[0]).length===1;
        }""")
        assert not errors,errors
        print('PASS chronological history, compact header, grouped War and orphan visibility',size)
        page.close()
    browser.close()
