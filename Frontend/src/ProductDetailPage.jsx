
import { useEffect, useState } from 'react';
import './ProductDetailPage.css';

const API = import.meta.env.VITE_API_URL || '/api';

function ProductDetailPage({ productId, user, api }) {
  const [product, setProduct] = useState(null);
  const [selectedImage, setSelectedImage] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [cartMessage, setCartMessage] = useState('');
  const [isWishlisted, setIsWishlisted] = useState(false);
  const [wishlistMessage, setWishlistMessage] = useState('');

  // REVIEW STATES
  const [reviews, setReviews] = useState([]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewMessage, setReviewMessage] = useState('');

  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [editingReview, setEditingReview] = useState(null);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  // LOAD PRODUCT DETAILS
  useEffect(() => {
    const fetchProduct = async () => {
      try {
        setLoading(true);
        setError('');
        setProduct(null);
        setSelectedImage('');
        setRelatedProducts([]);
        setCartMessage('');
        setWishlistMessage('');

        const response = await fetch(
          `${API}/products/${productId}/`
        );

        if (!response.ok) {
          throw new Error('Product not found.');
        }

        const data = await response.json();

        setProduct(data);
        const defaultVariant =
  (data.variants || []).find(
    (v) => v.size === '50ml' && v.is_active
  ) ||
  (data.variants || []).find((v) => v.is_active);

setSelectedVariantId(defaultVariant ? defaultVariant.id : '');
        setSelectedImage(data.images?.[0]?.image || '');

        const savedWishlist = JSON.parse(
          localStorage.getItem('eloria_wishlist') || '[]'
        );

        setIsWishlisted(
          savedWishlist.some((item) => item.id === data.id)
        );

        const categoryId =
          typeof data.category === 'object'
            ? data.category?.id
            : data.category;

        if (categoryId) {
          const relatedResponse = await fetch(
            `${API}/products/?category=${categoryId}&page_size=4`
          );

          if (relatedResponse.ok) {
            const relatedData = await relatedResponse.json();
            const products = relatedData.results || relatedData;

            setRelatedProducts(
              products.filter((item) => item.id !== data.id)
            );
          }
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchProduct();
  }, [productId]);

  // LOAD PRODUCT REVIEWS
  const loadReviews = async () => {
    try {
      setReviewLoading(true);
      setReviewError('');

      const response = await fetch(
        `${API}/products/${productId}/reviews/`
      );

      if (!response.ok) {
        throw new Error('Unable to load reviews.');
      }

      const data = await response.json();

      setReviews(data.results || data);
    } catch (err) {
      setReviewError(err.message);
    } finally {
      setReviewLoading(false);
    }
  };

  useEffect(() => {
    loadReviews();
  }, [productId]);

// ADD TO BAG
const addToBag = () => {
  if (!product) return;

  const selectedVariant = (product.variants || []).find(
    (v) => String(v.id) === String(selectedVariantId)
  );

  const currentPrice = selectedVariant
    ? Number(selectedVariant.price)
    : Number(product.price);

  const currentStock = selectedVariant
    ? Number(selectedVariant.stock)
    : Number(product.stock);

  let cartPrice = currentPrice;

  if (product.active_offer) {
    const discount = Number(product.active_offer.discount_value || 0);

    if (product.active_offer.discount_type === 'Percentage') {
      cartPrice = currentPrice - (currentPrice * discount / 100);
    } else {
      cartPrice = currentPrice - discount;
    }
  }

  cartPrice = Math.max(0, cartPrice);

  if (currentStock <= 0) {
    setCartMessage('This size is currently unavailable.');
    return;
  }

  try {
    const savedCart = JSON.parse(
      localStorage.getItem('eloria_cart') || '[]'
    );

    const existingProduct = savedCart.find(
      (item) =>
        item.id === product.id &&
        String(item.variant || '') === String(selectedVariant?.id || '')
    );

    if (existingProduct) {
      if (existingProduct.quantity >= currentStock) {
        setCartMessage('You have reached the available stock limit.');
        return;
      }

      existingProduct.quantity += 1;
      existingProduct.stock = currentStock;
      existingProduct.price = cartPrice;
    } else {
      savedCart.push({
        id: product.id,
        variant: selectedVariant?.id || null,
        variant_size: selectedVariant?.size || '',
        name: product.name,
        price: cartPrice,
        image: product.images?.[0]?.image || '',
        stock: currentStock,
        quantity: 1
      });
    }

    localStorage.setItem('eloria_cart', JSON.stringify(savedCart));
    window.dispatchEvent(new Event('eloria-cart-updated'));

    // AUTOMATICALLY GO TO CART PAGE
    window.history.pushState({}, '', '/cart');
    window.dispatchEvent(new PopStateEvent('popstate'));

  } catch (err) {
    setCartMessage('Unable to add product. Please try again.');
  }
};
// BUY NOW
const buyNow = () => {
  if (!product) return;

  const selectedVariant = (product.variants || []).find(
    (v) => String(v.id) === String(selectedVariantId)
  );

  const currentPrice = selectedVariant
    ? Number(selectedVariant.price)
    : Number(product.price);

  const currentStock = selectedVariant
    ? Number(selectedVariant.stock)
    : Number(product.stock);

  let finalPrice = currentPrice;

  if (product.active_offer) {
    const discount = Number(product.active_offer.discount_value || 0);

    if (product.active_offer.discount_type === 'Percentage') {
      finalPrice = currentPrice - (currentPrice * discount / 100);
    } else {
      finalPrice = currentPrice - discount;
    }
  }

  finalPrice = Math.max(0, finalPrice);

  if (currentStock <= 0) {
    setCartMessage('This size is currently unavailable.');
    return;
  }

  const buyNowItem = {
    id: product.id,
    variant: selectedVariant?.id || null,
    variant_size: selectedVariant?.size || '',
    name: product.name,
    price: finalPrice,
    image: product.images?.[0]?.image || '',
    stock: currentStock,
    quantity: 1
  };

  localStorage.setItem(
    'eloria_buy_now',
    JSON.stringify([buyNowItem])
  );
   
  window.location.href = '/checkout?buy_now=1';
};

// ADD OR REMOVE WISHLIST
const toggleWishlist = () => {
  if (!product) return;

  try {
    const savedWishlist = JSON.parse(
      localStorage.getItem('eloria_wishlist') || '[]'
    );

    const existingProduct = savedWishlist.find(
      (item) => item.id === product.id
    );

    // REMOVE FROM WISHLIST
    if (existingProduct) {
      const updatedWishlist = savedWishlist.filter(
        (item) => item.id !== product.id
      );

      localStorage.setItem(
        'eloria_wishlist',
        JSON.stringify(updatedWishlist)
      );

      window.dispatchEvent(new Event('eloria-wishlist-updated'));

      setIsWishlisted(false);
      setWishlistMessage('Product removed from wishlist!');
      return;
    }

    // ADD TO WISHLIST
    savedWishlist.push({
      id: product.id,
      name: product.name,
      price: product.price,
      image: product.images?.[0]?.image || '',
      stock: product.stock
    });

    localStorage.setItem(
      'eloria_wishlist',
      JSON.stringify(savedWishlist)
    );

    window.dispatchEvent(new Event('eloria-wishlist-updated'));

    setIsWishlisted(true);

    // AUTOMATICALLY GO TO WISHLIST PAGE
    window.history.pushState({}, '', '/wishlist');
    window.dispatchEvent(new PopStateEvent('popstate'));

  } catch (err) {
    setWishlistMessage(
      'Unable to update wishlist. Please try again.'
    );
  }
};

  // SUBMIT OR UPDATE REVIEW
  const submitReview = async (e) => {
    e.preventDefault();

    if (!user) {
      setReviewError('Please login to write a review.');
      return;
    }

    if (!reviewText.trim()) {
      setReviewError('Please enter your review.');
      return;
    }

    if (!api) {
      setReviewError('Unable to connect to the server.');
      return;
    }

    try {
      setReviewSubmitting(true);
      setReviewError('');
      setReviewMessage('');

      const url = editingReview
        ? `/reviews/${editingReview.id}/`
        : `/products/${productId}/reviews/`;

      const response = await api(url, {
        method: editingReview ? 'PATCH' : 'POST',
        body: JSON.stringify({
          rating,
          review: reviewText.trim()
        })
      });

      setReviewMessage(
        editingReview
          ? 'Your review has been updated successfully!'
          : 'Your review has been submitted successfully!'
      );

      setReviewText('');
      setRating(5);
      setEditingReview(null);

      await loadReviews();
    } catch (err) {
      setReviewError(
        err.message || 'Unable to submit review. Please try again.'
      );
    } finally {
      setReviewSubmitting(false);
    }
  };

  // EDIT OWN REVIEW
  const editReview = (review) => {
    setEditingReview(review);
    setRating(review.rating);
    setReviewText(review.review);
    setReviewError('');
    setReviewMessage('');

    document.getElementById('review-form')?.scrollIntoView({
      behavior: 'smooth',
      block: 'center'
    });
  };

  // CANCEL REVIEW EDIT
  const cancelReviewEdit = () => {
    setEditingReview(null);
    setRating(5);
    setReviewText('');
    setReviewError('');
    setReviewMessage('');
  };

  // CHECK WHETHER REVIEW BELONGS TO CURRENT USER
  const isMyReview = (review) => {
    return user && Number(user.id) === Number(review.user);
  };

  // LOADING AND ERROR
  if (loading) {
    return (
      <p className="detail-message">
        Loading product...
      </p>
    );
  }

  if (error) {
    return (
      <p className="detail-message">
        {error}
      </p>
    );
  }

  if (!product) return null;
    const variants = (product.variants || []).filter(
  (variant) => variant.is_active
);

const selectedVariant =
  variants.find(
    (variant) => String(variant.id) === String(selectedVariantId)
  ) || null;

const currentPrice = selectedVariant
  ? Number(selectedVariant.price)
  : Number(product.price);

const currentStock = selectedVariant
  ? Number(selectedVariant.stock)
  : Number(product.stock);

const discountValue = Number(
  product.active_offer?.discount_value || 0
);

let currentDiscountedPrice = currentPrice;

if (product.active_offer) {
  if (product.active_offer.discount_type === 'Percentage') {
    currentDiscountedPrice =
      currentPrice - (currentPrice * discountValue / 100);
  } else {
    currentDiscountedPrice = currentPrice - discountValue;
  }
}

currentDiscountedPrice = Math.max(0, currentDiscountedPrice);
  return (
    <main className="product-detail">

      <nav className="detail-breadcrumbs">
        <a href="/">Home</a>
        <span>/</span>
        <span>
          {typeof product.category === 'object'
            ? product.category?.name
            : 'Collection'}
        </span>
        <span>/</span>
        <span className="current-crumb">{product.name}</span>
      </nav>

      <div className="detail-layout">

        {/* PRODUCT IMAGE GALLERY */}
        <div className="detail-gallery">
          <div className="detail-image">
            <img
              src={selectedImage || '/placeholder.png'}
              alt={product.name}
              onClick={(e) => {
                e.currentTarget.classList.toggle('zoomed');
              }}
            />
          </div>

          {product.images?.length > 1 && (
            <div className="detail-thumbnails">
              {product.images.map((item, index) => (
                <button
                  type="button"
                  key={item.id || index}
                  className={
                    selectedImage === item.image
                      ? 'active-thumbnail'
                      : ''
                  }
                  onClick={() => setSelectedImage(item.image)}
                >
                  <img
                    src={item.image}
                    alt={`${product.name} ${index + 1}`}
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* PRODUCT INFORMATION */}
        <div className="detail-info">

          <span className="detail-eyebrow">
            MAISON ELORIA
          </span>

          <h1>{product.name}</h1>
{variants.length > 0 && (
  <div className="detail-variant-selector">
    <label>CHOOSE YOUR SIZE</label>

    <div className="detail-size-options">
      {variants.map((variant) => (
        <button
          key={variant.id}
          type="button"
          className={
            String(selectedVariantId) === String(variant.id)
              ? 'detail-size-button active'
              : 'detail-size-button'
          }
          onClick={() => setSelectedVariantId(variant.id)}
        >
          {variant.size}
        </button>
      ))}
    </div>
  </div>
)}
          
<div className="detail-offer-price">
  {product.active_offer ? (
    <>
      <div className="detail-price-row">
        <span className="detail-discounted-price">
          ₹{currentDiscountedPrice.toFixed(2)}
        </span>

        <span className="detail-original-price">
          ₹{currentPrice.toFixed(2)}
        </span>

        <span className="detail-offer-badge">
          {product.active_offer.discount_type === 'Percentage'
            ? `${discountValue}% OFF`
            : `₹${discountValue} OFF`}
        </span>
      </div>

      <p className="detail-offer-name">
        {product.active_offer.name}
      </p>
    </>
  ) : (
    <p className="detail-price">
      ₹{currentPrice.toFixed(2)}
    </p>
  )}
</div>


          <p className="detail-description">
            {product.description}
          </p>

          <p className="detail-stock">
  {currentStock > 0
    ? `In Stock: ${currentStock}`
    : 'Currently unavailable'}
</p>
          <button
            className="detail-cart-button"
            disabled={product.stock <= 0}
            onClick={addToBag}
          >
            {product.stock > 0
              ? 'ADD TO BAG'
              : 'OUT OF STOCK'}
          </button>
          <button
            className="detail-buy-now-button"
            disabled={product.stock <= 0}
            onClick={buyNow}
          >
            {product.stock > 0
              ? 'BUY NOW'
              : 'OUT OF STOCK'}
          </button>
          <button
            className="detail-wishlist-button"
            onClick={toggleWishlist}
          >
            {isWishlisted
              ? '♥ REMOVE FROM WISHLIST'
              : '♡ ADD TO WISHLIST'}
          </button>

          {cartMessage && (
            <p className="cart-message">{cartMessage}</p>
          )}

          {wishlistMessage && (
            <p className="cart-message">{wishlistMessage}</p>
          )}

        </div>
      </div>

      {/* CUSTOMER REVIEWS */}
      <section className="product-reviews">

        <div className="reviews-heading">
          <span>WHAT CUSTOMERS SAY</span>
          <h2>Customer Reviews</h2>
        </div>

        {/* REVIEW FORM */}
        {user ? (
          <form
            id="review-form"
            className="review-form"
            onSubmit={submitReview}
          >
            <h3>
              {editingReview
                ? 'Edit Your Review'
                : 'Write a Review'}
            </h3>

            <label>Your Rating</label>

            <div className="review-rating-select">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  type="button"
                  key={star}
                  onClick={() => setRating(star)}
                  className={
                    star <= rating ? 'selected-star' : ''
                  }
                >
                  ★
                </button>
              ))}
            </div>

            <label htmlFor="review-text">
              Your Review
            </label>

            <textarea
              id="review-text"
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="Share your experience with this product..."
              rows="4"
              required
            />

            <button
              type="submit"
              disabled={reviewSubmitting}
              className="review-submit-button"
            >
              {reviewSubmitting
                ? 'PLEASE WAIT...'
                : editingReview
                  ? 'UPDATE REVIEW'
                  : 'SUBMIT REVIEW'}
            </button>

            {editingReview && (
              <button
                type="button"
                className="review-cancel-button"
                onClick={cancelReviewEdit}
              >
                CANCEL
              </button>
            )}

            {reviewError && (
              <p className="review-error">{reviewError}</p>
            )}

            {reviewMessage && (
              <p className="review-success">{reviewMessage}</p>
            )}
          </form>
        ) : (
          <p className="review-login-message">
            Please login to write a review.
          </p>
        )}

        {/* REVIEW LIST */}
        <div className="review-list">

          <h3>
            Customer Feedback ({reviews.length})
          </h3>

          {reviewLoading && (
            <p>Loading reviews...</p>
          )}

          {reviewError && !user && (
            <p className="review-error">{reviewError}</p>
          )}

          {!reviewLoading && reviews.length === 0 && (
            <p className="no-reviews">
              No reviews yet. Be the first to review this product!
            </p>
          )}

          {reviews.map((review) => (
            <article className="review-card" key={review.id}>

              <div className="review-card-header">
                <strong>
                  {review.user_name || 'Customer'}
                </strong>

                <span className="review-stars">
                  {'★'.repeat(review.rating)}
                  {'☆'.repeat(5 - review.rating)}
                </span>
              </div>

              <p>{review.review}</p>

              <small>
                {new Date(review.created_at).toLocaleDateString()}
              </small>

              {isMyReview(review) && (
                <button
                  type="button"
                  className="review-edit-button"
                  onClick={() => editReview(review)}
                >
                  EDIT MY REVIEW
                </button>
              )}

            </article>
          ))}

        </div>
      </section>

      {/* RELATED PRODUCTS */}
      {relatedProducts.length > 0 && (
        <section className="related-products">

          <div className="related-heading">
            <span>DISCOVER MORE</span>
            <h2>You May Also Like</h2>
          </div>

          <div className="related-grid">
            {relatedProducts.map((item) => (
              <a
                href={`/products/${item.id}`}
                className="related-card"
                key={item.id}
              >
                <div className="related-image">
                  <img
                    src={
                      item.images?.[0]?.image ||
                      '/placeholder.png'
                    }
                    alt={item.name}
                  />
                </div>

                <p>{item.name}</p>
                <strong>₹{item.price}</strong>
              </a>
            ))}
          </div>
        </section>
      )}

    </main>
  );
}

export default ProductDetailPage;
