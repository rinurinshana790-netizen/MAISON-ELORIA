import { useRef, useState } from 'react'
import { StoreHeader } from './HomePage'
import AccountMenu from './AccountMenu'
import './EditProfilePage.css'

const chords = [
  ['sandalwood', 'Sandalwood Mysore'], ['bergamot', 'Bergamot Calabria'], ['amber', 'Amber Fossil'],
  ['rose', 'Rose Centifolia (Grasse)'], ['smoke', 'Smoked Agarwood / Oud'], ['orris', 'Florentine Orris / Iris'],
  ['vetiver', 'Bourbon Vetiver'], ['cardamom', 'Wild Green Cardamom'],
]

export default function EditProfilePage({ user, profile, pendingEmail, busy, onNotice, onSignOut, onSave, onRequestEmailChange, onVerifyEmailChange }) {
  const [selectedNotes, setSelectedNotes] = useState(profile?.preferred_notes?.length ? profile.preferred_notes : ['sandalwood', 'bergamot', 'amber'])
  const [intensity, setIntensity] = useState(profile?.scent_intensity || 'Moderate')
  const [communication, setCommunication] = useState({ exclusive_vault: true, atelier_invitations: true, newsletter: Boolean(profile?.marketing_opt_in), ...(profile?.communication_preferences || {}) })
  const [showEmailChange, setShowEmailChange] = useState(false)
  const [emailDraft, setEmailDraft] = useState('')
  const [emailCode, setEmailCode] = useState('')
  const [portraitFile, setPortraitFile] = useState(null)
  const [portraitPreview, setPortraitPreview] = useState(profile?.profile_image || '')
  const portraitInputRef = useRef(null)

  const handlePortraitPick = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) { onNotice('Choose a valid image file.'); event.target.value = ''; return }
    if (file.size > 5 * 1024 * 1024) { onNotice('Choose an image that is 5 MB or smaller.'); event.target.value = ''; return }
    setPortraitFile(file)
    setPortraitPreview(URL.createObjectURL(file))
  }

  const toggleNote = (note) => setSelectedNotes((current) => {
    if (current.includes(note)) return current.length <= 3 ? current : current.filter((item) => item !== note)
    if (current.length >= 5) { onNotice('Choose no more than 5 fragrance notes.'); return current }
    return [...current, note]
  })

  return <main className="store-home edit-profile-page">
    <StoreHeader user={user} onNotice={onNotice} />
    <div className="edit-profile-shell">
      <nav className="edit-profile-breadcrumb" aria-label="Breadcrumb"><a href="/">HOME</a><span>/</span><a href="#account">YOUR ACCOUNT</a><span>/</span><strong>EDIT PROFILE</strong></nav>
      <header className="edit-profile-heading"><div><span className="profile-kicker">CLIENT DOSSIER / PRIVATE REGISTRY</span><h1>Edit Profile</h1><p>Refine your personal registry and the olfactory notes we curate for you.</p></div><span className="edit-profile-member">PATRON MEMBER N° {String(user.id).padStart(5, '0')}</span></header>

      <div className="edit-profile-layout">
        <aside className="edit-profile-sidebar"><AccountMenu variant="edit-profile" onNotice={onNotice} onSignOut={onSignOut} /><div className="edit-profile-concierge"><span className="profile-kicker">MAISON CONCIERGE</span><p>Need adjustments to rare archival records or custom crest engraving? Contact the Kyoto Salon desk.</p><a href="#account">REQUEST ASSISTANCE ↗</a></div></aside>

        <form className="edit-profile-form" onSubmit={(event) => { event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget)); onSave({ first_name: data.first_name, last_name: data.last_name, phone_number: data.phone_number, portrait_file: portraitFile, salutation: data.salutation, birth_date: data.birth_date || null, preferred_notes: selectedNotes, scent_intensity: intensity, communication_preferences: communication, marketing_opt_in: communication.newsletter }) }}>
          <section className="edit-profile-section">
            <header><div><span className="profile-kicker">VISUAL IDENTITY</span><h2>Portrait &amp; Flacon Crest</h2><p>This portrait represents your signature profile within our private sensory salon.</p></div><span>STEP 01 / 03</span></header>
            <div className="edit-portrait-row"><div className="edit-portrait-avatar">{portraitPreview ? <img src={portraitPreview} alt="Profile portrait preview" /> : `${user.first_name || user.username}`.slice(0, 1).toUpperCase()}</div><div className="edit-portrait-info"><strong>YOUR PORTRAIT</strong><label className="edit-url-field"><span>PORTRAIT IMAGE</span><button className="portrait-choose-button" type="button" onClick={() => portraitInputRef.current?.click()}>CHOOSE FILE</button><input ref={portraitInputRef} className="portrait-file-input" type="file" accept="image/*" aria-label="Choose portrait image file" onChange={handlePortraitPick} /></label></div></div>
          </section>

          <section className="edit-profile-section">
            <header><div><span className="profile-kicker">REGISTRY DATA</span><h2>Personal Credentials &amp; Coordinates</h2><p>Primary contact records for bespoke parcel dispatches and verified certificates of authenticity.</p></div><span>STEP 02 / 03</span></header>
            <div className="edit-profile-fields">
              <fieldset className="salutation-options"><legend>SALUTATION / PREFERRED TITLE</legend>{['Mr.', 'Ms.', 'Dr.', 'None'].map((title) => <label key={title}><input type="radio" name="salutation" value={title} defaultChecked={(profile?.salutation || 'None') === title} /><span>{title}</span></label>)}</fieldset>
              <label><span>FIRST NAME *</span><input name="first_name" required defaultValue={user.first_name || ''} /></label><label><span>LAST NAME *</span><input name="last_name" required defaultValue={user.last_name || ''} /></label>
              <div className="edit-email-block"><div className="edit-email-label"><span>PRIMARY MAISON EMAIL *</span><b>◉ &nbsp; VERIFIED DISPATCH ROUTE</b></div><div className="edit-email-input"><input value={user.email} readOnly /><button type="button" onClick={() => setShowEmailChange((shown) => !shown)}>CHANGE EMAIL</button></div><small>Order dispatches and private cellar certificates will be routed here.</small>{showEmailChange && <div className="edit-email-change"><label><span>NEW EMAIL ADDRESS</span><input type="email" value={emailDraft} onChange={(event) => setEmailDraft(event.target.value)} placeholder="name@example.com" /></label><button className="store-button dark" type="button" disabled={busy || !emailDraft} onClick={() => onRequestEmailChange(emailDraft)}>SEND VERIFICATION OTP</button>{pendingEmail && <><label><span>CODE SENT TO {pendingEmail}</span><input value={emailCode} onChange={(event) => setEmailCode(event.target.value)} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} placeholder="6-digit code" /></label><button className="store-button dark" type="button" disabled={busy || emailCode.length !== 6} onClick={() => onVerifyEmailChange(emailCode)}>VERIFY EMAIL</button></>}</div>}</div>
              <label><span>TELEPHONE NUMBER *</span><input name="phone_number" type="tel" required defaultValue={profile?.phone_number || ''} placeholder="+91 8129634147" /><small>Used solely for white-glove courier appointments.</small></label><label><span>ANNIVERSARY / NATAL DATE <i>OPTIONAL</i></span><input name="birth_date" type="date" defaultValue={profile?.birth_date || ''} /><small>Used for bespoke birthday flacon sample allocations.</small></label>
            </div>
          </section>

          <section className="edit-profile-section">
            <header><div><span className="profile-kicker">BESPOKE ATELIER PROFILE</span><h2>Olfactory Chords &amp; Maison Comportment</h2><p>Curate your personal scent profile to inform complimentary sample discovery sets and cellar private reserves.</p></div><span>STEP 03 / 03</span></header>
            <div className="edit-preferences">
              <div><div className="edit-preference-title"><strong>PREFERRED OLFACTORY NOTES &amp; CHORDS</strong><span>Select 3–5 chords</span></div><div className="chord-list">{chords.map(([key, label]) => <button type="button" key={key} className={selectedNotes.includes(key) ? 'chord-option selected' : 'chord-option'} onClick={() => toggleNote(key)}>{label}{selectedNotes.includes(key) && <span>✓</span>}</button>)}</div></div>
              <div><strong className="edit-preference-label">PREFERRED SCENT INTENSITY &amp; SILLAGE</strong><div className="intensity-options">{[['Subtle','Skin scent • Intimate radius'],['Moderate','Arm-length sillage • Balanced'],['Persistent','Extrait density • 12hr wear'],['Statement','Unapologetic smoky trail']].map(([value, description]) => <label key={value} className={intensity === value ? 'intensity-card selected' : 'intensity-card'}><input type="radio" name="scent_intensity" value={value} checked={intensity === value} onChange={() => setIntensity(value)} /><span>{value.toUpperCase()}</span><small>{description}</small></label>)}</div></div>
              <div><strong className="edit-preference-label">OLFACTORY CORRESPONDENCES &amp; COMMUNICATIONS</strong><div className="communication-options">{[['exclusive_vault','EXCLUSIVE VAULT ALLOCATION PREVIEWS','Priority reservation windows for rare 100-bottle batch runs before public release.'],['atelier_invitations','BESPOKE ENGRAVING & PRIVATE ATELIER INVITATIONS','Complimentary personalized laser calligraphy codes and invitations to Kyoto/Grasse blending masterclasses.'],['newsletter','SENSORIAL DISPATCH NEWSLETTER','Monthly poetic essays documenting rare botanical harvests, aged woods, and raw extraction logs.']].map(([key,title,description]) => <label key={key}><input type="checkbox" checked={Boolean(communication[key])} onChange={(event) => setCommunication((current) => ({ ...current, [key]: event.target.checked }))} /><span><b>{title}</b><small>{description}</small></span></label>)}</div></div>
            </div>
          </section>

          <div className="edit-profile-savebar"><div><b>◈ &nbsp; PATRON VAULT PROTOCOL</b><small>Changes immediately reflect across your connected Eloria boutique profile.</small></div><div><a href="#account">CANCEL</a><button className="store-button dark" type="submit" disabled={busy}>{busy ? 'SAVING…' : 'SAVE CHANGES'}</button></div></div>
        </form>
      </div>
    </div>
    <footer className="account-page-footer"><span>© 2025 Eloria Parfumerie. All rights reserved.</span><div><a href="#home">Privacy Policy</a><a href="#home">Terms of Service</a><a href="#home">Legal Mentions</a></div></footer>
  </main>
}
