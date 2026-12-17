import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { QRCodeCanvas } from 'qrcode.react'
import { api } from './api.js'

const isStaging = window.location.hostname.includes('-dev.')
const sectionsFor = {
  officer: [
    { id: 'overview', label: 'Overview', icon: '⌂' },
    { id: 'events', label: 'Events', icon: '▦' },
    { id: 'scanner', label: 'QR scanner', icon: '⌗' },
    { id: 'attendance', label: 'Attendance', icon: '◷' },
    { id: 'fines', label: 'Fines', icon: '＄' },
  ],
  student: [
    { id: 'overview', label: 'Overview', icon: '⌂' },
    { id: 'my-attendance', label: 'My attendance', icon: '◷' },
    { id: 'my-fines', label: 'My fines', icon: '＄' },
    { id: 'my-qr', label: 'My QR code', icon: '⌗' },
  ],
  adviser: [
    { id: 'overview', label: 'Overview', icon: '⌂' },
    { id: 'events', label: 'Events', icon: '▦' },
    { id: 'attendance', label: 'Attendance reports', icon: '◷' },
    { id: 'fines', label: 'Fine reports', icon: '＄' },
  ],
}

const money = (amount) => `₱${Number(amount || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`
const dateLabel = (date) => new Date(`${date}T00:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
const timeLabel = (time) => new Date(`2000-01-01T${time}`).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })
const initialEvent = {
  event_name: '',
  description: '',
  event_date: '',
  start_time: '',
  end_time: '',
  venue: '',
}

export default function App() {
  const [user, setUser] = useState(null)
  const [booting, setBooting] = useState(true)
  const [section, setSection] = useState('overview')
  const [events, setEvents] = useState([])
  const [attendance, setAttendance] = useState([])
  const [fines, setFines] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [eventModal, setEventModal] = useState(null)
  const [activeEvent, setActiveEvent] = useState('')
  const [loginLoading, setLoginLoading] = useState(false)

  const loadData = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError('')
    try {
      const [eventResult, attendanceResult, fineResult] = await Promise.all([
        api.get('events.php'),
        api.get('attendance.php'),
        api.get('fines.php'),
      ])
      setEvents(eventResult.data)
      setAttendance(attendanceResult.data)
      setFines(fineResult.data)
      setActiveEvent((current) => current || String(eventResult.data[0]?.id || ''))
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    api.get('login.php')
      .then((result) => {
        if (result.authenticated) setUser(result.user)
      })
      .catch((e) => setError(e.message))
      .finally(() => setBooting(false))
  }, [])

  useEffect(() => {
    if (user) loadData()
  }, [user, loadData])

  useEffect(() => {
    if (!notice) return undefined
    const timer = window.setTimeout(() => setNotice(''), 3500)
    return () => window.clearTimeout(timer)
  }, [notice])

  async function signIn(credentials) {
    if (typeof credentials?.preventDefault === 'function') {
      credentials.preventDefault()
      const form = new FormData(credentials.currentTarget)
      credentials = {
        username: form.get('username'),
        password: form.get('password'),
      }
    }
    setLoginLoading(true)
    setError('')
    try {
      const result = await api.post('login.php', credentials)
      setSection('overview')
      setUser(result.user)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoginLoading(false)
    }
  }

  async function signOut() {
    try {
      await api.del('login.php')
      setUser(null)
      setEvents([])
      setAttendance([])
      setFines([])
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }

  async function saveEvent(event) {
    try {
      if (event.id) {
        await api.put(`events.php?id=${event.id}`, event)
        setNotice('Event details updated.')
      } else {
        await api.post('events.php', event)
        setNotice('Your event is ready.')
      }
      setEventModal(null)
      await loadData()
    } catch (e) {
      setError(e.message)
    }
  }

  async function deleteEvent(event) {
    if (!window.confirm(`Delete “${event.event_name}” and its attendance and fines?`)) return
    try {
      await api.del(`events.php?id=${event.id}`)
      setNotice('Event deleted.')
      await loadData()
    } catch (e) {
      setError(e.message)
    }
  }

  async function checkIn(qrToken) {
    if (!activeEvent) throw new Error('Choose an event before scanning a student.')
    const result = await api.post('attendance.php', {
      event_id: Number(activeEvent),
      qr_token: qrToken,
    })
    setNotice(`${result.student.full_name} checked in${result.status === 'late' ? ' late' : ''}.`)
    await loadData()
    return result
  }

  async function manualCheckIn(studentNo) {
    if (!activeEvent) throw new Error('Choose an event before checking in a student.')
    const result = await api.post('attendance.php', {
      event_id: Number(activeEvent),
      student_no: studentNo,
    })
    setNotice(`${result.student.full_name} checked in${result.status === 'late' ? ' late' : ''}.`)
    await loadData()
    return result
  }

  async function updateAttendance(record, status) {
    try {
      await api.put(`attendance.php?id=${record.id}`, { status })
      setNotice('Attendance record updated.')
      await loadData()
    } catch (e) {
      setError(e.message)
    }
  }

  async function deleteAttendance(record) {
    if (!window.confirm(`Remove ${record.full_name} from this attendance record?`)) return
    try {
      await api.del(`attendance.php?id=${record.id}`)
      setNotice('Attendance record removed.')
      await loadData()
    } catch (e) {
      setError(e.message)
    }
  }

  async function processFines(eventId) {
    try {
      const result = await api.post('fines.php', { event_id: Number(eventId) })
      setNotice(`${result.created} absence fine${result.created === 1 ? '' : 's'} processed.`)
      await loadData()
    } catch (e) {
      setError(e.message)
    }
  }

  async function updateFine(fine, payment_status) {
    try {
      await api.put(`fines.php?id=${fine.id}`, { payment_status })
      setNotice('Fine status updated.')
      await loadData()
    } catch (e) {
      setError(e.message)
    }
  }

  async function deleteFine(fine) {
    if (!window.confirm(`Delete this ${money(fine.amount)} fine?`)) return
    try {
      await api.del(`fines.php?id=${fine.id}`)
      setNotice('Fine deleted.')
      await loadData()
    } catch (e) {
      setError(e.message)
    }
  }

  const myAttendance = useMemo(() => attendance, [attendance])
  const presentCount = attendance.filter((record) => record.status === 'present' || record.status === 'late').length
  const unpaidTotal = fines.filter((fine) => fine.payment_status === 'unpaid')
    .reduce((sum, fine) => sum + Number(fine.amount), 0)
  const activeSection = sectionsFor[user?.role]?.find((item) => item.id === section)

  if (booting) return <div className="boot-screen"><div className="brand-mark">O</div><span>Opening OrgScan…</span></div>
  if (!user) return (
    <LoginPage error={error} loading={loginLoading} onSubmit={signIn} onDismiss={() => setError('')} isStaging={isStaging} />
  )

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">O</div>
          <div><strong>orgscan</strong><span>ATTENDANCE, IN SYNC</span></div>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {sectionsFor[user.role].map((item) => (
            <button key={item.id} className={section === item.id ? 'nav-item selected' : 'nav-item'} onClick={() => setSection(item.id)}>
              <span className="nav-icon">{item.icon}</span>{item.label}
              {section === item.id && <span className="nav-indicator" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon">?</div>
            <div><strong>Need a hand?</strong><span>Talk to your org officer</span></div>
          </div>
          <div className="user-card">
            <div className="avatar">{user.full_name?.split(' ').map((part) => part[0]).slice(0, 2).join('')}</div>
            <div className="user-copy"><strong>{user.full_name}</strong><span>{user.role === 'student' ? `Student ID: ${user.student_no || user.username}` : user.role}</span></div>
            <button className="signout-button" onClick={signOut} title="Sign out" aria-label="Sign out">↗</button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><span>OrgScan</span><b>/</b><strong>{activeSection?.label || 'Overview'}</strong></div>
          <div className="topbar-right">
            <span className="live-dot" /><span className="workspace-status">Live workspace</span>
            <div className="topbar-user-copy">
              <strong>{user.full_name}</strong>
              {user.role === 'student' && <span>Student ID: {user.student_no || user.username}</span>}
            </div>
            <div className="topbar-avatar">{user.full_name?.split(' ').map((part) => part[0]).slice(0, 2).join('')}</div>
            <button className="mobile-signout" onClick={signOut} title="Sign out" aria-label="Sign out">↗</button>
          </div>
        </header>

        <div className="page-content">
          {isStaging && <div className="staging-banner">STAGING · Changes here are not yet released</div>}
          {error && <div className="alert alert-error" role="alert"><span>!</span>{error}<button onClick={() => setError('')} aria-label="Dismiss error">×</button></div>}
          {notice && <div className="alert alert-success" role="status"><span>✓</span>{notice}<button onClick={() => setNotice('')} aria-label="Dismiss notification">×</button></div>}
          {loading && <div className="refresh-indicator"><span className="spinner" /> Syncing records…</div>}

          {section === 'overview' && (
            <Overview
              user={user}
              events={events}
              attendance={attendance}
              fines={fines}
              presentCount={presentCount}
              unpaidTotal={unpaidTotal}
              onNavigate={setSection}
              onNewEvent={() => setEventModal({ ...initialEvent })}
            />
          )}
          {section === 'events' && (
            <EventsPage
              role={user.role}
              events={events}
              attendance={attendance}
              fines={fines}
              onNew={() => setEventModal({ ...initialEvent })}
              onEdit={(event) => setEventModal({ ...event })}
              onDelete={deleteEvent}
              onNavigate={setSection}
              onProcessFines={processFines}
            />
          )}
          {section === 'scanner' && user.role === 'officer' && (
            <ScannerPage
              events={events}
              activeEvent={activeEvent}
              setActiveEvent={setActiveEvent}
              onCheckIn={checkIn}
              onManualCheckIn={manualCheckIn}
              attendance={attendance}
            />
          )}
          {section === 'attendance' && (
            <AttendancePage
              role={user.role}
              records={attendance}
              events={events}
              onUpdate={updateAttendance}
              onDelete={deleteAttendance}
            />
          )}
          {section === 'fines' && (
            <FinesPage
              role={user.role}
              fines={fines}
              events={events}
              activeEvent={activeEvent}
              setActiveEvent={setActiveEvent}
              onProcess={processFines}
              onUpdate={updateFine}
              onDelete={deleteFine}
            />
          )}
          {section === 'my-attendance' && <StudentAttendance records={myAttendance} />}
          {section === 'my-fines' && <StudentFines fines={fines} unpaidTotal={unpaidTotal} />}
          {section === 'my-qr' && <StudentQr user={user} />}
        </div>
        <footer className="footer"><span>OrgScan · Student organizations, better connected.</span><span>Made for campus life <b>✳</b></span></footer>
      </main>

      {eventModal && <EventModal event={eventModal} onClose={() => setEventModal(null)} onSave={saveEvent} />}
    </div>
  )
}

function LoginPage({ error, loading, onSubmit, onDismiss, isStaging }) {
  const [showPassword, setShowPassword] = useState(false)
  const demoAccounts = [
    { role: 'Officer', username: 'officer1', password: 'Officer123', icon: '✳' },
    { role: 'Adviser', username: 'adviser1', password: 'Adviser123', icon: '⌂' },
    { role: 'Student', username: '2026-0001', password: 'Student123', icon: '◉' },
  ]
  return (
    <main className="login-page">
      <div className="login-story">
        <div className="brand login-brand"><div className="brand-mark">O</div><div><strong>orgscan</strong><span>ATTENDANCE, IN SYNC</span></div></div>
        <div className="story-copy">
          <div className="eyebrow"><span /> THE CAMPUS, COUNTED</div>
          <h1>Show up.<br /><em>It matters.</em></h1>
          <p>One scan brings every assembly, every student, and every record together.</p>
        </div>
        <div className="story-foot"><span>01 — CHECK IN WITH YOUR QR</span><span>02 — KEEP YOUR ORG IN SYNC</span></div>
        <div className="story-orbit orbit-one" /><div className="story-orbit orbit-two" />
      </div>
      <div className="login-panel">
        {isStaging && <div className="staging-banner">STAGING ENVIRONMENT</div>}
        <div className="login-form-wrap">
          <div className="welcome-tag">WELCOME BACK</div>
          <h2>Sign in to OrgScan</h2>
          <p className="form-subtitle">Your campus community is just a sign-in away.</p>
          {error && <div className="alert alert-error" role="alert"><span>!</span>{error}<button onClick={onDismiss} aria-label="Dismiss error">×</button></div>}
          <form onSubmit={onSubmit} className="login-form">
            <label htmlFor="username">Username</label>
            <div className="input-wrap"><span className="input-icon">＠</span><input id="username" name="username" autoComplete="username" placeholder="Your student or staff ID" required /></div>
            <label htmlFor="password">Password</label>
            <div className="input-wrap"><span className="input-icon">⌑</span><input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" required /><button className="show-password" type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Hide' : 'Show'}</button></div>
            <button className="primary-button login-submit" disabled={loading}>{loading ? <><span className="spinner spinner-light" /> Signing in…</> : <>Sign in <span>→</span></>}</button>
          </form>
          <div className="demo-access">
            <div className="demo-heading"><span>QUICK DEMO ACCESS</span><span>Choose a role to explore</span></div>
            <div className="demo-buttons">
              {demoAccounts.map((account) => (
                <button
                  key={account.role}
                  className="demo-button"
                  type="button"
                  disabled={loading}
                  onClick={() => onSubmit({ username: account.username, password: account.password })}
                >
                  <span className="demo-icon">{account.icon}</span>
                  <span>{account.role}</span>
                  <span className="demo-arrow">→</span>
                </button>
              ))}
            </div>
          </div>
          <div className="login-note"><span className="lock-icon">⌑</span> Your account is protected with secure sign-in.</div>
        </div>
        <div className="login-footer">ORGSCAN · BUILT FOR STUDENT ORGANIZATIONS</div>
      </div>
    </main>
  )
}

function Overview({ user, events, attendance, fines, presentCount, unpaidTotal, onNavigate, onNewEvent }) {
  const upcoming = events.filter((event) => new Date(`${event.event_date}T${event.end_time}`) >= new Date())
  const firstName = user.full_name.split(' ')[0]
  const isOfficer = user.role === 'officer'
  return (
    <section>
      <div className="page-heading heading-with-action">
        <div><div className="eyebrow">{new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' })}</div><h1>Good day, {firstName}<span className="wave">✳</span></h1><p>{isOfficer ? 'Here’s what’s happening with your organization.' : user.role === 'student' ? 'Here’s your activity at a glance.' : 'A clear view of your organization’s attendance.'}</p></div>
        {isOfficer && <button className="primary-button" onClick={onNewEvent}>＋ Create event</button>}
      </div>
      <div className="stat-grid">
        <StatCard label={user.role === 'student' ? 'Events attended' : 'Total events'} value={user.role === 'student' ? presentCount : events.length} detail={user.role === 'student' ? 'Your check-ins to date' : 'Across your organization'} icon="▦" tone="green" />
        <StatCard label={user.role === 'student' ? 'Attendance rate' : 'Check-ins recorded'} value={user.role === 'student' ? `${attendance.length ? Math.round((presentCount / attendance.length) * 100) : 0}%` : attendance.length} detail={user.role === 'student' ? `${attendance.length} event records` : 'Includes all event records'} icon="◷" tone="blue" />
        <StatCard label={user.role === 'student' ? 'Outstanding fines' : 'Unpaid fines'} value={money(unpaidTotal)} detail={user.role === 'student' ? `${fines.filter((fine) => fine.payment_status === 'unpaid').length} awaiting payment` : 'From processed absences'} icon="＄" tone="amber" />
        <StatCard label="Upcoming events" value={upcoming.length} detail="On the organization calendar" icon="⌑" tone="purple" />
      </div>
      <div className="overview-grid">
        <div className="panel upcoming-panel">
          <div className="panel-heading"><div><div className="eyebrow">MARK YOUR CALENDAR</div><h2>{user.role === 'student' ? 'Coming up' : 'Upcoming events'}</h2></div><button className="text-button" onClick={() => onNavigate(user.role === 'student' ? 'my-attendance' : 'events')}>All events <span>→</span></button></div>
          {upcoming.length ? <div className="event-list">{upcoming.slice(0, 4).map((event) => <EventRow key={event.id} event={event} />)}</div> : <EmptyState title="Nothing on the calendar yet" detail="New events from your organization will show up here." />}
        </div>
        <div className="panel quick-panel">
          <div className="eyebrow">QUICK ACCESS</div><h2>Your workspace</h2><p>Jump right back into what you need.</p>
          <div className="quick-links">
            {isOfficer && <button onClick={() => onNavigate('scanner')}><span className="quick-icon mint">⌗</span><span><b>Scan a student</b><small>Record an event check-in</small></span><i>→</i></button>}
            <button onClick={() => onNavigate(user.role === 'student' ? 'my-attendance' : 'attendance')}><span className="quick-icon blue">◷</span><span><b>{user.role === 'student' ? 'My attendance' : 'Attendance reports'}</b><small>{user.role === 'student' ? 'See your check-in history' : 'Review event records'}</small></span><i>→</i></button>
            <button onClick={() => onNavigate(user.role === 'student' ? 'my-fines' : 'fines')}><span className="quick-icon peach">＄</span><span><b>{user.role === 'student' ? 'My fines' : 'Manage fines'}</b><small>{user.role === 'student' ? 'See payments and balances' : 'Review fine records'}</small></span><i>→</i></button>
          </div>
        </div>
      </div>
      <div className="bottom-note"><span>✳</span><p><strong>Every check-in tells a story.</strong> Keep your community connected—one event at a time.</p><button onClick={() => onNavigate(user.role === 'student' ? 'my-qr' : 'events')}>{user.role === 'student' ? 'View my QR' : 'Explore events'} →</button></div>
    </section>
  )
}

function StatCard({ label, value, detail, icon, tone }) {
  return <div className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-detail">{detail}</div><span className={`stat-corner ${tone}`} /></div>
}

function EventRow({ event }) {
  return <div className="event-row"><div className="date-tile"><b>{new Date(`${event.event_date}T00:00:00`).toLocaleDateString('en', { day: '2-digit' })}</b><span>{new Date(`${event.event_date}T00:00:00`).toLocaleDateString('en', { month: 'short' }).toUpperCase()}</span></div><div className="event-row-copy"><strong>{event.event_name}</strong><span>{timeLabel(event.start_time)} – {timeLabel(event.end_time)} <i>·</i> {event.venue}</span></div><span className="event-arrow">↗</span></div>
}

function EventsPage({ role, events, attendance, fines, onNew, onEdit, onDelete, onNavigate, onProcessFines }) {
  const canEdit = role === 'officer'
  const [query, setQuery] = useState('')
  const filtered = events.filter((event) => `${event.event_name} ${event.venue}`.toLowerCase().includes(query.toLowerCase()))
  return (
    <section>
      <div className="page-heading heading-with-action"><div><div className="eyebrow">YOUR ORGANIZATION</div><h1>Events</h1><p>Every gathering, all in one place.</p></div>{canEdit && <button className="primary-button" onClick={onNew}>＋ Create event</button>}</div>
      <div className="toolbar"><div className="search-field"><span>⌕</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search events or venue" /></div><div className="toolbar-count">{filtered.length} {filtered.length === 1 ? 'event' : 'events'}</div></div>
      <div className="event-card-grid">
        {filtered.map((event) => {
          const eventAttendance = attendance.filter((record) => Number(record.event_id) === Number(event.id))
          const eventFines = fines.filter((fine) => Number(fine.event_id) === Number(event.id))
          const eventStatus = getEventStatus(event)
          const eventEnded = eventStatus === 'completed'
          return <article className="event-card" key={event.id}>
            <div className="event-card-top"><div className="event-date-chip"><span>{new Date(`${event.event_date}T00:00:00`).toLocaleDateString('en', { month: 'short' }).toUpperCase()}</span><strong>{new Date(`${event.event_date}T00:00:00`).toLocaleDateString('en', { day: '2-digit' })}</strong></div><span className={`event-status ${eventStatus}`}><i />{getEventStatusLabel(eventStatus)}</span></div>
            <h2>{event.event_name}</h2><p className="event-description">{event.description || 'No event description provided.'}</p>
            <div className="event-meta"><span>◷ &nbsp;{timeLabel(event.start_time)} – {timeLabel(event.end_time)}</span><span>⌖ &nbsp;{event.venue}</span></div>
            <div className="event-card-footer"><div className="event-mini-stats"><span><b>{eventAttendance.length}</b> checked in</span><span><b>{eventFines.length}</b> fines</span></div><button className="more-button" onClick={() => onNavigate(role === 'student' ? 'my-attendance' : 'attendance')} title="View report">↗</button></div>
            {canEdit && <div className="event-card-actions"><button onClick={() => onProcessFines(event.id)} disabled={!eventEnded} title={!eventEnded ? 'Fines can be processed after the event ends' : 'Process absence fines'}>Process absences</button><button onClick={() => onEdit(event)}>Edit</button><button className="delete-action" onClick={() => onDelete(event)}>Delete</button></div>}
          </article>
        })}
      </div>
      {!filtered.length && <EmptyState title={query ? 'No matching events' : 'No events yet'} detail={query ? 'Try another search.' : 'Create your first event to get things started.'} />}
    </section>
  )
}

function getEventStatus(event) {
  const now = new Date()
  const startsAt = new Date(`${event.event_date}T${event.start_time}`)
  const endsAt = new Date(`${event.event_date}T${event.end_time}`)
  if (now < startsAt) return 'upcoming'
  if (now <= endsAt) return 'in-progress'
  return 'completed'
}

function getEventStatusLabel(status) {
  if (status === 'in-progress') return 'In progress'
  return status === 'upcoming' ? 'Upcoming' : 'Completed'
}

function isEventEnded(event) {
  return new Date(`${event.event_date}T${event.end_time}`) < new Date()
}

function ScannerPage({ events, activeEvent, setActiveEvent, onCheckIn, onManualCheckIn, attendance }) {
  const [manualToken, setManualToken] = useState('')
  const [manualStudentNo, setManualStudentNo] = useState('')
  const [scanError, setScanError] = useState('')
  const [scanNotice, setScanNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const active = events.find((event) => String(event.id) === String(activeEvent))
  async function submitToken(token) {
    if (submitting) return
    setSubmitting(true)
    setScanError('')
    setScanNotice('')
    try {
      await onCheckIn(token.trim())
      setScanNotice('Student checked in. Ready for the next scan.')
      setManualToken('')
    } catch (e) {
      setScanError(e.message)
    } finally {
      setSubmitting(false)
    }
  }
  async function submitStudentNo(event) {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setScanError('')
    setScanNotice('')
    try {
      const result = await onManualCheckIn(manualStudentNo.trim())
      setScanNotice(`${result.student.full_name} checked in${result.status === 'late' ? ' late' : ''}.`)
      setManualStudentNo('')
    } catch (e) {
      setScanError(e.message)
    } finally {
      setSubmitting(false)
    }
  }
  return (
    <section>
      <div className="page-heading"><div><div className="eyebrow">OFFICER TOOLS</div><h1>QR scanner</h1><p>Scan a student’s code or use their student number if scanning fails.</p></div></div>
      <div className="scanner-layout">
        <div className="panel scanner-panel">
          <div className="scanner-toolbar"><label htmlFor="scan-event">CHECKING IN TO</label><select id="scan-event" value={activeEvent} onChange={(e) => setActiveEvent(e.target.value)}><option value="">Choose an event</option>{events.map((event) => <option key={event.id} value={event.id}>{event.event_name} · {dateLabel(event.event_date)}</option>)}</select></div>
          {active && <div className="scan-event-summary"><span className="scan-calendar">▦</span><div><b>{active.event_name}</b><span>{dateLabel(active.event_date)} · {timeLabel(active.start_time)} – {timeLabel(active.end_time)}</span></div></div>}
          <CameraScanner enabled={!!activeEvent} onScan={submitToken} />
          {scanError && <div className="scan-feedback error-feedback">{scanError}</div>}
          {scanNotice && <div className="scan-feedback success-feedback">✓ &nbsp;{scanNotice}</div>}
          <div className="manual-scan"><div><b>Enter QR code manually</b><span>For cameras that aren’t available</span></div><form onSubmit={(e) => { e.preventDefault(); submitToken(manualToken) }}><input value={manualToken} onChange={(e) => setManualToken(e.target.value)} placeholder="Paste student QR code" aria-label="Student QR code" /><button className="primary-button" disabled={submitting || !manualToken.trim()}>Check in</button></form></div>
          <div className="manual-scan"><div><b>Can’t scan the student’s QR?</b><span>Enter their student number instead. Confirm it matches the student’s ID.</span></div><form onSubmit={submitStudentNo}><input value={manualStudentNo} onChange={(e) => setManualStudentNo(e.target.value)} placeholder="Student number" aria-label="Student number" maxLength={30} autoComplete="off" required /><button className="primary-button" disabled={submitting || !activeEvent || !manualStudentNo.trim()}>Manual check-in</button></form></div>
        </div>
        <aside className="panel scan-side-panel"><div className="eyebrow">EVENT CHECK-INS</div><div className="scan-count">{active ? attendance.filter((record) => Number(record.event_id) === Number(active.id) && record.status !== 'absent').length : 0}<span>students checked in</span></div><div className="scan-rule"><span>01</span><p>Check-in is accepted only during the scheduled event.</p></div><div className="scan-rule"><span>02</span><p>Each student can check in once per event.</p></div><div className="scan-rule"><span>03</span><p>Arrivals more than 15 minutes after the start are marked late.</p></div><div className="privacy-note">For manual check-in, verify the student number against the student’s ID.</div></aside>
      </div>
    </section>
  )
}

function CameraScanner({ enabled, onScan }) {
  const videoRef = useRef(null)
  const onScanRef = useRef(onScan)
  const lastScannedRef = useRef('')
  const [cameraError, setCameraError] = useState('')
  const [cameraReady, setCameraReady] = useState(false)
  const [unsupported, setUnsupported] = useState(false)

  onScanRef.current = onScan

  useEffect(() => {
    if (!enabled) return undefined
    let active = true
    let stream
    let interval
    lastScannedRef.current = ''
    setCameraError('')
    setCameraReady(false)
    setUnsupported(false)
    async function startCamera() {
      if (!('BarcodeDetector' in window)) {
        setUnsupported(true)
        return
      }
      try {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] })
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
        if (!active) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        videoRef.current.srcObject = stream
        await videoRef.current.play()
        setCameraReady(true)
        interval = window.setInterval(async () => {
          if (!active || !videoRef.current || videoRef.current.readyState < 2) return
          try {
            const codes = await detector.detect(videoRef.current)
            const value = codes[0]?.rawValue
            if (value && value !== lastScannedRef.current) {
              lastScannedRef.current = value
              onScanRef.current(value)
            } else if (!value) {
              lastScannedRef.current = ''
            }
          } catch (e) {
            setCameraError('Could not read the QR code. Try adjusting the camera.')
          }
        }, 500)
      } catch (e) {
        setCameraError(e.name === 'NotAllowedError' ? 'Allow camera access to scan student QR codes.' : 'Camera unavailable. Enter the QR code manually instead.')
      }
    }
    startCamera()
    return () => {
      active = false
      if (interval) window.clearInterval(interval)
      stream?.getTracks().forEach((track) => track.stop())
      setCameraReady(false)
    }
  }, [enabled])

  return (
    <div className="camera-frame">
      <video ref={videoRef} className={cameraReady ? 'camera-video visible' : 'camera-video'} muted playsInline />
      {!cameraReady && <div className="camera-placeholder"><div className="camera-icon">⌗</div><strong>{unsupported ? 'Camera scanning isn’t supported here' : enabled ? 'Starting your camera…' : 'Choose an event to start scanning'}</strong><span>{unsupported ? 'Use the manual QR entry below or open this page in a supported browser.' : 'Point the camera at a student’s QR code.'}</span></div>}
      {cameraReady && <div className="scan-frame"><span /><span /><span /><span /><i /></div>}
      {cameraError && <div className="camera-error">{cameraError}</div>}
      {cameraReady && <div className="camera-label"><span className="live-dot" /> CAMERA ACTIVE</div>}
    </div>
  )
}

function AttendancePage({ role, records, events, onUpdate, onDelete }) {
  const [eventFilter, setEventFilter] = useState('all')
  const [query, setQuery] = useState('')
  const visible = records.filter((record) => (eventFilter === 'all' || String(record.event_id) === eventFilter)
    && `${record.full_name} ${record.student_no} ${record.event_name}`.toLowerCase().includes(query.toLowerCase()))
  const totalPresent = visible.filter((record) => record.status === 'present' || record.status === 'late').length
  return (
    <section>
      <div className="page-heading"><div><div className="eyebrow">{role === 'adviser' ? 'ADVISER VIEW · READ ONLY' : 'RECORDS & REPORTS'}</div><h1>{role === 'adviser' ? 'Attendance reports' : 'Attendance'}</h1><p>{role === 'student' ? 'Your event check-ins, all together.' : 'A complete record of every student check-in.'}</p></div></div>
      <div className="report-summary"><div><span className="summary-icon mint">◷</span><div><b>{visible.length}</b><span>attendance records</span></div></div><div><span className="summary-icon blue">✓</span><div><b>{totalPresent}</b><span>present or late</span></div></div><div><span className="summary-icon peach">—</span><div><b>{visible.filter((record) => record.status === 'absent').length}</b><span>absent</span></div></div></div>
      <div className="panel table-panel">
        <div className="table-toolbar"><div className="search-field"><span>⌕</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search students or events" /></div><select value={eventFilter} onChange={(e) => setEventFilter(e.target.value)}><option value="all">All events</option>{events.map((event) => <option key={event.id} value={event.id}>{event.event_name}</option>)}</select></div>
        <AttendanceTable records={visible} canEdit={role === 'officer'} onUpdate={onUpdate} onDelete={onDelete} />
      </div>
    </section>
  )
}

function AttendanceTable({ records, canEdit, onUpdate, onDelete }) {
  return <div className="table-scroll"><table><thead><tr><th>STUDENT</th><th>EVENT</th><th>CHECK-IN</th><th>STATUS</th>{canEdit && <th className="actions-heading">ACTIONS</th>}</tr></thead><tbody>
    {records.map((record) => <tr key={record.id}><td><div className="student-cell"><div className="avatar table-avatar">{record.full_name?.split(' ').map((part) => part[0]).slice(0, 2).join('')}</div><div><b>{record.full_name}</b><span>{record.student_no || `Student #${record.student_id}`}</span></div></div></td><td>{record.event_name}<small className="table-subtext">{dateLabel(record.event_date)}</small></td><td>{record.check_in_time ? new Date(record.check_in_time.replace(' ', 'T')).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' }) : '—'}</td><td>{canEdit ? <select className={`status-select ${record.status}`} value={record.status} onChange={(e) => onUpdate(record, e.target.value)} aria-label={`Set ${record.full_name} attendance status`}><option value="present">Present</option><option value="late">Late</option><option value="absent">Absent</option></select> : <StatusBadge status={record.status} />}</td>{canEdit && <td><button className="table-delete" title="Delete attendance" aria-label={`Delete ${record.full_name}'s attendance`} onClick={() => onDelete(record)}>×</button></td>}</tr>)}
    {!records.length && <tr><td colSpan={canEdit ? 5 : 4}><EmptyState title="No attendance records" detail="Records will show here once students check in." /></td></tr>}
  </tbody></table></div>
}

function FinesPage({ role, fines, events, activeEvent, setActiveEvent, onProcess, onUpdate, onDelete }) {
  const canEdit = role === 'officer'
  const [query, setQuery] = useState('')
  const visible = fines.filter((fine) => `${fine.full_name} ${fine.student_no} ${fine.event_name} ${fine.reason}`.toLowerCase().includes(query.toLowerCase()))
  const unpaid = visible.filter((fine) => fine.payment_status === 'unpaid').reduce((sum, fine) => sum + Number(fine.amount), 0)
  return (
    <section>
      <div className="page-heading heading-with-action"><div><div className="eyebrow">{role === 'adviser' ? 'ADVISER VIEW · READ ONLY' : 'PAYMENTS & ABSENCES'}</div><h1>{role === 'student' ? 'My fines' : 'Fine records'}</h1><p>{role === 'student' ? 'Review your outstanding balance and payment status.' : 'Absence fines are calculated after an event ends.'}</p></div>
        {canEdit && <div className="fine-actions"><select value={activeEvent} onChange={(e) => setActiveEvent(e.target.value)}><option value="">Choose an event</option>{events.map((event) => <option key={event.id} value={event.id}>{event.event_name}</option>)}</select><button className="primary-button" onClick={() => activeEvent && onProcess(activeEvent)} disabled={!activeEvent || !isEventEnded(events.find((event) => String(event.id) === String(activeEvent)) || {})}>Process absences</button></div>}
      </div>
      <div className="report-summary fine-summary"><div><span className="summary-icon peach">＄</span><div><b>{money(unpaid)}</b><span>unpaid balance</span></div></div><div><span className="summary-icon mint">◷</span><div><b>{visible.filter((fine) => fine.payment_status === 'unpaid').length}</b><span>unpaid fines</span></div></div><div><span className="summary-icon blue">✓</span><div><b>{visible.filter((fine) => fine.payment_status === 'paid').length}</b><span>paid fines</span></div></div></div>
      <div className="panel table-panel"><div className="table-toolbar"><div className="search-field"><span>⌕</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search students or reasons" /></div><span className="toolbar-count">{visible.length} records</span></div>
        <FineTable fines={visible} canEdit={canEdit} onUpdate={onUpdate} onDelete={onDelete} />
      </div>
    </section>
  )
}

function FineTable({ fines, canEdit, onUpdate, onDelete }) {
  return <div className="table-scroll"><table><thead><tr><th>STUDENT</th><th>EVENT / REASON</th><th>AMOUNT</th><th>PAYMENT</th>{canEdit && <th className="actions-heading">ACTIONS</th>}</tr></thead><tbody>
    {fines.map((fine) => <tr key={fine.id}><td><div className="student-cell"><div className="avatar table-avatar">{fine.full_name?.split(' ').map((part) => part[0]).slice(0, 2).join('')}</div><div><b>{fine.full_name}</b><span>{fine.student_no || `Student #${fine.student_id}`}</span></div></div></td><td>{fine.event_name}<small className="table-subtext">{fine.reason}</small></td><td><b>{money(fine.amount)}</b></td><td>{canEdit ? <select className={`status-select ${fine.payment_status}`} value={fine.payment_status} onChange={(e) => onUpdate(fine, e.target.value)} aria-label={`Set fine payment status for ${fine.full_name}`}><option value="unpaid">Unpaid</option><option value="paid">Paid</option><option value="waived">Waived</option></select> : <StatusBadge status={fine.payment_status} />}</td>{canEdit && <td><button className="table-delete" title="Delete fine" aria-label={`Delete fine for ${fine.full_name}`} onClick={() => onDelete(fine)}>×</button></td>}</tr>)}
    {!fines.length && <tr><td colSpan={canEdit ? 5 : 4}><EmptyState title="No fine records" detail="Fine records will appear here after absences are processed." /></td></tr>}
  </tbody></table></div>
}

function StudentAttendance({ records }) {
  return <section><div className="page-heading"><div><div className="eyebrow">YOUR CAMPUS ACTIVITY</div><h1>My attendance</h1><p>Your check-ins and event history.</p></div></div><div className="panel table-panel"><AttendanceTable records={records} canEdit={false} /></div></section>
}

function StudentFines({ fines, unpaidTotal }) {
  return <section><div className="page-heading"><div><div className="eyebrow">PAYMENTS & ABSENCES</div><h1>My fines</h1><p>Keep track of your payments and outstanding balance.</p></div></div><div className="student-balance"><div><span>YOUR OUTSTANDING BALANCE</span><b>{money(unpaidTotal)}</b><small>{fines.filter((fine) => fine.payment_status === 'unpaid').length} unpaid record(s)</small></div><div className="balance-mark">＄</div></div><div className="panel table-panel"><FineTable fines={fines} canEdit={false} /></div></section>
}

function StudentQr({ user }) {
  return <section><div className="page-heading"><div><div className="eyebrow">YOUR PERSONAL CHECK-IN</div><h1>My QR code</h1><p>Show this code to an officer when you arrive at an event.</p></div></div><div className="qr-layout"><div className="qr-card"><div className="qr-card-head"><div className="brand-mark small-mark">O</div><div><strong>ORGSCAN PASS</strong><span>STUDENT ATTENDANCE ID</span></div><span className="qr-active"><i /> ACTIVE</span></div><div className="qr-code-wrap">{user.qr_token ? <QRCodeCanvas value={user.qr_token} size={220} level="H" includeMargin /> : <div className="qr-missing">QR code unavailable. Please contact an officer.</div>}</div><div className="qr-student-info"><div className="avatar qr-avatar">{user.full_name?.split(' ').map((part) => part[0]).slice(0, 2).join('')}</div><div><strong>{user.full_name}</strong><span>{user.student_no || user.username}</span></div></div><div className="qr-card-footer"><span>Show this pass at check-in</span><span>ORGSCAN · {new Date().getFullYear()}</span></div></div><div className="qr-help"><div className="eyebrow">HOW TO USE IT</div><h2>Ready when you are.</h2><div className="qr-step"><span>01</span><p>Open your QR pass before arriving at an event.</p></div><div className="qr-step"><span>02</span><p>Show the code to your organization’s officer.</p></div><div className="qr-step"><span>03</span><p>Check in during the event’s scheduled time.</p></div><div className="privacy-note">Your QR code is unique to your student account. Don’t share it with others.</div></div></div></section>
}

function StatusBadge({ status }) {
  const labels = { present: 'Present', late: 'Late', absent: 'Absent', paid: 'Paid', unpaid: 'Unpaid', waived: 'Waived' }
  return <span className={`status-badge ${status}`}><i />{labels[status] || status}</span>
}

function EventModal({ event, onClose, onSave }) {
  const [form, setForm] = useState(event)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  function change(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }
  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSave(form)
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }
  return <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}><section className="event-modal" role="dialog" aria-modal="true" aria-labelledby="event-modal-title"><div className="modal-header"><div><div className="eyebrow">{event.id ? 'UPDATE YOUR EVENT' : 'MAKE IT HAPPEN'}</div><h2 id="event-modal-title">{event.id ? 'Edit event' : 'Create an event'}</h2></div><button className="modal-close" onClick={onClose} aria-label="Close dialog">×</button></div>
    {error && <div className="alert alert-error" role="alert"><span>!</span>{error}</div>}
    <form onSubmit={submit} className="event-form"><label>Event name<input autoFocus maxLength="150" value={form.event_name || ''} onChange={(e) => change('event_name', e.target.value)} placeholder="e.g. General Org Assembly" required /></label><label>Description <span className="optional">OPTIONAL</span><textarea rows="3" value={form.description || ''} onChange={(e) => change('description', e.target.value)} placeholder="What should students know?" /></label><div className="form-row"><label>Event date<input type="date" value={String(form.event_date || '').slice(0, 10)} onChange={(e) => change('event_date', e.target.value)} required /></label><label>Venue<input maxLength="150" value={form.venue || ''} onChange={(e) => change('venue', e.target.value)} placeholder="e.g. Main Auditorium" required /></label></div><div className="form-row"><label>Starts at<input type="time" value={String(form.start_time || '').slice(0, 5)} onChange={(e) => change('start_time', e.target.value)} required /></label><label>Ends at<input type="time" value={String(form.end_time || '').slice(0, 5)} onChange={(e) => change('end_time', e.target.value)} required /></label></div><p className="modal-hint">Student check-in will only be available during this event’s schedule.</p><div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={saving}>{saving ? 'Saving…' : event.id ? 'Save changes' : 'Create event'}</button></div></form>
  </section></div>
}

function EmptyState({ title, detail }) {
  return <div className="empty-state"><div className="empty-mark">○</div><strong>{title}</strong><span>{detail}</span></div>
}
