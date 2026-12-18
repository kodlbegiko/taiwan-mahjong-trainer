"""Use the real growth and today pages to begin a fresh focused drill."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from _release_site import served_site, deterministic_uuids, archive

ARCHIVE = 'tw-mahjong-trainer:archive:v3'
DIAGNOSTIC = 'tw-mahjong-trainer:structural-diagnostic:v1'

def key_press(page, locator):
    locator.focus()
    page.keyboard.press('Enter')

def button(page, kind):
    return page.locator(f'[data-live-action="practice-skill"][data-error="{kind}"]')

def raw_data(page):
    return page.evaluate('(keys)=>keys.map(k=>localStorage.getItem(k))', [ARCHIVE, DIAGNOSTIC])

def seed(page):
    return page.evaluate("""async ([archiveKey,diagnosticKey])=>{
      const {createExercise}=await import('./src/training/exercises.js');
      const {createDecisionRecord}=await import('./src/training/records.js');
      const {emptyArchive,exportTrainingJSON}=await import('./src/storage/archive.js');
      const {createStructuralDiagnostic}=await import('./src/academy/structural-diagnostic.js');
      const {handShapeKey,isDiagnosticReservedHand}=await import('./src/training/diagnostic-bank.js');
      const {nextMistakeDrill}=await import('./src/training/mistake-drills.js');
      const first=Array.from({length:5},(_,i)=>createExercise({seed:'growth-first-evidence-v1-'+i,taskType:'tenpai'}));
      const seen=new Set(first.map(e=>handShapeKey(e.hand)));
      const visited=nextMistakeDrill('missed-winning-tile',seen);
      seen.add(handShapeKey(visited.hand));
      const coached=nextMistakeDrill('missed-winning-tile',seen);
      seen.add(handShapeKey(coached.hand));
      const withoutCue=nextMistakeDrill('missed-winning-tile',seen);
      const exercises=[...first,visited];
      const records=Array.from({length:25},(_,i)=>{
        const q=first[i<5?i:0];
        return createDecisionRecord(q,i<3?[]:q.answer.expectedTiles,{
          timestamp:new Date(Date.UTC(2026,10,24,0,i)).toISOString(),durationMs:1800,attemptId:'growth-bridge-'+i,
        });
      });
      localStorage.setItem(archiveKey,exportTrainingJSON({...emptyArchive(),exercises,records}));
      createStructuralDiagnostic(localStorage).start('before');
      return {visited,coached,withoutCue,records,reserved:[coached,withoutCue].some(x=>isDiagnosticReservedHand(x.hand))};
    }""", [ARCHIVE, DIAGNOSTIC])

def exhaust_category(page):
    page.evaluate("""async key=>{
      const {importTrainingJSON,exportTrainingJSON}=await import('./src/storage/archive.js');
      const {handShapeKey}=await import('./src/training/diagnostic-bank.js');
      const {nextMistakeDrill}=await import('./src/training/mistake-drills.js');
      const current=importTrainingJSON(localStorage.getItem(key));
      const seen=new Set(current.exercises.map(ex=>handShapeKey(ex.hand)));
      let next;
      while((next=nextMistakeDrill('missed-winning-tile',seen))){
        current.exercises.push(next);
        seen.add(handShapeKey(next.hand));
      }
      localStorage.setItem(key,exportTrainingJSON(current));
    }""", ARCHIVE)

def assert_open_exercise(page, expected):
    expect(page.locator('#answer')).to_be_hidden()
    expect(page.locator('#wait-picker')).to_be_visible()
    expect(page.locator('#hand [role="img"]')).to_have_count(16)
    labels=page.locator('#hand [role="img"]').evaluate_all('els=>els.map(x=>x.getAttribute("aria-label"))')
    expected_labels=page.evaluate("""async hand=>{
      const {tileAccessibleName}=await import('./src/tile-visuals.js');
      return hand.map((t,i)=>'第 '+(i+1)+' 張：'+tileAccessibleName(t));
    }""",expected['hand'])
    assert labels==expected_labels
    choice=page.locator('#wait-options button:not(:disabled)').first
    expect(choice).to_be_focused()
    expect(choice).to_be_in_viewport()

def run(context, base, screen):
    deterministic_uuids(context)
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base)
    expect(page).to_have_title('台麻練習所 · Taiwan Mahjong Trainer')
    data=seed(page)
    assert not data['reserved']
    before=raw_data(page)
    page.reload(wait_until='domcontentloaded')
    expect(page.locator('[data-skill-diagnostics="verified"]')).to_be_visible(timeout=45000)
    assert page.evaluate('''(key)=>{
      const link=document.querySelector('[data-academy-nav="growth"]');
      link.focus();
      window.dispatchEvent(new StorageEvent('storage',{key}));
      return document.activeElement===link;
    }''',ARCHIVE), 'refresh replaced the focused navigation button'
    page.keyboard.press('Enter')
    expect(page.locator('#academy-page-heading')).to_have_text('成長中心')
    expect(page.locator('[data-skill-diagnostics="verified"]')).to_be_visible(timeout=45000)
    wait=page.locator('[data-diagnostic-tag="waits.enumeration"]')
    assert wait.locator('td').all_inner_texts()==['5 副 · 40%','20 次 · 100%','優先練習']
    expect(wait.locator('th')).to_have_text('聽張辨識')
    expect(page.locator('#skill-practice-heading')).to_be_visible()
    assert page.locator('#skill-practice-heading').evaluate('''heading=>Boolean(
      heading.compareDocumentPosition(document.querySelector('[data-skill-diagnostics] table'))
      & Node.DOCUMENT_POSITION_FOLLOWING)''')
    expect(page.locator('[data-live-action="practice-skill"]')).to_have_count(2)
    expect(button(page,'missed-winning-tile')).to_have_text('練習：找齊所有聽張')
    expect(button(page,'false-winning-tile')).to_have_text('練習：排除假聽張')
    assert page.evaluate('document.documentElement.scrollWidth===window.innerWidth')
    if os.getenv('TMT_QA_SCREENSHOTS'):
        button(page,'missed-winning-tile').scroll_into_view_if_needed()
        page.screenshot(path=str(Path(os.environ['TMT_QA_SCREENSHOTS'])/f'growth-actions-{screen}.png'))
    page.wait_for_function('Boolean(navigator.serviceWorker.controller)',timeout=45000)
    context.set_offline(True)
    page.reload(wait_until='domcontentloaded')
    expect(page.locator('#academy-page-heading')).to_have_text('今日訓練')
    expect(button(page,'missed-winning-tile')).to_be_visible(timeout=45000)
    key_press(page,button(page,'missed-winning-tile'))
    expect(page.locator('#academy-page-heading')).to_have_text('牌效率學院')
    expect(page.locator('#mistake-focus')).to_contain_text('找齊所有聽張')
    assert_open_exercise(page,data['coached'])
    assert data['coached']['id']!=data['visited']['id']
    assert raw_data(page)==before
    for t in data['coached']['answer']['expectedTiles']:
        page.locator(f'#wait-options [data-wait="{t}"]').click()
    page.locator('#submit-waits').click()
    expect(page.locator('#next-transfer-practice')).to_be_visible()
    saved=archive(page)['records']
    assert len(saved)==26 and saved[:25]==data['records']
    assert saved[-1]['exerciseId']==data['coached']['id'] and saved[-1]['grade']=='perfect'
    after=raw_data(page)
    assert after[0]!=before[0] and after[1]==before[1]
    key_press(page,page.locator('#next-transfer-practice'))
    assert_open_exercise(page,data['withoutCue'])
    expect(page.locator('#mistake-focus')).to_contain_text('這題不先給策略提示')
    expect(page.locator('#mistake-focus')).not_to_contain_text('找齊所有聽張')
    assert raw_data(page)==after

    # A known exhausted bank does not fall back to a duplicate or a random task.
    exhaust_category(page)
    exhausted=raw_data(page)
    page.reload(wait_until='domcontentloaded')
    page.locator('[data-academy-nav="growth"]').click()
    expect(button(page,'missed-winning-tile')).to_be_visible(timeout=45000)
    key_press(page,button(page,'missed-winning-tile'))
    note=page.locator('#skill-practice-notice')
    expect(note).to_contain_text('不拿舊牌面冒充換題')
    expect(note).to_be_focused()
    expect(page.locator('#academy-page-heading')).to_have_text('成長中心')
    assert raw_data(page)==exhausted and exhausted[1]==before[1]
    key_press(page,button(page,'false-winning-tile'))
    expect(page.locator('#mistake-focus')).to_contain_text('排除假聽張')
    expect(page.locator('#answer')).to_be_hidden()
    assert raw_data(page)==exhausted
    assert errors==[],errors

if __name__=='__main__':
    with served_site() as (base,_),sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('TMT_BROWSER_EXECUTABLE'))
        for w,h in [(390,844),(1440,900)]:
            with browser.new_context(viewport={'width':w,'height':h}) as context:
                run(context,base,f'{w}x{h}')
                print(f'PASS first 40% → guided fresh hand offline → unprompted fresh hand; exhausted bank, focus and record isolation {w}x{h}')
        browser.close()
