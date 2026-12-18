"""Actual wait answer explains a missed tile and a locally plausible false tile."""
import os
from playwright.sync_api import sync_playwright, expect
from _release_site import served_site, deterministic_uuids, queue_seed

TILE_PROOF='[data-wait-proof="v1"]'

def academy(page,base):
    page.goto(base)
    page.locator('[data-academy-nav="lessons"]').click()
    page.locator('[data-live-action="select-lesson"][data-lesson="academy-l1-01"]').click(timeout=45000)
    page.locator('[data-live-action="begin-lesson"]').click()
    page.locator('[data-live-action="choose"][data-tile="4"]').first.click()
    page.locator('[data-live-action="submit"]').click()
    expect(page.locator('.academy-success')).to_be_visible()
    page.locator('[data-live-action="next"]').click()
    expect(page.locator('#academy-question h2')).to_contain_text('academy-q-002')
    assert page.locator(TILE_PROOF).count()==0
    for tile in [19,24]:  # Real 2索 and tempting but false 7索; 3索 and 6索 omitted.
        page.locator(f'[data-live-action="choose"][data-tile="{tile}"]').click()
    assert page.locator(TILE_PROOF).count()==0
    page.locator('[data-live-action="submit"]').click()
    expect(page.locator('.academy-success')).to_be_visible()
    proof=page.locator('#academy-grade '+TILE_PROOF)
    assert proof.count()==1, 'saved result gives wait labels but no complete hand decomposition'
    proof.locator('summary').click()
    expect(proof.locator('[data-wait-witness="20"]')).to_contain_text('漏選：三索')
    expect(proof.locator('[data-wait-witness="20"] [data-witness-meld]')).to_have_count(5)
    expect(proof.locator('[data-wait-witness="20"] [data-witness-pair]')).to_have_count(1)
    expect(proof.locator('[data-wait-false="24"]')).to_contain_text('五索、六索、七索')
    expect(proof.locator('[data-wait-false="24"]')).to_contain_text('整手仍無法')

def classic_offline(context,page):
    page.wait_for_function('Boolean(navigator.serviceWorker.controller)',timeout=45000)
    context.set_offline(True)
    page.locator('[data-academy-nav="training"]').click()
    queue_seed(page,'wait-proof-browser-0')
    page.locator('[data-mode="multi_wait"]').click()
    assert page.locator(TILE_PROOF).count()==0
    page.locator('#wait-options [data-wait="11"]').click()
    page.locator('#submit-waits').click()
    proof=page.locator('#wait-proof-host '+TILE_PROOF)
    proof.locator('summary').focus()
    page.keyboard.press('Enter')
    expect(proof.locator('[data-wait-witness="20"] [data-witness-meld]')).to_have_count(5)
    expect(proof.locator('[data-wait-false="11"]')).to_contain_text('三筒')
    expect(proof.locator('[data-wait-false="11"]')).to_contain_text('整手仍無法')
    page.locator('#next').click()
    assert page.locator(TILE_PROOF).count()==0, 'next question retained previous answer proof'

if __name__=='__main__':
    with served_site() as (base,_), sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('TMT_BROWSER_EXECUTABLE'))
        for size in [(390,844),(1440,900)]:
            with browser.new_context(viewport={'width':size[0],'height':size[1]}) as context:
                deterministic_uuids(context)
                page=context.new_page()
                academy(page,base)
                classic_offline(context,page)
                print(f'PASS Academy missed wait, false-sequence proof and classic offline {size[0]}x{size[1]}')
        browser.close()
