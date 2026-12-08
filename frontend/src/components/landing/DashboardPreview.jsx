import { BudgetMeter } from '../BudgetMeter'
import { CategoryBars } from '../CategoryBars'
import { LogoMark } from '../Logo'
import { StatTile } from '../StatTile'
import { formatMoney } from '../../utils/format'

// Invented figures for the preview. They are labelled "Sample data" on the
// page so nobody mistakes them for real numbers.
const SPENDING = [
  { category_id: 1, category_name: 'Rent', total: '1200.00' },
  { category_id: 2, category_name: 'Groceries', total: '612.40' },
  { category_id: 3, category_name: 'Transport', total: '186.00' },
  { category_id: 4, category_name: 'Eating out', total: '142.50' },
]
const TOTAL_EXPENSES = '2140.90'

function sampleBudget(id, name, amount, spent) {
  const percent = Math.round((Number(spent) / Number(amount)) * 1000) / 10
  const remaining = (Number(amount) - Number(spent)).toFixed(2)
  return {
    id,
    category_name: name,
    amount,
    spent,
    remaining,
    percent_used: percent,
    is_over_budget: Number(spent) > Number(amount),
  }
}

const BUDGETS = [
  sampleBudget(1, 'Groceries', '700.00', '612.40'),
  sampleBudget(2, 'Eating out', '250.00', '142.50'),
]

// A picture of the FlowPay dashboard for the hero section, built from the
// app's own components so it always looks like the real product.
//
// The preview is not part of the page's content: `inert` makes it
// unfocusable and hides it from screen readers, and the figure's label
// describes it instead.
export function DashboardPreview() {
  return (
    <figure className="lp-preview" aria-label="Preview of the FlowPay dashboard with sample data">
      <div className="lp-preview-window" inert>
        <div className="lp-preview-bar">
          <LogoMark size={20} />
          <span className="lp-preview-title">Dashboard</span>
          <span className="lp-preview-pill">This month</span>
        </div>
        <div className="lp-preview-body">
          <div className="lp-preview-stats">
            <StatTile label="Income" value={formatMoney('3850.00')} />
            <StatTile label="Expenses" value={formatMoney(TOTAL_EXPENSES)} />
            <StatTile label="Net" value={formatMoney('1709.10')} />
          </div>
          <div className="lp-preview-panels">
            <section className="card lp-preview-spending">
              <h3>Spending by category</h3>
              <CategoryBars rows={SPENDING} total={TOTAL_EXPENSES} />
              <p className="lp-preview-total">
                <span>Total spent</span>
                <strong>{formatMoney(TOTAL_EXPENSES)}</strong>
              </p>
            </section>
            <section className="card">
              <h3>Budgets</h3>
              {BUDGETS.map((budget) => (
                <div key={budget.id} className="lp-preview-budget">
                  <p className="lp-preview-budget-name">{budget.category_name}</p>
                  <BudgetMeter budget={budget} />
                </div>
              ))}
            </section>
          </div>
        </div>
      </div>
      <figcaption className="lp-preview-caption">Sample data</figcaption>
    </figure>
  )
}
