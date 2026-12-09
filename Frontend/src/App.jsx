
import { useCallback, useEffect, useRef, useState } from 'react'
import './App.css'
import './Eloria.css'
import HomePage from './HomePage'
import AccountPage from './AccountPage'
import CollectionsPage from './CollectionsPage'
import CategoryPage from './CategoryPage'
import AboutUsPage from './AboutUsPage'
import EditProfilePage from './EditProfilePage'
import { StoreHeader, StoreFooter } from './HomePage'
import ProductDetailPage from './ProductDetailPage'
import CartPage from './CartPage'
import WishlistPage from './WishlistPage'
import CheckoutPage from './CheckoutPage'
import AdminPage from './AdminPage'
import MyOrdersPage from './MyOrdersPage';
import OrderDetailsPage from './OrderDetailsPage'
import PaymentSuccessPage from './PaymentSuccessPage'
import PaymentFailedPage from './PaymentFailedPage'
import WalletPage from './WalletPage'
const API = import.meta.env.VITE_API_URL || '/api'
const pageFromLocation = () =>
  window.location.pathname.replace(/^\/+|\/+$/g, '') || 'home'

const appPages = new Set([
  'home', 'login', 'register', 'verify', 'forgot',
  'account', 'edit-profile', 'password', 'addresses',
  'admin', 'cart', 'wishlist', 'checkout', 'my-orders',
  'collections', 'category', 'about'
])

const go = (page) => {
  const path = page === 'home' ? '/home' : `/${page}`
  window.history.pushState({}, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
}
const replacePage = (page) => {
  const path = page === 'home' ? '/home' : `/${page}`
  window.history.replaceState({}, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
}


async function api(path, options = {}) {
  const method = options.method || 'GET'

  const headers = {
    ...(options.body && !(options.body instanceof FormData)
      ? { 'Content-Type': 'application/json' }
      : {}),
    ...(options.headers || {})
  }

  // Each browser tab uses its own authentication token.
  const tabToken = sessionStorage.getItem('eloria_tab_token')

  if (tabToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${tabToken}`
  }

  let response

  try {
    response = await fetch(`${API}${path}`, {
      credentials: 'include',
      ...options,
      method,
      headers
    })
  } catch {
    throw new Error(
      'Cannot reach the Django API. Check that the backend is running on http://127.0.0.1:8000.'
    )
  }

  const raw = await response.text()

  const data = (() => {
    try {
      return raw ? JSON.parse(raw) : {}
    } catch {
      return {}
    }
  })()

  if (!response.ok) {
    // Clear an expired or invalid tab token.
    if (response.status === 401) {
      sessionStorage.removeItem('eloria_tab_token')
    }

    const responseErrors = data.errors || data

    const fieldErrors = Object.entries(responseErrors || {})
      .filter(([key]) => key !== 'detail' && key !== 'errors')
      .map(([key, value]) =>
        `${key}: ${
          Array.isArray(value)
            ? value.join(' ')
            : typeof value === 'object'
              ? JSON.stringify(value)
              : value
        }`
      )
      .join(' · ')

    const message =
      data.detail ||
      fieldErrors ||
      `The server returned HTTP ${response.status} for ${path}. Check the Django terminal for details.`

    const error = new Error(message)
    error.fieldErrors = responseErrors

    throw error
  }

  // Save token after login, Google login or email verification.
  if (data.token) {
    sessionStorage.setItem('eloria_tab_token', data.token)
  }

  // Logout removes only this tab's token.
  if (path.endsWith('/auth/logout/')) {
    sessionStorage.removeItem('eloria_tab_token')
  }

  return data
}


function AddressCard({ address, actions }) {
  return (
    <article className="address-card">
      <div className="address-card-content">
        <strong>{address.full_name}</strong>
        {address.is_default && <span className="eyebrow">DEFAULT</span>}
        <p>{address.phone_number}</p>
        <p>
          {address.line1}
          {address.line2 ? `, ${address.line2}` : ''}
          {`, ${address.city}, ${address.state} ${address.postal_code}, ${address.country}`}
        </p>
      </div>
      <div className="address-card-actions">{actions}</div>
    </article>
  )
}


function GoogleSignInButton({ onCredential, busy }) {
  const buttonRef = useRef(null);
  const credentialHandler = useRef(onCredential);

  useEffect(() => {
    credentialHandler.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

    if (!clientId || !buttonRef.current) return;

    let cancelled = false;

    const renderGoogleButton = () => {
      if (cancelled || !window.google?.accounts?.id) return;

      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          if (response?.credential) {
            credentialHandler.current?.(response.credential);
          }
        },
      });

      if (buttonRef.current) {
        buttonRef.current.innerHTML = '';

        window.google.accounts.id.renderButton(
          buttonRef.current,
          {
            theme: 'outline',
            size: 'large',
            text: 'continue_with',
            shape: 'rectangular',
            width: 300,
          }
        );
      }
    };

    let script = document.getElementById('google-identity-services');

    if (window.google?.accounts?.id) {
      renderGoogleButton();
    } else {
      if (!script) {
        script = document.createElement('script');
        script.id = 'google-identity-services';
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }

      script.addEventListener('load', renderGoogleButton);
    }

    return () => {
      cancelled = true;
      script?.removeEventListener('load', renderGoogleButton);
    };
  }, []);

  return (
    <div
      ref={buttonRef}
      className="google-signup"
      style={{
        display: 'flex',
        justifyContent: 'center',
        minHeight: '44px',
        opacity: busy ? 0.5 : 1,
        pointerEvents: busy ? 'none' : 'auto',
      }}
    />
  );
}


function App() {
  const [page, setPage] = useState(pageFromLocation)
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [addresses, setAddresses] = useState([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [loginFieldErrors, setLoginFieldErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [pendingEmail, setPendingEmail] = useState('')
  const [otpDeliveryHint, setOtpDeliveryHint] = useState('')
  const [resetEmail, setResetEmail] = useState('')
  const [resetSent, setResetSent] = useState(false)
  const [editAddress, setEditAddress] = useState(null)
  const [users, setUsers] = useState([])
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [userPage, setUserPage] = useState(1)
  const [pageCount, setPageCount] = useState(1)
  const [otpSeconds, setOtpSeconds] = useState(600)
  const [adminPasswordVisible, setAdminPasswordVisible] = useState(false)
  const [visiblePasswords, setVisiblePasswords] = useState({})

  const refresh = useCallback(async () => {
    try {
      const data = await api('/auth/me/')
      setUser(data.user)
      setProfile(data.profile)
      setAddresses(data.addresses || [])
    } catch {
      setUser(null)
      setProfile(null)
      setAddresses([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()

    const listener = () => setPage(pageFromLocation())

    window.addEventListener('popstate', listener)

    return () => window.removeEventListener('popstate', listener)
  }, [refresh])

  useEffect(() => {
  if (
    !loading &&
    user &&
    ['login', 'verify', 'register', 'forgot'].includes(page) &&
    window.location.pathname !== '/'
  ) {
    replacePage('home')
  }
}, [loading, user, page])
  useEffect(() => {
    setError('')
    setNotice('')
  }, [page])

  useEffect(() => {
    if (page !== 'verify' || otpSeconds <= 0) return undefined

    const timer = window.setInterval(() => {
      setOtpSeconds((seconds) => Math.max(0, seconds - 1))
    }, 1000)

    return () => window.clearInterval(timer)
  }, [page, otpSeconds])

  useEffect(() => {
    if (!user?.is_staff || page !== 'admin') return

    api(`/admin/users/?page=${userPage}&search=${encodeURIComponent(query)}`)
      .then((data) => {
        setUsers(data.results)
        setPageCount(data.count ? Math.ceil(data.count / 10) : 1)
      })
      .catch((e) => setError(e.message))
  }, [user, page, userPage, query])

  const run = async (operation) => {
  setBusy(true)
  setError('')
  setNotice('')
  setLoginFieldErrors({})

  try {
    return await operation()
  } catch (e) {
    const fieldErrors = e.fieldErrors?.errors || e.fieldErrors || {}

    const usernameError = fieldErrors.username
    const passwordError = fieldErrors.password

    if (page === 'login' && (usernameError || passwordError)) {
      setLoginFieldErrors({
        username: Array.isArray(usernameError)
          ? usernameError[0]
          : usernameError || '',
        password: Array.isArray(passwordError)
          ? passwordError[0]
          : passwordError || ''
      })
      setError('')
    } else {
      setError(e.message)
    }

    return false
  } finally {
    setBusy(false)
  }
}

  const signOut = () => {
  setLogoutConfirmOpen(true)
}

const confirmSignOut = () =>
  run(async () => {
    await api('/auth/logout/', {
      method: 'POST'
    })

    setUser(null)
    setProfile(null)
    setAddresses([])
    setPendingEmail('')
    setLogoutConfirmOpen(false)

    go('login')
  })
  const saveAccountProfile = (data) =>
    run(async () => {
      await api('/profile/', {
        method: 'PATCH',
        body: JSON.stringify({
          first_name: data.first_name.trim(),
          last_name: data.last_name.trim(),
          phone_number: data.phone_number
        })
      })

      await refresh()
      setNotice('Your profile has been updated.')
    })

  
 const saveDetailedProfile = (data) =>
  run(async () => {
    const { portrait_file, ...profileData } = data

    if (portrait_file) {
      const upload = new FormData()
      upload.append('image', portrait_file)

      await api('/profile/portrait/', {
        method: 'POST',
        body: upload
      })
    }

    await api('/profile/', {
      method: 'PATCH',
      body: JSON.stringify(profileData)
    })

    await refresh()

    setNotice('Your profile has been saved successfully.')

    go('account')
  })

  const requestAccountEmailChange = (email) =>
    run(async () => {
      await api('/profile/email/', {
        method: 'POST',
        body: JSON.stringify({ email })
      })

      setPendingEmail(email)
      setNotice('A verification code was sent to your new email address.')
    })

  const verifyAccountEmailChange = (code) =>
    run(async () => {
      await api('/profile/email/', {
        method: 'PUT',
        body: JSON.stringify({ email: pendingEmail, code })
      })

      setPendingEmail('')
      await refresh()
      setNotice('Your email address has been updated.')
    })

  const changeAccountPassword = (data) =>
    run(async () => {
      await api('/auth/password/', {
        method: 'POST',
        body: JSON.stringify({
          current_password: data.current_password,
          new_password: data.new_password
        })
      })

      setNotice('Your password has been updated.')
    })

  const saveAccountAddress = (data, address) =>
    run(async () => {
      const payload = {
        ...data,
        is_default: data.is_default === 'on'
      }

      await api(
        address ? `/addresses/${address.id}/` : '/addresses/',
        {
          method: address ? 'PATCH' : 'POST',
          body: JSON.stringify(payload)
        }
      )

      await refresh()

      setNotice(
        address
          ? 'Your address has been updated.'
          : 'Your address has been saved.'
      )

      return true
    })

  const deleteAccountAddress = (address) => {
    if (window.confirm('Delete this saved address?')) {
      run(async () => {
        await api(`/addresses/${address.id}/`, {
          method: 'DELETE'
        })

        await refresh()
        setNotice('The address has been deleted.')
      })
    }
  }

  const setAccountDefaultAddress = (address) =>
    run(async () => {
      await api(`/addresses/${address.id}/default/`, {
        method: 'POST'
      })

      await refresh()
      setNotice('Your default address has been updated.')
    })

  const signInWithGoogle = (credential) =>
    run(async () => {
      const result = await api('/auth/google/', {
        method: 'POST',
        body: JSON.stringify({ credential })
      })

      setUser(result.user)
      await refresh()
      replacePage(result.user.is_staff ? 'admin' : 'home')
    })

  const nav = (
    <header className="topbar">
      <a className="brand eloria-brand" href="/home">
        <span className="eloria-monogram">E</span> MAISON ELORIA
      </a>

      <nav>
        <a href="/home">Collection</a>
        {user && <a href="/account">My account</a>}
        {user?.is_staff && <a href="/admin">Admin</a>}
      </nav>

      <div className="nav-actions">
        {user ? (
          <>
            <span className="user-chip">{user.username}</span>
            <button className="text-button" onClick={signOut}>
              Sign out
            </button>
          </>
        ) : (
          <>
            <a className="text-button" href="/login">Sign in</a>
            <a className="button button-dark button-small" href="/register">
              Create account
            </a>
          </>
        )}
      </div>
    </header>
  )

  const form = (
    title,
    subtitle,
    fields,
    onSubmit,
    submit,
    footer,
    afterSubmit = null
  ) => (
    <section className="auth-card">
      <span className="eyebrow">YOUR ELORIA ACCOUNT</span>
      <h1>{title}</h1>
      <p className="muted auth-subtitle">{subtitle}</p>

      <form
        onSubmit={(event) => {
          event.preventDefault()
          const data = Object.fromEntries(new FormData(event.currentTarget))
          run(() => onSubmit(data))
        }}
      >
        {fields}

        <button className="button button-dark full" disabled={busy}>
          {busy ? 'Please wait…' : submit}
        </button>

        {afterSubmit}
      </form>

      {footer && <div className="auth-footer">{footer}</div>}
    </section>
  )

 const field = (label, name, props = {}) => {
  const fieldError = page === 'login' ? loginFieldErrors[name] : ''
  const errorId = `${name}-field-error`

  if (name === 'password' && page === 'admin') {
    return (
      <label className="field admin-password-field" key={name}>
        <span>{label}</span>
        <div>
          <input
            name={name}
            {...props}
            type={adminPasswordVisible ? 'text' : 'password'}
          />
          <button
            type="button"
            aria-label={adminPasswordVisible ? 'Hide security key' : 'Show security key'}
            onClick={() => setAdminPasswordVisible((visible) => !visible)}
          >
            {adminPasswordVisible ? 'Hide' : 'Show'}
          </button>
        </div>
      </label>
    )
  }

  if (props.type === 'password') {
    return (
      <label
        className={`field password-field ${fieldError ? 'field-has-error' : ''}`}
        key={name}
      >
        <span>{label}</span>

        <div className="password-input-wrap">
          <input
            name={name}
            {...props}
            type={visiblePasswords[name] ? 'text' : 'password'}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={fieldError ? errorId : undefined}
            onChange={() => {
              if (page === 'login') {
                setLoginFieldErrors((current) => ({
                  ...current,
                  [name]: ''
                }))
              }
            }}
          />

          <button
            type="button"
            className="password-toggle"
            aria-label={
              visiblePasswords[name]
                ? `Hide ${label.toLowerCase()}`
                : `Show ${label.toLowerCase()}`
            }
            title={visiblePasswords[name] ? 'Hide password' : 'Show password'}
            onClick={() =>
              setVisiblePasswords((current) => ({
                ...current,
                [name]: !current[name]
              }))
            }
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {visiblePasswords[name] ? (
                <>
                  <path d="M3 3l18 18" />
                  <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                  <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5.2 0 8.5 4.3 9.5 6.2a1.7 1.7 0 0 1 0 1.6 13.2 13.2 0 0 1-3.1 3.7" />
                  <path d="M6.2 6.2a13.2 13.2 0 0 0-3.7 5 1.7 1.7 0 0 0 0 1.6C3.5 14.7 6.8 19 12 19c1 0 2-.2 2.9-.5" />
                </>
              ) : (
                <>
                  <path d="M2.5 12s3.3-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.3 6.5-9.5 6.5S2.5 12 2.5 12Z" />
                  <circle cx="12" cy="12" r="2.7" />
                </>
              )}
            </svg>
          </button>
        </div>

        {fieldError && (
          <small id={errorId} className="field-error">
            {fieldError}
          </small>
        )}
      </label>
    )
  }

  return (
    <label
      className={`field ${fieldError ? 'field-has-error' : ''}`}
      key={name}
    >
      <span>{label}</span>

      <input
        name={name}
        {...props}
        aria-invalid={Boolean(fieldError)}
        aria-describedby={fieldError ? errorId : undefined}
        onChange={() => {
          if (page === 'login') {
            setLoginFieldErrors((current) => ({
              ...current,
              [name]: ''
            }))
          }
        }}
      />

      {fieldError && (
        <small id={errorId} className="field-error">
          {fieldError}
        </small>
      )}
    </label>
  )
}

  let content

  if (loading) {
    content = <div className="loading">Loading your account…</div>
  }

  else if (page === 'login') {
    content = (
      <div className="figma-login-layout">
        <div className="figma-login-photo">
          <img
               src="/eloria-auth-perfume-panel.png"
               alt="Maison Eloria perfume"
          />
        </div>

        {form(
          'Sign In',
          'Access your Eloria fragrance portfolio.',
          <>
            {field('Email address', 'username', {
              type: 'email',
              required: true,
              autoComplete: 'email',
              placeholder: 'name@example.com'
            })}

            <div className="login-password-row">
              {field('Password', 'password', {
                type: 'password',
                required: true,
                autoComplete: 'current-password',
                placeholder: '••••••••••'
              })}

              <a href="/forgot">Forgot password?</a>
            </div>
          </>,
          async (data) => {
            const result = await api('/auth/login/', {
              method: 'POST',
              body: JSON.stringify(data)
            })

            setUser(result.user)
            await refresh()
            replacePage(result.user.is_staff ? 'admin' : 'home')
          },
          'Sign In →',
          <>
            Don’t have an account? <a href="/register">Create account</a>
          </>,
          <>
            <div className="signup-divider"><span>OR</span></div>
            <GoogleSignInButton
              onCredential={signInWithGoogle}
              busy={busy}
            />
          </>
        )}
      </div>
    )
  }

  else if (page === 'register') {
    content = (
      <div className="figma-register-layout">
        <div className="figma-register-photo">
          <img
            src="/eloria-auth-perfume-panel.png"
            alt="Artisanal perfume bottle and botanicals"
          />
        </div>

        {form(
          'Create Account',
          'Join Eloria to curate your fragrance collection and receive exclusive olfactory previews.',
          <>
            {field('Full name', 'full_name', {
              required: true,
              autoComplete: 'name',
              placeholder: 'Eleanor Vance'
            })}

            {field('Email address', 'email', {
              type: 'email',
              required: true,
              autoComplete: 'email',
              placeholder: 'name@example.com'
            })}

            {field('Password', 'password', {
              type: 'password',
              required: true,
              minLength: 8,
              autoComplete: 'new-password',
              placeholder: 'Create a secure password'
            })}

            {field('Confirm password', 'confirm_password', {
              type: 'password',
              required: true,
              minLength: 8,
              autoComplete: 'new-password',
              placeholder: 'Enter your password again'
            })}

            <label className="marketing-check">
              <input name="marketing_opt_in" type="checkbox" />
              <span>
                Subscribe to Eloria’s private olfactory releases and botanical notes
              </span>
            </label>
          </>,
          async (data) => {
            if (data.password !== data.confirm_password) {
              throw new Error('Passwords do not match.')
            }

            const result = await api('/auth/register/', {
              method: 'POST',
              body: JSON.stringify({
                ...data,
                marketing_opt_in: data.marketing_opt_in === 'on'
              })
            })

            setPendingEmail(data.email)
            setOtpDeliveryHint(
              result.delivery_hint || 'Check your email for the verification code.'
            )
            setOtpSeconds(600)
            go('verify')
          },
          'Create Account →',
          <>
            Already have an account? <a href="/login">Sign in</a>
          </>,
          <>
            <div className="signup-divider"><span>OR</span></div>

            <GoogleSignInButton
              onCredential={signInWithGoogle}
              busy={busy}
            />
          </>
        )}
      </div>
    )
  }

  else if (page === 'verify') {
    content = form(
      'Check your inbox.',
      `Enter the 6-digit code for ${pendingEmail || 'your email address'}. ${
        otpSeconds
          ? `Code expires in ${Math.floor(otpSeconds / 60)}:${String(otpSeconds % 60).padStart(2, '0')}.`
          : 'This code has expired; request another one.'
      } ${otpDeliveryHint}`,
      <>
        {field('Verification code', 'code', {
          inputMode: 'numeric',
          pattern: '[0-9]{6}',
          maxLength: 6,
          required: true,
          autoComplete: 'one-time-code',
          placeholder: '000000'
        })}

        {field('Email address', 'email', {
          type: 'email',
          required: true,
          defaultValue: pendingEmail
        })}
      </>,
      async (data) => {
        const result = await api('/auth/register/verify/', {
          method: 'POST',
          body: JSON.stringify({
            ...data,
            email: data.email.trim(),
            code: data.code.trim()
          })
        })

        setUser(result.user)
        
        await refresh()
        replacePage('home')
      },
      'Verify email',
      <button
        className="inline-link"
        type="button"
        onClick={() =>
          run(async () => {
            const email = (
              pendingEmail ||
              document.querySelector('[name=email]')?.value ||
              ''
            ).trim()

            const result = await api('/auth/register/resend/', {
              method: 'POST',
              body: JSON.stringify({ email })
            })

            setOtpDeliveryHint(
              result.delivery_hint ||
              'Check your email for the new verification code.'
            )

            setOtpSeconds(600)
            setNotice(
              'A new code was created if the registration is still pending.'
            )
          })
        }
      >
        Resend code
      </button>
    )
  }

  else if (page === 'forgot') {
    content = resetSent
      ? form(
          'Set a new password.',
          `Enter the code sent to ${resetEmail} and choose a new password.`,
          <>
            {field('6-digit code', 'code', {
              required: true,
              inputMode: 'numeric',
              pattern: '[0-9]{6}',
              maxLength: 6
            })}

            {field('New password', 'password', {
              required: true,
              type: 'password',
              minLength: 8,
              autoComplete: 'new-password'
            })}
          </>,
          async (data) => {
            await api('/auth/password-reset/', {
              method: 'PUT',
              body: JSON.stringify({
                ...data,
                email: resetEmail
              })
            })

            setNotice('Password reset. You can sign in now.')
            go('login')
          },
          'Reset password'
        )
      : form(
          'Forgot your password?',
          'We’ll send a one-time code to your account email.',
          field('Email address', 'email', {
            type: 'email',
            required: true,
            autoComplete: 'email'
          }),
          async (data) => {
            await api('/auth/password-reset/', {
              method: 'POST',
              body: JSON.stringify(data)
            })

            setResetEmail(data.email)
            setResetSent(true)
            setNotice(
              'If an account exists for that email, a reset code has been sent.'
            )
          },
          'Send reset code',
          <a href="/login">Back to sign in</a>
        )
  }

  else if (page === 'account') {
    content = !user ? (
      <section className="empty-state">
        <h1>Sign in to continue.</h1>
        <a href="/login" className="button button-dark">Sign in</a>
      </section>
    ) : (
      <AccountPage
        user={user}
        profile={profile}
        addresses={addresses}
        pendingEmail={pendingEmail}
        busy={busy}
        onNotice={setNotice}
        onSignOut={signOut}
        onSaveProfile={saveAccountProfile}
        onRequestEmailChange={requestAccountEmailChange}
        onVerifyEmailChange={verifyAccountEmailChange}
        onChangePassword={changeAccountPassword}
        onSaveAddress={saveAccountAddress}
        onDeleteAddress={deleteAccountAddress}
        onSetDefaultAddress={setAccountDefaultAddress}
      />
    )
  }

  else if (page === 'edit-profile') {
    content = !user ? (
      <section className="empty-state">
        <h1>Sign in to continue.</h1>
        <a href="/login" className="button button-dark">Sign in</a>
      </section>
    ) : (
      <EditProfilePage
        user={user}
        profile={profile}
        pendingEmail={pendingEmail}
        busy={busy}
        onNotice={setNotice}
        onSignOut={signOut}
        onSave={saveDetailedProfile}
        onRequestEmailChange={requestAccountEmailChange}
        onVerifyEmailChange={verifyAccountEmailChange}
      />
    )
  }

  else if (page === 'password' || page === 'addresses') {
    content = !user ? (
      <section className="empty-state">
        <h1>Sign in to continue.</h1>
        <a href="/login" className="button button-dark">Sign in</a>
      </section>
    ) : (
      <div className="account-layout">
        <aside className="account-sidebar">
          <span className="eyebrow">YOUR ACCOUNT</span>
          <h2>Hello, {user.first_name || user.username}</h2>
          <a className="side-link" href="/account">Profile & addresses</a>
          <a
            className={page === 'addresses' ? 'side-link active' : 'side-link'}
            href="/addresses"
          >
            Manage addresses
          </a>
          <a
            className={page === 'password' ? 'side-link active' : 'side-link'}
            href="/password"
          >
            Password & email
          </a>
        </aside>

        <section className="account-main">
          {page === 'password' && (
            <>
              <span className="eyebrow">SECURITY</span>
              <h1>Email & password.</h1>

              <form
                className="form-grid"
                onSubmit={(e) => {
                  e.preventDefault()
                  const d = Object.fromEntries(new FormData(e.currentTarget))

                  run(async () => {
                    await api('/profile/email/', {
                      method: 'POST',
                      body: JSON.stringify({ email: d.email })
                    })

                    setPendingEmail(d.email)
                    setNotice('A verification code was sent to the new email.')
                  })
                }}
              >
                <h3>Change email</h3>

                {field('New email address', 'email', {
                  type: 'email',
                  required: true,
                  defaultValue: user.email
                })}

                <button className="button button-light">
                  Send verification code
                </button>
              </form>

              <form
                className="form-grid separated"
                onSubmit={(e) => {
                  e.preventDefault()
                  const d = Object.fromEntries(new FormData(e.currentTarget))

                  run(async () => {
                    await api('/profile/email/', {
                      method: 'PUT',
                      body: JSON.stringify({
                        email: pendingEmail,
                        code: d.code
                      })
                    })

                    await refresh()
                    setNotice('Email updated successfully.')
                  })
                }}
              >
                <h3>Verify email change</h3>

                {field('Code sent to new email', 'code', {
                  inputMode: 'numeric',
                  maxLength: 6
                })}

                <button className="button button-light">
                  Verify new email
                </button>
              </form>

              <form
                className="form-grid separated"
                onSubmit={(e) => {
                  e.preventDefault()
                  const d = Object.fromEntries(new FormData(e.currentTarget))

                  run(async () => {
                    await api('/auth/password/', {
                      method: 'POST',
                      body: JSON.stringify(d)
                    })

                    e.currentTarget.reset()
                    setNotice('Password changed.')
                  })
                }}
              >
                <h3>Change password</h3>

                {field('Current password', 'current_password', {
                  type: 'password',
                  required: true
                })}

                {field('New password', 'new_password', {
                  type: 'password',
                  required: true,
                  minLength: 8
                })}

                <button className="button button-dark">
                  Update password
                </button>
              </form>
            </>
          )}

          {page === 'addresses' && (
            <>
              <span className="eyebrow">DELIVERY DETAILS</span>
              <h1>Your addresses.</h1>

              <form
                className="form-grid address-form"
                onSubmit={(e) => {
                  e.preventDefault()
                  const d = Object.fromEntries(new FormData(e.currentTarget))

                  run(async () => {
                    await api(
                      editAddress
                        ? `/addresses/${editAddress.id}/`
                        : '/addresses/',
                      {
                        method: editAddress ? 'PATCH' : 'POST',
                        body: JSON.stringify({
                          ...d,
                          is_default: d.is_default === 'on'
                        })
                      }
                    )

                    setEditAddress(null)
                    e.currentTarget.reset()
                    await refresh()
                    setNotice('Address saved.')
                  })
                }}
              >
                <h3>{editAddress ? 'Edit address' : 'Add an address'}</h3>

                {field('Full name', 'full_name', {
                  required: true,
                  defaultValue: editAddress?.full_name
                })}

                {field('Phone number', 'phone_number', {
                  type: 'tel',
                  required: true,
                  defaultValue: editAddress?.phone_number
                })}

                {field('Address line 1', 'line1', {
                  required: true,
                  defaultValue: editAddress?.line1
                })}

                {field('Address line 2', 'line2', {
                  defaultValue: editAddress?.line2
                })}

                {field('City', 'city', {
                  required: true,
                  defaultValue: editAddress?.city
                })}

                {field('State', 'state', {
                  required: true,
                  defaultValue: editAddress?.state
                })}

                {field('Postal code', 'postal_code', {
                  required: true,
                  defaultValue: editAddress?.postal_code
                })}

                {field('Country', 'country', {
                  required: true,
                  defaultValue: editAddress?.country || 'India'
                })}

                <label className="check-field">
                  <input
                    name="is_default"
                    type="checkbox"
                    defaultChecked={editAddress?.is_default}
                  />
                  Set as default
                </label>

                <div className="form-actions">
                  <button className="button button-dark">
                    {editAddress ? 'Save address' : 'Add address'}
                  </button>

                  {editAddress && (
                    <button
                      type="button"
                      className="button button-light"
                      onClick={() => setEditAddress(null)}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="address-list">
                {addresses.map((a) => (
                  <AddressCard
                    key={a.id}
                    address={a}
                    actions={
                      <>
                        <button
                          className="inline-link"
                          onClick={() => {
                            setEditAddress(a)
                            window.scrollTo({
                              top: 0,
                              behavior: 'smooth'
                            })
                          }}
                        >
                          Edit
                        </button>

                        <button
                          className="inline-link danger-link"
                          onClick={() => {
                            if (window.confirm('Delete this address?')) {
                              run(async () => {
                                await api(`/addresses/${a.id}/`, {
                                  method: 'DELETE'
                                })
                                await refresh()
                              })
                            }
                          }}
                        >
                          Delete
                        </button>

                        {!a.is_default && (
                          <button
                            className="inline-link"
                            onClick={() =>
                              run(async () => {
                                await api(`/addresses/${a.id}/default/`, {
                                  method: 'POST'
                                })
                                await refresh()
                              })
                            }
                          >
                            Make default
                          </button>
                        )}
                      </>
                    }
                  />
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    )
  }

  else if (page.startsWith('products/')) {
    const productId = page.split('/')[1]
    content = (
      <>
        <StoreHeader user={user} onNotice={setNotice} />
        <ProductDetailPage
           productId={productId}
           user={user}
           api={api}
        />
        <StoreFooter onNotice={setNotice} />
      </>
    )
  }

  else if (page === 'cart') {
    content = (
      <>
        <StoreHeader user={user} onNotice={setNotice} />
        <CartPage />
        <StoreFooter onNotice={setNotice} />
      </>
    )
  }

  else if (page === 'wishlist') {
    content = (
      <>
        <StoreHeader user={user} onNotice={setNotice} />
        <WishlistPage />
        <StoreFooter onNotice={setNotice} />
      </>
    )
  }

  else if (page === 'checkout') {
    content = !user ? (
      <section className="empty-state">
        <h1>Please sign in to checkout.</h1>
        <a href="/login" className="button button-dark">Sign in</a>
      </section>
    ) : (
      <>
        <StoreHeader user={user} onNotice={setNotice} />
        <CheckoutPage />
        <StoreFooter onNotice={setNotice} />
      </>
    ) 
  }
 
  else if (page === 'my-orders') {
    content = !user ? (
      <section className="empty-state">
        <h1>Sign in to view your orders.</h1>
        <a href="/login" className="button button-dark">Sign in</a>
      </section>
    ) : (
      <>
        <StoreHeader user={user} onNotice={setNotice} />
        <MyOrdersPage />
        <StoreFooter onNotice={setNotice} />
      </>
    )
  }
  else if (page === 'wallet') {
  content = !user ? (
    <section className="empty-state">
      <h1>Sign in to view your wallet.</h1>
      <a href="/login" className="button button-dark">Sign in</a>
    </section>
  ) : (
    <>
      <StoreHeader user={user} onNotice={setNotice} />
      <WalletPage api={api} />
      <StoreFooter onNotice={setNotice} />
    </>
  )
}
  else if (page.startsWith('order-details/')) {
    const orderId = page.split('/')[1]
    content = !user ? (
      <section className="empty-state">
        <h1>Sign in to view order details.</h1>
        <a href="/login" className="button button-dark">Sign in</a>
      </section>
    ) : (
      <>
        <StoreHeader user={user} onNotice={setNotice} />
        <OrderDetailsPage orderId={orderId} />
        <StoreFooter onNotice={setNotice} />
      </>
    )
  }
    else if (page.startsWith('order-success/')) {
    content = !user ? (
      <section className="empty-state">
        <h1>Please sign in to view your order.</h1>
        <a href="/login" className="button button-dark">Sign in</a>
      </section>
    ) : (
      <>
        <StoreHeader user={user} onNotice={setNotice} />
        <PaymentSuccessPage />
        <StoreFooter onNotice={setNotice} />
      </>
    )
  }

  else if (page.startsWith('payment-failed/')) {
    content = !user ? (
      <section className="empty-state">
        <h1>Please sign in to continue.</h1>
        <a href="/login" className="button button-dark">Sign in</a>
      </section>
    ) : (
      <>
        <StoreHeader user={user} onNotice={setNotice} />
        <PaymentFailedPage />
        <StoreFooter onNotice={setNotice} />
      </>
    )
  }

  else if (page === 'admin') {
    content = user?.is_staff ? (
      <AdminPage onSignOut={signOut} api={api} />
    ) : (
      <section className="empty-state">
        <h1>Admin access required.</h1>
        <a href="/" className="button button-dark">Go Home</a>
      </section>
    )
  }
  
  else if (page === 'collections') {
    content = <CollectionsPage user={user} onNotice={setNotice} />
  }
  else if (page === 'category') {
    content = <CategoryPage user={user} onNotice={setNotice} />
  }
  else if (page === 'about') {
    content = <AboutUsPage user={user} onNotice={setNotice} />
  }
else if (page === 'home') {
  content = <HomePage user={user} onNotice={setNotice} />
}
  

else {
  content = (
    <main className="eloria-404-page">
      <div className="eloria-404-content">
        <span className="eloria-404-label">
          MAISON ELORIA • PAGE NOT FOUND
        </span>

        <h1>404</h1>
        <h2>Lost in the fragrance?</h2>

        <p>
          The page you are looking for does not exist
          or may have been moved.
        </p>

        <button
          type="button"
          className="eloria-404-button"
          onClick={() => go('home')}
        >
          BACK TO HOME
        </button>
      </div>
    </main>
  )
}
    const isStorefrontPage =
    page.startsWith('products/') ||
    page.startsWith('order-details/') ||
    page.startsWith('order-success/') ||
    page.startsWith('payment-failed/') ||
    [
      'account',
      'edit-profile',
      'password',
      'addresses',
      'wallet',
      'cart',
      'wishlist',
      'checkout',
      'my-orders',
      'collections',
      'category',
      'about'
].includes(page) || !appPages.has(page)
  return (
    <div className="app-shell">
      {!isStorefrontPage &&
  page !== 'home' &&
  page !== 'admin' &&
  !['login', 'register', 'verify', 'forgot'].includes(page) &&
  nav}
      {content}
      {logoutConfirmOpen && (
  <div className="logout-modal-overlay">
    <section
      className="logout-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-title"
    >
      <div className="logout-modal-icon">↪</div>

      <span className="logout-kicker">MAISON ELORIA</span>

      <h2 id="logout-title">Leaving so soon?</h2>

      <p>
        Are you sure you want to log out of your Eloria account?
      </p>

      <div className="logout-modal-actions">
        <button
          type="button"
          className="logout-cancel"
          onClick={() => setLogoutConfirmOpen(false)}
          disabled={busy}
        >
          CANCEL
        </button>

        <button
          type="button"
          className="logout-confirm"
          onClick={confirmSignOut}
          disabled={busy}
        >
          {busy ? 'SIGNING OUT...' : 'YES, LOG OUT'}
        </button>
      </div>
    </section>
  </div>
)}

      {error && (
        <div className="app-message app-error">
          {error}
        </div>
      )}

      {notice && (
        <div className="app-message app-notice">
          {notice}
        </div>
      )}
    </div>
  )
}

  
export default App
