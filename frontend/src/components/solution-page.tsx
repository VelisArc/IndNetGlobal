import Link from 'next/link';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight, CheckCircle } from 'lucide-react';
import { PublicFooter } from './public-footer';
import { PublicHeader } from './public-header';
import { Card } from './ui/card';

interface SolutionStat {
  value: string;
  label: string;
}

interface SolutionModule {
  icon: LucideIcon;
  title: string;
  description: string;
}

interface SolutionWorkflow {
  label: string;
  title: string;
  description: string;
}

interface SolutionPageProps {
  children?: ReactNode;
  eyebrow: string;
  title: string;
  description: string;
  primaryHref?: string;
  primaryLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  stats: SolutionStat[];
  modules: SolutionModule[];
  workflow: SolutionWorkflow[];
  previewTitle: string;
  previewRows: { label: string; value: string; status: string }[];
  previewSlot?: ReactNode;
}

export function SolutionPage({
  children,
  eyebrow,
  title,
  description,
  primaryHref = '/register',
  primaryLabel = 'Start Free',
  secondaryHref = '/contact',
  secondaryLabel = 'Talk to Sales',
  stats,
  modules,
  workflow,
  previewTitle,
  previewRows,
  previewSlot,
}: SolutionPageProps) {
  return (
    <div className="min-h-screen bg-surface-subtle">
      <PublicHeader />
      <section className="hero-panel relative overflow-hidden text-white">
        <div className="surface-grid absolute inset-0 opacity-15" />
        <div className="page-shell relative py-20 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-[1fr_0.9fr]">
            <div>
              <span className="inline-flex items-center gap-2  border border-white/15 bg-white/10 px-3 py-1.5 text-sm font-semibold text-white/90">
                <CheckCircle className="w-4 h-4 text-green-300" /> {eyebrow}
              </span>
              <h1 className="mt-6 text-5xl font-extrabold leading-[1.08] tracking-[-0.04em] lg:text-6xl">{title}</h1>
              <p className="mt-5 max-w-2xl text-base leading-8 text-white/70 lg:text-lg">{description}</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  href={primaryHref}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-5 py-3 font-semibold text-primary-700 shadow-elevated transition-all hover:-translate-y-0.5 hover:bg-primary-50"
                >
                  {primaryLabel}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href={secondaryHref}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/25 px-5 py-3 font-semibold text-white transition-colors hover:bg-white/10"
                >
                  {secondaryLabel}
                </Link>
              </div>
            </div>

            <Card variant="glass" className="p-5 text-text">
              <div className="flex items-center justify-between pb-3 border-b soft-divider">
                <div>
                  <p className="text-xs uppercase tracking-wide text-text-muted">Platform Preview</p>
                  <h2 className="font-semibold text-text">{previewTitle}</h2>
                </div>
                <span className="text-xs bg-success-50 text-success-700 border border-success-100 px-2 py-1 ">Live-ready</span>
              </div>
              {previewSlot ? (
                <div className="pt-4">{previewSlot}</div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2 py-4">
                    {stats.slice(0, 3).map((stat) => (
                      <div key={stat.label} className="rounded-md bg-white border border-border p-3">
                        <p className="text-lg font-bold text-text">{stat.value}</p>
                        <p className="text-xs text-text-muted">{stat.label}</p>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2">
                    {previewRows.map((row) => (
                      <div key={row.label} className="flex items-center justify-between gap-3 rounded-md bg-white border border-border px-3 py-2 text-sm">
                        <div>
                          <p className="font-semibold text-text">{row.label}</p>
                          <p className="text-xs text-text-muted">{row.value}</p>
                        </div>
                        <span className="text-xs font-semibold text-primary-700 bg-primary-50 px-2 py-1 ">{row.status}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </Card>
          </div>
        </div>
      </section>

      {children && <section className="section-compact bg-white"><div className="page-shell">{children}</div></section>}

      <section className="border-b border-border-light bg-white">
        <div className="page-shell grid grid-cols-2 gap-3 py-8 lg:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label} className="metric-tile text-center">
              <p className="text-2xl font-bold text-text">{stat.value}</p>
              <p className="text-sm text-text-muted mt-1">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section-compact">
        <div className="page-shell">
          <div className="max-w-2xl mb-8">
            <span className="eyebrow">Ecosystem Modules</span>
            <h2 className="mt-4 text-4xl font-extrabold tracking-tight text-text">Built for complete B2B operations</h2>
            <p className="text-sm text-text-muted mt-2">Each module is designed to work alone or connect into the private workspace.</p>
          </div>
          <div className="dense-grid">
            {modules.map((module) => (
              <Card key={module.title} hover variant="premium" className="h-full p-6">
                <div className="w-10 h-10 rounded-md bg-primary-50 flex items-center justify-center mb-3">
                  <module.icon className="w-5 h-5 text-primary-600" />
                </div>
                <h3 className="font-semibold text-text">{module.title}</h3>
                <p className="text-sm text-text-muted mt-1 leading-relaxed">{module.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="section-compact bg-white">
        <div className="page-shell">
          <div className="grid lg:grid-cols-[0.8fr_1.2fr] gap-8 items-start">
            <div>
              <span className="eyebrow">Operating Flow</span>
              <h2 className="mt-4 text-4xl font-extrabold tracking-tight text-text">Clear, measurable and ready to scale</h2>
              <p className="text-sm text-text-muted mt-2">The interface keeps critical actions visible without crowding small screens.</p>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {workflow.map((item) => (
                <div key={item.label} className="content-card p-4">
                  <span className="text-xs font-bold text-primary-700 bg-primary-50 px-2 py-1 ">{item.label}</span>
                  <h3 className="font-semibold text-text mt-3">{item.title}</h3>
                  <p className="text-sm text-text-muted mt-1">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-surface-subtle pb-16">
        <div className="page-shell">
          <div className="dark-card rounded-lg p-8 text-center lg:p-12">
            <h2 className="text-2xl font-bold text-white">Bring this module into your workspace</h2>
            <p className="text-white/75 text-sm mt-2 max-w-2xl mx-auto">
              Start with the free workspace, then connect supplier discovery, product inquiries, quotes, approvals, documents and analytics as your business grows.
            </p>
            <div className="mt-5 flex flex-col sm:flex-row gap-3 justify-center">
              <Link href="/register" className="inline-flex items-center justify-center gap-2 bg-white text-primary-700 px-5 py-2.5 rounded-md font-semibold hover:bg-primary-50 transition-colors">
                Create Workspace
              </Link>
              <Link href="/workspace" className="inline-flex items-center justify-center gap-2 text-white border border-white/25 px-5 py-2.5 rounded-md font-semibold hover:bg-white/10 transition-colors">
                View Dashboard
              </Link>
            </div>
          </div>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
