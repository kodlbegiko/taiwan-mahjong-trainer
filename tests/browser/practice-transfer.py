"""After a coached answer, remove the cue; fall back to targeted help for a new mistake."""
import os
from playwright.sync_api import sync_playwright, expect
from _release_site import served_site, deterministic_uuids, archive

def fixture(page,kind,excluded=None):
    return page.evaluate("""async ([kind,excluded])=>{
      const {nextMistakeDrill}=await import('./src/training/mistake-drills.js');
      const {handShapeKey}=await import('./src/training/diagnostic-bank.js');
      return nextMistakeDrill(kind,new Set(excluded?[handShapeKey(excluded)]:[]));
    }""",[kind,excluded])

def run(context,base):
    deterministic_uuids(context)
    page=context.new_page()
    page.goto(base)
    page.locator('[data-academy-nav="lessons"]').click()
    page.locator('[data-live-action="select-lesson"][data-lesson="academy-l1-01"]').click(timeout=45000)
    page.locator('[data-live-action="begin-lesson"]').click()
    page.locator('[data-live-action="choose"][data-tile="4"]').first.click()
    page.locator('[data-live-action="submit"]').click()
    expect(page.locator('.academy-success')).to_be_visible()
    original=archive(page)['records'][0]
    action=page.locator('[data-live-action="practice-mistake"][data-error="higher-shanten"]')
    action.focus()
    page.keyboard.press('Enter')
    expect(page.locator('#mistake-focus')).to_contain_text('先比向聽')
    coached=fixture(page,'higher-shanten')
    page.locator(f'#hand [data-tile="{coached["answer"]["optimalTiles"][0]}"]').first.click()
    expect(page.locator('#answer')).to_be_visible()
    transfer=page.locator('#next-transfer-practice')
    assert transfer.count()==1 and transfer.is_visible(), 'a correct coached answer offers no fresh hand without hints'
    prior=archive(page)['records']
    assert len(prior)==2 and prior[0]==original and prior[1]['grade']=='perfect'

    page.wait_for_function('Boolean(navigator.serviceWorker.controller)',timeout=45000)
    context.set_offline(True)
    transfer.focus()
    page.keyboard.press('Enter')
    expect(page.locator('#mistake-focus')).to_contain_text('這題不先給策略提示')
    expect(page.locator('#mistake-focus')).not_to_contain_text('先比向聽')
    expect(page.locator('#answer')).to_be_hidden()
    assert page.locator('#hand button').first.evaluate('(el)=>el===document.activeElement')
    follow=fixture(page,'higher-shanten',coached['hand'])
    tiles=page.locator('#hand button').evaluate_all('nodes=>nodes.map(e=>Number(e.dataset.tile))')
    assert tiles==follow['hand'] and tiles!=coached['hand']
    worse=next(x for x in follow['answer']['ranking'] if x['shanten']>follow['answer']['ranking'][0]['shanten'])
    page.locator(f'#hand [data-tile="{worse["tile"]}"]').first.click()
    expect(page.locator('#mistake-buttons [data-mistake-error="higher-shanten"]')).to_be_visible()
    expect(page.locator('#next-transfer-practice')).to_be_hidden()
    page.locator('#next-mixed-practice').click()
    expect(page.locator('#mistake-focus')).to_contain_text('混合練習')
    expect(page.locator('#mistake-focus')).not_to_contain_text('找齊所有聽張')
    expect(page.locator('#wait-picker')).to_be_visible()
    expect(page.locator('#answer')).to_be_hidden()
    page.locator('#submit-waits').click()
    expect(page.locator('#mistake-buttons [data-mistake-error="missed-winning-tile"]')).to_be_visible()
    saved=archive(page)['records']
    assert saved[:2]==prior and len(saved)==4
    assert saved[2]['exerciseId']==follow['id'] and saved[2]['errorTypes']==['higher-shanten']
    assert saved[3]['taskType']=='multi_wait'
    assert page.evaluate("""() => localStorage.getItem('tw-mahjong-trainer:structural-diagnostic:v1') === null""")
    page.locator('[data-action="mixed-practice"]').click()
    expect(page.locator('#mistake-focus')).to_contain_text('混合練習')
    expect(page.locator('#mistake-focus')).not_to_contain_text('同向聽再比進張')
    expect(page.locator('#wait-picker')).to_be_hidden()
    assert page.locator('#hand button').first.evaluate('(el)=>el===document.activeElement')
    assert archive(page)['records']==saved

if __name__=='__main__':
    with served_site() as (base,_), sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('TMT_BROWSER_EXECUTABLE'))
        for w,h in [(390,844),(1440,900)]:
            with browser.new_context(viewport={'width':w,'height':h}) as context:
                run(context,base)
                print(f'PASS coached correct → fresh same skill without cues → mixed offline with original records {w}x{h}')
        browser.close()
