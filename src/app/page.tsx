import { redirect } from 'next/navigation'

// 根路径直接进工作台(发现台是向导第 1 步,也是产品的家)。
export default function Home() {
  redirect('/discover')
}
