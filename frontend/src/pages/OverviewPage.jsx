import { ArrowRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, PageHeader, SectionHeading, StatusDot } from '../components/ui';
import { api } from '../lib/api';
import { formatScore } from '../lib/utils';

export function OverviewPage({
  accounts,
  associates,
  selectedAccount,
  selectedAssociate,
  onNavigate,
}) {
  const [readiness, setReadiness] = useState(null);

  useEffect(() => {
    if (!selectedAssociate || !selectedAccount) {
      setReadiness(null);
      return;
    }
    let cancelled = false;
    api
      .getReadiness(selectedAssociate.id, selectedAssociate.selected_account_id)
      .then((data) => {
        if (!cancelled) setReadiness(data);
      })
      .catch(() => {
        if (!cancelled) setReadiness(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedAssociate?.id, selectedAssociate?.selected_account_id, selectedAccount?.id]);

  const stages = [
    {
      num: '01',
      title: 'Client accounts',
      detail: `${accounts.length} configured · ${selectedAccount ? `Active: ${selectedAccount.account_name}` : 'None selected'}`,
      status: accounts.length > 0 ? 'ready' : 'warn',
      statusLabel: accounts.length > 0 ? 'Done' : 'Pending',
      action: 'Manage',
      route: 'accounts',
    },
    {
      num: '02',
      title: 'Associate profile & gap',
      detail: selectedAssociate
        ? `${selectedAssociate.name} · ${selectedAssociate.current_skills.length} listed skills`
        : `${associates.length} registered · Select or add an associate`,
      status: selectedAssociate ? 'ready' : 'neutral',
      statusLabel: selectedAssociate ? 'Selected' : 'Pending',
      action: 'Open',
      route: 'associates',
    },
    {
      num: '03',
      title: 'MCQ assessment (60%)',
      detail: readiness?.assessment_id
        ? `Attempt #${readiness.assessment_id} · Score ${formatScore(readiness.assessment_score)}`
        : 'Not submitted yet',
      status: readiness?.assessment_id ? 'ready' : 'neutral',
      statusLabel: readiness?.assessment_id ? formatScore(readiness.assessment_score) : 'Pending',
      action: readiness?.assessment_id ? 'Review' : 'Start',
      route: 'assessment',
    },
    {
      num: '04',
      title: 'AI mock interview and trainer review (40%)',
      detail: readiness?.mock_interview_id
        ? `Log #${readiness.mock_interview_id} · Score ${formatScore(readiness.trainer_score)}`
        : 'Not recorded yet',
      status: readiness?.mock_interview_id ? 'ready' : 'neutral',
      statusLabel: readiness?.mock_interview_id ? formatScore(readiness.trainer_score) : 'Pending',
      action: readiness?.mock_interview_id ? 'View' : 'Start',
      route: 'interview',
    },
    {
      num: '05',
      title: 'Readiness verdict',
      detail: readiness
        ? `${readiness.status} · Final ${formatScore(readiness.final_score)} vs ${formatScore(readiness.pass_mark)} pass mark`
        : 'Requires assessment and mock interview evidence',
      status: readiness ? (readiness.status === 'Ready' ? 'ready' : 'warn') : 'neutral',
      statusLabel: readiness ? readiness.status : 'Waiting',
      action: 'Open report',
      route: 'readiness',
    },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Overview"
        title="Associate readiness tracker"
        description="End-to-end evaluation workflow from client benchmark setup through MCQ grading, trainer interview, and deployment verdict."
        actions={
          <Button onClick={() => onNavigate(selectedAssociate ? 'readiness' : 'associates')}>
            {selectedAssociate ? 'Open readiness report' : 'Register associate'}
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        }
      />

      {/* Flat horizontal summary strip */}
      <div className="mb-10 grid grid-cols-2 gap-y-6 border-b border-line pb-8 sm:grid-cols-4 sm:divide-x sm:divide-line">
        <div className="sm:pr-6">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink-muted">
            Accounts
          </p>
          <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-ink">
            {accounts.length}
          </p>
        </div>
        <div className="sm:px-6">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink-muted">
            Associates
          </p>
          <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-ink">
            {associates.length}
          </p>
        </div>
        <div className="sm:px-6">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink-muted">
            Pass mark
          </p>
          <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-ink">
            {selectedAccount ? formatScore(selectedAccount.pass_mark) : '—'}
          </p>
        </div>
        <div className="sm:pl-6">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink-muted">
            Final score
          </p>
          <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-ink">
            {readiness?.final_score != null ? formatScore(readiness.final_score) : '—'}
          </p>
        </div>
      </div>

      {/* Checklist Table */}
      <section className="mb-10">
        <SectionHeading
          title="Evaluation pipeline"
          meta={selectedAssociate ? `${selectedAssociate.name} · ${selectedAccount?.account_name || ''}` : 'No active associate'}
        />
        <div className="divide-y divide-line border-b border-line">
          {stages.map((stage) => (
            <div
              key={stage.route}
              className="grid grid-cols-[32px_1fr_auto] items-center gap-4 py-4 sm:grid-cols-[36px_220px_1fr_110px_100px]"
            >
              <span className="font-mono text-xs text-ink-muted">{stage.num}</span>
              <span className="text-[13.5px] font-medium text-ink">{stage.title}</span>
              <span className="hidden text-[13px] text-ink-secondary sm:block truncate">
                {stage.detail}
              </span>
              <div className="hidden sm:block">
                <StatusDot tone={stage.status}>{stage.statusLabel}</StatusDot>
              </div>
              <div className="text-right">
                <button
                  type="button"
                  onClick={() => onNavigate(stage.route)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-ink underline decoration-line-strong underline-offset-4 transition hover:decoration-ink"
                >
                  {stage.action}
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Plain-text scoring specification */}
      <section>
        <SectionHeading title="Scoring specification" />
        <div className="grid gap-6 text-[13px] leading-relaxed text-ink-secondary sm:grid-cols-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink">
              Weighted formula
            </p>
            <p className="mt-1.5 font-mono text-xs text-ink">
              0.6 × Assessment + 0.4 × Interview
            </p>
            <p className="mt-1 text-xs text-ink-secondary">
              Compared against the account pass mark (default 70%).
            </p>
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink">
              Weak topics
            </p>
            <p className="mt-1.5 text-xs text-ink-secondary">
              Any required skill missing from the associate profile or scoring below{' '}
              <span className="font-mono text-ink">60%</span> in the assessment.
            </p>
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink">
              Ready gate
            </p>
            <p className="mt-1.5 text-xs text-ink-secondary">
              Both evaluations present, all required topics tested, no core topic below{' '}
              <span className="font-mono text-ink">50%</span>, and score at or above pass mark.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
