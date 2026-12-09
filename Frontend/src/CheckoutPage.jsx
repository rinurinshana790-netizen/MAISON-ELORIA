
import { useEffect, useState } from 'react';
import './CheckoutPage.css';

const API = import.meta.env.VITE_API_URL || '/api';

function getCookie(name) {
  const cookies = document.cookie.split(';');

  for (const cookie of cookies) {
    const trimmedCookie = cookie.trim();

    if (trimmedCookie.startsWith(name + '=')) {
      return decodeURIComponent(
        trimmedCookie.substring(name.length + 1)
      );
    }
  }

  return null;
}

function loadRazorpayScript() {
  return new Promise(resolve => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';

    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);

    document.body.appendChild(script);
  });
}

const emptyAddress = {
  label: 'Home',
  full_name: '',
  phone_number: '',
  line1: '',
  line2: '',
  city: '',
  state: '',
  postal_code: '',
  country: 'India',
  is_default: false,
};

function CheckoutPage() {
  const [cart, setCart] = useState([]);
  const [retryOrder, setRetryOrder] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [selectedAddress, setSelectedAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [loading, setLoading] = useState(true);
  const [placingOrder, setPlacingOrder] = useState(false);

  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingAddress, setEditingAddress] = useState(null);
  const [addressForm, setAddressForm] = useState(emptyAddress);
  const [savingAddress, setSavingAddress] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // COUPON STATES
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const [loadingCoupons, setLoadingCoupons] = useState(true);
  const [couponListError, setCouponListError] = useState('');
  // CHECK BUY NOW
  const isBuyNow = new URLSearchParams(
    window.location.search
  ).get('buy_now') === '1';
   // LOAD AVAILABLE COUPONS
useEffect(() => {
  const loadCoupons = async () => {
    try {
      const response = await fetch(
        `${API}/coupons/available/`,
        {
          credentials: 'include',
        }
      );

      if (!response.ok) {
        throw new Error('Unable to load available coupons.');
      }

      const data = await response.json();
      setAvailableCoupons(Array.isArray(data) ? data : []);

    } catch (err) {
      setCouponListError(err.message);
    } finally {
      setLoadingCoupons(false);
    }
  };

  loadCoupons();
}, []);


// LOAD ADDRESSES
const loadAddresses = async () => {
  const tabToken = sessionStorage.getItem('eloria_tab_token');

  const response = await fetch(`${API}/addresses/`, {
    credentials: 'include',
    headers: tabToken
      ? { Authorization: `Bearer ${tabToken}` }
      : {}
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail || 'Unable to load addresses. Please login.'
    );
  }

  const addressList = Array.isArray(data)
    ? data
    : data.results || [];

  setAddresses(addressList);
  return addressList;
};


  // LOAD CART OR BUY NOW OR RETRY ORDER
  useEffect(() => {
    const loadCheckout = async () => {
      const params = new URLSearchParams(window.location.search);
      const retryOrderId = params.get('retry');

      try {
        if (retryOrderId) {
          const tabToken = sessionStorage.getItem('eloria_tab_token');

          const response = await fetch(
            `${API}/orders/${retryOrderId}/`,
            {
              credentials: 'include',
              headers: tabToken
                ? { Authorization: `Bearer ${tabToken}` }
                : {},
            }
          );

          const data = await response.json();

          if (!response.ok) {
            throw new Error(
              data.detail || 'Unable to load retry order.'
            );
          }

          if (
            data.payment_method !== 'Razorpay' ||
            data.payment_status !== 'Failed' ||
            data.status !== 'Pending'
          ) {
            throw new Error('This order cannot be retried.');
          }

          setRetryOrder(data);
          setPaymentMethod('Razorpay');

          setCart(
            data.items.map(item => ({
              id: item.product,
              name: item.product_name,
              price: Number(item.unit_price),
              quantity: Number(item.quantity),
              variant: item.variant,
            }))
          );
        } else {
          const savedCart = JSON.parse(
            localStorage.getItem(
              isBuyNow ? 'eloria_buy_now' : 'eloria_cart'
            ) || '[]'
          );

          setCart(savedCart);
        }

        const addressList = await loadAddresses();

        const defaultAddress = addressList.find(
          address => address.is_default
        );

        if (defaultAddress) {
          setSelectedAddress(String(defaultAddress.id));
        } else if (addressList.length > 0) {
          setSelectedAddress(String(addressList[0].id));
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    loadCheckout();
  }, [isBuyNow]);


  // ORDER CALCULATIONS
  const subtotal = cart.reduce(
    (sum, item) =>
      sum + Number(item.price) * Number(item.quantity),
    0
  );

  const discountAmount = appliedCoupon
    ? Number(appliedCoupon.discountAmount)
    : 0;

  const taxableAmount = Math.max(
    0,
    subtotal - discountAmount
  );

  const shippingCharge = subtotal >= 2000 ? 0 : 100;

  const taxAmount = Number(
  (taxableAmount * 0.01).toFixed(2)
);
  const total = Number(
    (taxableAmount + shippingCharge + taxAmount).toFixed(2)
  );

// APPLY COUPON
const applyCoupon = async (codeToApply = couponCode) => {
  setCouponError('');
  setError('');

  if (!codeToApply.trim()) {
    setCouponError('Please enter a coupon code.');
    return;
  }

  if (applyingCoupon) return;

  setApplyingCoupon(true);

  try {
    await fetch(`${API}/auth/csrf/`, {
      credentials: 'include',
    });

    const csrfToken = getCookie('csrftoken');
    const tabToken = sessionStorage.getItem('eloria_tab_token');

    if (!csrfToken) {
      throw new Error('Security token missing. Please refresh.');
    }

    const items = cart.map(item => ({
      product: Number(item.id),
      quantity: Number(item.quantity),
    }));

    const response = await fetch(`${API}/coupons/validate/`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': csrfToken,
        ...(tabToken
          ? { Authorization: `Bearer ${tabToken}` }
          : {}),
      },
      body: JSON.stringify({
        code: codeToApply.trim(),
        items,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || data.detail || 'Unable to apply coupon.'
      );
    }

    setAppliedCoupon({
      code: data.coupon_code,
      discountAmount: Number(data.discount_amount),
    });

    setCouponCode(data.coupon_code);
    setCouponError('');

  } catch (err) {
    setAppliedCoupon(null);
    setCouponError(err.message || 'Unable to apply coupon.');

  } finally {
    setApplyingCoupon(false);
  }
};

// REMOVE COUPON
const removeCoupon = () => {
  setAppliedCoupon(null);
  setCouponCode('');
  setCouponError('');
};

  // ADD ADDRESS
  const openAddAddress = () => {
    setEditingAddress(null);
    setAddressForm(emptyAddress);
    setShowAddressForm(true);
    setError('');
  };

  // EDIT ADDRESS
  const openEditAddress = address => {
    setEditingAddress(address.id);

    setAddressForm({
      label: address.label || 'Home',
      full_name: address.full_name || '',
      phone_number: address.phone_number || '',
      line1: address.line1 || '',
      line2: address.line2 || '',
      city: address.city || '',
      state: address.state || '',
      postal_code: address.postal_code || '',
      country: address.country || 'India',
      is_default: address.is_default || false,
    });

    setShowAddressForm(true);
    setError('');
  };

  // ADDRESS FORM CHANGE
  const handleAddressChange = event => {
    const { name, value, type, checked } = event.target;

    setAddressForm(previous => ({
      ...previous,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };


// SAVE ADDRESS
const saveAddress = async event => {
  event.preventDefault();

  setError('');
  setSavingAddress(true);

  try {
    await fetch(`${API}/auth/csrf/`, {
      credentials: 'include',
    });

    const csrfToken = getCookie('csrftoken');
    const tabToken = sessionStorage.getItem('eloria_tab_token');

    if (!csrfToken) {
      throw new Error('Security token missing. Please refresh.');
    }

    const url = editingAddress
      ? `${API}/addresses/${editingAddress}/`
      : `${API}/addresses/`;

    const response = await fetch(url, {
      method: editingAddress ? 'PUT' : 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': csrfToken,
        ...(tabToken
          ? { Authorization: `Bearer ${tabToken}` }
          : {}),
      },
      body: JSON.stringify(addressForm),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.detail ||
        (data.errors
          ? JSON.stringify(data.errors)
          : 'Unable to save address.')
      );
    }

    await loadAddresses();

    setSelectedAddress(String(data.id));
    setShowAddressForm(false);
    setEditingAddress(null);
    setAddressForm(emptyAddress);

    setSuccess(
      editingAddress
        ? 'Address updated successfully!'
        : 'Address added successfully!'
    );

  } catch (err) {
    setError(err.message || 'Unable to save address.');

  } finally {
    setSavingAddress(false);
  }
};


  // PLACE ORDER
  const placeOrder = async () => {
    setError('');
    setSuccess('');

    if (!selectedAddress || cart.length === 0) {
      setError('Please select a delivery address.');
      return;
    }

    if (placingOrder) return;

    setPlacingOrder(true);

    try {
      await fetch(`${API}/auth/csrf/`, {
        credentials: 'include',
      });

      const csrfToken = getCookie('csrftoken');

      if (!csrfToken) {
        throw new Error(
          'Security token missing. Please refresh.'
        );
      }

      const tabToken = sessionStorage.getItem('eloria_tab_token');

const headers = {
  'Content-Type': 'application/json',
  'X-CSRFToken': csrfToken,
  ...(tabToken
    ? { Authorization: `Bearer ${tabToken}` }
    : {}),
};

const items = cart.map(item => ({
  product: Number(item.id),
  variant: item.variant ? Number(item.variant) : null,
  quantity: Number(item.quantity),
}));
      // CASH ON DELIVERY
      if (paymentMethod === 'COD') {
        const response = await fetch(
          `${API}/orders/create/`,
          {
            method: 'POST',
            credentials: 'include',
            headers,
            body: JSON.stringify({
              address: Number(selectedAddress),
              payment_method: 'COD',
              items,
              coupon_code: appliedCoupon?.code || '',
            }),
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.error || 'Unable to place your order.'
          );
        }

        // CLEAR ONLY THE PURCHASED CART
        if (isBuyNow) {
          localStorage.removeItem('eloria_buy_now');
        } else {
          localStorage.removeItem('eloria_cart');
        }

        localStorage.removeItem(
          'eloria_failed_razorpay_order_id'
        );

        setCart([]);

        window.location.href = `/order-success/${data.id}?method=cod`;
        return;
      }

      // RAZORPAY PAYMENT
      const scriptLoaded = await loadRazorpayScript();

      if (!scriptLoaded) {
        throw new Error(
          'Unable to load Razorpay. Please try again.'
        );
      }

      // CHECK WHETHER THIS IS A RETRY
      const retryOrderId = new URLSearchParams(
        window.location.search
      ).get('retry');

      let response;

      if (retryOrderId) {
        // RETRY EXISTING ORDER
        response = await fetch(
          `${API}/orders/${retryOrderId}/razorpay/retry/`,
          {
            method: 'POST',
            credentials: 'include',
            headers,
          }
        );

      } else {
        // CREATE NEW RAZORPAY ORDER
        response = await fetch(
          `${API}/orders/razorpay/create/`,
          {
            method: 'POST',
            credentials: 'include',
            headers,
            body: JSON.stringify({
              address: Number(selectedAddress),
              items,
              coupon_code: appliedCoupon?.code || '',
            }),
          }
        );
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || 'Unable to start Razorpay payment.'
        );
      }

      const orderId = data.order_id;
      let failureHandled = false;

      // HANDLE PAYMENT FAILURE
      const markPaymentFailed = async event => {
        if (event?.error) {
          console.error(
            'Razorpay Payment Failed:',
            event.error
          );
        }

        if (failureHandled) return;
        failureHandled = true;

        try {
          const failureResponse = await fetch(
            `${API}/orders/${orderId}/razorpay/failed/`,
            {
              method: 'POST',
              credentials: 'include',
              headers,
            }
          );

          const failureData = await failureResponse.json();

          if (!failureResponse.ok) {
            throw new Error(
              failureData.error ||
              'Unable to update payment status.'
            );
          }

          localStorage.setItem(
            'eloria_failed_razorpay_order_id',
            String(orderId)
          );

          window.location.href =
            `/payment-failed/${orderId}`;

        } catch (err) {
          console.error(
            'Payment failure update error:',
            err
          );

          setError(
            err.message ||
            'Payment status could not be updated. Please check My Orders.'
          );
        }
      };

      const options = {
        key: data.key_id,
        amount: data.amount,
        currency: data.currency,
        name: 'Eloria',
        description: 'Order Payment',
        order_id: data.razorpay_order_id,

        handler: async function (paymentResponse) {
          try {
            const verifyResponse = await fetch(
              `${API}/orders/${orderId}/razorpay/verify/`,
              {
                method: 'POST',
                credentials: 'include',
                headers,
                body: JSON.stringify(paymentResponse),
              }
            );

            const verifyData = await verifyResponse.json();

            if (!verifyResponse.ok) {
              throw new Error(
                verifyData.error ||
                'Payment verification failed.'
              );
            }

            failureHandled = true;

            // CLEAR ONLY THE PURCHASED CART
            if (isBuyNow) {
              localStorage.removeItem('eloria_buy_now');
            } else {
              localStorage.removeItem('eloria_cart');
            }

            localStorage.removeItem(
              'eloria_failed_razorpay_order_id'
            );

            window.location.href =
  `/order-success/${orderId}?method=razorpay`;

          } catch (err) {
            console.error(
              'Payment verification error:',
              err
            );

            setError(
              `${err.message} Payment status needs to be checked in My Orders.`
            );
          }
        },

        modal: {
          ondismiss: function () {
            if (!failureHandled) {
              markPaymentFailed();
            }
          },
        },

        theme: {
          color: '#8b6b52',
        },
      };

      const razorpay = new window.Razorpay(options);

      razorpay.on('payment.failed', event => {
        markPaymentFailed(event);
      });

      razorpay.open();

    } catch (err) {
      setError(err.message || 'Something went wrong.');

    } finally {
      setPlacingOrder(false);
    }
  };

  if (loading) {
    return <p>Loading checkout...</p>;
  }

  return (
    <main className="checkout-page">
      <h1>Checkout</h1>

      {error && (
        <p className="checkout-error">{error}</p>
      )}

      {success && (
        <p className="checkout-success">{success}</p>
      )}

      {cart.length === 0 && !new URLSearchParams(window.location.search).get('retry') ? (
        <p>
          {success
            ? 'Thank you for shopping with Eloria!'
            : 'Your bag is empty.'}
        </p>
      ) : (
        <>
          {/* DELIVERY ADDRESS */}
          <section className="checkout-section">
            <h2>Delivery Address</h2>

            <button
              type="button"
              className="checkout-add-address"
              onClick={openAddAddress}
            >
              + Add New Address
            </button>

            {addresses.length === 0 && !showAddressForm && (
              <p>Please add a delivery address.</p>
            )}

            {addresses.map(address => (
              <div key={address.id}>
                <label className="checkout-address">
                  <input
                    type="radio"
                    name="address"
                    value={address.id}
                    checked={
                      selectedAddress === String(address.id)
                    }
                    onChange={event =>
                      setSelectedAddress(event.target.value)
                    }
                  />

                  <span>
                    <strong>{address.label}</strong>
                    <br />
                    {address.full_name}
                    <br />
                    {address.line1}
                    {address.line2 && `, ${address.line2}`}
                    <br />
                    {address.city}, {address.state}
                    <br />
                    {address.postal_code}, {address.country}
                    <br />
                    {address.phone_number}
                  </span>
                </label>

                <button
                  type="button"
                  className="checkout-edit-address"
                  onClick={() => openEditAddress(address)}
                >
                  Edit Address
                </button>
              </div>
            ))}

            {showAddressForm && (
              <form
                className="checkout-address-form"
                onSubmit={saveAddress}
              >
                <h2>
                  {editingAddress
                    ? 'Edit Address'
                    : 'Add New Address'}
                </h2>

                <label>Address Type</label>
                <select
                  name="label"
                  value={addressForm.label}
                  onChange={handleAddressChange}
                >
                  <option value="Home">Home</option>
                  <option value="Work">Work</option>
                  <option value="Atelier">Atelier</option>
                </select>

                <label>Full Name</label>
                <input
                  name="full_name"
                  value={addressForm.full_name}
                  onChange={handleAddressChange}
                  required
                />

                <label>Phone Number</label>
                <input
                  name="phone_number"
                  value={addressForm.phone_number}
                  onChange={handleAddressChange}
                  required
                />

                <label>Address Line 1</label>
                <input
                  name="line1"
                  value={addressForm.line1}
                  onChange={handleAddressChange}
                  required
                />

                <label>Address Line 2</label>
                <input
                  name="line2"
                  value={addressForm.line2}
                  onChange={handleAddressChange}
                />

                <label>City</label>
                <input
                  name="city"
                  value={addressForm.city}
                  onChange={handleAddressChange}
                  required
                />

                <label>State</label>
                <input
                  name="state"
                  value={addressForm.state}
                  onChange={handleAddressChange}
                  required
                />

                <label>Postal Code</label>
                <input
                  name="postal_code"
                  value={addressForm.postal_code}
                  onChange={handleAddressChange}
                  required
                />

                <label>Country</label>
                <input
                  name="country"
                  value={addressForm.country}
                  onChange={handleAddressChange}
                  required
                />

                <label>
                  <input
                    type="checkbox"
                    name="is_default"
                    checked={addressForm.is_default}
                    onChange={handleAddressChange}
                  />
                  Set as default address
                </label>

                <div className="checkout-address-actions">
                  <button
                    type="submit"
                    className="checkout-save-address"
                    disabled={savingAddress}
                  >
                    {savingAddress
                      ? 'Saving...'
                      : 'Save Address'}
                  </button>

                  <button
                    type="button"
                    className="checkout-cancel-address"
                    onClick={() => setShowAddressForm(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* PAYMENT METHOD */}
          <section className="checkout-section">
            <h2>Payment Method</h2>

            <label className="checkout-address">
              <input
                type="radio"
                name="payment"
                value="COD"
                checked={paymentMethod === 'COD'}
                onChange={event =>
                  setPaymentMethod(event.target.value)
                }
              />

              <span>
                <strong>Cash on Delivery</strong>
                <br />
                Pay when your order is delivered.
              </span>
            </label>

            <label className="checkout-address">
              <input
                type="radio"
                name="payment"
                value="Razorpay"
                checked={paymentMethod === 'Razorpay'}
                onChange={event =>
                  setPaymentMethod(event.target.value)
                }
              />

              <span>
                <strong>Pay Online with Razorpay</strong>
                <br />
                Pay securely using UPI, Cards or Net Banking.
              </span>
            </label>
          </section>
          {/* COUPON SECTION */}
<section className="checkout-section">
  <h2>Available Coupons</h2>

  {loadingCoupons && <p>Loading coupons...</p>}

  {couponListError && (
    <p className="checkout-error">{couponListError}</p>
  )}

  {!loadingCoupons && availableCoupons.length === 0 && (
    <p>No available coupons at the moment.</p>
  )}

  <div className="available-coupons">
    {availableCoupons.map(coupon => (
      <div className="available-coupon-card" key={coupon.code}>
        <div>
          <strong>{coupon.code}</strong>

          <p>
            {coupon.discount_type === 'Percentage'
              ? `${Number(coupon.discount_value)}% OFF`
              : `₹${Number(coupon.discount_value)} OFF`}
          </p>

          <small>
            Minimum order: ₹
            {Number(coupon.minimum_order_amount).toFixed(2)}
          </small>

          {coupon.maximum_discount && (
            <p>
              <small>
                Maximum discount: ₹
                {Number(coupon.maximum_discount).toFixed(2)}
              </small>
            </p>
          )}

          <small>
            Valid until:{' '}
            {new Date(coupon.valid_until).toLocaleDateString('en-IN')}
          </small>
        </div>

        <button
          type="button"
          onClick={() => {
            setCouponCode(coupon.code);
            setCouponError('');
            applyCoupon(coupon.code);
          }}
          disabled={applyingCoupon || !!appliedCoupon}
        >
          {appliedCoupon?.code === coupon.code
            ? 'Applied'
            : 'Apply'}
        </button>
      </div>
    ))}
  </div>

  <h2>Apply Coupon Code</h2>

  {appliedCoupon ? (
    <div>
      <p className="checkout-success">
        Coupon {appliedCoupon.code} applied successfully!
      </p>

      <button type="button" onClick={removeCoupon}>
        Remove Coupon
      </button>
    </div>
  ) : (
    <div>
      <input
        type="text"
        placeholder="Enter coupon code"
        value={couponCode}
        onChange={event => {
          setCouponCode(event.target.value.toUpperCase());
          setCouponError('');
        }}
      />

      <button
        type="button"
        onClick={() => applyCoupon()}
        disabled={applyingCoupon || !couponCode.trim()}
      >
        {applyingCoupon ? 'Applying...' : 'Apply Coupon'}
      </button>
    </div>
  )}

  {couponError && (
    <p className="checkout-error">{couponError}</p>
  )}
</section>

          {/* ORDER SUMMARY */}
          <section className="checkout-section">
            <h2>Order Summary</h2>

            {cart.map(item => (
              <div className="checkout-item" key={item.id}>
                <span>
                  {item.name} × {item.quantity}
                </span>

                <span>
                  ₹{(
                    Number(item.price) * Number(item.quantity)
                  ).toFixed(2)}
                </span>
              </div>
            ))}

            <div className="checkout-item">
              <span>Subtotal</span>
              <span>₹{subtotal.toFixed(2)}</span>
            </div>

            {appliedCoupon && (
              <div className="checkout-item">
                <span>
                  Coupon Discount ({appliedCoupon.code})
                </span>

                <span>
                  -₹{discountAmount.toFixed(2)}
                </span>
              </div>
            )}

            <div className="checkout-item">
              <span>Shipping Charge</span>

              <span>
                {shippingCharge === 0
                  ? 'Free'
                  : `₹${shippingCharge.toFixed(2)}`}
              </span>
            </div>

            <div className="checkout-item">
             <span>Tax (1%)</span>
              <span>₹{taxAmount.toFixed(2)}</span>
            </div>

            <div className="checkout-total">
              <strong>Grand Total</strong>
              <strong>₹{total.toFixed(2)}</strong>
            </div>
          </section>

          <button
            className="checkout-place-order"
            disabled={
              !selectedAddress ||
              addresses.length === 0 ||
              showAddressForm ||
              placingOrder
            }
            onClick={placeOrder}
          >
            {placingOrder
              ? 'Processing...'
              : paymentMethod === 'Razorpay'
                ? 'Pay Now'
                : 'Place Order'}
          </button>
        </>
      )}
    </main>
  );
}

export default CheckoutPage;
