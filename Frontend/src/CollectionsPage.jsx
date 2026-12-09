
import { useEffect, useState } from 'react';
import { StoreHeader, StoreFooter } from './HomePage';

export default function CollectionsPage({ user, onNotice }) {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [ordering, setOrdering] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    const params = new URLSearchParams();

    if (search) params.append('search', search);
    if (minPrice) params.append('min_price', minPrice);
    if (maxPrice) params.append('max_price', maxPrice);
    if (ordering) params.append('ordering', ordering);

    params.append('page', page);

    fetch(`/api/products/?${params.toString()}`)
      .then((response) => {
        if (!response.ok) throw new Error('Could not load products');
        return response.json();
      })
      .then((data) => {
        setProducts(data.results || []);
        setTotalPages(Math.ceil(data.count / 6) || 1);
      })
      .catch((error) => console.error(error));
  }, [search, minPrice, maxPrice, ordering, page]);

  return (
    <main className="store-home">
      <StoreHeader user={user} onNotice={onNotice} />

      <section className="collection-section" id="collections">
        <div className="store-section-heading">
          <div>
            <span className="store-eyebrow">MAISON ELORIA</span>
            <h2>Our Collections</h2>
          </div>
          <p>Discover our curated fragrance compositions.</p>
        </div>

        <div className="product-filters">
          <input
            type="search"
            placeholder="Search perfumes..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />

          <input
            type="number"
            placeholder="Min price"
            value={minPrice}
            onChange={(e) => {
              setMinPrice(e.target.value);
              setPage(1);
            }}
          />

          <input
            type="number"
            placeholder="Max price"
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(e.target.value);
              setPage(1);
            }}
          />

          <select
            value={ordering}
            onChange={(e) => {
              setOrdering(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Default Sorting</option>
            <option value="price">Price: Low to High</option>
            <option value="-price">Price: High to Low</option>
            <option value="name">Name: A-Z</option>
            <option value="-name">Name: Z-A</option>
          </select>
        </div>

        <div className="product-grid">
          {products.map((item) => (
            <a className="product-card" href={`/products/${item.id}`} key={item.id}>
              <div className="product-image">
                <img
                  src={item.images?.[0]?.image || '/home-assets/product-feu-de-bois.png'}
                  alt={item.name}
                />
                <span>ELORIA</span>
              </div>

              <div className="product-meta">
                <span>IN STOCK: {item.stock}</span>
                <strong>₹{item.price}</strong>
              </div>

              <h3>{item.name}</h3>
              <p>{item.description}</p>
            </a>
          ))}
        </div>

        {products.length === 0 && (
          <p className="empty-products">No products found.</p>
        )}

        {totalPages > 1 && (
          <div className="product-pagination">
            <button disabled={page === 1} onClick={() => setPage(page - 1)}>
              Previous
            </button>
            <span>Page {page} of {totalPages}</span>
            <button
              disabled={page === totalPages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        )}
      </section>

      <StoreFooter onNotice={onNotice} />
    </main>
  );
}
