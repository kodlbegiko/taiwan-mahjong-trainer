"""After an actual error, take a new valid skill-matched hand with the keyboard."""
import os
from playwright.sync_api import sync_playwright, expect
from _release_site import served_site, deterministic_uuids, archive

def exercise(page, error, previous=None):
    return page.evaluate("""async ([key,previous])=>{
      const {nextMistakeDrill}=await import('./src/training/mistake-drills.js');
      const {handShapeKey}=await import('./src/training/diagnostic-bank.js');
      return nextMistakeDrill(key,new Set(previous?[handShapeKey(previous)]:[]));
    }""", [error, previous])

def plain_hand(page):
    return page.locator('#hand button[data-tile]').evaluate_all('el=>el.map(e=>Number(e.dataset.tile))')

def run(context, base):
    deterministic_uuids(context)
    page=context.new_page()
    page.goto(base)
    page.locator('[data-academy-nav="lessons"]').click()
    page.locator('[data-live-action="select-lesson"][data-lesson="academy-l1-01"]').click(timeout=45000)
    page.locator('[data-live-action="begin-lesson"]').click()
    expect(page.locator('[data-live-action="practice-mistake"]')).to_have_count(0)
    page.locator('[data-live-action="choose"][data-tile="4"]').first.click()
    page.locator('[data-live-action="submit"]').click()
    expect(page.locator('.academy-success')).to_be_visible(timeout=45000)
    old=archive(page)['records'][0]
    assert old['errorTypes']==['higher-shanten']
    btn=page.locator('[data-live-action="practice-mistake"][data-error="higher-shanten"]')
    expect(btn).to_be_visible()
    first=exercise(page,'higher-shanten')
    btn.focus()
    page.keyboard.press('Enter')
    expect(page.locator('#mistake-focus')).to_contain_text('先比向聽')
    assert plain_hand(page)==first['hand'] and first['hand']!=old['exerciseSnapshot']['hand']
    expect(page.locator('#answer')).to_be_hidden()
    assert page.locator('#hand button').first.evaluate('(el)=>el===document.activeElement')
    ranking=first['answer']['ranking']
    worse=next(row for row in ranking if row['shanten']>ranking[0]['shanten'] and row['copies']>ranking[0]['copies'])
    page.locator(f'#hand [data-tile="{worse["tile"]}"]').first.click()
    expect(page.locator('#answer')).to_be_visible()
    expect(page.locator('#chosen-shanten')).to_have_text(str(worse['shanten']))
    expect(page.locator('#best-shanten')).to_have_text(str(ranking[0]['shanten']))
    assert [r['exerciseId'] for r in archive(page)['records']]==[old['exerciseId'],first['id']]
    second=exercise(page,'higher-shanten',first['hand'])
    page.wait_for_function('Boolean(navigator.serviceWorker.controller)', timeout=45000)
    context.set_offline(True)
    page.locator('#mistake-buttons [data-mistake-error="higher-shanten"]').click()
    expect(page.locator('#mistake-focus')).to_contain_text('先比向聽')
    assert plain_hand(page)==second['hand'] and second['hand']!=first['hand']
    page.locator(f'#hand [data-tile="{second["answer"]["optimalTiles"][0]}"]').first.click()
    expect(page.locator('#answer')).to_be_visible()
    expect(page.locator('#mistake-buttons button')).to_have_count(0)
    assert [r['exerciseId'] for r in archive(page)['records']]==[old['exerciseId'],first['id'],second['id']]
    assert page.evaluate("""() => localStorage.getItem('tw-mahjong-trainer:structural-diagnostic:v1') === null""")

if __name__ == '__main__':
    with served_site() as (base, _), sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('TMT_BROWSER_EXECUTABLE'))
        for w,h in [(390,844),(1440,900)]:
            with browser.new_context(viewport={'width':w,'height':h}) as context:
                run(context,base)
                print(f'PASS error → new hand → offline new hand; three original records preserved ({w}x{h})')
        browser.close()
