
import { useEffect, useState } from 'react'
import './WalletPage.css'

function WalletPage({ api }) {
  const [wallet, setWallet] = useState({
    balance: 0,
    transactions: []
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const loadWallet = async () => {
      try {
        setLoading(true)
        setError('')

        const data = await api('/wallet/')

        setWallet({
          balance: data.balance || 0,
          transactions: data.transactions || []
        })
      } catch (err) {
        setError(err.message || 'Unable to load wallet.')
      } finally {
        setLoading(false)
      }
    }

    loadWallet()
  }, [api])

  const formatAmount = (amount) => {
    return Number(amount || 0).toLocaleString('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2
    })
  }

  return (
    <main className="wallet-page">
      <div className="wallet-heading">
        <p>MAISON ELORIA</p>
        <h1>My Wallet</h1>
        <span>Manage your refunds and wallet balance</span>
      </div>

      <div className="wallet-balance-card">
        <p>AVAILABLE BALANCE</p>
        <h2>{formatAmount(wallet.balance)}</h2>
        <span>Your return refunds will be credited here.</span>
      </div>

      <div className="wallet-history">
        <h2>Wallet Transactions</h2>

        {loading ? (
          <p>Loading wallet...</p>
        ) : error ? (
          <p style={{ color: 'red' }}>{error}</p>
        ) : wallet.transactions.length === 0 ? (
          <div className="wallet-empty">
            <span>♡</span>
            <h3>No transactions yet</h3>
            <p>Your return refunds will appear here.</p>
          </div>
        ) : (
          <div className="wallet-transaction-list">
            {wallet.transactions.map((item) => (
              <div className="wallet-transaction" key={item.id}>
                <div>
                  <h3>{item.description}</h3>
                  <p>Order #{item.order_id}</p>
                  <small>
                    {new Date(item.created_at).toLocaleString('en-IN')}
                  </small>
                </div>

                <strong>
                  + {formatAmount(item.amount)}
                </strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}

export default WalletPage

