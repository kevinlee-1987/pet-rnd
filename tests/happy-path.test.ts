import { describe, expect, it } from 'vitest'
import { opportunityHappyPath } from '@/modules/intelligence/domain/opportunity-state'
import { conceptHappyPath } from '@/modules/innovation/domain/concept-state'
import { sampleNextStep } from '@/modules/sourcing-sampling/domain/sample-state'
import { riskNextStep } from '@/modules/intellectual-property/domain/ip-risk'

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

describe('样品 / IP 风险 单跳下一步', () => {
  it('样品 happy-path 单跳', () => {
    expect(sampleNextStep('REQUESTED')).toBe('IN_PRODUCTION')
    expect(sampleNextStep('IN_PRODUCTION')).toBe('RECEIVED')
    expect(sampleNextStep('RECEIVED')).toBe('UNDER_REVIEW')
    expect(sampleNextStep('UNDER_REVIEW')).toBe('APPROVED')
    expect(sampleNextStep('REVISION_REQUIRED')).toBe('IN_PRODUCTION')
    expect(sampleNextStep('APPROVED')).toBe(null)
    expect(sampleNextStep('REJECTED')).toBe(null)
  })
  it('IP 风险朝已解决推进', () => {
    expect(riskNextStep('OPEN')).toBe('MITIGATING')
    expect(riskNextStep('MITIGATING')).toBe('CLEARED')
    expect(riskNextStep('LEGAL_REVIEW')).toBe('CLEARED')
    expect(riskNextStep('BLOCKED')).toBe('MITIGATING')
    expect(riskNextStep('CLEARED')).toBe(null)
  })
})
