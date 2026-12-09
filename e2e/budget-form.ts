import { expect, type Page } from '@playwright/test';

export interface BudgetInput {
  name: string;
  category: string;
  type: 'Fixed' | 'Percentage';
  value: string;
}

export async function addBudget(
  page: Page,
  budget: BudgetInput,
): Promise<void> {
  await page.getByRole('button', { name: 'Add budget', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add budget', exact: true });
  await dialog
    .getByRole('textbox', { name: 'Name', exact: true })
    .fill(budget.name);
  await dialog.getByRole('combobox', { name: 'Category', exact: true }).click();
  await page
    .getByRole('option', { name: '+ Add new category', exact: true })
    .click();
  await dialog
    .getByRole('textbox', { name: 'New category', exact: true })
    .fill(budget.category);
  await dialog.getByRole('combobox', { name: 'Type', exact: true }).click();
  await page.getByRole('option', { name: budget.type, exact: true }).click();
  await dialog
    .getByRole('textbox', { name: 'Value', exact: true })
    .fill(budget.value);
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();
}
