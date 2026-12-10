import { ChevronDown, Menu, Shield } from 'lucide-react';
import { Link } from 'react-router-dom';
import NotificationBell from '../NotificationBell';
import WidgetErrorBoundary from '../WidgetErrorBoundary';
import { useAuth } from '../../context/AuthContext';
import { isAdminRole, isModeratorOnly } from '../../utils/roles';

/**
 * @param {object} props
 * @param {object} props.learner
 * @param {string} [props.title] - overrides the dashboard greeting
 * @param {string} [props.subtitle]
 * @param {() => void} props.onOpenMenu
 * @param {() => void} [props.onOpenProfile] - opens the profile panel
 */
export default function StitchTopbar({ learner, title, subtitle, onOpenMenu, onOpenProfile }) {
  // As the old header: staff reach their portal from the learner pages.
  // Outside an AuthProvider (isolated renders) the bell and portal link are simply absent.
  let auth = null;
  try {
    auth = useAuth();
  } catch {
    auth = null;
  }
  const role = auth?.role;
  const showAdminLink = Boolean(auth?.user) && isAdminRole(role) && !auth?.isGuest;
  const moderator = isModeratorOnly(role);
  return (
    <header className="sh-header">
      <span className="sh-header-logo">
        <img alt="Iron Lady" src="/logo.png" />
      </span>

      <button
        type="button"
        className="sh-menu-btn"
        aria-label="Open menu"
        aria-expanded="false"
        onClick={onOpenMenu}
      >
        <Menu size={22} strokeWidth={2} aria-hidden />
      </button>

      {/* The greeting is the dashboard's line, not every page's. Settings said
          "here's what happened with your learning system" above a password
          form. */}
      <div className="sh-greeting">
        <h1>{title || `Welcome, ${learner.displayName}`}</h1>
        {subtitle === '' ? null : (
          <p className="sh-subline">
            {subtitle || "Here's what happened with your learning system"}
          </p>
        )}
      </div>

      <div className="sh-header-actions">
        {showAdminLink && (
          <Link
            to={moderator ? '/cx/home' : '/portal'}
            className="sh-admin-link"
            aria-label={moderator ? 'CX portal' : 'Admin portal'}
          >
            <Shield size={15} strokeWidth={2} aria-hidden />
            <span>{moderator ? 'CX' : 'Admin'}</span>
          </Link>
        )}
        {/* The real bell: events, tickets, announcements and reviews, as on the old header. */}
        {auth ? (
          <WidgetErrorBoundary name="NotificationBell">
            <NotificationBell triggerClassName="sh-bell" />
          </WidgetErrorBoundary>
        ) : null}

        <span className="sh-header-rule" aria-hidden="true" />

        <button
          type="button"
          className="sh-profile"
          aria-label="Your profile"
          aria-haspopup="dialog"
          onClick={onOpenProfile}
        >
          <span className="sh-avatar" aria-hidden>
            {learner.photoURL ? <img src={learner.photoURL} alt="" /> : learner.initial}
          </span>
          <span className="sh-profile-meta">
            <span className="sh-profile-row">
              <span className="sh-profile-name">{learner.displayName}</span>
              <ChevronDown size={12} strokeWidth={2} aria-hidden />
            </span>
            <span className="sh-profile-role">{learner.roleLabel}</span>
          </span>
        </button>
      </div>
    </header>
  );
}
