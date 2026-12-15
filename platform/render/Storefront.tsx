import React from 'react';
import type { PublicSite } from '../core/sites';
export function Storefront({
  site,
  ctx,
}: {
  site: PublicSite;
  ctx: { siteSlug?: string; preview?: boolean };
}) {
  return site.catalog?.length ? (
    <section className="pk-sec">
      <div className="pk-wrap">
        <h2>Boutique · mode test</h2>
        <p>Commandes simulées, aucun paiement réel.</p>
        <div className="pk-grid">
          {site.catalog.map((product) => (
            <article key={product.id} className="pk-card">
              <h3>{product.name}</h3>
              <p>{product.description}</p>
              <form method="post" action="/api/platform/shop">
                <input type="hidden" name="product" value={product.id} />
                <input type="hidden" name="slug" value={ctx.siteSlug || site.slug} />
                <button className="pk-btn" disabled={ctx.preview}>
                  Acheter · {(product.amount / 100).toFixed(2)} €
                </button>
              </form>
            </article>
          ))}
        </div>
      </div>
    </section>
  ) : null;
}
