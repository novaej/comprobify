import { cn } from '@comprobify/ui/lib/utils';
import {
  ArrowRight,
  BarChart3,
  Bot,
  Boxes,
  FileCheck2,
  Layers,
  ShoppingCart,
  Truck,
  Webhook,
} from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { ctaVariants } from '@/components/marketing/cta-button';
import { Link } from '@/i18n/navigation';

// Which plan has which module is edited by the super admin, so the cards don't say; pricing does.
const MODULES = [
  { key: 'invoicing', icon: FileCheck2 },
  { key: 'sales', icon: ShoppingCart },
  { key: 'purchasing', icon: Truck },
  { key: 'inventory', icon: Boxes },
  { key: 'bulk', icon: Layers },
  { key: 'reports', icon: BarChart3 },
  // Shown once their module is sold, so the page never offers what can't be bought.
  { key: 'api', icon: Webhook, module: 'API_INTEGRATION' },
  { key: 'assistants', icon: Bot, module: 'AI_ASSISTANTS' },
] as const;

// Without sign-up there is no pricing page to send anyone to (ADR-059).
export async function LandingModules({
  pricing,
  available,
}: {
  pricing: boolean;
  available: ReadonlySet<string>;
}) {
  const t = await getTranslations('landing.modules');
  const shown = MODULES.filter((item) => !('module' in item) || available.has(item.module));

  return (
    <div>
      <div className="max-w-2xl">
        <h2 className="font-display text-2xl font-bold tracking-tight md:text-3xl">{t('title')}</h2>
        <p className="mt-3 text-muted-foreground">{t('subtitle')}</p>
      </div>
      <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map(({ key, icon: Icon }) => (
          <li
            key={key}
            className="group rounded-xl border border-border bg-card p-5 shadow-sm transition-colors hover:border-primary/30"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
              <Icon className="h-4 w-4" aria-hidden />
            </span>
            <h3 className="mt-4 font-medium">{t(`items.${key}.title`)}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {t(`items.${key}.description`)}
            </p>
          </li>
        ))}
      </ul>
      <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">{t('note')}</p>
        {pricing && (
          <Link href="/pricing" className={cn(ctaVariants('outline'), 'shrink-0')}>
            {t('cta')}
            <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
          </Link>
        )}
      </div>
    </div>
  );
}
