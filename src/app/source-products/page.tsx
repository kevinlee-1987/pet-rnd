import { redirect } from 'next/navigation'

// 来源快照视图已被「全球产品库」取代(库展示全部来源产品 + AI 视觉解析)。
export default function SourceProductsPage() {
  redirect('/library')
}
