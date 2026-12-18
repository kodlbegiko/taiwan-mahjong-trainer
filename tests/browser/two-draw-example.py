"""Work a first-draw tie on both screens, then continue offline without storage writes."""
import os
from playwright.sync_api import sync_playwright, expect
from _release_site import served_site, deterministic_uuids

ARCHIVE='tw-mahjong-trainer:archive:v3'

def run(context,base):
    deterministic_uuids(context)
    page=context.new_page()
    page.goto(base+'?academy=training')
    page.locator('#hand button').first.click()
    expect(page.locator('#answer')).to_be_visible()
    original=page.evaluate('(key)=>localStorage.getItem(key)',ARCHIVE)
    assert original
    page.locator('[data-action="page"][data-page="two-draw"]').focus()
    page.keyboard.press('Enter')
    expect(page.locator('#two-draw-prompt')).to_have_text('示例 1 / 4')
    assert page.locator('#two-draw-result').count()==0
    page.locator('[data-action="two-draw-pick"][data-tile="7"]').focus()
    page.keyboard.press('Enter')
    result=page.locator('#two-draw-result')
    expect(result).to_contain_text('原評分仍是並列最佳')
    assert result.evaluate('(el)=>el===document.activeElement')
    assert result.locator('[data-two-draw-route="2"] td').all_inner_texts()==['1','16','96 / 14042']
    assert result.locator('[data-two-draw-route="7"] td').all_inner_texts()==['1','16','80 / 14042']
    result.locator('summary').first.click()
    expect(result).to_contain_text('摸九筒')
    expect(result).to_contain_text('不是實戰勝率')
    page.wait_for_function('Boolean(navigator.serviceWorker.controller)',timeout=45000)
    context.set_offline(True)
    page.locator('[data-action="two-draw-next"]').click()
    expect(page.locator('#two-draw-prompt')).to_have_text('示例 2 / 4')
    assert page.locator('#two-draw-result').count()==0
    page.locator('[data-action="two-draw-pick"][data-tile="12"]').click()
    result=page.locator('#two-draw-result')
    expect(result).to_contain_text('190 / 14042')
    expect(result).to_contain_text('206 / 14042')
    assert page.evaluate('(key)=>localStorage.getItem(key)',ARCHIVE)==original
    assert page.evaluate("""() => localStorage.getItem('tw-mahjong-trainer:structural-diagnostic:v1') === null""")

if __name__=='__main__':
    with served_site() as (base,_), sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('TMT_BROWSER_EXECUTABLE'))
        for w,h in [(390,844),(1440,900)]:
            with browser.new_context(viewport={'width':w,'height':h}) as context:
                run(context,base)
                print(f'PASS same one-draw score, exact two-draw contrast, offline next example, unchanged legacy/diagnostic {w}x{h}')
        browser.close()
