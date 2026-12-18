"""Coached success must not satisfy the independent first-practice threshold."""
import os
from playwright.sync_api import sync_playwright, expect
from _release_site import served_site, deterministic_uuids, queue_seed, archive

ARCHIVE='tw-mahjong-trainer:archive:v3'
DIAGNOSTIC='tw-mahjong-trainer:structural-diagnostic:v1'
KIND='missed-winning-tile'

def seed(page):
    return page.evaluate("""async ([archiveKey,diagnosticKey])=>{
      const {createExercise}=await import('./src/training/exercises.js');
      const {createDecisionRecord}=await import('./src/training/records.js');
      const {emptyArchive,exportTrainingJSON}=await import('./src/storage/archive.js');
      const {createStructuralDiagnostic}=await import('./src/academy/structural-diagnostic.js');
      const exercises=[0,1,2].map(i=>createExercise({seed:'growth-first-evidence-v1-'+i,taskType:'tenpai'}));
      const records=exercises.map((q,i)=>createDecisionRecord(q,q.answer.expectedTiles,{
        timestamp:new Date(Date.UTC(2026,10,24,0,i)).toISOString(),durationMs:1800,attemptId:'cue-evidence-prior-'+i,
      }));
      localStorage.setItem(archiveKey,exportTrainingJSON({...emptyArchive(),exercises,records}));
      createStructuralDiagnostic(localStorage).start('before');
      return [records,localStorage.getItem(diagnosticKey)];
    }""",[ARCHIVE,DIAGNOSTIC])

def waits_row(page):
    page.locator('[data-academy-nav="growth"]').click()
    row=page.locator('[data-diagnostic-tag="waits.enumeration"]')
    expect(row).to_be_visible(timeout=45000)
    return row

def drill(page):
    return page.evaluate("""async ([key,kind])=>{
      const {nextMistakeDrill}=await import('./src/training/mistake-drills.js');
      const {handShapeKey}=await import('./src/training/diagnostic-bank.js');
      const exercises=JSON.parse(localStorage.getItem(key)).exercises;
      return nextMistakeDrill(kind,new Set(exercises.map(e=>handShapeKey(e.hand))));
    }""",[ARCHIVE,KIND])

def answer(page, question):
    for t in question['answer']['expectedTiles']:
        page.locator(f'#wait-options [data-wait="{t}"]').click()
    page.locator('#submit-waits').click()
    expect(page.locator('#answer')).to_be_visible()
    assert archive(page)['records'][-1]['exerciseId']==question['id']
    assert archive(page)['records'][-1]['grade']=='perfect'

def open_no_hint(page):
    page.locator('[data-academy-nav="training"]').click()
    next_button=page.locator('#next-transfer-practice')
    expect(next_button).to_be_visible()
    next_button.focus()
    page.keyboard.press('Enter')
    expect(page.locator('#mistake-focus')).to_contain_text('這題不先給策略提示')

def run(context,base):
    deterministic_uuids(context)
    page=context.new_page()
    page.goto(base)
    original,diagnostic=seed(page)
    page.reload(wait_until='domcontentloaded')
    page.locator('[data-academy-nav="training"]').click()
    queue_seed(page,'growth-first-evidence-v1-3')
    page.locator('[data-mode="tenpai"]').click()
    page.locator('#submit-waits').click()
    expect(page.locator('#answer')).to_be_visible()
    ordinary=archive(page)['records'][-1]
    assert ordinary['taskType']=='tenpai' and ordinary['grade']=='improve'
    row=waits_row(page)
    assert row.locator('td').all_inner_texts()==['4 副 · 75%','0 次 · —','證據不足']
    page.locator('[data-academy-nav="training"]').click()
    coached=drill(page)
    page.locator(f'#mistake-buttons [data-mistake-error="{KIND}"]').click()
    expect(page.locator('#mistake-focus')).to_contain_text('找齊所有聽張')
    answer(page,coached)
    guided=archive(page)['records'][-1]
    assert guided['practiceCue']=='shown' and ordinary['practiceCue']=='not-shown'
    row=waits_row(page)
    assert row.locator('td').all_inner_texts()==['4 副 · 75%','0 次 · —','證據不足']
    expect(row.locator('th')).to_contain_text('有提示 1 次')
    assert row.get_attribute('data-diagnostic-status')=='insufficient-evidence'
    history=page.get_by_role('heading',name='全部作答紀錄（含重練）').locator('..')
    observed=history.get_by_role('row').filter(has_text='waits.enumeration')
    assert observed.locator('td').all_inner_texts()[:2]==['5','80%']
    assert archive(page)['records']==original+[ordinary,guided]
    assert page.evaluate('(key)=>localStorage.getItem(key)',DIAGNOSTIC)==diagnostic

    page.wait_for_function('Boolean(navigator.serviceWorker.controller)',timeout=45000)
    context.set_offline(True)
    next_question=drill(page)
    assert next_question['id']!=coached['id']
    open_no_hint(page)
    answer(page,next_question)
    follow=archive(page)['records'][-1]
    assert follow['practiceCue']=='not-shown'
    row=waits_row(page)
    assert row.locator('td').all_inner_texts()==['5 副 · 80%','0 次 · —','首答表現良好']
    expect(row.locator('th')).to_contain_text('有提示 1 次')
    raw=page.evaluate('(key)=>localStorage.getItem(key)',ARCHIVE)
    page.reload(wait_until='domcontentloaded')
    row=waits_row(page)
    assert row.locator('td').all_inner_texts()==['5 副 · 80%','0 次 · —','首答表現良好']
    expect(row.locator('th')).to_contain_text('有提示 1 次')
    assert page.evaluate('(key)=>localStorage.getItem(key)',ARCHIVE)==raw
    assert archive(page)['records']==original+[ordinary,guided,follow]
    assert page.evaluate('(key)=>localStorage.getItem(key)',DIAGNOSTIC)==diagnostic

if __name__=='__main__':
    with served_site() as (base,_),sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('TMT_BROWSER_EXECUTABLE'))
        for w,h in [(390,844),(1440,900)]:
            with browser.new_context(viewport={'width':w,'height':h}) as context:
                run(context,base)
                print(f'PASS 4 at 75% despite coaching → 5 at 80% only after fresh no-cue offline; unchanged independent diagnostic {w}x{h}')
        browser.close()
