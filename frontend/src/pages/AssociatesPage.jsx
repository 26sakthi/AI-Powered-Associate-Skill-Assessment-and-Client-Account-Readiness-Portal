import { ArrowRight, Loader2, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Button,
  EmptyLine,
  FieldLabel,
  Notice,
  PageHeader,
  ResourceList,
  SectionHeading,
  SkillInput,
  StatusDot,
} from '../components/ui';
import { api } from '../lib/api';
import { describeError } from '../lib/utils';

export function AssociatesPage({
  accounts,
  associates,
  selectedAccountId,
  selectedAssociateId,
  onSelectAssociate,
  onAssociateCreated,
  onNavigate,
}) {
  const [showForm, setShowForm] = useState(associates.length === 0);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [accountId, setAccountId] = useState(selectedAccountId || accounts[0]?.id || '');
  const [currentSkills, setCurrentSkills] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  const [gap, setGap] = useState(null);
  const [gapLoading, setGapLoading] = useState(false);
  const [gapError, setGapError] = useState('');

  useEffect(() => {
    if (!accountId && accounts.length > 0) {
      setAccountId(selectedAccountId || accounts[0].id);
    }
  }, [accounts, accountId, selectedAccountId]);

  const formAccount = accounts.find((a) => a.id === Number(accountId));
  const selectedAssociate = associates.find((a) => a.id === selectedAssociateId);
  const accountMap = new Map(accounts.map((a) => [a.id, a]));

  useEffect(() => {
    if (!selectedAssociate) {
      setGap(null);
      setGapError('');
      return;
    }

    let cancelled = false;
    setGapLoading(true);
    setGapError('');

    api
      .getGap(selectedAssociate.id, selectedAssociate.selected_account_id)
      .then((data) => {
        if (!cancelled) setGap(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setGap(null);
          setGapError(describeError(err));
        }
      })
      .finally(() => {
        if (!cancelled) setGapLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedAssociate?.id, selectedAssociate?.selected_account_id]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Enter the associate name.');
      return;
    }
    if (!accountId) {
      setFormError('Select a target client account.');
      return;
    }
    const trimmedEmail = email.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+$/.test(trimmedEmail)) {
      setFormError('Enter a valid email address or leave it blank.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.createAssociate({
        name: trimmedName,
        email: trimmedEmail || null,
        current_skills: currentSkills,
        selected_account_id: Number(accountId),
      });
      setName('');
      setEmail('');
      setCurrentSkills([]);
      setFormSuccess(`Registered ${created.name} (#${created.id}).`);
      onAssociateCreated(created);
    } catch (err) {
      setFormError(describeError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Profiles & Gap"
        title="Associates"
        description="Register associates under a client account and inspect matched versus missing required skills."
        actions={
          <Button
            variant={showForm ? 'secondary' : 'primary'}
            onClick={() => {
              setShowForm((prev) => !prev);
              setFormError('');
              setFormSuccess('');
            }}
          >
            {showForm ? 'Hide form' : (
              <>
                <Plus className="h-3.5 w-3.5" />
                Register associate
              </>
            )}
          </Button>
        }
      />

      {showForm && (
        <section className="mb-10 border border-line bg-surface-subtle p-6">
          <SectionHeading title="Register associate" meta="Assigned to one client account" />
          <form onSubmit={handleCreate} className="max-w-2xl space-y-4 pt-2">
            {formError && <Notice tone="error">{formError}</Notice>}
            {formSuccess && <Notice tone="success">{formSuccess}</Notice>}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="assoc-name">Full name</FieldLabel>
                <input
                  id="assoc-name"
                  type="text"
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Priya Nair"
                  className="h-9 w-full rounded-md border border-line-strong bg-white px-3 text-[13px] text-ink placeholder:text-ink-muted focus:border-ink"
                />
              </div>

              <div>
                <FieldLabel htmlFor="assoc-email" meta="optional">
                  Email
                </FieldLabel>
                <input
                  id="assoc-email"
                  type="email"
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="priya@example.com"
                  className="h-9 w-full rounded-md border border-line-strong bg-white px-3 text-[13px] text-ink placeholder:text-ink-muted focus:border-ink"
                />
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="assoc-account">Target client account</FieldLabel>
              <select
                id="assoc-account"
                value={accountId}
                onChange={(e) => setAccountId(Number(e.target.value))}
                disabled={accounts.length === 0}
                className="h-9 w-full rounded-md border border-line-strong bg-white px-3 text-[13px] text-ink focus:border-ink"
              >
                {accounts.length === 0 ? (
                  <option value="">No accounts available</option>
                ) : (
                  accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.account_name} (pass {acc.pass_mark}%)
                    </option>
                  ))
                )}
              </select>
            </div>

            <SkillInput
              label="Current skills"
              value={currentSkills}
              onChange={setCurrentSkills}
              maxItems={100}
              suggestions={formAccount?.required_skills || []}
              placeholder="Add skill, press Enter"
            />

            <div className="pt-1">
              <Button type="submit" loading={submitting} disabled={accounts.length === 0}>
                Save associate
              </Button>
            </div>
          </form>
        </section>
      )}

      {/* Master-Detail Split */}
      <div className="grid gap-10 lg:grid-cols-[280px_1fr]">
        {/* Directory List */}
        <div>
          <SectionHeading title="Roster" meta={`${associates.length}`} />
          {associates.length === 0 ? (
            <p className="py-4 text-xs text-ink-muted">No associates registered yet.</p>
          ) : (
            <ul className="divide-y divide-line border-b border-line">
              {associates.map((assoc) => {
                const isActive = assoc.id === selectedAssociateId;
                const acc = accountMap.get(assoc.selected_account_id);
                return (
                  <li key={assoc.id}>
                    <button
                      type="button"
                      onClick={() => onSelectAssociate(assoc)}
                      className={`relative w-full py-3 pl-3 pr-2 text-left transition-colors ${
                        isActive ? 'bg-surface-subtle' : 'hover:bg-surface-subtle/60'
                      }`}
                    >
                      {isActive && (
                        <span className="absolute inset-y-0 left-0 w-[2px] bg-ink" />
                      )}
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[13px] font-medium text-ink">
                          {assoc.name}
                        </span>
                        <span className="font-mono text-[10.5px] text-ink-muted">
                          #{assoc.id}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11.5px] text-ink-secondary">
                        {acc ? acc.account_name : `Account #${assoc.selected_account_id}`} ·{' '}
                        {assoc.current_skills.length} skills
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Skill Gap Detail */}
        <div>
          {!selectedAssociate ? (
            <EmptyLine
              title="No associate selected"
              description="Register or select an associate from the roster to inspect their skill gap and recommended study material."
            />
          ) : (
            <div>
              <SectionHeading
                title={`Skill gap · ${selectedAssociate.name}`}
                meta={
                  accountMap.get(selectedAssociate.selected_account_id)?.account_name ||
                  `Account #${selectedAssociate.selected_account_id}`
                }
                action={
                  <Button variant="secondary" size="sm" onClick={() => onNavigate('assessment')}>
                    Start assessment
                    <ArrowRight className="h-3 w-3" />
                  </Button>
                }
              />

              {gapLoading && (
                <div className="flex items-center gap-2 py-8 font-mono text-xs text-ink-muted">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-ink" />
                  computing gap…
                </div>
              )}

              {gapError && <Notice tone="error">{gapError}</Notice>}

              {gap && !gapLoading && (
                <div className="space-y-8 pt-2">
                  <div className="grid gap-8 sm:grid-cols-2">
                    <div>
                      <div className="mb-2 flex items-center justify-between border-b border-line pb-1.5">
                        <StatusDot tone="ready">Matched skills</StatusDot>
                        <span className="font-mono text-xs text-ink-muted">
                          {gap.matched_skills.length}
                        </span>
                      </div>
                      {gap.matched_skills.length === 0 ? (
                        <p className="text-[12.5px] text-ink-muted">No required skills listed.</p>
                      ) : (
                        <ul className="space-y-1 text-[13px] text-ink">
                          {gap.matched_skills.map((skill) => (
                            <li key={skill} className="flex items-center gap-2">
                              <span className="font-mono text-[11px] text-[#15803d]">✓</span>
                              <span>{skill}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div>
                      <div className="mb-2 flex items-center justify-between border-b border-line pb-1.5">
                        <StatusDot tone={gap.missing_skills.length ? 'warn' : 'ready'}>
                          Missing skills
                        </StatusDot>
                        <span className="font-mono text-xs text-ink-muted">
                          {gap.missing_skills.length}
                        </span>
                      </div>
                      {gap.missing_skills.length === 0 ? (
                        <p className="text-[12.5px] text-ink-muted">
                          Every required skill is listed on the profile.
                        </p>
                      ) : (
                        <ul className="space-y-1 text-[13px] text-ink">
                          {gap.missing_skills.map((skill) => (
                            <li key={skill} className="flex items-center gap-2">
                              <span className="font-mono text-[11px] text-[#d97706]">–</span>
                              <span>{skill}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div>
                    <SectionHeading
                      title="Recommended study material"
                      meta={`${Object.keys(gap.recommended_resources || {}).length} topics`}
                    />
                    <ResourceList
                      resources={gap.recommended_resources}
                      emptyText="No missing skills — no remedial material needed."
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
