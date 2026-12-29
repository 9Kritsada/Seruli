import {readFileSync} from 'node:fs';
import { test, expect } from '@playwright/test';
test('changing language updates an open terminal in both directions without dropping it', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    let language = 'th';
    window.seruli = { load: async () => ({ sites: [], language }), setLanguage: async v => (language = v), saveSettings: async v => v, ports: async () => [{ path: 'COM3' }], onEvent: cb => { window.emitSession = cb; }, connect: async () => ({ id: 's1' }), write: async () => {}, resize: async () => {}, disconnect: async id => window.emitSession({ id, type: 'closed' }) };
  });
  await page.goto('/');
  await page.getByRole('button', { name: /Serial console/ }).click();
  await page.locator('#modal button[type="submit"]').click();
  const toolbar = page.locator('.terminal-panel');
  const expectThai = async () => {
    await expect(toolbar.locator('.terminal-status')).toHaveText('เชื่อมต่อแล้ว');
    await expect(toolbar.getByTitle('บันทึก log ของเซสชัน')).toBeVisible();
    await expect(toolbar.locator('input[type="search"], [data-i18n-placeholder]').first()).toHaveAttribute('placeholder', 'ค้นหาข้อความหรือ IP…');
  };
  await expectThai();
  const switchTo = async id => {
    await page.locator('.sidebar [data-nav="settings"]').click();
    await page.locator('[data-settings="general"]').click();
    await page.locator(`input[name="language"][value="${id}"]`).check();
    await expect(page.locator('html')).toHaveAttribute('lang', id);
    await page.locator('.tab button').first().click();
  };
  await switchTo('en');
  await expect(toolbar.locator('.terminal-status')).toHaveText('connected');
  await expect(toolbar.getByTitle('Save session log')).toBeVisible();
  await expect(toolbar.locator('[data-i18n-placeholder]').first()).toHaveAttribute('placeholder', 'Find text or IP address…');
  await expect(page.locator('[title*="\u0E00"], [aria-label="เพิ่มไซต์"]')).toHaveCount(0);
  expect(await page.locator('body').evaluate(body => [...body.querySelectorAll('*')].filter(e => e.checkVisibility() && /[\u0E00-\u0E7F]/.test((e.title || '') + (e.getAttribute('aria-label') || '') + (e.placeholder || ''))).map(e => e.outerHTML.slice(0, 120)))).toEqual([]);
  await switchTo('th');
  await expectThai();
  expect(errors).toEqual([]);
});

test('release notes open from the version number and from About, with the newest version expanded',async({page})=>{await page.goto('/');await expect(page.locator('dialog')).not.toBeVisible();await page.locator('.version-button').click();await expect(page.getByRole('heading',{name:'Release notes'})).toBeVisible();await expect(page.locator('.release[open]')).toHaveCount(1);await expect(page.locator('.release').first()).toContainText('v'+JSON.parse(readFileSync('package.json','utf8')).version);await page.getByRole('button',{name:'Got it'}).click();await page.locator('[data-action="help"]').first().click();await expect(page.getByRole('link',{name:'9krits.com'}).or(page.getByRole('button',{name:'9krits.com'}))).toBeVisible();await page.locator('.settings').getByRole('button',{name:'Release notes'}).click();await expect(page.locator('.release').first()).toBeVisible();});
