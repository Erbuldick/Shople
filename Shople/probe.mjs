import { chromium } from "playwright"
const browser = await chromium.launch()
// Playwright поднимает свой dev-сервер как при test — но здесь мы на своём.
// Проверим на пустом сервере: cold start
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
await page.goto("http://localhost:3100/", { waitUntil: "networkidle", timeout: 60000 })
const btn = page.getByRole("button", { name: "Следующее вид��о" }).first()
console.log("btn count:", await btn.count(), "disabled:", await btn.isDisabled().catch(() => "err"))
await btn.click()
for (let i = 0; i < 5; i++) {
  await page.waitForTimeout(500)
  const st = await page.evaluate(() => ({
    st: Math.round(document.querySelector('[data-testid="feed-scroller"]')?.scrollTop ?? 0),
    active: document.querySelector('[data-active="true"]')?.getAttribute("data-index"),
  }))
  console.log(`t+${(i+1)*500}ms`, JSON.stringify(st))
}
await browser.close()