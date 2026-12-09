
import { StoreHeader, StoreFooter } from './HomePage';

export default function AboutUsPage({ user, onNotice }) {
  return (
    <main className="store-home">
      <StoreHeader user={user} onNotice={onNotice} />

      <section className="about-page">
        <div className="about-page-content">
          <span className="store-eyebrow">MAISON ELORIA</span>

          <h1>The Art of Fragrance</h1>

          <p className="about-intro">
            Every fragrance tells a story. At Maison Eloria, we believe
            that the right scent is more than a fragrance — it is an
            expression of personality, memories and elegance.
          </p>

          <div className="about-page-image">
            <img
              src="/home-assets/product-feu-de-bois.png"
              alt="Maison Eloria fragrance"
            />
          </div>

          <h2>Our Story</h2>

          <p>
            Maison Eloria was created with a passion for beautiful
            fragrances and timeless elegance. Our collection brings
            together carefully selected scents for every mood and
            occasion.
          </p>

          <h2>Our Promise</h2>

          <p>
            We aim to make every fragrance experience special through
            quality products, thoughtful service and a love for the
            art of perfumery.
          </p>
        </div>
      </section>

      <StoreFooter onNotice={onNotice} />
    </main>
  );
}
