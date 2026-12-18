"""Use a visible-tile counterexample, then continue offline without reusing it."""
import os
from playwright.sync_api import sync_playwright, expect
from _release_site import served_site, deterministic_uuids, archive

def run(context,base):
    deterministic_uuids(context)
    page=context.new_page()
    page.goto(base+'?academy=training')
    page.locator('#hand button').first.click()
    expect(page.locator('#answer')).to_be_visible()
    old=archive(page)['records'][0]
    btn=page.locator('[data-action="visible-discard"]')
    btn.focus()
    page.keyboard.press('Enter')
    expect(page.locator('#known-visible-tiles')).to_contain_text('7萬 × 2、2索 × 2')
    expect(page.locator('#visible-impact')).to_be_hidden()
    assert page.locator('#visible-impact tbody tr').count()==0
    assert page.locator('#hand button').first.evaluate('(el)=>el===document.activeElement')
    page.locator('#hand button[data-tile="28"]').first.click()
    expect(page.locator('#visible-impact')).to_be_visible()
    expect(page.locator('#visible-best')).to_contain_text('最佳：南')
    expect(page.locator('#visible-best')).to_contain_text('最佳：2索')
    rows=page.locator('#visible-impact tbody tr')
    assert rows.nth(0).locator('td').all_inner_texts()[:4]==['南','3','42','40']
    assert rows.nth(1).locator('td').all_inner_texts()[:4]==['2索','3','41','41']
    before=archive(page)['records']
    assert [before[0]['id'],before[-1]['exerciseId'],before[-1]['grade']]==[old['id'],'ex3-026b36b3-0','acceptable']
    assert before[-1]['exerciseSnapshot']['visibleTiles']==[6,6,19,19]
    page.wait_for_function('Boolean(navigator.serviceWorker.controller)',timeout=45000)
    context.set_offline(True)
    page.locator('#next-visible-discard').click()
    expect(page.locator('#known-visible-tiles')).to_contain_text('中 × 2、發 × 2')
    expect(page.locator('#visible-impact')).to_be_hidden()
    assert page.locator('#visible-impact tbody tr').count()==0
    page.locator('#hand button[data-tile="32"]').first.click()
    expect(page.locator('#visible-impact')).to_be_visible()
    after=archive(page)['records']
    assert len(after)==3 and after[0]['id']==old['id'] and after[1]==before[1]
    assert after[2]['exerciseId']=='ex3-4cadc6ab-0' and after[2]['grade']=='perfect'
    assert page.evaluate("""() => localStorage.getItem('tw-mahjong-trainer:structural-diagnostic:v1') === null""")

if __name__=='__main__':
    with served_site() as (site,_), sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('TMT_BROWSER_EXECUTABLE'))
        for w,h in [(390,844),(1440,900)]:
            with browser.new_context(viewport={'width':w,'height':h}) as context:
                run(context,site)
                print(f'PASS visible-tile reversal, original records and next different drill offline {w}x{h}')
        browser.close()
