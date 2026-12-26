'use strict'

// 这里使用内存里的订单快照。这个教学项目没有接入支付渠道和数据库。
function showOrder(order, channelStatus) {
  return {
    ref: order.ref,
    state: order.cachedStatus,
    amountDueCents: order.baseCents - order.couponCents,
    details: [{ title: '商品金额', cents: order.baseCents }]
  }
}

function requestPayment(order, pendingRows) {
  const entry = {
    ref: order.ref,
    amountCents: order.baseCents - order.couponCents,
    status: 'pending'
  }
  pendingRows.push(entry)
  return entry
}

function timeoutActions() {
  return ['重新支付']
}

function receipt(row) {
  return {
    ref: row.ref,
    receivedCents: row.paidCents - row.refundedCents
  }
}

module.exports = { showOrder, requestPayment, timeoutActions, receipt }
