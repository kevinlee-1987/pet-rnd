import { describe, expect, it } from 'vitest'
import { opportunityHappyPath } from '@/modules/intelligence/domain/opportunity-state'
import { conceptHappyPath } from '@/modules/innovation/domain/concept-state'

describe('机会 happy-path 一键推进', () => {
  it('DRAFT→APPROVED 给出中间态序列', () => {
    expect(opportunityHappyPath('DRAFT', 'APPROVED')).toEqual(['RESEARCHING', 'READY_FOR_REVIEW', 'APPROVED'])
  })
  it('中途开始也正确', () => {
    expect(opportunityHappyPath('RESEARCHING', 'APPROVED')).toEqual(['READY_FOR_REVIEW', 'APPROVED'])
    expect(opportunityHappyPath('READY_FOR_REVIEW', 'APPROVED')).toEqual(['APPROVED'])
  })
  it('已到/不可达返回空', () => {
    expect(opportunityHappyPath('APPROVED', 'APPROVED')).toEqual([])
    expect(opportunityHappyPath('REJECTED', 'APPROVED')).toEqual([])
    expect(opportunityHappyPath('ON_HOLD', 'APPROVED')).toEqual([])
  })
})

describe('概念 happy-path 一键推进', () => {
  it('DRAFT→APPROVED 给出中间态序列', () => {
    expect(conceptHappyPath('DRAFT', 'APPROVED')).toEqual(['EVALUATING', 'APPROVED'])
  })
  it('EVALUATING→APPROVED', () => {
    expect(conceptHappyPath('EVALUATING', 'APPROVED')).toEqual(['APPROVED'])
  })
  it('终态/不可达返回空', () => {
    expect(conceptHappyPath('APPROVED', 'APPROVED')).toEqual([])
    expect(conceptHappyPath('REJECTED', 'APPROVED')).toEqual([])
  })
})
