import { useState } from 'react'
import { StoreHeader } from './HomePage'
import AccountMenu from './AccountMenu'
import './AccountPage.css'

function PanelHeading({ number, title, children }) {
  return (
    <div className="profile-panel-heading">
      <div>
        <span className="profile-kicker">SECTION {number}</span>
        <h2>{title}</h2>
      </div>
      {children}
    </div>
  )
}

export default function AccountPage({
  user,
  profile,
  addresses,
  pendingEmail,
  busy,
  onNotice,
  onSignOut,
  onSaveProfile,
  onRequestEmailChange,
  onVerifyEmailChange,
  onChangePassword,
  onSaveAddress,
  onDeleteAddress,
  onSetDefaultAddress,
}) {
  const [addressModalOpen, setAddressModalOpen] = useState(false)
  const [editingAddress, setEditingAddress] = useState(null)

  const fullName =
    [user.first_name, user.last_name]
      .filter(Boolean)
      .join(' ')
      .trim() || user.username

  const openAddressModal = (address = null) => {
    setEditingAddress(address)
    setAddressModalOpen(true)
  }

  return (
    <main className="store-home account-storefront">
      <StoreHeader user={user} onNotice={onNotice} />

      <div className="account-breadcrumb">
        <span>MAISON</span>
        <b>/</b>
        <strong>CLIENT DOSSIER</strong>
        <span className="member-number">
          ● &nbsp; PATRON MEMBER N° {String(user.id).padStart(5, '0')}
        </span>
      </div>

      <section className="account-page-intro">
        <span className="profile-kicker">PRIVATE QUARTERS</span>
        <div>
          <div>
            <h1>My account</h1>
            <p>
              Manage your bespoke olfactory correspondence, delivery ateliers,
              and client credentials.
            </p>
          </div>

          <a className="store-button dark" href="/edit-profile">
            EDIT PROFILE
          </a>
        </div>
      </section>

      <div className="profile-dashboard">
        <AccountMenu
          variant="profile"
          onNotice={onNotice}
          onSignOut={onSignOut}
        />

        <div className="profile-sections">
          <section className="profile-panel" id="personal-details">
            <PanelHeading number="01" title="Personal details">
              <span className="identity-badge">
                ◉ &nbsp; IDENTITY CONFIRMED
              </span>
            </PanelHeading>

            <div className="profile-photo-row">
              <div className="profile-photo-avatar">
                {profile?.profile_image ? (
                  <img src={profile.profile_image} alt="Your profile" />
                ) : (
                  fullName.slice(0, 1).toUpperCase()
                )}
              </div>

              <div className="profile-photo-info">
                <strong>PROFILE PHOTO</strong>
                <span>Set or update your photo using an image URL.</span>
                <a href="/edit-profile">EDIT PROFILE</a>
                <small>Changes are made on the edit profile page.</small>
              </div>
            </div>

            <form
              className="profile-details-form"
              onSubmit={(event) => {
                event.preventDefault()
                const data = Object.fromEntries(
                  new FormData(event.currentTarget)
                )
                onSaveProfile(data)
              }}
            >
              <label>
                <span>FIRST NAME</span>
                <input
                  name="first_name"
                  required
                  defaultValue={user.first_name || ''}
                />
              </label>

              <label>
                <span>LAST NAME</span>
                <input
                  name="last_name"
                  required
                  defaultValue={user.last_name || ''}
                />
              </label>

              <label>
                <span>EMAIL</span>
                <input type="email" value={user.email} readOnly />
              </label>

              <label>
                <span>PHONE NUMBER</span>
                <input
                  name="phone_number"
                  type="tel"
                  defaultValue={profile?.phone_number || ''}
                  placeholder="Add your phone number"
                />
              </label>

              <div className="profile-form-actions">
                <button className="store-button dark" disabled={busy}>
                  SAVE CHANGES
                </button>

                <a className="store-button light" href="/edit-profile">
                  EDIT PROFILE
                </a>
              </div>
            </form>
          </section>

          <section className="profile-panel" id="saved-addresses">
            <PanelHeading number="02" title="Saved addresses">
              <button
                className="store-button light"
                type="button"
                onClick={() => openAddressModal()}
              >
                ＋ &nbsp; ADD NEW ADDRESS
              </button>
            </PanelHeading>

            {addresses.length ? (
              <div className="profile-address-grid">
                {addresses.map((address, index) => (
                  <article
                    className="profile-address-card"
                    key={address.id}
                  >
                    <div className="profile-address-title">
                      <h3>
                        {(
                          address.label ||
                          (index === 0
                            ? 'HOME'
                            : `ADDRESS ${String(index + 1).padStart(2, '0')}`)
                        ).toUpperCase()}
                      </h3>

                      {address.is_default && <span>DEFAULT</span>}
                    </div>

                    <strong>{address.full_name}</strong>

                    <p>
                      {address.line1}
                      {address.line2 ? `, ${address.line2}` : ''}
                    </p>

                    <p>
                      {address.city} — {address.state},{' '}
                      {address.postal_code}, {address.country}
                    </p>

                    <p className="profile-address-phone">
                      ☎ &nbsp;{address.phone_number}
                    </p>

                    <div className="profile-address-actions">
                      <button
                        type="button"
                        onClick={() => openAddressModal(address)}
                      >
                        EDIT
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteAddress(address)}
                      >
                        DELETE
                      </button>

                      {!address.is_default && (
                        <button
                          type="button"
                          onClick={() => onSetDefaultAddress(address)}
                        >
                          SET DEFAULT
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="profile-empty-address">
                No saved addresses yet. Add one to make checkout quicker.
              </p>
            )}
          </section>

          <section className="profile-panel">
            <PanelHeading number="03" title="Change email address" />

            <p className="profile-panel-copy">
              Current email: <strong>{user.email}</strong>
            </p>

            <form
              className="profile-email-form"
              onSubmit={(event) => {
                event.preventDefault()
                const data = Object.fromEntries(
                  new FormData(event.currentTarget)
                )
                onRequestEmailChange(data.email)
              }}
            >
              <label>
                <span>NEW EMAIL ADDRESS</span>
                <input
                  name="email"
                  type="email"
                  required
                  placeholder="Enter new email address"
                />
              </label>

              <small>
                A verification passcode will be sent to confirm ownership.
              </small>

              <button className="store-button dark" disabled={busy}>
                SEND VERIFICATION OTP
              </button>
            </form>

            {pendingEmail && (
              <form
                className="profile-email-form profile-verify-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  const data = Object.fromEntries(
                    new FormData(event.currentTarget)
                  )
                  onVerifyEmailChange(data.code)
                }}
              >
                <label>
                  <span>VERIFICATION CODE SENT TO {pendingEmail}</span>
                  <input
                    name="code"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    placeholder="6-digit code"
                  />
                </label>

                <button className="store-button dark" disabled={busy}>
                  VERIFY EMAIL
                </button>
              </form>
            )}
          </section>

          <section className="profile-panel">
            <PanelHeading number="04" title="Change password" />

            <p className="profile-panel-copy">
              Protect your account with a password containing at least 8
              characters.
            </p>

            <form
              className="profile-password-form"
              onSubmit={(event) => {
                event.preventDefault()
                const data = Object.fromEntries(
                  new FormData(event.currentTarget)
                )

                if (data.new_password !== data.confirm_password) {
                  onNotice('New passwords do not match.')
                  return
                }

                onChangePassword(data)
              }}
            >
              <label>
                <span>CURRENT PASSWORD</span>
                <input
                  type="password"
                  name="current_password"
                  required
                  autoComplete="current-password"
                />
              </label>

              <label>
                <span>NEW PASSWORD</span>
                <input
                  type="password"
                  name="new_password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </label>

              <label>
                <span>CONFIRM NEW PASSWORD</span>
                <input
                  type="password"
                  name="confirm_password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </label>

              <div className="profile-form-actions">
                <button className="store-button dark" disabled={busy}>
                  UPDATE PASSWORD
                </button>

                <a href="#forgot">
                  FORGOT YOUR CURRENT PASSWORD?
                </a>
              </div>
            </form>
          </section>
        </div>
      </div>

      <div className="account-service-strip">
        <div>
          <b>♧ &nbsp; ENCRYPTED VAULT</b>
          <p>
            All client credentials and payment instruments are tokenized via
            audited cryptographic standards.
          </p>
        </div>

        <div>
          <b>▣ &nbsp; CLIMATIC DISPATCH</b>
          <p>
            Flacons are dispatched within temperature-controlled insulated
            cartons to preserve delicate botanical top notes.
          </p>
        </div>

        <div>
          <b>♧ &nbsp; CONCIERGE SERVICE</b>
          <p>
            Dedicated private consultation available for custom batch refills
            and bespoke blending records.
          </p>
        </div>
      </div>

      <footer className="account-page-footer">
        <span>© 2025 Eloria Parfumerie. All rights reserved.</span>
        <div>
          <a href="#home">Privacy Policy</a>
          <a href="#home">Terms of Service</a>
          <a href="#home">Legal Mentions</a>
        </div>
      </footer>

      {addressModalOpen && (
        <div
          className="address-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setAddressModalOpen(false)
            }
          }}
        >
          <section
            className="address-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="address-modal-title"
          >
            <header>
              <div>
                <span className="profile-kicker">DELIVERY ATELIER</span>
                <h2 id="address-modal-title">
                  {editingAddress ? 'Edit Address' : 'Add New Address'}
                </h2>
                <p>Enter your bespoke delivery destination details.</p>
              </div>

              <button
                className="address-modal-close"
                type="button"
                aria-label="Close address form"
                onClick={() => setAddressModalOpen(false)}
              >
                ×
              </button>
            </header>

            <form
              onSubmit={async (event) => {
                event.preventDefault()
                const data = Object.fromEntries(
                  new FormData(event.currentTarget)
                )
                const saved = await onSaveAddress(data, editingAddress)

                if (saved) {
                  setAddressModalOpen(false)
                }
              }}
            >
              <fieldset className="address-type-select">
                <legend>ADDRESS TYPE</legend>

                {['Home', 'Work', 'Atelier'].map((label) => (
                  <label key={label}>
                    <input
                      type="radio"
                      name="label"
                      value={label}
                      defaultChecked={
                        editingAddress
                          ? editingAddress.label === label
                          : label === 'Home'
                      }
                    />

                    <span>
                      {label === 'Home'
                        ? '⌂'
                        : label === 'Work'
                          ? '▣'
                          : '♧'}{' '}
                      &nbsp; {label}
                    </span>
                  </label>
                ))}
              </fieldset>

              <div className="address-modal-grid">
                <label>
                  <span>RECIPIENT NAME *</span>
                  <input
                    name="full_name"
                    required
                    defaultValue={editingAddress?.full_name || fullName}
                    placeholder="Full name"
                  />
                </label>

                <label>
                  <span>PHONE NUMBER *</span>
                  <input
                    name="phone_number"
                    type="tel"
                    required
                    defaultValue={
                      editingAddress?.phone_number ||
                      profile?.phone_number ||
                      ''
                    }
                    placeholder="+91 9876543210"
                  />
                </label>

                <label className="span-two">
                  <span>STREET ADDRESS / FLAT / SUITE *</span>
                  <input
                    name="line1"
                    required
                    defaultValue={editingAddress?.line1 || ''}
                    placeholder="Street, building, flat or suite"
                  />
                </label>

                <label className="span-two">
                  <span>AREA / LANDMARK / LOCALITY</span>
                  <input
                    name="line2"
                    defaultValue={editingAddress?.line2 || ''}
                    placeholder="Area or nearby landmark"
                  />
                </label>

                <label>
                  <span>CITY *</span>
                  <input
                    name="city"
                    required
                    defaultValue={editingAddress?.city || ''}
                  />
                </label>

                <label>
                  <span>STATE / PROVINCE *</span>
                  <input
                    name="state"
                    required
                    defaultValue={editingAddress?.state || ''}
                  />
                </label>

                <label>
                  <span>POSTAL / PINCODE *</span>
                  <input
                    name="postal_code"
                    required
                    defaultValue={editingAddress?.postal_code || ''}
                  />
                </label>

                <label className="span-two">
                  <span>COUNTRY *</span>
                  <select
                    name="country"
                    required
                    defaultValue={editingAddress?.country || 'India'}
                  >
                    <option>India</option>
                    <option>United States</option>
                    <option>United Kingdom</option>
                    <option>France</option>
                    <option>Japan</option>
                    <option>Other</option>
                  </select>
                </label>
              </div>

              <label className="address-default-check">
                <input
                  type="checkbox"
                  name="is_default"
                  defaultChecked={
                    editingAddress?.is_default ||
                    (!editingAddress && addresses.length === 0)
                  }
                />
                <span>Set as default shipping address</span>
              </label>

              <footer>
                <button
                  type="button"
                  className="store-button light"
                  onClick={() => setAddressModalOpen(false)}
                >
                  CANCEL
                </button>

                <button
                  type="submit"
                  className="store-button dark"
                  disabled={busy}
                >
                  {busy ? 'SAVING…' : 'save address'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}