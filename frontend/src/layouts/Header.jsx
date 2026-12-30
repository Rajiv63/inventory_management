import React, { useState, useEffect, useRef } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import {
  Menu,
  Search,
  Sun,
  Moon,
  Bell,
  CheckCheck,
  ExternalLink,
  ChevronRight
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { searchService, notificationService } from '../services/commonServices';
import { formatDate } from '../utils/formatters';
import { Modal } from '../components/ui/Modal';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';

export function Header({ isCollapsed, onToggleSidebar }) {
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const searchRef = useRef(null);

  // Notification state
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const notifRef = useRef(null);
  const [selectedNotification, setSelectedNotification] = useState(null);
  const [isNotifModalOpen, setIsNotifModalOpen] = useState(false);

  // Debounced search
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await searchService.search(searchQuery.trim());
        setSearchResults(res);
        setShowSearchDropdown(true);
      } catch (err) {
        console.error('Search failed:', err);
      } finally {
        setIsSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Load notifications
  const loadNotifications = async () => {
    try {
      const res = await notificationService.getNotifications({ limit: 6 });
      setNotifications(res.items || []);
      setUnreadCount(res.unreadCount || 0);
    } catch (err) {
      console.error('Failed to load notifications:', err);
    }
  };

  useEffect(() => {
    loadNotifications();
    const interval = setInterval(loadNotifications, 45000); // 45s poll
    return () => clearInterval(interval);
  }, []);

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    } catch (err) {
      console.error('Failed to mark all as read:', err);
    }
  };

  const handleMarkOneRead = async (id) => {
    try {
      await notificationService.markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.error('Failed to mark notification as read:', err);
    }
  };

  const handleOpenNotification = (n) => {
    if (!n.is_read) {
      handleMarkOneRead(n.id);
    }
    setSelectedNotification(n);
    setShowNotifDropdown(false);
    setIsNotifModalOpen(true);
  };

  const handleNavigateToLink = (link) => {
    if (!link) return;
    setIsNotifModalOpen(false);
    setSelectedNotification(null);
    const targetRoute = link.startsWith('#') ? link.substring(1) : link;
    navigate(targetRoute);
  };

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowSearchDropdown(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifDropdown(false);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  // Format breadcrumbs from pathname
  const pathSegments = location.pathname.split('/').filter(Boolean);
  const breadcrumbTitle = pathSegments.length > 0
    ? pathSegments[pathSegments.length - 1].replace(/-/g, ' ').toUpperCase()
    : 'DASHBOARD';

  return (
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0.75rem 2rem',
        background: 'var(--bg-glass)',
        backdropFilter: 'blur(12px)',
        borderBottom: '1px solid var(--border-subtle)',
        position: 'sticky',
        top: 0,
        zIndex: 80,
        gap: '1rem'
      }}
    >
      {/* Left: Sidebar Toggle & Page Title */}
      <div className="d-flex align-center gap-3">
        <button
          className="btn-ghost btn-icon"
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar"
          title={isCollapsed ? 'Expand sidebar (Ctrl+B)' : 'Collapse sidebar (Ctrl+B)'}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '36px',
            height: '36px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface)',
            cursor: 'pointer'
          }}
        >
          <Menu size={18} />
        </button>
        <div>
          <h2 style={{ fontSize: '1.1rem', margin: 0, textTransform: 'capitalize' }}>
            {breadcrumbTitle}
          </h2>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            <span>Home</span> / <span>{breadcrumbTitle}</span>
          </div>
        </div>
      </div>

      {/* Center: Global Search Input */}
      <div ref={searchRef} style={{ position: 'relative', maxWidth: '420px', width: '100%' }}>
        <div style={{ position: 'relative' }}>
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)'
            }}
          />
          <input
            type="text"
            className="form-input"
            placeholder="Search products, batches, lots..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => searchResults && setShowSearchDropdown(true)}
            style={{ paddingLeft: '36px', borderRadius: 'var(--radius-full)' }}
          />
        </div>

        {/* Global Search Results Dropdown */}
        {showSearchDropdown && searchResults && (
          <div
            style={{
              position: 'absolute',
              top: 'calc(100% + 6px)',
              left: 0,
              right: 0,
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-glass)',
              borderRadius: 'var(--radius-md)',
              boxShadow: 'var(--shadow-lg)',
              maxHeight: '360px',
              overflowY: 'auto',
              padding: '0.5rem',
              zIndex: 100
            }}
          >
            {searchResults.products?.length === 0 &&
             searchResults.batches?.length === 0 &&
             searchResults.raw_materials?.length === 0 ? (
              <div className="p-4 text-center text-muted text-sm">No records found.</div>
            ) : (
              <>
                {searchResults.products?.length > 0 && (
                  <div>
                    <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', padding: '4px 8px' }}>
                      PRODUCTS
                    </div>
                    {searchResults.products.map((p) => (
                      <Link
                        key={p.id}
                        to={`/products`}
                        onClick={() => setShowSearchDropdown(false)}
                        className="d-flex justify-between align-center p-2 rounded text-sm hover:bg-hover"
                      >
                        <span className="font-semibold">{p.product_name}</span>
                        <span className="badge badge-emerald text-xs">{p.category}</span>
                      </Link>
                    ))}
                  </div>
                )}

                {searchResults.batches?.length > 0 && (
                  <div className="mt-2">
                    <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', padding: '4px 8px' }}>
                      BATCHES
                    </div>
                    {searchResults.batches.map((b) => (
                      <Link
                        key={b.id}
                        to="/production/batches"
                        onClick={() => setShowSearchDropdown(false)}
                        className="d-flex justify-between align-center p-2 rounded text-sm hover:bg-hover"
                      >
                        <span className="font-mono text-emerald">{b.batch_number}</span>
                        <span className="text-xs text-muted">{b.product_name}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Right Controls: Notifications & Theme Toggle */}
      <div className="d-flex align-center gap-2">
        {/* Notifications */}
        <div ref={notifRef} style={{ position: 'relative' }}>
          <button
            className="btn-ghost btn-icon"
            onClick={() => setShowNotifDropdown(!showNotifDropdown)}
            aria-label="Notifications"
            style={{ position: 'relative' }}
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: '2px',
                  right: '2px',
                  width: '18px',
                  height: '18px',
                  background: 'var(--accent-rose)',
                  color: '#fff',
                  borderRadius: '50%',
                  fontSize: '0.65rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {unreadCount}
              </span>
            )}
          </button>

          {showNotifDropdown && (
            <div
              style={{
                position: 'absolute',
                top: 'calc(100% + 8px)',
                right: 0,
                width: '350px',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-glass)',
                borderRadius: 'var(--radius-md)',
                boxShadow: 'var(--shadow-lg)',
                padding: '0.75rem',
                zIndex: 100
              }}
            >
              <div className="d-flex justify-between align-center mb-2 pb-2 border-b">
                <span className="font-bold text-sm">Notifications</span>
                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    className="btn-ghost text-xs text-emerald d-flex align-center gap-1"
                    style={{ padding: '2px 6px' }}
                  >
                    <CheckCheck size={14} /> Mark all read
                  </button>
                )}
              </div>

              <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                {notifications.length === 0 ? (
                  <div className="p-4 text-center text-muted text-xs">No notifications yet.</div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => handleOpenNotification(n)}
                      style={{
                        padding: '0.65rem 0.75rem',
                        borderRadius: 'var(--radius-sm)',
                        background: !n.is_read ? 'var(--bg-surface-elevated)' : 'transparent',
                        marginBottom: '0.4rem',
                        borderLeft: !n.is_read ? '3px solid var(--accent-emerald)' : '3px solid transparent',
                        borderTop: '1px solid var(--border-subtle)',
                        borderRight: '1px solid var(--border-subtle)',
                        borderBottom: '1px solid var(--border-subtle)',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = 'var(--bg-surface-hover, #f1f5f9)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = !n.is_read ? 'var(--bg-surface-elevated)' : 'transparent';
                      }}
                      title="Click to view details"
                    >
                      <div className="d-flex justify-between align-start gap-2 mb-1">
                        <span style={{ fontSize: '0.82rem', fontWeight: !n.is_read ? 700 : 600, color: 'var(--text-primary)', lineHeight: 1.3 }}>
                          {n.title}
                        </span>
                        <span className="text-muted text-xs" style={{ whiteSpace: 'nowrap', fontSize: '0.7rem' }}>
                          {formatDate(n.created_at)}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', margin: '0 0 0.35rem', lineHeight: 1.4 }}>
                        {n.message}
                      </p>
                      <div className="d-flex justify-between align-center" style={{ fontSize: '0.7rem', color: 'var(--accent-emerald)', fontWeight: 600 }}>
                        <span>View Details</span>
                        <ChevronRight size={13} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Theme Toggle */}
        <button
          className="btn-ghost btn-icon"
          onClick={toggleTheme}
          title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} Mode`}
          aria-label="Toggle Theme"
        >
          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
        </button>
      </div>

      {/* Notification Details Modal */}
      <Modal
        isOpen={isNotifModalOpen}
        onClose={() => {
          setIsNotifModalOpen(false);
          setSelectedNotification(null);
        }}
        title="Notification Details"
        maxWidth="520px"
      >
        {selectedNotification && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            <div className="d-flex justify-between align-center p-3 bg-surface-elevated rounded border">
              <div>
                <span className="text-muted text-xs font-semibold">CATEGORY</span>
                <div className="mt-1">
                  <Badge variant="badge-emerald">{selectedNotification.type || 'SYSTEM'}</Badge>
                </div>
              </div>
              <div className="text-right">
                <span className="text-muted text-xs font-semibold">TIMESTAMP</span>
                <div className="font-semibold text-xs mt-1" style={{ color: 'var(--text-primary)' }}>
                  {formatDate(selectedNotification.created_at)}
                </div>
              </div>
            </div>

            <div>
              <span className="text-muted text-xs font-semibold">TITLE</span>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: '0.25rem 0 0', color: 'var(--text-primary)', lineHeight: 1.4 }}>
                {selectedNotification.title}
              </h3>
            </div>

            <div>
              <span className="text-muted text-xs font-semibold">NOTIFICATION MESSAGE</span>
              <div
                style={{
                  padding: '0.85rem 1rem',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.86rem',
                  color: 'var(--text-primary)',
                  lineHeight: 1.6,
                  marginTop: '0.35rem'
                }}
              >
                {selectedNotification.message}
              </div>
            </div>

            <div className="d-flex justify-between align-center pt-3 mt-1 border-t">
              <Button
                variant="outline"
                onClick={() => {
                  setIsNotifModalOpen(false);
                  setSelectedNotification(null);
                }}
              >
                Close
              </Button>

              {selectedNotification.link && (
                <Button
                  variant="primary"
                  icon={ExternalLink}
                  onClick={() => handleNavigateToLink(selectedNotification.link)}
                >
                  Go to Related Page
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </header>
  );
}
