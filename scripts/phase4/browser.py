"""Exercise the real login screen and app request functions against loopback only."""
import json
import os
import re
import secrets
import subprocess
import sys
import uuid
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
API = 'http://127.0.0.1:54321'
SITE = 'http://127.0.0.1:8177'
ASSETS = {'/' + f.name: f for f in ROOT.glob('*.js')}


def test_html(key):
    html = (ROOT / 'index.html').read_text()
    for name, value in [('SUPABASE_URL', API), ('SUPABASE_PUBLISHABLE_KEY', key)]:
        html, count = re.subn(rf"const {name}='[^']+';", f"const {name}={json.dumps(value)};", html)
        if count != 1:
            raise RuntimeError('Unexpected app configuration')
    if '.supabase.co' in html:
        raise RuntimeError('Hosted backend in fixture')
    return html


def login(browser, html, email, password, width):
    ctx = browser.new_context(viewport={'width': width, 'height': 900}, service_workers='block')
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))

    def route(req):
        url = urlsplit(req.request.url)
        origin = f'{url.scheme}://{url.netloc}'
        if origin == SITE and url.path == '/':
            req.fulfill(content_type='text/html', body=html)
        elif origin == SITE and url.path in ASSETS:
            req.fulfill(path=str(ASSETS[url.path]))
        elif origin == API and url.path.startswith(('/auth/v1/', '/functions/v1/')):
            req.continue_()
        else:
            if req.request.resource_type in ('xhr', 'fetch'):
                errors.append('Blocked nonfixture request to ' + origin)
            req.abort()

    ctx.route('**/*', route)
    # The app's existing integration switch applies only to this intercepted page.
    page.goto(SITE + '/?grTest=0')
    page.fill('#authEmail', email)
    page.fill('#authPassword', password)
    with page.expect_response(lambda r: r.url.endswith('/functions/v1/golfiq-import')
                              and r.request.method == 'POST', timeout=90000) as ready:
        page.click('#authSubmit')
    assert ready.value.ok, ready.value.status
    page.wait_for_selector('#appShell', state='visible')
    page.wait_for_function("!platoonSyncBusy && document.querySelector('#syncPill').classList.contains('ok')")
    assert not errors, errors
    return page, errors


def call(page, action, **params):
    func = 'callPlatoonFunction' if action in ('bootstrap', 'save_state') else 'callImportFunction'
    return page.evaluate(f'payload => {func}(payload)', dict(action=action, **params))


def rejected(fragment, fn):
    try:
        fn()
    except Exception as err:
        if fragment.lower() in str(err).lower():
            return
        raise
    raise AssertionError('Expected rejection: ' + fragment)


def controls(page, parsed, rows):
    width = page.viewport_size['width']
    page.set_default_timeout(8000)
    alerts, attempts = [], []
    def intercept(route):
        req = route.request
        if req.method != 'POST':
            return route.fallback()
        body = req.post_data_json
        action = body.get('action')
        headers = {'Access-Control-Allow-Origin': SITE}
        if action == 'parse':
            assert body['images'][0]['data'].startswith('/9j/')
            return route.fulfill(json=parsed, headers=headers)
        if action == 'parse_personal_round_directions':
            return route.fulfill(json={}, headers=headers)
        if action == 'save':
            attempts.append(body['round_request_id'])
            if len(attempts) == 1:
                return route.fulfill(status=503, json={'error':'fixture outage'}, headers=headers)
        route.fallback()
    page.route(API + '/functions/v1/*', intercept)
    def respond(d):
        alerts.append(d.message)
        if d.type == 'prompt' and len(alerts) == 3:
            d.accept('1')
        else:
            d.dismiss()
    page.on('dialog', respond)
    image = dict(name='card.png', mimeType='image/png', buffer=page.locator('#importBtn').screenshot())
    def review():
        page.click('#importBtn')
        page.set_input_files('#fileInput', image)
        assert 'card.png' in page.inner_text('#fileList')
        page.click('#analyzeImport')
        page.wait_for_selector('#importReview')
        assert '72' in page.inner_text('#importReview')
    review()
    page.click('#backImport')
    page.click('#closeImport')
    assert not rows()
    review()
    page.click('#saveImport')
    page.wait_for_selector('#saveImport:enabled')
    assert alerts == ['fixture outage'] and not rows(), alerts
    page.click('#saveImport')
    page.wait_for_selector('#importDialog', state='hidden')
    assert len(attempts) == 2 and attempts[0] == attempts[1]
    saved, = rows()
    assert saved['scores'] == [4]*18
    print('PASS upload, cancel, failure and retry', width)
    review()
    assert page.is_enabled('#saveImport'), 'second save disabled'
    page.click('#saveImport')
    assert alerts[-1].startswith('Add to which round')
    assert rows() == [saved]
    page.click('#saveImport')
    page.wait_for_selector('#importDialog', state='hidden')
    saved_again, = rows()
    assert saved_again['id'] == saved['id'] and saved_again['import_id'] == saved['import_id']
    saved = saved_again
    print('PASS second import, same-day cancel and confirmed merge', width)
    page.click('[data-view="rounds"]')
    page.click('[data-round-action]')
    page.fill('#editNet', '69')
    page.click('#closeEditRound')
    assert rows() == [saved]
    page.click('[data-round-action]')
    page.fill('#editNet', '70')
    with page.expect_navigation():
        page.click('#saveEditRound')
    page.wait_for_selector('#appShell', state='visible')
    updated, = rows()
    assert updated['id'] == saved['id'] and updated['scores'] == saved['scores']
    page.click('[data-view="rounds"]')
    page.click('[data-round-action]')
    assert page.input_value('#editNet') == '70'
    print('PASS score correction after reload', width)



def case(browser, admin, html, n, first):
    email = uuid.uuid4().hex + '@example.com'
    password = secrets.token_urlsafe(24) + 'Aa1!'
    user = admin.post('/auth/v1/admin/users', data=dict(email=email, password=password, email_confirm=True))
    assert user.ok, ('local user setup', user.status)
    uid = user.json()['id']
    group = str(uuid.uuid4())
    for table, row in [
        ('golfrecon_platoons', dict(id=group, name='Test group', season_year=2026, created_by=uid)),
        ('golfrecon_platoon_members', dict(platoon_id=group, user_id=uid, client_key='member',
                                          display_name='Fixture Golfer', role='chief', status='active'))
    ]:
        added = admin.post('/rest/v1/' + table, data=row)
        assert added.ok, (table, added.status)

    a, ea = login(browser, html, email, password, 1440)
    b, eb = login(browser, html, email, password, 390)
    old = call(b, 'bootstrap')['platoon']
    snapshot = call(a, 'bootstrap')['platoon']
    assert snapshot['serverId'] == group and old['syncRevision'] == snapshot['syncRevision']
    color = 'Green' if n == 12 else 'Blue'
    course = f'calusa-country-club-{color.lower()}-iii-{n}-holes'
    name = 'Calusa Country Club — ' + color
    day = '2026-12-20'
    holes = [dict(hole=i+1, score=4, par=4) for i in range(n)]
    seed = dict(member_id='member', fingerprint=str(uuid.uuid4()), date=day, course_id=course,
                course_name=name, holes=holes, gross=n*4)
    snapshot['missions'] = [dict(id='outing', date=day, courseId=course, locationName=name,
                                 participants=['member'], status='completed', type='battle',
                                 results=[dict(scorecard_seed=seed, gross=n*4)])]
    parsed = dict(round=dict(date=day, course_id=course, course_name=name, tees='III', holes=n,
                             gross_score=n*4, holes_detail=[dict(h, putts=2) for h in holes]))

    def rows():
        result = admin.get('/rest/v1/golfiq_rounds?user_id=eq.' + uid)
        assert result.ok, result.status
        return result.json()

    def one():
        data = rows()
        assert len(data) == 1, len(data)
        r = data[0]
        assert (r['course_id'], r['holes'], len(r['scores'])) == (course, n, n), (r['course_id'], r['holes'])
        assert r['scores'] == [4]*n
        return r

    def mission():
        result = call(a, 'save_state', snapshot=snapshot)
        report = result['personalRounds']
        assert report['saved'] == 1 and not report['errors'], report
        assert len(result['platoon']['missions']) == 1

    def save():
        return call(b, 'save', parsed=parsed, round_request_id=str(uuid.uuid4()))

    if first in ('desktop', 'mobile'):
        controls(a if first == 'desktop' else b, parsed, rows)
        assert not ea + eb, ea + eb
        return
    if first == 'personal':
        if n == 18:
            # Simulate losing a successful response and resending from a second device.
            request = dict(parsed=parsed, round_request_id=str(uuid.uuid4()))
            created = call(b, 'save', **request)
            retry = call(a, 'save', **request)
            assert created['round_id'] == retry['round_id'] == one()['id']
            assert created['id'] == retry['id'] == one()['import_id']
            print('PASS 18 cross-device retry retained both IDs')
        else:
            save()
        initial = one()
        mission()
    else:
        mission()
        initial = one()
        call(b, 'backfill', round_id=initial['id'], parsed=parsed)
    current = one()
    assert current['id'] == initial['id'] and current['import_id'] == initial['import_id']
    assert current['putts'] == [2]*n and current['source_key'].startswith('mission:')
    rejected('PLATOON_STALE', lambda: call(b, 'save_state', snapshot=old))
    assert len(call(b, 'bootstrap')['platoon']['missions']) == 1
    rejected('Possible duplicate or archived round' if n == 18 else 'Round already present', save)
    parsed['round']['holes_detail'][0]['score'] = 5
    parsed['round']['holes_detail'][1]['score'] = 3
    rejected('conflicting score', lambda: call(b, 'backfill', round_id=current['id'], parsed=parsed))
    assert one() == current
    call(a, 'delete', id=current['import_id'])
    assert one()['archived_at']
    call(b, 'restore', id=current['id'])
    restored = one()
    assert restored['id'] == current['id'] and not restored['archived_at']
    assert restored['import_id'] == current['import_id'] and restored['putts'] == [2]*n
    if n == 18:
        for page in (a, b):
            page.reload()
            page.wait_for_selector('#appShell', state='visible')
            page.wait_for_function("!platoonSyncBusy && document.querySelector('#syncPill').classList.contains('ok')")
            fresh = call(page, 'bootstrap')['platoon']
            assert fresh['serverId'] == group and len(fresh['missions']) == 1
            assert fresh['missions'][0]['id'] == 'outing'
            assert one() == restored
        print('PASS 18 desktop and mobile reload after restore', first)
    if first == 'personal' and n == 18:
        extra = str(uuid.uuid4())
        plaque = 'mytime-masters-tees-18-holes'
        for table, row in [
            ('golfiq_courses', dict(id=plaque, name='MyTime Masters', tees='Unknown')),
            ('golfiq_rounds', dict(id=str(uuid.uuid4()), user_id=uid, source_key='mission:summary-'+uid,
                played_on=day, course_id=plaque, gross=0, net=91, holes=18, scores=[])),
            ('golfiq_round_imports', dict(id=extra, user_id=uid, played_on=day, parsed=parsed, source_app='fixture')),
            ('gr_round_sources', dict(golfer=uid, source='import:'+extra, receipt_id=extra, canonical=current['id'])),
            ('golfiq_putting_details', [dict(user_id=uid, import_id=extra, round_date=day, course_id=course,
                source_key=extra+str(i), hole=i, distance=10, putts=2) for i in range(1,19)]),
            ('golfiq_putting_details', dict(user_id=uid, import_id=current['import_id'], round_date=day,
                source_key='primary-'+uid, hole=1, distance=12, putts=2, course_id=course))
        ]:
            response = admin.post('/rest/v1/'+table, data=row)
            assert response.ok, (table, response.status)
        for device in (a,b):
            device.reload()
            device.wait_for_function("!platoonSyncBusy && document.querySelector('#syncPill').classList.contains('ok')")
            stats = device.evaluate("""id => ({stats:courseRoundStats(id), options:courseDropdownOptions(id),
                rounds:db.rounds.length,putts:db.puttingDetails})""", course)
            assert stats['rounds']==1 and stats['stats']['score']==72 and stats['stats']['putts']==36, stats['stats']
            assert plaque not in stats['options'] and course in stats['options']
            assert len(stats['putts'])==18 and all(p['roundId']==current['id'] for p in stats['putts'])
            assert next(p['distance'] for p in stats['putts'] if p['hole']==1)==12
            print('PASS course picker, personal totals, secondary putting and primary precedence',device.viewport_size['width'])
        call(a,'delete',id=current['import_id'])
        hidden = b.evaluate("() => callImportFunction({action:'bootstrap'})")
        assert not hidden['rounds'] and not hidden['puttingDetails']
        assert not call(b,'list')['imports']
        call(b,'restore',id=current['id'])
        assert len(a.evaluate("() => callImportFunction({action:'bootstrap'})")['puttingDetails'])==18
        print('PASS secondary import archive and restore')
    if first == 'mission' and n == 18:
        # The existing standalone outing must never contribute to this War.
        state = call(a, 'bootstrap')['platoon']
        war = dict(id='cup', title='Fixture Cup', type='war', status='planned',
                   date=day, format='Points', participants=[], results=[])
        points = dict(id='cup-day', date=day, title='Fixture Day', type='battle',
                      locationName=name, courseId=course, notes='[[GR_WAR:cup]]',
                      status='completed', participants=[], format='Net stroke play',
                      results=[dict(player_name='Guest Alpha', gross=82, net=70, raw_points=4, finish_position=1),
                               dict(player_name='Guest Beta', gross=80, net=71, raw_points=2, finish_position=2)])
        state['missions'].extend([war, points])
        for expected in (4, 1):
            card = next(m for m in state['missions'] if m['id'] == 'cup-day')
            card['results'][0]['raw_points'] = expected
            written = call(a, 'save_state', snapshot=state)
            assert not written['personalRounds']['errors']
            b.reload()
            b.wait_for_selector('#appShell', state='visible')
            b.wait_for_function("!platoonSyncBusy && document.querySelector('#syncPill').classList.contains('ok')")
            state = call(b, 'bootstrap')['platoon']
            assert len(state['missions']) == 3
            board = b.evaluate("p => window.grWarStandings(p, p.missions.find(m => m.id === 'cup'))", state)
            assert board['completed'] == 1 and len(board['rows']) == 2
            assert [r['points'] for r in board['rows']] == sorted([expected, 2], reverse=True)
            totals = {r['name']: (r['net'], r['gross'], r['points']) for r in board['rows']}
            assert totals == {'Guest Alpha': (70, 82, expected), 'Guest Beta': (71, 80, 2)}, totals
            assert one()['id'] == restored['id']
            for device in (a, b):
                device.reload()
                device.wait_for_function("!platoonSyncBusy && document.querySelector('#syncPill').classList.contains('ok')")
                device.click('[data-view="groups"]', timeout=8000)
                cells = device.locator('.gr-war-board tbody tr')
                cells.first.wait_for(timeout=8000)
                assert cells.count() == 2
                assert ('Guest Alpha' if expected == 4 else 'Guest Beta') in cells.first.inner_text()
                assert cells.first.locator('td').last.inner_text() == str(max(expected, 2))
            print('PASS 18 War totals and ranking after mobile reload, Alpha points', expected)
    assert not ea + eb, ea + eb


def main():
    work = Path(os.environ['RUNNER_TEMP']) / 'gr-phase4'
    status = json.loads(subprocess.check_output(['supabase', 'status', '-o', 'json'], cwd=work))
    if status['API_URL'] != API:
        raise RuntimeError('Refusing nonfixture endpoint')
    key = status['SERVICE_ROLE_KEY']
    html = test_html(status['ANON_KEY'])
    failures = 0
    with sync_playwright() as p:
        admin = p.request.new_context(base_url=API, extra_http_headers={'apikey': key, 'Authorization': 'Bearer '+key})
        browser = p.chromium.launch()
        for n in (18, 12):
            for first in (('personal', 'mission', 'desktop', 'mobile') if n == 18 else ('personal', 'mission')):
                label = f'{n} holes, {first} first'
                try:
                    case(browser, admin, html, n, first)
                    print('PASS', label)
                except Exception as exc:
                    failures += 1
                    import traceback
                    line = traceback.extract_tb(exc.__traceback__)[-1].lineno
                    detail = str(exc).splitlines()[0] if str(exc) else type(exc).__name__
                    print('FAIL', label, 'line', line, detail.replace(key, '[redacted]')[:240])
                finally:
                    for ctx in list(browser.contexts):
                        ctx.close()
        browser.close()
        admin.dispose()
    return int(failures > 0)


if __name__ == '__main__':
    sys.exit(main())
