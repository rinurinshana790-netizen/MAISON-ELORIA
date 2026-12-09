
import { useEffect, useState } from 'react';
import './HomePage.css';

const asset = (name) => `/home-assets/${name}`;

const accords = [
  { image: 'accord-woody.png', title: 'Woody & Resinous', notes: 'Atlas Cedar • Hinoki • Somalian Frankincense', tier: 'TIER I' },
  { image: 'accord-floral.png', title: 'Solar & Floral', notes: 'Tunisian Neroli • Jasmine Sambac • Orris Root', tier: 'TIER II' },
  { image: 'accord-smoky.png', title: 'Smoky & Leather', notes: 'Black Birch • Smoked Cade • White Ambergris', tier: 'TIER III' },
  { image: 'accord-citrus.png', title: 'Aromatic & Citrus', notes: 'Calabrian Bergamot • Bourbon Vetiver • Blue Sage', tier: 'TIER IV' },
];

export function StoreHeader({ user, onNotice, homePage = false, onSearchClick }) {
  const sectionHref = (section) => homePage ? `#${section}` : `/#${section}`;
    const [cartCount, setCartCount] = useState(0);
    const [wishlistCount, setWishlistCount] = useState(0);

  useEffect(() => {
    const updateCounts = () => {
      const cart = JSON.parse(localStorage.getItem('eloria_cart') || '[]');
      const wishlist = JSON.parse(localStorage.getItem('eloria_wishlist') || '[]');

      setCartCount(
        cart.reduce((total, item) => total + Number(item.quantity || 1), 0)
      );

      setWishlistCount(wishlist.length);
    };

    updateCounts();

    window.addEventListener('eloria-cart-updated', updateCounts);
    window.addEventListener('eloria-wishlist-updated', updateCounts);
    window.addEventListener('storage', updateCounts);

    return () => {
      window.removeEventListener('eloria-cart-updated', updateCounts);
      window.removeEventListener('eloria-wishlist-updated', updateCounts);
      window.removeEventListener('storage', updateCounts);
    };
  }, []);
  return (
    <>
      <div className="store-promo">
        COMPLIMENTARY DISCOVERY SAMPLE SET WITH EVERY ORDER | FREE WORLDWIDE SHIPPING OVER $150
      </div>

      <header className="store-header">
        <a className="store-logo" href="/" aria-label="Eloria home">ELORIA</a>

        
<nav aria-label="Main navigation">
  <a className={homePage ? 'current' : ''} href="/">HOME</a>
  <a href="/collections">COLLECTIONS</a>
  <a href="/category">CATEGORY</a>
  <a href="/about">ABOUT US</a>
</nav>

        <div className="store-tools">
          <button className="store-icon" aria-label="Search" onClick={onSearchClick}>
            ⌕
          </button>

          <a className="store-icon store-count-icon" href="/wishlist" aria-label="Wishlist">
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M20.8 8.7c0 4.2-8.8 10-8.8 10s-8.8-5.8-8.8-10a4.4 4.4 0 0 1 8.8-0.2 4.4 4.4 0 0 1 8.8.2Z" />
  </svg>
  {wishlistCount > 0 && (
    <span className="store-count-badge">{wishlistCount}</span>
  )}
</a>
          

          {user ? (
            <a className="store-avatar" href="/account" aria-label="Your profile">
              {user.email.slice(0, 2).toUpperCase()}
            </a>
          ) : (
            <a className="store-signin" href="/login">SIGN IN</a>
          )}

         <a className="store-icon store-count-icon" href="/cart" aria-label="Shopping bag">
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5.5 8h13l1 12h-15l1-12Z" />
    <path d="M9 9V6a3 3 0 0 1 6 0v3" />
  </svg>
  {cartCount > 0 && (
    <span className="store-count-badge">{cartCount}</span>
  )}
</a>
        </div>
      </header>
    </>
  );
}

export function StoreFooter({ onNotice }) {
  return (
    <footer className="store-footer">
      <div className="footer-main">
        <div className="newsletter">
          <span className="store-eyebrow">OLFACTORY DISPATCHES</span>
          <h3>Receive sensorial journals &amp;<br />private editions.</h3>
          <p>
            A bespoke compendium highlighting rare extractions, botanical
            harvests, and limited private stock compositions.
          </p>

          <form onSubmit={(e) => {
            e.preventDefault();
            onNotice?.('Newsletter signup is not configured yet.');
          }}>
            <input type="email" required placeholder="EMAIL ADDRESS" aria-label="Email address" />
            <button>SUBSCRIBE</button>
          </form>
        </div>

        <div className="footer-column">
          <b>OLFACTORY TIERS</b>
          <a href="#accords">Woody &amp; Amber</a>
          <a href="#accords">Fresh Citrus</a>
          <a href="#accords">Floral &amp; Botanical</a>
          <a href="#accords">Smoky Leather</a>
          <a href="#accords">Extrait de Parfum</a>
        </div>

        <div className="footer-column">
          <b>CUSTOMER CARE</b>
          <a href="#account">Shipping &amp; Delivery</a>
          <a href="#account">Returns &amp; Exchanges</a>
          <a href="#account">FAQ</a>
          <a href="#account">Bottle Refill Service</a>
          <a href="#account">Bespoke Consultations</a>
        </div>

        <div className="footer-column">
          <b>MAISON PRINCIPLES</b>
          <p>
            Cruelty-Free certified.<br />
            Formulated without synthetic stabilizers or phthalates.
            Artisanal flacons forged with 40% post-consumer glass.
          </p>
          <span className="footer-location">PARIS • GRASSE • KYOTO</span>
        </div>
      </div>

      <div className="footer-bottom">
        <span>© 2025 Eloria Parfumerie. All rights reserved.</span>
        <div>
          <a href="#home">Privacy Policy</a>
          <a href="#home">Terms of Service</a>
          <a href="#home">Legal Mentions</a>
        </div>
      </div>
    </footer>
  );
}

export default function HomePage({ user, onNotice }) {
  const [apiproducts, setApiproducts] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [categories, setCategories] = useState([]);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [ordering, setOrdering] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showSearch, setShowSearch] = useState(false);

  // Fetch categories
  useEffect(() => {
    fetch('/api/categories/')
      .then((response) => {
        if (!response.ok) {
          throw new Error('Failed to fetch categories');
        }
        return response.json();
      })
      .then((data) => {
        setCategories(data.results || []);
      })
      .catch((error) => {
        console.error('Category API Error:', error);
      });
  }, []);

  // Fetch products
  useEffect(() => {
    const params = new URLSearchParams();

    if (search) params.append('search', search);
    if (category) params.append('category', category);
    if (minPrice) params.append('min_price', minPrice);
    if (maxPrice) params.append('max_price', maxPrice);
    if (ordering) params.append('ordering', ordering);

    params.append('page', page);

    fetch(`/api/products/?${params.toString()}`)
      .then((response) => {
        if (!response.ok) {
          throw new Error('Failed to fetch products');
        }
        return response.json();
      })
      .then((data) => {
        console.log('Product API data:', data);
        console.log('Products:', data.results);

        setApiproducts(data.results || []);
        setTotalPages(Math.ceil(data.count / 6) || 1);
      })
      .catch((error) => console.error('Product API Error:', error));
  }, [search, category, minPrice, maxPrice, ordering, page]);

  return (
    <main className="store-home">
      <StoreHeader
        user={user}
        onNotice={onNotice}
        homePage
        onSearchClick={() => {
          setShowSearch(true);
          setTimeout(() => {
            document.getElementById('collections')?.scrollIntoView({
              behavior: 'smooth'
            });
          }, 100);
        }}
      />

      <section className="store-hero">
        <div className="store-hero-copy">
          <span className="store-eyebrow"><i /> OPUS MMXIV • PRIVATE RESERVE</span>
          <h1>Scent as <em>Architecture</em><br />of Memory.</h1>
          <p>
            Hand-compounded botanical extracts formulated in Grasse &amp; Paris.
            Rare living resins, cold-pressed wild bergamot, and aged Mysore
            cedarwood matured in glass demijohns.
          </p>

          <div className="store-hero-actions">
            <a className="store-button dark" href="#collections">EXPLORE COLLECTION</a>
            <a className="store-text-link" href="#about">
              TAKE FRAGRANCE CONSULTATION
              <img src={asset('consultation-arrow.svg')} alt="" />
            </a>
          </div>

          <div className="store-metrics">
            <div><strong>32%</strong><span>EXTRAIT CONCENTRATION</span></div>
            <div><strong>180d</strong><span>CELLAR MACERATION</span></div>
            <div><strong>0%</strong><span>SYNTHETIC FIXATIVES</span></div>
          </div>
        </div>

        <article className="spotlight-card">
          <div className="spotlight-top">
            <span>SPOTLIGHT FLACON</span><b>RARE HARVEST</b>
          </div>

          <div className="spotlight-image">
            <img src={asset('spotlight-santal.png')} alt="N° 04 Santal Céleste perfume" />
            <div className="batch-label">
              <span>EXTRACTION BATCH<br /><strong>G-74 • Autumn 2024</strong></span>
              <span>★ &nbsp;4.97</span>
            </div>
          </div>

          <div className="spotlight-title">
            <div>
              <span>N° 04 Santal Céleste</span>
              <small>PURE EXTRAIT DE PARFUM • 100ML</small>
            </div>
            <strong>$265</strong>
          </div>

          <div className="note-chips">
            <span>MYSORE SANDALWOOD</span>
            <span>CARDAMOM POD</span>
            <span>PAPYRUS REED</span>
          </div>

          <a className="store-button dark acquire" href="#collections">ACQUIRE FLACON</a>
        </article>
      </section>

      <section className="accord-section" id="accords">
        <div className="store-section-heading">
          <div>
            <span className="store-eyebrow">FAMILIES OF ACCORD</span>
            <h2>Explore by Olfactory Compass</h2>
          </div>
          <p>
            Four distinct chromatic territories structured around rare
            botanical distillations and primordial resins.
          </p>
        </div>

        <div className="accord-grid">
          {accords.map((item) => (
            <a className="accord-card" href="#collections" key={item.title}>
              <div className="accord-image">
                <img src={asset(item.image)} alt="" />
                <span>{item.tier}</span>
              </div>

              <div className="accord-title">
                <h3>{item.title}</h3><span>↗</span>
              </div>

              <p>{item.notes}</p>
            </a>
          ))}
        </div>
      </section>

      <section className="collection-section" id="collections">
        <div className="store-section-heading">
          <div>
            <span className="store-eyebrow">CURATED EDITIONS</span>
            <h2>Flagship Extraits</h2>
          </div>
          <a className="store-text-link" href="#collections">
            VIEW ALL 12 COMPOSITIONS
          </a>
        </div>

        {/* Product filters */}
        <div className="product-filters">
          {showSearch && (
            <input
              type="search"
              placeholder="Search perfumes..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          )}

          {/* Dynamic category dropdown */}
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Categories</option>

            {categories.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>

          {/* Minimum price */}
          <input
            type="number"
            placeholder="Min price"
            value={minPrice}
            onChange={(e) => {
              setMinPrice(e.target.value);
              setPage(1);
            }}
          />

          {/* Maximum price */}
          <input
            type="number"
            placeholder="Max price"
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(e.target.value);
              setPage(1);
            }}
          />

          {/* Sorting */}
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

        {/* Product list */}
        <div className="product-grid">
          {apiproducts.map((item) => (
            <a
              className="product-card"
              href={`/products/${item.id}`}
              key={item.id}
            >
              <div className="product-image">
                <img
                  src={item.images?.[0]?.image || asset('product-feu-de-bois.png')}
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

        {apiproducts.length === 0 && (
          <p className="empty-products">No products found.</p>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="product-pagination">
            <button
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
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

      <section className="philosophy-section" id="about">
        <div className="philosophy-visual">
          <img
            src={asset('philosophy-extraction.png')}
            alt="Perfumery artisan carefully extracting botanical essence"
          />

          <div className="atelier-caption">ATELIER • GRASSE, FRANCE</div>

          <blockquote>
            <b>❞</b>
            <p>
              “We do not formulate scents to disguise presence, but to
              construct a deliberate sanctuary around the wearer.”
            </p>
            <small>— JEAN-PAUL VANE, MASTER NOSE</small>
          </blockquote>
        </div>

        <div className="philosophy-copy">
          <span className="store-eyebrow">THE MAISON PRINCIPLES</span>
          <h2>The Philosophy of<br />Slow Extraction.</h2>

          <p>
            In an industrial era governed by synthesized speed, our studio
            honors the patience of botanical maturation. Every flacon
            represents eighteen months of seasonal cultivation, gentle
            hydro-distillation, and patient cellar aging.
          </p>

          <p>
            We preserve the volatile living facets of rare harvest crops—
            refusing chemical stabilizers, artificial UV dyes, or synthetic
            musks that flatten sensory complexity over time.
          </p>

          <div className="principles">
            {[
              ['value-icon-1.svg', '100%', 'ORGANIC GRAIN ALCOHOL'],
              ['value-icon-2.svg', 'Hand-Numbered', 'LIMITED BATCHES'],
              ['value-icon-3.svg', 'Zero Synthetic', 'CHEMICAL FIXATIVES'],
            ].map(([icon, title, sub]) => (
              <div key={title}>
                <img src={asset(icon)} alt="" />
                <strong>{title}</strong>
                <span>{sub}</span>
              </div>
            ))}
          </div>

          <a className="store-text-link" href="#about">
            READ OUR EXTRACTION MANIFESTO
            <img src={asset('consultation-arrow.svg')} alt="" />
          </a>
        </div>
      </section>

      <section className="discovery-wrap">
        <div className="discovery-banner">
          <img className="botanical-ring" src={asset('botanical-ring.svg')} alt="" />

          <div>
            <span className="store-eyebrow">COMPROMISE-FREE SENSORY EXPLORATION</span>
            <h2>The Olfactory Discovery Box</h2>
            <p>
              Experience five signature compositions in archival 2ml glass
              vials. Includes a voucher code for
              <strong> $45 toward your first full 100ml flacon</strong>,
              valid for six months.
            </p>

            <div className="discovery-perks">
              <span>◉ 5 × 2ML PURE EXTRACTS</span>
              <span>◉ SCENT BLOTTING STRIPS</span>
              <span>◉ FREE GLOBAL SHIPPING</span>
            </div>
          </div>

          <div className="discovery-price">
            <span>FULL EXPERIENCE SET</span>
            <strong>$45<small> USD</small></strong>
            <a href="#collections">CLAIM DISCOVERY BOX</a>
          </div>
        </div>
      </section>

      <StoreFooter onNotice={onNotice} />
    </main>
  );
}
