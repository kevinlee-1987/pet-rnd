import { SourceAdapterRegistry } from '../domain/source-adapter-registry'
import { HttpProductPageAdapter } from './http-product-page-adapter'
import { HttpSitemapAdapter } from './http-sitemap-adapter'
import { ShopifyProductsAdapter } from './shopify-products-adapter'
import { WooCommerceAdapter } from './woocommerce-adapter'

export function createDefaultSourceAdapterRegistry(): SourceAdapterRegistry {
  const registry = new SourceAdapterRegistry()
  const productPageAdapter = new HttpProductPageAdapter()
  registry.register(productPageAdapter)
  registry.register(new HttpSitemapAdapter(productPageAdapter))
  registry.register(new ShopifyProductsAdapter())
  registry.register(new WooCommerceAdapter())
  return registry
}
