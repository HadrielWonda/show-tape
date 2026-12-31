import type { ReactElement } from 'react';
import type { Product } from '../../shop/catalogue';

/** A cassette drawn with CSS; the product's name is written on its label. */
export function Cassette({ product }: { readonly product: Pick<Product, 'name' | 'label'> }): ReactElement {
  return (
    <div className={`cassette cassette-${product.label}`} aria-hidden="true">
      <div className="cassette-label">
        <span className="cassette-side">A</span>
        <span className="cassette-title">{product.name}</span>
        <div className="cassette-window">
          <i className="reel" />
          <i className="tape" />
          <i className="reel" />
        </div>
      </div>
      <div className="cassette-foot" />
    </div>
  );
}
