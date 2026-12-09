
import { useEffect, useState } from 'react';
import './OrderDetailsPage.css';

const API = import.meta.env.VITE_API_URL || '/api';

const trackingSteps = [
  'Pending',
  'Confirmed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

function getCookie(name) {
  const cookies = document.cookie.split(';');

  for (const cookie of cookies) {
    const trimmed = cookie.trim();

    if (trimmed.startsWith(name + '=')) {
      return decodeURIComponent(
        trimmed.substring(name.length + 1)
      );
    }
  }

  return null;
}

function OrderDetailsPage({ orderId }) {
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [returning, setReturning] = useState(false);


useEffect(() => {
  let active = true;
  let firstLoad = true;
  const fetchOrder = async () => {
    try {
      const tabToken = sessionStorage.getItem('eloria_tab_token');

const response = await fetch(
  `${API}/orders/${orderId}/`,
  {
    credentials: 'include',
    headers: tabToken
      ? { Authorization: `Bearer ${tabToken}` }
      : {},
  }
);

      if (!response.ok) {
        throw new Error('Unable to load order details.');
      }

      const data = await response.json();

      if (active) {
        setOrder(data);
        setError('');
      }
    } catch (err) {
  if (active && firstLoad) {
    setError(err.message);
  }
} finally {
  if (active) {
    setLoading(false);
    firstLoad = false;
  }
}
  };

  if (orderId) {
    fetchOrder();
  } else {
    setError('Order ID not found.');
    setLoading(false);
  }

  // Refresh order status every 10 seconds
  const interval = setInterval(fetchOrder, 10000);

  // Refresh when user returns to this browser tab
  const handleFocus = () => {
    fetchOrder();
  };

  window.addEventListener('focus', handleFocus);

  return () => {
    active = false;
    clearInterval(interval);
    window.removeEventListener('focus', handleFocus);
  };
}, [orderId]);


  const getCsrfToken = async () => {
    await fetch(`${API}/auth/csrf/`, {
      credentials: 'include',
    });

    const csrfToken = getCookie('csrftoken');

    if (!csrfToken) {
      throw new Error('Security token missing. Please refresh.');
    }

    return csrfToken;
  };

  const cancelOrder = async () => {
    const confirmed = window.confirm(
      'Are you sure you want to cancel this order?'
    );

    if (!confirmed) return;

    const reason = window.prompt(
      'Enter cancellation reason (optional):'
    );

    if (reason === null) return;

    setCancelling(true);
    setError('');

    try {
      const csrfToken = await getCsrfToken();

      const response = await fetch(
        `${API}/orders/${orderId}/cancel/`,
        {
          method: 'POST',
          credentials: 'include',
         headers: {
  'Content-Type': 'application/json',
  'X-CSRFToken': csrfToken,
  Authorization: `Bearer ${sessionStorage.getItem('eloria_tab_token')}`,
},
          body: JSON.stringify({ reason }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Unable to cancel order.');
      }

      setOrder(data.order);
      window.alert('Order cancelled successfully!');
    } catch (err) {
      setError(err.message);
    } finally {
      setCancelling(false);
    }
  };

  const requestReturn = async () => {
    const reason = window.prompt(
      'Please enter the reason for returning this order:'
    );

    if (reason === null) return;

    if (!reason.trim()) {
      window.alert('Return reason is required.');
      return;
    }

    setReturning(true);
    setError('');

    try {
      const csrfToken = await getCsrfToken();

      const response = await fetch(
        `${API}/orders/${orderId}/return/`,
        {
          method: 'POST',
          credentials: 'include',
          headers: {
  'Content-Type': 'application/json',
  'X-CSRFToken': csrfToken,
  ...(sessionStorage.getItem('eloria_tab_token')
    ? {
        Authorization: `Bearer ${sessionStorage.getItem('eloria_tab_token')}`,
      }
    : {}),
},
          body: JSON.stringify({
            reason: reason.trim(),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || 'Unable to submit return request.'
        );
      }

      setOrder(data.order);
      window.alert('Return request submitted successfully!');
    } catch (err) {
      setError(err.message);
    } finally {
      setReturning(false);
    }
  };

  if (loading) {
    return (
      <main className="order-details-page">
        Loading order details...
      </main>
    );
  }

  if (!order) {
    return (
      <main className="order-details-page">
        {error || 'Order not found.'}
      </main>
    );
  }

  const address = order.address;

  const currentStep = trackingSteps.indexOf(order.status);

  return (
    <main className="order-details-page">
      <button
        className="order-back-button"
        onClick={() => {
          window.history.pushState({}, '', '/my-orders');
          window.dispatchEvent(new PopStateEvent('popstate'));
        }}
      >
        ← Back to My Orders
      </button>

      {error && (
        <p className="checkout-error">{error}</p>
      )}

      <div className="order-details-heading">
        <p>YOUR PURCHASE</p>
        <h1>Order #{order.id}</h1>
        <span>
          Placed on{' '}
          {new Date(order.created_at).toLocaleDateString()}
        </span>
      </div>

      {/* ORDER TRACKING */}

      <section className="order-detail-section order-tracking">
        <h2>Order Tracking</h2>

        {order.status === 'Cancelled' ? (
          <div className="tracking-cancelled">
            <strong>Order Cancelled</strong>
            <p>This order has been cancelled.</p>
          </div>
        ) : (
          <div className="tracking-timeline">
            {trackingSteps.map((step, index) => {
              const completed = currentStep >= index;
              const current = currentStep === index;

              return (
                <div
                  className={`tracking-step ${
                    completed ? 'completed' : ''
                  } ${current ? 'current' : ''}`}
                  key={step}
                >
                  <div className="tracking-marker">
                    {completed ? '✓' : index + 1}
                  </div>

                  <div className="tracking-step-info">
                    <strong>{step}</strong>

                    {current && (
                      <span>Current Order Status</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="tracking-refresh-note">
          Order status updates when your order is updated.
          Refresh this page to see the latest status.
        </p>
      </section>

      <section className="order-detail-section">
        <h2>Order Items</h2>

        {order.items.map((item, index) => (
          <div className="order-product" key={index}>
            {item.product_images?.[0]?.image && (
              <img
                src={item.product_images[0].image}
                alt={item.product_name}
              />
            )}

            <div className="order-product-info">
              <h3>{item.product_name}</h3>
              <p>Quantity: {item.quantity}</p>
              <p>
                Price: ₹{Number(item.unit_price).toFixed(2)}
              </p>
            </div>

            <strong>
              ₹{(
                Number(item.unit_price) * item.quantity
              ).toFixed(2)}
            </strong>
          </div>
        ))}
      </section>

      <section className="order-detail-section">
        <h2>Delivery Address</h2>

        {address && (
          <div className="order-delivery-address">
            <strong>{address.full_name}</strong>
            <p>{address.line1}</p>
            {address.line2 && <p>{address.line2}</p>}
            <p>
              {address.city}, {address.state} -{' '}
              {address.postal_code}
            </p>
            <p>{address.country}</p>
            <p>Phone: {address.phone_number}</p>
          </div>
        )}
      </section>
       

<section className="order-detail-section order-payment">
  <h2>Payment & Summary</h2>

  <p>Payment Method: {order.payment_method}</p>
  <p>Order Status: {order.status}</p>

  <div className="order-summary-row">
    <span>Subtotal</span>
    <span>
      ₹{Number(order.subtotal ?? order.total_amount).toFixed(2)}
    </span>
  </div>

  {Number(order.discount_amount ?? 0) > 0 && (
    <div className="order-summary-row">
      <span>Coupon Discount</span>
      <span>
        -₹{Number(order.discount_amount).toFixed(2)}
      </span>
    </div>
  )}

  <div className="order-summary-row">
    <span>Shipping Charge</span>
    <span>
      {Number(order.shipping_charge ?? 0) === 0
        ? 'Free'
        : `₹${Number(order.shipping_charge).toFixed(2)}`}
    </span>
  </div>

  <div className="order-summary-row">
    <span>Tax (1%)</span>
    <span>
      ₹{Number(order.tax_amount ?? 0).toFixed(2)}
    </span>
  </div>

  <div className="order-summary-row order-grand-total">
    <strong>Grand Total</strong>
    <strong>
      ₹{Number(order.total_amount).toFixed(2)}
    </strong>
  </div>
</section>

      {['Pending', 'Confirmed'].includes(order.status) && (
        <button
          className="order-cancel-button"
          onClick={cancelOrder}
          disabled={cancelling}
        >
          {cancelling ? 'Cancelling...' : 'Cancel Order'}
        </button>
      )}

      {order.status === 'Delivered' && !order.return_requested && (
        <button
          className="order-cancel-button"
          onClick={requestReturn}
          disabled={returning}
        >
          {returning ? 'Submitting...' : 'Request Return'}
        </button>
      )}

      {order.return_requested && (
        <section className="order-detail-section">
          <h2>Return Request</h2>
          <p>Return request submitted.</p>

          <p>
            Return Status:{' '}
            <strong>
              {order.return_status &&
              order.return_status !== 'Not Requested'
                ? order.return_status
                : 'Requested'}
            </strong>
          </p>

          <p>Reason: {order.return_reason}</p>
        </section>
      )}
    </main>
  );
}

export default OrderDetailsPage;
