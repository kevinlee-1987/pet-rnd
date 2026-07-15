'use client'

import { useState } from 'react'
import { ProductThumb } from '../../_shell/product-thumb'
import { SourceRightsBadge } from '../../_shared/source-image-rights'

/** Shopify CDN 图按需缩放。 */
function sized(url: string, w: number): string {
  if (!url.includes('cdn.shopify.com')) return url
  return url.includes('?') ? `${url}&width=${w}` : `${url}?width=${w}`
}

export function ProductGallery({
  images,
  palette,
  category,
  title,
}: {
  images: string[]
  palette: string[]
  category: string | null
  title: string
}) {
  const [active, setActive] = useState(0)
  const [broken, setBroken] = useState<Set<number>>(new Set())

  const usable = images.filter((_, i) => !broken.has(i))
  if (usable.length === 0) {
    return (
      <div className="overflow-hidden rounded-[20px] border border-line shadow-card">
        <ProductThumb palette={palette} category={category} height={380} />
      </div>
    )
  }

  const main = images[active] && !broken.has(active) ? active : images.findIndex((_, i) => !broken.has(i))

  return (
    <div>
      <div className="relative overflow-hidden rounded-[20px] border border-line bg-sand-s2 shadow-card">
        <SourceRightsBadge className="absolute left-3 top-3 z-10 border border-amber-200/60" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={sized(images[main], 900)}
          alt={title}
          className="block max-h-[460px] w-full object-contain"
          onError={() => setBroken((s) => new Set(s).add(main))}
        />
      </div>
      {images.length > 1 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {images.map((url, i) =>
            broken.has(i) ? null : (
              <button
                key={i}
                type="button"
                onClick={() => setActive(i)}
                className={
                  'h-16 w-16 overflow-hidden rounded-lg border bg-sand-s2 transition ' +
                  (i === main ? 'border-brand ring-2 ring-brand/30' : 'border-line hover:border-line-strong')
                }
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={sized(url, 160)}
                  alt=""
                  className="h-full w-full object-cover"
                  loading="lazy"
                  onError={() => setBroken((s) => new Set(s).add(i))}
                />
              </button>
            ),
          )}
        </div>
      ) : null}
    </div>
  )
}
