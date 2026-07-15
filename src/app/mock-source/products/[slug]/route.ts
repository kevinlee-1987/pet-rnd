import { mockProducts } from '../../mock-products'

export const dynamic = 'force-dynamic'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const product = mockProducts[slug]
  if (!product) return new Response('Not found', { status: 404 })

  const url = new URL(request.url)
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    sku: slug,
    name: product.name,
    description: product.description,
    image: `${url.origin}${product.image}`,
    offers: {
      '@type': 'Offer',
      price: product.price,
      priceCurrency: product.currency,
    },
  }

  const html = `<!doctype html>
<html lang="zh-CN">
  <head>
    <title>${product.name}</title>
    <meta name="description" content="${product.description}" />
    <meta property="og:title" content="${product.name}" />
    <meta property="og:image" content="${url.origin}${product.image}" />
    <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  </head>
  <body>
    <h1>${product.name}</h1>
    <p>${product.description}</p>
  </body>
</html>`

  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
}
