import { formatDate, formatMoney } from '../utils/format'

// A compact table of transactions. Each row shows the description with its
// category underneath. Income shows a "+" and expenses a "−": the sign and
// the Type column carry the meaning, not colour alone. On narrow screens the
// Type column is hidden (the sign already says it), and the wrapper scrolls
// sideways rather than widening the page if space is still short.
//
// renderActions(txn), if given, adds a last column (e.g. Edit / Delete).
export function TransactionList({ transactions, renderActions }) {
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Description</th>
            <th scope="col" className="hide-narrow">
              Type
            </th>
            <th scope="col" className="numeric">
              Amount
            </th>
            {renderActions && (
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {transactions.map((txn) => (
            <tr key={txn.id}>
              <td className="nowrap">{formatDate(txn.date)}</td>
              <td>
                <span className="txn-description">{txn.description || txn.category_name}</span>
                {txn.description && <span className="txn-category">{txn.category_name}</span>}
              </td>
              <td className="txn-type hide-narrow">{txn.type === 'income' ? 'Income' : 'Expense'}</td>
              <td className="numeric">
                {txn.type === 'income' ? '+' : '−'}
                {formatMoney(txn.amount)}
              </td>
              {renderActions && <td className="row-actions">{renderActions(txn)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
