# View first: tap to see, Edit to change

Date: 2026-12-08 · Status: approved design

## Goal

Tapping something in Manna should show it, not open a form. Activity already works this way: an entry opens as a
read-only "ticket" sheet with Delete, Again today and Edit. Every other list that jumps straight into a form gets the
same pattern.

## What changes

| Where | The view shows | Actions |
|---|---|---|
| Bills (Plan → Bills) | amount, how often, next due, account (or card route), category, payments left, paused or fully paid; **past payments** (entries linked to the bill) | Pay (or Received), Skip this one, Edit, Delete |
| Goals (Plan → Goals) | target, saved, progress, deadline, account; **money put in and taken out** | Add money, Edit, Mark done, Delete |
| Budgets (Plan → Budgets) | category, amount, spent and left this month; **this month's entries** in that category | Edit, Delete |
| Accounts and cards (Settings) | balance; for cards the limit and what's left; archived; **recent entries** | Edit, Delete |
| People and places (Insights) | stats and entries as now; the name is shown, not an always-on text box | Edit (name, picture) |
| Gallery picture | the picture, its label, where it's used | Edit label, Delete |

- Each view looks like the entry view: the same ticket card, details rows, and actions pinned at the bottom.
- Delete is tap twice ("Tap again"), as on an entry.
- **Edit** swaps the view for the form that exists today. Saving or going back returns to the view. Deleting closes
  both.
- Tapping an entry in a view's list opens that entry's sheet on top. Sheets already stack, and Escape closes the top
  one.
- Adding something new ("Add a bill", "New goal") still opens the form directly, because there's nothing to view yet.
- The bill card keeps its quick "Mark paid" button, and the goal card keeps "Add money".

## What stays

- Loans already open a view page (`/owed/:id`) first.
- Notes: reading a note is editing it.
- Categories in Settings: that list is only for editing.

## Testing

- Unit tests for the history lists each view shows (bill payments, goal moves, a budget's month entries, an account's
  recent entries).
- `tsc` and the full suite.
- A look at each view in the app (`?mock` demo data) at phone width.
