"""A real official lesson and classic practice share v3 without losing attempts."""
import os
from playwright.sync_api import sync_playwright, expect
from _release_site import served_site

KEY = 'tw-mahjong-trainer:archive:v3'

def attempts(page):
    return page.evaluate('(key) => JSON.parse(localStorage.getItem(key)).records.map(r => r.id)', KEY)

def play(page, base):
    page.goto(base)
    page.locator('[data-academy-nav="lessons"]').click()
    page.locator('[data-live-action="select-lesson"][data-lesson="academy-l1-01"]').click(timeout=45000)
    page.locator('[data-live-action="begin-lesson"]').click()
    page.locator('[data-live-action="choose"][data-tile="4"]').first.click()
    page.locator('[data-live-action="submit"]').click()
    expect(page.locator('.academy-success')).to_be_visible(timeout=45000)
    saved = attempts(page)
    assert len(saved) == 1
    page.locator('[data-academy-nav="training"]').click()
    page.locator('#hand button[data-tile]').first.click()
    expect(page.locator('#answer')).to_be_visible(timeout=45000)
    current = attempts(page)
    assert len(current) == 2 and current[0] == saved[0], (
        f'going from formal lesson to classic practice retained {sum(x in current for x in saved)}/'
        f'{len(saved)} official attempts; total v3 records {len(current)}'
    )
    page.reload(wait_until='domcontentloaded')
    assert attempts(page) == current

if __name__ == '__main__':
    with served_site() as (base, _), sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('TMT_BROWSER_EXECUTABLE'))
        for size in [(390, 844), (1440, 900)]:
            with browser.new_context(viewport={'width': size[0], 'height': size[1]}) as context:
                play(context.new_page(), base)
                print(f'PASS original Academy attempt and new practice attempt preserved at {size[0]}x{size[1]}')
        browser.close()
