import React, { useEffect, useLayoutEffect, useState, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import './Header.scss';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { fetchCurrentUser, changeGuestName } from '../api/draftData';
import { fetchPendingBossBattleSubmissionCount } from '../api/users';
import SettingsModal from './SettingsModal';
import NotesEditor from './NotesEditor';
import NotesToolbar from './NotesToolbar';
import { scrollToTop } from '../utils/scroll';
import { applyPageZoom, DEFAULT_PAGE_ZOOM, getNextPageZoom, getStoredPageZoom, PAGE_ZOOM_LEVELS, storePageZoom } from '../utils/pageZoom';
import { getAvatarUrl, onAvatarError } from '../utils/user';
import { useUserNotes } from '../utils/userNotes';

const navButtons = [
  { label: "Leaderboard", link: "/Leaderboard" },
  { label: "Stats", link: "/Stats" },
  { label: "FAQ", link: "/FAQ" },
];

function Header() {
  const location = useLocation();
  const navigate = useNavigate();
  const isAuctionPage =
    location.pathname === '/Auction' ||
    location.pathname === '/Draft1v1' ||
    location.pathname === '/BoosterDraft';
  const isEmulatorPage = location.pathname.startsWith('/Emulator');
  const linkTarget = (isAuctionPage || isEmulatorPage) ? '_blank' : undefined;
  const linkRel = (isAuctionPage || isEmulatorPage) ? 'noopener noreferrer' : undefined;

  const HEADER_PINNED_KEY = 'header_pinned';
  const HEADER_PINNED_EVENT = 'header-pinned-changed';

  const handleLogoClick = () => {
    scrollToTop();
  };

  useEffect(() => {
    const savedColor = localStorage.getItem('eb-primary-color') || '#7CB946';
    document.documentElement.style.setProperty('--eb-primary', savedColor);
  }, []);

  type UserState = Awaited<ReturnType<typeof fetchCurrentUser>>;
  const queryClient = useQueryClient();
  // Keep the current user in the shared query cache. The cache survives route
  // changes, so a freshly mounted Header sees the logged-in user on its very
  // first render instead of briefly rendering as logged out and recalculating
  // the automatic page zoom (which visibly rescaled the stats tab row).
  const { data: currentUser } = useQuery<UserState>({
    queryKey: ['current-user'],
    queryFn: fetchCurrentUser,
    staleTime: 5 * 60_000,
  });
  const user: UserState | null = currentUser?.user_id && currentUser.username ? currentUser : null;
  const [avatarVersion, setAvatarVersion] = useState(0);
  useEffect(() => {
    const refreshAvatar = (event: Event) => {
      if ((event as CustomEvent<string>).detail === user?.user_id) {
        setAvatarVersion((version) => version + 1);
      }
    };
    window.addEventListener('avatar-updated', refreshAvatar);
    return () => window.removeEventListener('avatar-updated', refreshAvatar);
  }, [user?.user_id]);
  const [showNameModal, setShowNameModal] = useState(false);
  const [newGuestName, setNewGuestName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [changingName, setChangingName] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [pageZoom, setPageZoom] = useState<number>(() => getStoredPageZoom() ?? DEFAULT_PAGE_ZOOM);
  const automaticZoom = useRef(getStoredPageZoom() === null);
  const headerRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    applyPageZoom(pageZoom);
  }, [pageZoom]);
  const { notes, fontSize, setNotes, setFontSize } = useUserNotes(user?.user_id ?? null);
  const notesEditorRef = useRef<HTMLDivElement>(null);

  const [modalPos, setModalPos] = useState({ x: 0, y: 0 });
  const [modalSize, setModalSize] = useState({ width: 560, height: 640 });
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

  const [isHeaderPinned, setIsHeaderPinned] = useState<boolean>(() => {
    if (typeof window === 'undefined') {
      return true;
    }
    return localStorage.getItem(HEADER_PINNED_KEY) !== 'false';
  });

  useEffect(() => {
    const handleHeaderPinnedChanged = (event: Event) => {
      const customEvent = event as CustomEvent<boolean>;
      if (typeof customEvent.detail === 'boolean') {
        setIsHeaderPinned(customEvent.detail);
      }
    };

    window.addEventListener(HEADER_PINNED_EVENT, handleHeaderPinnedChanged as EventListener);

    return () => {
      window.removeEventListener(HEADER_PINNED_EVENT, handleHeaderPinnedChanged as EventListener);
    };
  }, []);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [pendingSubmissionCount, setPendingSubmissionCount] = useState(0);

  const isAdminUser =
    !!user &&
    ((user.roles ?? []).some((role) => role.role_name === 'Website Dev') ||
      user.username === 'franklynathan' ||
      user.username === 'jage04' ||
      user.username === 'Jason' ||
      user.username === 'mfrazz' ||
      user.username === 'jpfrazz');

  useLayoutEffect(() => {
    const updateDefault = () => {
      if (!automaticZoom.current) return;
      const zoom = getDefaultPageZoom();
      applyPageZoom(zoom);
      setPageZoom(zoom);
    };
    const logo = headerRef.current?.querySelector('.logoImg');
    updateDefault();
    window.addEventListener('resize', updateDefault);
    logo?.addEventListener('load', updateDefault);
    return () => {
      window.removeEventListener('resize', updateDefault);
      logo?.removeEventListener('load', updateDefault);
    };
  }, [user, isAdminUser]);

  useEffect(() => {
    if (!isAdminUser) {
      setPendingSubmissionCount(0);
      return;
    }
    let cancelled = false;
    const refresh = async () => {
      try {
        const count = await fetchPendingBossBattleSubmissionCount();
        if (!cancelled) setPendingSubmissionCount(count);
      } catch {
        if (!cancelled) setPendingSubmissionCount(0);
      }
    };
    refresh();
    const interval = setInterval(refresh, 20000);
    const onVisibility = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isAdminUser]);

  useEffect(() => {
    if (user?.user_id) {
      const savedPos = localStorage.getItem(`user_notes_pos_${user.user_id}`);
      if (savedPos) {
        try {
          setModalPos(JSON.parse(savedPos));
        } catch (e) {
          console.error("Error loading notes position:", e);
        }
      }

      const savedSize = localStorage.getItem(`user_notes_size_${user.user_id}`);
      if (savedSize) {
        try {
          setModalSize(JSON.parse(savedSize));
        } catch (e) {
          console.error("Error loading notes size:", e);
        }
      }
    }
  }, [user?.user_id]);

  useEffect(() => {
    if (user?.user_id && (modalPos.x !== 0 || modalPos.y !== 0)) {
      localStorage.setItem(`user_notes_pos_${user.user_id}`, JSON.stringify(modalPos));
    }
  }, [modalPos, user?.user_id]);

  useEffect(() => {
    if (user?.user_id) {
      localStorage.setItem(`user_notes_size_${user.user_id}`, JSON.stringify(modalSize));
    }
  }, [modalSize, user?.user_id]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const notesHotkey = localStorage.getItem('eb-notes-hotkey') || 'n';
      if (e.key.toLowerCase() === notesHotkey.toLowerCase()) {
        // Only trigger if user is logged in via Discord (not a guest)
        if (!user || user.is_guest) return;
        
        // Prevent opening if the user is currently typing in a form field or chat
        const activeElement = document.activeElement;
        const isTyping =
          activeElement instanceof HTMLInputElement ||
          activeElement instanceof HTMLTextAreaElement ||
          (activeElement as HTMLElement)?.isContentEditable;

        if (!isTyping) {
          setShowNotes(prev => !prev);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [user]);

  useEffect(() => {
    if (showNotes && modalPos.x === 0 && modalPos.y === 0) {
      setModalPos({
        x: (window.innerWidth - modalSize.width) / 2,
        y: (window.innerHeight - modalSize.height) / 2,
      });
    }
  }, [showNotes, modalSize.width, modalSize.height, modalPos.x, modalPos.y]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        setModalPos({
          x: e.clientX - dragOffset.x,
          y: e.clientY - dragOffset.y
        });
      }
      if (isResizing) {
        setModalSize({
          width: Math.max(320, e.clientX - modalPos.x),
          height: Math.max(320, e.clientY - modalPos.y)
        });
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      setIsResizing(false);
    };

    if (isDragging || isResizing) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, isResizing, dragOffset, modalPos]);

  const toggleMobileMenu = () => {
    setIsMobileMenuOpen(prev => !prev);
  };

  const pageZoomFits = (zoom: number) => {
    const header = headerRef.current;
    if (!header) return false;

    // Don't write candidate zoom levels to the live document to measure them.
    // Changing --eb-page-zoom changes rem-based font sizes across the page, so
    // elements with broad CSS transitions animated through every candidate
    // (most visibly the stats tab chips, which ballooned and shrank on route
    // changes). The site is rem-based and the header is centered, so scaling
    // the already-measured rects by zoom / currentZoom gives the same answer
    // without ever changing what is rendered.
    const currentZoom = Number.parseFloat(document.documentElement.style.getPropertyValue('--eb-page-zoom')) || DEFAULT_PAGE_ZOOM;
    const scale = zoom / currentZoom;
    const viewportWidth = document.documentElement.clientWidth;
    // The header is `width: 100vw`, so its content is centered on innerWidth
    // (which includes a scrollbar) while the usable right edge is clientWidth.
    const centerX = window.innerWidth / 2;

    return Array.from(header.querySelectorAll('.logoLink, .logoImg, .nav > *, .userDropdownTrigger'))
      .filter((element) => element.getClientRects().length > 0)
      .every((element) => {
        const bounds = element.getBoundingClientRect();
        const left = centerX + (bounds.left - centerX) * scale;
        const right = centerX + (bounds.right - centerX) * scale;
        return left >= 0 && right <= viewportWidth;
      });
  };

  const getDefaultPageZoom = () => {
    if (window.matchMedia('(max-width: 1024px)').matches) return DEFAULT_PAGE_ZOOM;
    const largestFit = PAGE_ZOOM_LEVELS.reduce((largest, zoom, index) => pageZoomFits(zoom) ? index : largest, 0);
    return PAGE_ZOOM_LEVELS[Math.max(0, largestFit - 1)];
  };

  const setManualPageZoom = (zoom: number) => {
    automaticZoom.current = false;
    storePageZoom(zoom);
    setPageZoom(zoom);
  };

  const zoomInPage = () => {
    const nextZoom = getNextPageZoom(pageZoom, 'in');
    if (nextZoom !== pageZoom && pageZoomFits(nextZoom)) setManualPageZoom(nextZoom);
  };

  const zoomOutPage = () => {
    setManualPageZoom(getNextPageZoom(pageZoom, 'out'));
  };

  const resetPageZoom = () => {
    automaticZoom.current = true;
    storePageZoom(null);
    setPageZoom(getDefaultPageZoom());
  };

  const handleNavLinkClick = () => {
    setIsMobileMenuOpen(false);
  };

  const handleChangeName = async () => {
    setNameError(null);
    setChangingName(true);
    try {
      const namePart = newGuestName.replace(/^guest:/, '').trim();
      if (!namePart) throw new Error('Name cannot be empty');
      const updated = await changeGuestName(namePart);
      queryClient.setQueryData<UserState>(['current-user'], (prev) =>
        prev ? { ...prev, username: updated } : prev,
      );
      setShowNameModal(false);
      setNewGuestName('');
    } catch (e: any) {
      setNameError(e.message || 'Failed to change name');
    } finally {
      setChangingName(false);
    }
  };

  const handleNotesChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setNotes(value);
  };

  return (
    <header ref={headerRef} className={`header${isAuctionPage && isHeaderPinned ? ' header-pinned' : ''}`}>
      <div className="headerInner">
        <Link to="/" className="logoLink" onClick={handleLogoClick} target={linkTarget} rel={linkRel}>
          <img
            src="/blitzlogo.png"
            alt="Emerald Blitz Logo"
            className="logoImg"
          />
        </Link>
        <button 
          className={`mobileMenuToggle ${isMobileMenuOpen ? 'open' : ''}`} 
          onClick={toggleMobileMenu} 
          aria-label="Toggle navigation menu"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          style={{
            backgroundColor: 'transparent',
            filter: isHovered ? 'brightness(1.2)' : 'none',
            transition: 'filter 0.2s ease'
          }}
        >
          <span></span>
          <span></span>
          <span></span>
        </button>
        <nav className={`nav ${isMobileMenuOpen ? 'mobileOpen' : ''}`}>
          <Link to="/" className="navButton mobile-only" onClick={handleNavLinkClick}>
            Home
          </Link>
          <div className="navDropdown">
            <button className="navButton navDropdownTrigger" type="button">
              Drafts
            </button>
            <div className="navDropdownMenu">
              <Link to="/DraftSetup" className="navButton navDropdownItem" onClick={handleNavLinkClick} target={linkTarget} rel={linkRel}>
                Draft Setup
              </Link>
              <Link to="/LobbyViewer" className="navButton navDropdownItem" onClick={handleNavLinkClick} target={linkTarget} rel={linkRel}>
                Lobby Viewer
              </Link>
            </div>
          </div>
          <div className="navDropdown">
            <button className="navButton navDropdownTrigger" type="button">
              Documentation
            </button>
            <div className="navDropdownMenu">
              <Link to="/Info" className="navButton navDropdownItem" onClick={handleNavLinkClick} target={linkTarget} rel={linkRel}>
                Blitz Info
              </Link>
              <Link to="/BossBattles" className="navButton navDropdownItem" onClick={handleNavLinkClick} target={linkTarget} rel={linkRel}>
                Boss Battles
              </Link>
              <Link to="/Calculator" className="navButton navDropdownItem" onClick={handleNavLinkClick} target={linkTarget} rel={linkRel}>
                Calculator
              </Link>
              <Link to="/PatchNotes" className="navButton navDropdownItem" onClick={handleNavLinkClick} target={linkTarget} rel={linkRel}>
                Patch Notes
              </Link>
              <Link to="/SourceCode" className="navButton navDropdownItem" onClick={handleNavLinkClick} target={linkTarget} rel={linkRel}>
                Source Code
              </Link>
            </div>
          </div>
          <div className="navDropdown">
            <button className="navButton navDropdownTrigger" type="button">
              Pokémon
            </button>
            <div className="navDropdownMenu">
              <Link to="/Pokedex" className="navButton navDropdownItem" onClick={handleNavLinkClick} target={linkTarget} rel={linkRel}>
                Pokédex
              </Link>
              <a href="/ComprehensiveDex/" className="navButton navDropdownItem" onClick={handleNavLinkClick} target="_blank" rel="noopener noreferrer">
                Pluto's Dex
              </a>
              <Link to="/TeamPlanner" className="navButton navDropdownItem" onClick={handleNavLinkClick} target={linkTarget} rel={linkRel}>
                Team Planner
              </Link>
            </div>
          </div>
          {navButtons.map(btn => (
            <Link
              key={btn.label}
              to={btn.link}
              className={`navButton ${('hideMobile' in btn && btn.hideMobile) ? 'hide-on-mobile' : ''}`}
              onClick={handleNavLinkClick}
              target={linkTarget}
              rel={linkRel}
            >
              {btn.label}
            </Link>
          ))}
          {isAdminUser && (
            <div className="admin-nav">
              <Link
                to="/Admin"
                className="navButton"
                onClick={handleNavLinkClick}
                target={linkTarget}
                rel={linkRel}
              >
                Admin
              </Link>
              {pendingSubmissionCount > 0 && (
                <span
                  className="admin-nav-badge"
                  title={`${pendingSubmissionCount} pending boss battle submission${pendingSubmissionCount === 1 ? '' : 's'}`}
                  aria-label={`${pendingSubmissionCount} pending boss battle submission${pendingSubmissionCount === 1 ? '' : 's'}`}
                >
                  !
                </span>
              )}
            </div>
          )}
          {!user && (
            <a href="/api/login" className="navButton" onClick={handleNavLinkClick} target={linkTarget} rel={linkRel}>Log In</a>
          )}
          {user && !user.is_guest && (
            <div className="userDropdown">
              <button className="userDropdownTrigger" type="button">
                <img
                  key={`${user.user_id}-${avatarVersion}`}
                  src={`${getAvatarUrl(user.user_id!)}?v=${avatarVersion}`}
                  alt="avatar"
                  className="userAvatar"
                  onError={onAvatarError}
                />
                <h1>{user.username}</h1>
              </button>
              <div className="userDropdownMenu navDropdownMenu">
                <button className="navButton userDropdownItem" onClick={() => { navigate(`/Stats/PlayerProfiles/${encodeURIComponent(user.username ?? '')}?userId=${encodeURIComponent(user.user_id ?? '')}`); handleNavLinkClick(); }}>
                  Profile
                </button>
                <button className="navButton userDropdownItem hide-on-mobile" onClick={() => { setShowNotes(true); handleNavLinkClick(); }}>
                  Notes
                </button>
                <button className="navButton userDropdownItem hide-on-mobile" onClick={() => { setShowSettings(true); handleNavLinkClick(); }}>
                  Settings
                </button>
                <button className="navButton userDropdownItem" onClick={() => { window.location.href = '/api/logout'; handleNavLinkClick(); }}>
                  Log Out
                </button>
              </div>
            </div>
          )}
          {user && user.is_guest && (
            <div className="userDropdown">
              <button className="userDropdownTrigger" type="button">
                <h1>{user.username}</h1>
              </button>
              <div className="userDropdownMenu navDropdownMenu">
                <button className="navButton userDropdownItem" onClick={() => { setShowNameModal(true); handleNavLinkClick(); }}>
                  Change Name
                </button>
                <button className="navButton userDropdownItem" onClick={() => { window.location.href = '/api/login'; handleNavLinkClick(); }}>
                  Log In
                </button>
              </div>
            </div>
          )}
          <div className="headerZoomControls hide-on-mobile">
            <button
              type="button"
              className="headerZoomButton"
              onClick={zoomOutPage}
              title="Zoom out (Ctrl -)"
              aria-label="Zoom out"
            >
              −
            </button>
            <button
              type="button"
              className="headerZoomButton headerZoomReset"
              onClick={resetPageZoom}
              title="Reset zoom to fit"
              aria-label="Reset zoom to fit"
            >
              ⟳
            </button>
            <button
              type="button"
              className="headerZoomButton"
              onClick={zoomInPage}
              title="Zoom in (Ctrl +)"
              aria-label="Zoom in"
            >
              +
            </button>
          </div>
        </nav>
      </div>
      {showNameModal && (
        <div className="guest-name-modal-overlay">
          <div className="guest-name-modal">
            <h3>Change Guest Name</h3>
            <div className="guest-name-modal-row">
              <span className="guest-name-modal-prefix">guest:</span>
              <input
                type="text"
                value={newGuestName}
                onChange={e => setNewGuestName(e.target.value.replace(/^guest:/, ''))}
                maxLength={32}
                placeholder="Enter new name"
                autoFocus
                className="guest-name-modal-input"
              />
            </div>
            {nameError && <div className="guest-name-modal-error">{nameError}</div>}
            <div className="guest-name-modal-actions">
              <button className="button" onClick={() => setShowNameModal(false)} disabled={changingName}>Cancel</button>
              <button className="button" onClick={handleChangeName} disabled={changingName || !newGuestName.trim()}>
                {changingName ? 'Changing...' : 'Change Name'}
              </button>
            </div>
          </div>
        </div>
      )}
      {showNotes && (
        <div className="notes-modal-overlay" onClick={() => setShowNotes(false)}>
          <div 
            className="notes-modal" 
            onClick={e => e.stopPropagation()}
            style={{
              left: `${modalPos.x}px`,
              top: `${modalPos.y}px`,
              width: `${modalSize.width}px`,
              height: `${modalSize.height}px`,
            }}
          >
            <div className="notes-modal-header" onMouseDown={(e) => {
              setIsDragging(true);
              setDragOffset({ x: e.clientX - modalPos.x, y: e.clientY - modalPos.y });
            }}>
              <h3 className="notes-modal-title">Notes</h3>
              <button 
                className="notes-modal-minimize" 
                onClick={() => setShowNotes(false)}
                title="Minimize"
              >
                _
              </button>
            </div>
            <NotesToolbar
              className="notes-toolbar"
              fontSize={fontSize}
              onFontSizeChange={setFontSize}
              editorRef={notesEditorRef}
            />
            <div className="notes-modal-content">
              <NotesEditor
                ref={notesEditorRef}
                className="notes-editor"
                notes={notes}
                fontSize={fontSize}
                onChange={setNotes}
              />
            </div>
            <div 
              className="notes-modal-resizer" 
              onMouseDown={(e) => { e.stopPropagation(); setIsResizing(true); }}
            />
          </div>
        </div>
      )}
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
    </header>
  );
}

export default Header;
