"""Actual wait answer explains a missed tile and a locally plausible false tile."""
import os
from playwright.sync_api import sync_playwright, expect
from _release_site import served_site, deterministic_uuids, queue_seed, archive

TILE_PROOF='[data-wait-proof="v2"]'
DIAGNOSTIC='tw-mahjong-trainer:structural-diagnostic:v1'

def academy(page,base):
    page.goto(base)
    diagnostic=page.evaluate('''async key=>{
      const {createStructuralDiagnostic}=await import('./src/academy/structural-diagnostic.js');
      createStructuralDiagnostic(localStorage).start('before');
      return localStorage.getItem(key);
    }''',DIAGNOSTIC)
    assert diagnostic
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
    proof.locator(':scope > summary').click()
    expect(proof.locator('[data-wait-witness="20"]')).to_contain_text('漏選：三索')
    expect(proof.locator('[data-wait-witness="20"] [data-witness-meld]')).to_have_count(5)
    expect(proof.locator('[data-wait-witness="20"] [data-witness-pair]')).to_have_count(1)
    expect(proof.locator('[data-wait-false="24"]')).to_contain_text('五索、六索、七索')
    expect(proof.locator('[data-wait-false="24"]')).to_contain_text('整手仍無法')
    wrong=proof.locator('[data-wait-false="24"]')
    expect(wrong.locator('[data-wait-best-eye="19"]')).to_contain_text('二索作將眼，最多 4 組面子')
    expect(wrong.locator('[data-wait-best-eye="19"]')).to_contain_text('四索、五索、七索')
    details=wrong.locator('.wait-eye-details')
    expect(details).to_be_visible()
    expect(details.locator('[data-wait-eye="23"]')).to_be_hidden()
    details.locator('summary').focus()
    page.keyboard.press('Enter')
    expect(details.locator('[data-wait-eye]')).to_have_count(5)
    expect(details.locator('[data-wait-eye="23"]')).to_contain_text('六索作將眼，最多 4 組面子')
    expect(details.locator('[data-wait-eye="23"]')).to_contain_text('二索、二索、四索')
    expect(page.locator('#academy-grade')).to_contain_text('評分 25%')
    assert archive(page)['records'][-1]['score']==0.25
    assert page.evaluate('(key)=>localStorage.getItem(key)',DIAGNOSTIC)==diagnostic
    return diagnostic


def classic_offline(context,page,diagnostic):
    prior=archive(page)['records']
    page.wait_for_function('Boolean(navigator.serviceWorker.controller)',timeout=45000)
    context.set_offline(True)
    page.locator('[data-academy-nav="training"]').click()
    queue_seed(page,'wait-proof-browser-0')
    page.locator('[data-mode="multi_wait"]').click()
    assert page.locator(TILE_PROOF).count()==0
    page.locator('#wait-options [data-wait="11"]').click()
    page.locator('#submit-waits').click()
    proof=page.locator('#wait-proof-host '+TILE_PROOF)
    proof.locator(':scope > summary').focus()
    page.keyboard.press('Enter')
    expect(proof.locator('[data-wait-witness="20"] [data-witness-meld]')).to_have_count(5)
    expect(proof.locator('[data-wait-false="11"]')).to_contain_text('三筒')
    expect(proof.locator('[data-wait-false="11"]')).to_contain_text('整手仍無法')
    wrong=proof.locator('[data-wait-false="11"]')
    expect(wrong.locator('[data-wait-best-eye]')).to_contain_text('最多 4 組面子')
    wrong.locator('.wait-eye-details summary').click()
    assert wrong.locator('[data-wait-eye]').count()>1
    assert archive(page)['records'][:len(prior)]==prior
    assert len(archive(page)['records'])==len(prior)+1
    assert page.evaluate('(key)=>localStorage.getItem(key)',DIAGNOSTIC)==diagnostic

    page.locator('#next').click()
    assert page.locator(TILE_PROOF).count()==0, 'next question retained previous answer proof'

if __name__=='__main__':
    with served_site() as (base,_), sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('TMT_BROWSER_EXECUTABLE'))
        for size in [(390,844),(1440,900)]:
            with browser.new_context(viewport={'width':size[0],'height':size[1]}) as context:
                deterministic_uuids(context)
                page=context.new_page()
                diagnostic=academy(page,base)
                classic_offline(context,page,diagnostic)
                print(f'PASS Academy refutes seven bamboo under every eye, exact grade and classic offline {size[0]}x{size[1]}')
        browser.close()
