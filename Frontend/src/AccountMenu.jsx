
export default function AccountMenu({ variant = 'profile', onNotice, onSignOut }) {
  const profileVariant = variant === 'profile'

  const openPage = (path) => {
    window.history.pushState({}, '', path)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }

  return (
    <nav
      className={profileVariant ? 'profile-menu' : 'edit-profile-menu'}
      aria-label="Account navigation"
    >
      <a
        className={profileVariant ? 'profile-menu-active' : ''}
        href="#account"
      >
        <span>♙</span> PROFILE &amp; ADDRESSES
        {profileVariant && <i>•</i>}
      </a>

      <button type="button" onClick={() => openPage('/my-orders')}>
        <span>▣</span> MY ORDERS <small>—</small>
      </button>

      <button
  type="button"
  onClick={() => openPage('/wallet')}
>
  <span>▣</span> MY WALLET <small>—</small>
</button>
      <button
        className={profileVariant ? 'profile-logout' : 'edit-profile-logout'}
        type="button"
        onClick={onSignOut}
      >
        <span>↪</span> LOG OUT
      </button>
    </nav>
  )
}
