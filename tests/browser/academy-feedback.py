"""Click through the official structural lessons; no injected scoring or fixtures."""
import os
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright, expect
from _release_site import served_site


def run(browser, base, width, height):
    context = browser.new_context(viewport={'width': width, 'height': height})
    page = context.new_page()
    try:
        page.goto(base)
        page.locator('[data-academy-nav="lessons"]').click()
        page.locator('[data-live-action="select-lesson"][data-lesson="academy-l1-01"]').click(timeout=45000)
        page.locator('[data-live-action="begin-lesson"]').click()
        expect(page.locator('#academy-question h2')).to_contain_text('academy-q-001')
        expect(page.locator('[data-structural-feedback]')).to_have_count(0)
        page.locator('[data-live-action="choose"][data-tile="4"]').first.click()
        expect(page.locator('[data-structural-feedback]')).to_have_count(0)
        page.locator('[data-live-action="submit"]').click()
        block = page.locator('[data-structural-feedback="discard"]')
        expect(block.locator('tbody tr').first).to_contain_text('五萬')
        expect(block.locator('tbody tr').nth(1)).to_contain_text('一筒')
        expect(block.locator('tbody tr').first.locator('td').nth(1)).to_have_text('1')
        expect(block.locator('tbody tr').first.locator('td').nth(2)).to_have_text('32')
        expect(block.locator('tbody tr').nth(1).locator('td').nth(1)).to_have_text('0')
        expect(block.locator('tbody tr').nth(1).locator('td').nth(2)).to_have_text('4')
        expect(page.locator('.academy-success')).to_be_visible()
        page.locator('[data-live-action="next"]').click()
        expect(page.locator('#academy-question h2')).to_contain_text('academy-q-002')
        expect(page.locator('[data-structural-feedback]')).to_have_count(0)
        for tile in [19, 0]:
            page.locator(f'[data-live-action="choose"][data-tile="{tile}"]').click()
        page.locator('[data-live-action="submit"]').click()
        block = page.locator('[data-structural-feedback="wait"]')
        expect(block).to_contain_text('選對：二索 ×')
        expect(block).to_contain_text('漏選：三索 ×')
        expect(block).to_contain_text('六索 ×')
        expect(block).to_contain_text('誤選：一萬')
        expect(page.locator('.academy-success')).to_be_visible()
        stored = page.evaluate("""() => JSON.parse(localStorage.getItem(
          'tw-mahjong-trainer:archive:v3')).records.map(({grade,errorTypes})=>({grade,errorTypes}))""")
        assert [record['grade'] for record in stored] == ['improve', 'improve']
        assert stored[1]['errorTypes'] == ['missed-winning-tile', 'false-winning-tile']
        # Reopen genuinely offline after both wrongly answered questions become due.
        page.wait_for_function('Boolean(navigator.serviceWorker.controller)', timeout=45000)
        page.clock.set_fixed_time(datetime.now(timezone.utc) + timedelta(days=2))
        context.set_offline(True)
        page.reload(wait_until='domcontentloaded')
        review = page.locator('[data-live-action="review-question"]')
        expect(review).to_have_count(2, timeout=45000)
        page.locator('[data-live-action="review-question"][data-question="academy-q-001"]').click()
        expect(page.locator('#academy-question h2')).to_contain_text('academy-q-001')
        expect(page.locator('[data-structural-feedback]')).to_have_count(0)
    finally:
        context.close()


if __name__ == '__main__':
    with served_site() as (base, _), sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv('TMT_BROWSER_EXECUTABLE'))
        for viewport in [(390, 844), (1440, 900)]:
            run(browser, base, *viewport)
            print(f'PASS Academy feedback {viewport[0]}×{viewport[1]}')
        browser.close()
