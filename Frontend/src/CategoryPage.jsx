
import { useEffect, useState } from 'react';
import { StoreHeader, StoreFooter } from './HomePage';
import './CategoryPage.css';
export default function CategoryPage({ user, onNotice }) {
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [products, setProducts] = useState([]);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  const [loading, setLoading] = useState(false);

  // LOAD CATEGORIES
  useEffect(() => {
    fetch('/api/categories/')
      .then((response) => {
        if (!response.ok) {
          throw new Error('Could not load categories');
        }
        return response.json();
      })
      .then((data) => {
        setCategories(data.results || data);
      })
      .catch((error) => console.error(error));
  }, []);

  // LOAD PRODUCTS WITH PAGINATION
  useEffect(() => {
    const loadProducts = async () => {
      setLoading(true);

      let url = `/api/products/?page=${page}`;

      if (selectedCategory) {
        url += `&category=${selectedCategory}`;
      }

      try {
        const response = await fetch(url);

        if (!response.ok) {
          throw new Error('Could not load products');
        }

        const data = await response.json();

        setProducts(data.results || data);

        setHasNext(Boolean(data.next));
        setHasPrevious(Boolean(data.previous));
      } catch (error) {
        console.error(error);
        setProducts([]);
        setHasNext(false);
        setHasPrevious(false);
      } finally {
        setLoading(false);
      }
    };

    loadProducts();
  }, [selectedCategory, page]);

  // SELECT CATEGORY
  const changeCategory = (categoryId) => {
    setSelectedCategory(categoryId);
    setPage(1);
  };

  return (
    <main className="store-home">
      <StoreHeader user={user} onNotice={onNotice} />

      <section className="collection-section">
        <div className="store-section-heading">
          <div>
            <span className="store-eyebrow">MAISON ELORIA</span>
            <h2>Shop by Category</h2>
          </div>

          <p>Find a fragrance that reflects your personality.</p>
        </div>

        <div className="category-buttons">
          <button
            className={!selectedCategory ? 'active' : ''}
            onClick={() => changeCategory(null)}
          >
            All Categories
          </button>

          {categories.map((category) => (
            <button
              key={category.id}
              className={
                String(selectedCategory) === String(category.id)
                  ? 'active'
                  : ''
              }
              onClick={() => changeCategory(category.id)}
            >
              {category.name}
            </button>
          ))}
        </div>

        {loading ? (
          <p>Loading products...</p>
        ) : (
          <>
            <div className="product-grid">
              {products.map((item) => (
                <a
                  className="product-card"
                  href={`/products/${item.id}`}
                  key={item.id}
                >
                  <div className="product-image">
                    <img
                      src={
                        item.images?.[0]?.image ||
                        '/home-assets/product-feu-de-bois.png'
                      }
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
              <p className="empty-products">
                No products found.
              </p>
            )}

            {(hasPrevious || hasNext) && (
              <div className="category-pagination">
                <button
                  onClick={() => setPage((current) => current - 1)}
                  disabled={!hasPrevious}
                >
                  Previous
                </button>

                <span>Page {page}</span>

                <button
                  onClick={() => setPage((current) => current + 1)}
                  disabled={!hasNext}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </section>

      <StoreFooter onNotice={onNotice} />
    </main>
  );
}
