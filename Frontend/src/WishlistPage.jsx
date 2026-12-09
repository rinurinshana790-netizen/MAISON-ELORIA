
import { useEffect, useState } from 'react';
import './WishlistPage.css';

function WishlistPage() {
  const [wishlist, setWishlist] = useState([]);

  useEffect(() => {
    const savedWishlist = JSON.parse(
      localStorage.getItem('eloria_wishlist') || '[]'
    );
    setWishlist(savedWishlist);
  }, []);

  const removeItem = (id) => {
    const updatedWishlist = wishlist.filter(
      (item) => item.id !== id
    );

    setWishlist(updatedWishlist);

    localStorage.setItem(
      'eloria_wishlist',
      JSON.stringify(updatedWishlist)
    );

    window.dispatchEvent(new Event('eloria-wishlist-updated'));
  };

  const addToBag = (item) => {
    if (item.stock <= 0) {
      alert('This product is currently unavailable.');
      return;
    }

    const cart = JSON.parse(
      localStorage.getItem('eloria_cart') || '[]'
    );

    const existing = cart.find(
      (product) => product.id === item.id
    );

    if (existing) {
      if (existing.quantity >= item.stock) {
        alert('Stock limit reached.');
        return;
      }

      existing.quantity += 1;
    } else {
      cart.push({ ...item, quantity: 1 });
    }

    localStorage.setItem('eloria_cart', JSON.stringify(cart));
    window.dispatchEvent(new Event('eloria-cart-updated'));

    removeItem(item.id);

    window.history.pushState({}, '', '/cart');
window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return (
    <main className="wishlist-page">
      <h1>My Wishlist</h1>

      {wishlist.length === 0 ? (
        <p>Your wishlist is currently empty.</p>
      ) : (
        <div className="wishlist-grid">
          {wishlist.map((item) => (
            <div className="wishlist-card" key={item.id}>
              <img
                src={item.image || '/placeholder.png'}
                alt={item.name}
              />

              <h3>{item.name}</h3>
              <p>₹{item.price}</p>

              <button onClick={() => addToBag(item)}>
                ADD TO BAG
              </button>

              <button onClick={() => removeItem(item.id)}>
                REMOVE
              </button>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}

export default WishlistPage;
