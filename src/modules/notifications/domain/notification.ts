/** 站内通知契约。关键事件推给相关成员;一律 tenantId + userId 作用域。 */

export interface NotificationInput {
  tenantId: string
  userId: string
  type: string
  title: string
  body?: string
  entityType?: string
  entityId?: string
  link?: string
}

export interface NotificationView {
  id: string
  type: string
  title: string
  body: string | null
  link: string | null
  read: boolean
  createdAt: Date
}

export interface NotificationSink {
  notify(input: NotificationInput): Promise<void>
  notifyMany(inputs: readonly NotificationInput[]): Promise<void>
}

export interface NotificationQuery {
  listForUser(tenantId: string, userId: string, limit?: number): Promise<NotificationView[]>
  unreadCount(tenantId: string, userId: string): Promise<number>
  markRead(tenantId: string, userId: string, ids: string[]): Promise<number>
  markAllRead(tenantId: string, userId: string): Promise<number>
}
