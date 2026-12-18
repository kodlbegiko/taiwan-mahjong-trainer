"""Real growth center keeps first answers separate after many repetitions."""
import os
from playwright.sync_api import sync_playwright, expect
from _release_site import served_site, deterministic_uuids, queue_seed

ARCHIVE='tw-mahjong-trainer:archive:v3'
DIAGNOSTIC='tw-mahjong-trainer:structural-diagnostic:v1'

def check_growth(page):
    page.locator('[data-academy-nav="growth"]').focus()
    page.keyboard.press('Enter')
    expect(page.locator('#academy-page-heading')).to_have_text('成長中心',timeout=45000)
    expect(page.locator('[data-skill-diagnostics="verified"]')).to_be_visible()
    waits=page.locator('[data-diagnostic-tag="waits.enumeration"]')
    expect(waits).to_have_attribute('data-diagnostic-status','practice-priority')
    assert waits.locator('td').all_inner_texts()==['5 副 · 40%','20 次 · 100%','優先練習']
    expect(page.locator('#academy-root')).to_contain_text('全部作答紀錄（含重練）')
    expect(page.locator('#academy-root')).to_contain_text('88%')

def run(context,base):
    deterministic_uuids(context)
    page=context.new_page()
    page.goto(base)
    data=page.evaluate("""async ([archiveKey,diagnosticKey])=>{
      const {createExercise}=await import('./src/training/exercises.js');
      const {createDecisionRecord}=await import('./src/training/records.js');
      const {emptyArchive,exportTrainingJSON}=await import('./src/storage/archive.js');
      const {createStructuralDiagnostic}=await import('./src/academy/structural-diagnostic.js');
      const exercises=Array.from({length:5},(_,i)=>createExercise({seed:'growth-first-evidence-v1-'+i,taskType:'tenpai'}));
      const records=Array.from({length:25},(_,i)=>{
        const q=exercises[i<5?i:0];
        return createDecisionRecord(q,i<3?[]:q.answer.expectedTiles,{
          timestamp:new Date(Date.UTC(2026,10,24,0,i)).toISOString(),durationMs:1800,attemptId:'growth-case-'+i,
        });
      });
      localStorage.setItem(archiveKey,exportTrainingJSON({...emptyArchive(),exercises,records}));
      const d=createStructuralDiagnostic(localStorage);d.start('before');
      return [localStorage.getItem(archiveKey),localStorage.getItem(diagnosticKey)];
    }""",[ARCHIVE,DIAGNOSTIC])
    assert all(data)
    page.reload(wait_until='domcontentloaded')
    check_growth(page)
    page.wait_for_function('Boolean(navigator.serviceWorker.controller)',timeout=45000)
    context.set_offline(True)
    page.reload(wait_until='domcontentloaded')
    check_growth(page)
    observed=page.evaluate('(keys)=>keys.map(k=>localStorage.getItem(k))',[ARCHIVE,DIAGNOSTIC])
    assert data==observed
    # An actual new classic answer changes the dashboard immediately without reload.
    page.locator('[data-academy-nav="training"]').click()
    queue_seed(page,'growth-browser-extra-new-hand')
    page.locator('[data-mode="tenpai"]').click()
    page.locator('#submit-waits').click()
    expect(page.locator('#answer')).to_be_visible()
    next_raw=page.evaluate('(key)=>localStorage.getItem(key)',ARCHIVE)
    assert next_raw!=data[0]
    page.locator('[data-academy-nav="growth"]').click()
    waits=page.locator('[data-diagnostic-tag="waits.enumeration"]')
    expect(waits).to_have_attribute('data-diagnostic-status','practice-priority')
    assert waits.locator('td').all_inner_texts()==['6 副 · 33%','20 次 · 100%','優先練習']
    assert page.evaluate('(key)=>localStorage.getItem(key)',ARCHIVE)==next_raw
    assert page.evaluate('(key)=>localStorage.getItem(key)',DIAGNOSTIC)==data[1]

if __name__=='__main__':
    with served_site() as (base,_),sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('TMT_BROWSER_EXECUTABLE'))
        for w,h in [(390,844),(1440,900)]:
            with browser.new_context(viewport={'width':w,'height':h}) as context:
                run(context,base)
                print(f'PASS 40% first vs 100% replay, finite review, offline and original bytes {w}x{h}')
        browser.close()
