"""Ensure the live browser offers a genuine discard decision, not a won hand."""
import os
from playwright.sync_api import sync_playwright, expect
from _release_site import served_site, deterministic_uuids, queue_seed

if __name__ == '__main__':
    with served_site() as (base, _), sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv('TMT_BROWSER_EXECUTABLE'))
        with browser.new_context(viewport={'width': 390, 'height': 844}) as context:
            deterministic_uuids(context)
            page = context.new_page()
            page.goto(base + '?academy=training')
            expect(page.locator('#hand button')).to_have_count(17, timeout=45000)
            queue_seed(page, 'win-filter-5')
            page.locator('#difficulty').select_option('beginner')
            expected = page.evaluate("""async () => {
              const {createExercise} = await import('./src/training/exercises.js');
              const e = createExercise({seed:'win-filter-5',level:'beginner',index:1});
              return {hand:e.hand,id:e.id,tile:e.answer.optimalTiles[0]};
            }""")
            current = page.locator('#hand button').evaluate_all(
                'buttons => buttons.map(button => Number(button.dataset.tile))')
            assert current == expected['hand'], 'UI did not skip the already complete draw'
            page.locator(f'#hand button[data-tile="{expected["tile"]}"]').first.click()
            expect(page.locator('#answer')).to_be_visible()
            last = page.evaluate("""() => JSON.parse(localStorage.getItem(
              'tw-mahjong-trainer:archive:v3')).records.at(-1)""")
            assert last['exerciseId'] == expected['id'] == 'ex3-e83e3ed1-1'
            assert last['grade'] == 'perfect'
            print('PASS live 17-tile discard prompt skips the completed hand and records exact replacement')
        browser.close()
