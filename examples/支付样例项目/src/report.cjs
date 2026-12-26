'use strict'

// 月报按原订单入账月汇总。金额以分计，退款是该订单截至统计时已成功退回的总额。
function monthlyNet(rows, month) {
  let total = 0
  for (const row of rows) {
    if (row.month !== month || row.state !== 'posted') continue
    total += row.paidCents
  }
  return total
}

module.exports = { monthlyNet }
