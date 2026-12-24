import {
  BarChart3,
  Briefcase,
  ClipboardCheck,
  LayoutDashboard,
  Loader2,
  Menu,
  MessageSquareText,
  RefreshCw,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Notice, StatusDot } from './components/ui';
import { API_BASE_URL, api } from './lib/api';
import { describeError } from './lib/utils';
import { AccountsPage } from './pages/AccountsPage';
import { AssessmentPage } from './pages/AssessmentPage';
import { AssociatesPage } from './pages/AssociatesPage';
import { InterviewPage } from './pages/InterviewPage';
import { OverviewPage } from './pages/OverviewPage';
import { ReadinessPage } from './pages/ReadinessPage';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'accounts', label: 'Accounts', icon: Briefcase },
  { id: 'associates', label: 'Associates', icon: Users },
  { id: 'assessment', label: 'Assessment', icon: ClipboardCheck },
  { id: 'interview', label: 'Mock Interview', icon: MessageSquareText },
  { id: 'readiness', label: 'Readiness', icon: BarChart3 },
];

const VALID_ROUTES = new Set(NAV_ITEMS.map((item) => item.id));

function readHashRoute() {
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  return VALID_ROUTES.has(raw) ? raw : 'overview';
}

export default function App() {
  const [route, setRoute] = useState(readHashRoute);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [accounts, setAccounts] = useState([]);
  const [associates, setAssociates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiOnline, setApiOnline] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedAccountId, setSelectedAccountId] = useState(() => {
    const saved = Number(localStorage.getItem('portal_account_id'));
    return saved > 0 ? saved : null;
  });
  const [selectedAssociateId, setSelectedAssociateId] = useState(() => {
    const saved = Number(localStorage.getItem('portal_associate_id'));
    return saved > 0 ? saved : null;
  });

  useEffect(() => {
    const onHashChange = () => setRoute(readHashRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((nextRoute) => {
    const target = VALID_ROUTES.has(nextRoute) ? nextRoute : 'overview';
    window.location.hash = `#/${target}`;
    setRoute(target);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0 });
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [accountList, associateList] = await Promise.all([
        api.listAccounts(),
        api.listAssociates(),
      ]);
      setAccounts(accountList);
      setAssociates(associateList);
      setApiOnline(true);

      setSelectedAccountId((prev) => {
        if (prev && accountList.some((a) => a.id === prev)) return prev;
        return accountList[0]?.id ?? null;
      });
      setSelectedAssociateId((prev) => {
        if (prev && associateList.some((a) => a.id === prev)) return prev;
        return associateList[0]?.id ?? null;
      });
    } catch (err) {
      setApiOnline(false);
      setLoadError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (selectedAccountId) {
      localStorage.setItem('portal_account_id', String(selectedAccountId));
    }
  }, [selectedAccountId]);

  useEffect(() => {
    if (selectedAssociateId) {
      localStorage.setItem('portal_associate_id', String(selectedAssociateId));
    }
  }, [selectedAssociateId]);

  const selectedAssociate = useMemo(
    () => associates.find((a) => a.id === selectedAssociateId) || null,
    [associates, selectedAssociateId]
  );

  const selectedAccount = useMemo(() => {
    if (route !== 'accounts' && selectedAssociate) {
      const matched = accounts.find((a) => a.id === selectedAssociate.selected_account_id);
      if (matched) return matched;
    }
    return accounts.find((a) => a.id === selectedAccountId) || accounts[0] || null;
  }, [accounts, route, selectedAccountId, selectedAssociate]);

  const handleSelectAccount = (accountId) => {
    setSelectedAccountId(accountId);
    const matchingAssociate = associates.find((a) => a.selected_account_id === accountId);
    if (selectedAssociate && selectedAssociate.selected_account_id !== accountId) {
      setSelectedAssociateId(matchingAssociate ? matchingAssociate.id : null);
    }
  };

  const handleSelectAssociate = (associate) => {
    if (!associate) {
      setSelectedAssociateId(null);
      return;
    }
    setSelectedAssociateId(associate.id);
    setSelectedAccountId(associate.selected_account_id);
  };

  const handleAccountCreated = (account) => {
    setAccounts((prev) => [...prev, account]);
    setSelectedAccountId(account.id);
  };

  const handleAssociateCreated = (associate) => {
    setAssociates((prev) => [...prev, associate]);
    setSelectedAssociateId(associate.id);
    setSelectedAccountId(associate.selected_account_id);
  };

  const railContent = (
    <div className="flex h-full flex-col bg-surface-rail">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <button
          type="button"
          onClick={() => navigate('overview')}
          className="text-left"
        >
          <p className="text-[14px] font-semibold tracking-[-0.02em] text-ink">
            Prep &amp; Deploy
          </p>
          <p className="font-mono text-[10.5px] text-ink-muted">readiness / v1</p>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="p-1 text-ink-secondary hover:text-ink lg:hidden"
          aria-label="Close menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-4">
        <p className="mb-1.5 px-5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
          Workspace
        </p>
        <ul>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`relative flex w-full items-center gap-2.5 px-5 py-2 text-[13px] transition-colors ${
                    active
                      ? 'bg-white font-medium text-ink'
                      : 'text-ink-secondary hover:bg-black/[0.03] hover:text-ink'
                  }`}
                >
                  {active && (
                    <span className="absolute inset-y-0 left-0 w-[2px] bg-ink" />
                  )}
                  <Icon
                    className={`h-[15px] w-[15px] shrink-0 stroke-[1.75] ${
                      active ? 'text-ink' : 'text-ink-muted'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Active Context Controls */}
      <div className="space-y-3 border-t border-line px-5 py-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
          Context
        </p>

        <div>
          <label
            htmlFor="ctx-associate"
            className="mb-1 block text-[11px] font-medium text-ink-secondary"
          >
            Associate
          </label>
          <select
            id="ctx-associate"
            value={selectedAssociateId || ''}
            onChange={(e) => {
              const id = Number(e.target.value);
              handleSelectAssociate(associates.find((a) => a.id === id) || null);
            }}
            disabled={associates.length === 0}
            className="h-8 w-full rounded border border-line-strong bg-white px-2 text-xs text-ink focus:border-ink disabled:bg-transparent disabled:text-ink-muted"
          >
            {associates.length === 0 ? (
              <option value="">None registered</option>
            ) : (
              <>
                <option value="">Select…</option>
                {associates.map((assoc) => (
                  <option key={assoc.id} value={assoc.id}>
                    {assoc.name} (#{assoc.id})
                  </option>
                ))}
              </>
            )}
          </select>
        </div>

        <div>
          <label
            htmlFor="ctx-account"
            className="mb-1 block text-[11px] font-medium text-ink-secondary"
          >
            Client account
          </label>
          <select
            id="ctx-account"
            value={selectedAccount?.id || ''}
            onChange={(e) => handleSelectAccount(Number(e.target.value))}
            disabled={accounts.length === 0}
            className="h-8 w-full rounded border border-line-strong bg-white px-2 text-xs text-ink focus:border-ink disabled:bg-transparent disabled:text-ink-muted"
          >
            {accounts.length === 0 ? (
              <option value="">None configured</option>
            ) : (
              accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.account_name}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-line">
          <StatusDot tone={apiOnline ? 'ready' : 'fail'}>
            <span className="font-mono text-[10.5px]">
              {apiOnline ? 'API online' : 'API offline'}
            </span>
          </StatusDot>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1 font-mono text-[10.5px] text-ink-secondary hover:text-ink disabled:opacity-50"
            title={`Refresh from ${API_BASE_URL}`}
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            sync
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-white lg:flex">
      {/* Desktop Rail */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-60 lg:flex-col lg:border-r lg:border-line">
        {railContent}
      </aside>

      {/* Mobile Topbar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface-rail px-4 py-3 lg:hidden">
        <button
          type="button"
          onClick={() => navigate('overview')}
          className="text-left"
        >
          <span className="text-sm font-semibold tracking-[-0.02em] text-ink">
            Prep &amp; Deploy
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="rounded border border-line-strong bg-white p-1.5 text-ink"
          aria-label="Open menu"
        >
          <Menu className="h-4 w-4" />
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-ink/25"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 flex w-64 max-w-[85vw] flex-col border-r border-line">
            {railContent}
          </aside>
        </div>
      )}

      {/* Workspace */}
      <main className="flex-1 lg:pl-60">
        <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
          {loadError && (
            <Notice tone="error" title="Could not reach backend API" className="mb-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>{loadError}</span>
                <Button variant="secondary" size="sm" onClick={loadData}>
                  Retry
                </Button>
              </div>
            </Notice>
          )}

          {loading && accounts.length === 0 ? (
            <div className="flex items-center gap-2 py-20 font-mono text-xs text-ink-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-ink" />
              connecting to {API_BASE_URL}…
            </div>
          ) : (
            <>
              {route === 'overview' && (
                <OverviewPage
                  accounts={accounts}
                  associates={associates}
                  selectedAccount={selectedAccount}
                  selectedAssociate={selectedAssociate}
                  onNavigate={navigate}
                />
              )}
              {route === 'accounts' && (
                <AccountsPage
                  accounts={accounts}
                  selectedAccountId={selectedAccount?.id ?? null}
                  onSelectAccount={handleSelectAccount}
                  onAccountCreated={handleAccountCreated}
                />
              )}
              {route === 'associates' && (
                <AssociatesPage
                  accounts={accounts}
                  associates={associates}
                  selectedAccountId={selectedAccount?.id ?? null}
                  selectedAssociateId={selectedAssociate?.id ?? null}
                  onSelectAssociate={handleSelectAssociate}
                  onAssociateCreated={handleAssociateCreated}
                  onNavigate={navigate}
                />
              )}
              {route === 'assessment' && (
                <AssessmentPage
                  selectedAccount={selectedAccount}
                  selectedAssociate={selectedAssociate}
                  onNavigate={navigate}
                />
              )}
              {route === 'interview' && (
                <InterviewPage
                  selectedAccount={selectedAccount}
                  selectedAssociate={selectedAssociate}
                  onNavigate={navigate}
                />
              )}
              {route === 'readiness' && (
                <ReadinessPage
                  selectedAccount={selectedAccount}
                  selectedAssociate={selectedAssociate}
                  onNavigate={navigate}
                />
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
