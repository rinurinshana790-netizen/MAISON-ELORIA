
import { useEffect, useState } from 'react';
import './CartPage.css';

function CartPage() {
  const [cart, setCart] = useState([]);
  const [loading, setLoading] = useState(true);

  // LOAD CART AND CHECK LATEST PRODUCT DETAILS
  useEffect(() => {
    const checkLatestProducts = async () => {
      const savedCart = JSON.parse(
        localStorage.getItem('eloria_cart') || '[]'
      );

      try {
        const updatedCart = await Promise.all(
          savedCart.map(async (item) => {
            try {
              const response = await fetch(
                `/api/products/${item.id}/`
              );

              if (response.status === 404) {
                return {
                  ...item,
                  stock: 0,
                  unavailable: true,
                };
              }

              if (!response.ok) {
                return {
                  ...item,
                  stockCheckFailed: true,
                };
              }

              const product = await response.json();

              const primaryImage =
                product.images?.find((img) => img.is_primary) ||
                product.images?.[0];

              const selectedVariant = (product.variants || []).find(
                (variant) =>
                  String(variant.id) === String(item.variant || '')
              );

              const originalPrice = selectedVariant
                ? Number(selectedVariant.price)
                : Number(product.price);

              const currentStock = selectedVariant
                ? Number(selectedVariant.stock)
                : Number(product.stock);

              let discountedPrice = originalPrice;

              if (product.active_offer) {
                const discount = Number(
                  product.active_offer.discount_value || 0
                );

                if (
                  product.active_offer.discount_type === 'Percentage'
                ) {
                  discountedPrice =
                    originalPrice - (originalPrice * discount / 100);
                } else {
                  discountedPrice = originalPrice - discount;
                }
              }

              discountedPrice = Math.max(0, discountedPrice);

              return {
                ...item,
                name: product.name,
                price: discountedPrice,
                originalPrice,
                active_offer: product.active_offer,
                stock: currentStock,
                variant_size:
                  selectedVariant?.size || item.variant_size || '',
                image: primaryImage?.image || item.image,
                unavailable: selectedVariant
                  ? !selectedVariant.is_active
                  : false,
                stockCheckFailed: false,
              };
            } catch {
              return {
                ...item,
                stockCheckFailed: true,
              };
            }
          })
        );

        setCart(updatedCart);

        localStorage.setItem(
          'eloria_cart',
          JSON.stringify(updatedCart)
        );
      } catch (error) {
        console.error('Cart stock check error:', error);
        setCart(savedCart);
      } finally {
        setLoading(false);
      }
    };

    checkLatestProducts();
  }, []);

  // UPDATE CART
  const updateCart = (updatedCart) => {
  setCart(updatedCart);

  localStorage.setItem(
    'eloria_cart',
    JSON.stringify(updatedCart)
  );

  window.dispatchEvent(new Event('eloria-cart-updated'));
};

  // INCREASE QUANTITY
  const increaseQuantity = (id, variantId) => {
    const updatedCart = cart.map((item) => {
      if (
        item.id === id &&
        String(item.variant || '') === String(variantId || '')
      ) {
        if (item.stock <= 0 || item.quantity >= item.stock) {
          alert('Stock limit reached.');
          return item;
        }

        return {
          ...item,
          quantity: item.quantity + 1,
        };
      }

      return item;
    });

    updateCart(updatedCart);
  };

  // DECREASE QUANTITY
  const decreaseQuantity = (id, variantId) => {
    const updatedCart = cart
      .map((item) => {
        if (
          item.id === id &&
          String(item.variant || '') === String(variantId || '')
        ) {
          return {
            ...item,
            quantity: item.quantity - 1,
          };
        }

        return item;
      })
      .filter((item) => item.quantity > 0);

    updateCart(updatedCart);
  };

  // REMOVE ITEM
  const removeItem = (id, variantId) => {
    updateCart(
      cart.filter(
        (item) =>
          !(
            item.id === id &&
            String(item.variant || '') === String(variantId || '')
          )
      )
    );
  };

  // CART TOTAL
  const total = cart.reduce(
    (sum, item) =>
      sum + Number(item.price) * item.quantity,
    0
  );

  // CHECKOUT VALIDATION
  const canCheckout =
    cart.length > 0 &&
    cart.every(
      (item) =>
        !item.unavailable &&
        !item.stockCheckFailed &&
        item.stock > 0 &&
        item.quantity > 0 &&
        item.quantity <= item.stock
    );

  if (loading) {
    return (
      <main className="cart-page">
        <h1>Your Shopping Bag</h1>
        <p>Checking product availability...</p>
      </main>
    );
  }

  return (
    <main className="cart-page">
      <h1>Your Shopping Bag</h1>

      {cart.length === 0 ? (
        <p>Your bag is currently empty.</p>
      ) : (
        <>
          <div className="cart-items">
            {cart.map((item) => (
              <div
                className="cart-item"
                key={`${item.id}-${item.variant || 'default'}`}
              >
                <img
                  src={item.image || '/placeholder.png'}
                  alt={item.name}
                />

                <div className="cart-item-info">
                  <h3>{item.name}</h3>

                  {item.variant_size && (
                    <p className="cart-item-size">
                      Size: {item.variant_size}
                    </p>
                  )}

                  <p>
                    ₹{Number(item.price).toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>

                  {item.active_offer && (
                    <div>
                      <del>
                        ₹{Number(item.originalPrice).toLocaleString('en-IN')}
                      </del>

                      <span className="detail-offer-badge">
                        {item.active_offer.discount_type === 'Percentage'
                          ? `${Number(item.active_offer.discount_value)}% OFF`
                          : `₹${item.active_offer.discount_value} OFF`}
                      </span>

                      <p className="detail-offer-name">
                        {item.active_offer.name}
                      </p>
                    </div>
                  )}

                  {item.unavailable && (
                    <p className="cart-stock-warning">
                      Currently unavailable. Please remove this item.
                    </p>
                  )}

                  {!item.unavailable &&
                    !item.stockCheckFailed &&
                    item.quantity > item.stock && (
                      <p className="cart-stock-warning">
                        Only {item.stock} available. Please reduce quantity.
                      </p>
                    )}

                  {item.stockCheckFailed && (
                    <p className="cart-stock-warning">
                      Could not verify stock. Please refresh the page.
                    </p>
                  )}

                  <div className="cart-quantity">
                    <button
                      onClick={() =>
                        decreaseQuantity(item.id, item.variant)
                      }
                    >
                      −
                    </button>

                    <span>{item.quantity}</span>

                    <button
                      onClick={() =>
                        increaseQuantity(item.id, item.variant)
                      }
                      disabled={
                        item.stockCheckFailed ||
                        item.unavailable ||
                        item.quantity >= item.stock
                      }
                    >
                      +
                    </button>
                  </div>

                  <button
                    className="cart-remove"
                    onClick={() =>
                      removeItem(item.id, item.variant)
                    }
                  >
                    Remove
                  </button>
                </div>

                <strong>
                  ₹{(
                    Number(item.price) * item.quantity
                  ).toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </strong>
              </div>
            ))}
          </div>

          <div className="cart-total">
            <h2>
              Total: ₹{total.toLocaleString('en-IN', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </h2>
          </div>

          <button
            className="cart-checkout-button"
            disabled={!canCheckout}
            onClick={() => {
              window.location.href = '/checkout';
            }}
          >
            Proceed to Checkout
          </button>
        </>
      )}
    </main>
  );
}

export default CartPage;
