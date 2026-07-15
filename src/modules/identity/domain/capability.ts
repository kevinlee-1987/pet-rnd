import { ForbiddenError } from './auth-errors'

export const roles = [
  'OWNER',
  'ADMIN',
  'PRODUCT_MANAGER',
  'DESIGNER',
  'SOURCING',
  'IP_REVIEWER',
  'VIEWER',
] as const

export type Role = (typeof roles)[number]

export const capabilities = [
  'tenant.manage',
  'member.manage',
  'source.manage',
  'inspiration.write',
  'opportunity.write',
  'concept.generate',
  'project.write',
  'bom.write',
  'supplier.write',
  'sample.write',
  'ip.review',
  'audit.read',
] as const

export type Capability = (typeof capabilities)[number]

const roleCapabilities: Readonly<Record<Role, readonly Capability[]>> = {
  OWNER: capabilities,
  ADMIN: capabilities,
  PRODUCT_MANAGER: [
    'source.manage',
    'inspiration.write',
    'opportunity.write',
    'concept.generate',
    'project.write',
    'bom.write',
    'sample.write',
  ],
  DESIGNER: ['inspiration.write', 'opportunity.write', 'concept.generate', 'project.write'],
  SOURCING: ['bom.write', 'supplier.write', 'sample.write'],
  IP_REVIEWER: ['ip.review', 'audit.read'],
  VIEWER: [],
}

export function hasCapability(role: Role, capability: Capability): boolean {
  return roleCapabilities[role].includes(capability)
}

export function assertCapability(role: Role, capability: Capability): void {
  if (!hasCapability(role, capability)) {
    throw new ForbiddenError(`角色 ${role} 缺少能力 ${capability}`)
  }
}
