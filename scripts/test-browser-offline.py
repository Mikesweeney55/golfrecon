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
        page.close()
    browser.close()
