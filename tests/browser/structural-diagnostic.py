"""Real user-entry checks for a complete local diagnostic, with offline post-test."""
import os
from playwright.sync_api import sync_playwright, expect
from _release_site import served_site

with served_site() as (base, _), sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('TMT_BROWSER_EXECUTABLE'))
    context = browser.new_context(viewport={'width': 390, 'height': 844})
    page = context.new_page()
    page.goto(base + '?academy=training')

    def enter():
        page.locator('[data-action="page"][data-page="diagnostic"]').click()
        expect(page.locator('#academy-page-heading')).to_have_text('牌效率前後測')

    def answer_form(phase, pick_correct):
        page.locator(f'[data-diagnostic-action="start"][data-phase="{phase}"]').click()
        for i in range(6):
            expect(page.locator('#diagnostic-focus')).to_contain_text(f'{i+1} / 6')
            expect(page.locator('#structural-diagnostic table')).to_have_count(0)
            picks = page.evaluate(
                """async ([phase,index,correct])=>{
                  const {DIAGNOSTIC_FORMS}=await import('./src/training/diagnostic-bank.js');
                  const {createExercise}=await import('./src/training/exercises.js');
                  const {seed,taskType}=DIAGNOSTIC_FORMS[phase][index];
                  const ex=createExercise({seed,taskType,level:'intermediate'});
                  if(taskType!=='discard')return correct?ex.answer.expectedTiles:[];
                  return [correct?ex.answer.optimalTiles[0]:
                    ex.answer.ranking.find(x=>!ex.answer.optimalTiles.includes(x.tile)).tile];
                }""", [phase, i, pick_correct])
            for tile in picks:
                page.locator(f'[data-diagnostic-action="pick"][data-tile="{tile}"]').click()
            page.locator('[data-diagnostic-action="submit"]').click()

    def official_credit():
        return page.evaluate("""() => {
          const raw = localStorage.getItem('tw-mahjong-trainer:archive:v3');
          const state = JSON.parse(localStorage.getItem('tw-mahjong-master-academy:state:v1') || '{}');
          return {raw,records:state.academyRecords || [],links:state.provenanceLinks || [],
            sessions:state.trainingSessions || [],evidence:state.abilityProfile?.sourceRecordRefs || [],
            reviewItems:state.reviewPlan?.items || []};
        }""")

    enter()
    baseline = official_credit()
    answer_form('before', False)
    expect(page.locator('#diagnostic-focus')).to_have_text('前測已保存')
    expect(page.locator('#structural-diagnostic table')).to_have_count(0)
    page.wait_for_function('Boolean(navigator.serviceWorker.controller)', timeout=45000)
    context.set_offline(True)
    page.reload(wait_until='domcontentloaded')
    enter()
    expect(page.locator('#diagnostic-focus')).to_have_text('前測已保存')
    answer_form('after', True)
    expect(page.locator('#diagnostic-focus')).to_have_text('前後作答比較')
    assert page.locator('#structural-diagnostic tbody tr').last.locator('td').all_inner_texts() == ['0 / 6', '6 / 6']
    expect(page.locator('#structural-diagnostic')).to_contain_text('不能用差值證明')
    # The Academy bootstrap may create an empty derived cache itself. Compare
    # actual credit-bearing state, not whether that empty key exists.
    assert official_credit() == baseline
    page.reload(wait_until='domcontentloaded')
    enter()
    expect(page.locator('#structural-diagnostic tbody tr')).to_have_count(4)
    browser.close()
    print('PASS isolated forms, delayed results, offline resume and untouched practice archives')
