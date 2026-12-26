'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { monthlyNet } = require('../src/report.cjs')
const { receipt } = require('../src/payment.cjs')

const month = '2026-11'
const posted = Object.freeze({ ref: 'A-01', month, state: 'posted', paidCents: 8000, refundedCents: 0 })
const partial = Object.freeze({ ...posted, refundedCents: 2000 })

test('80 元支付，20 元退款。月报与详情都应为 60 元', () => {
  assert.equal(receipt(partial).receivedCents, 6000)
  assert.equal(monthlyNet([partial], month), receipt(partial).receivedCents)
})

test('没有退款时保留实收金额', () => {
  assert.equal(monthlyNet([posted], month), 8000)
})

test('全额退款不再产生实收', () => {
  const row = Object.freeze({ ...posted, refundedCents: 8000 })
  assert.equal(monthlyNet([row], month), 0)
})

test('排除其他月份及未入账流水', () => {
  const rows = [{ ...posted, month: '2026-10' }, { ...posted, state: 'pending' }, posted]
  assert.equal(monthlyNet(rows, month), 8000)
})

test('多笔流水按分累加，退款按各自订单扣除', () => {
  const small = Object.freeze({ ...posted, ref: 'A-02', paidCents: 105, refundedCents: 2 })
  assert.equal(monthlyNet(Object.freeze([partial, small]), month), 6103)
})

test('空月份返回零', () => {
  assert.equal(monthlyNet([], month), 0)
})
