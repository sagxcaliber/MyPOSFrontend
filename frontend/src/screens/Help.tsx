import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronDown, Mail, Phone } from 'lucide-react';
import clsx from 'clsx';
import { Card } from '../components/ui';

export const SUPPORT_PHONE_HREF = 'tel:+917834864894';
export const SUPPORT_EMAIL = 'sagararora.dev@gmail.com';

interface HelpTopic {
  title: string;
  steps: string[];
}

interface HelpGroup {
  heading: string;
  topics: HelpTopic[];
}

const GROUPS: HelpGroup[] = [
  {
    heading: 'Orders',
    topics: [
      {
        title: 'Take a new order',
        steps: [
          'Open New Order and tap items to add them to the cart. Tap an item again to increase its quantity.',
          'For dine-in, choose a table. Takeaway orders need no table.',
          'Send to Kitchen sends the items to the kitchen. Take Payment settles the order straight away.',
        ],
      },
      {
        title: 'Park an order and pay later',
        steps: [
          'Enter the customer name (required) and tap Park.',
          'The order is saved as open with an unpaid bill. Nothing is sent to the kitchen.',
          'Find it later under Billing or on the Dashboard, and take payment when the customer is ready.',
        ],
      },
      {
        title: 'Edit an open order',
        steps: [
          'Tap an open order in Billing or on the Dashboard, or choose Edit Order on a table in Floor View.',
          'Add items, change quantities or remove items, then tap Save Changes, or Take Payment to finish the order.',
          'Items already sent to the kitchen are locked unless the order has an open, unpaid bill.',
          'Leaving the screen without saving discards your edits.',
        ],
      },
      {
        title: 'Delete an open order',
        steps: [
          'In Billing, tap the bin icon on the order card and confirm.',
          'Deleting is permanent. Its items are cancelled, the bill is cancelled and the table is freed.',
          'Only owners, managers and cashiers can delete, and not once a payment has been taken.',
        ],
      },
    ],
  },
  {
    heading: 'Billing and payment',
    topics: [
      {
        title: 'Take a payment',
        steps: [
          'Tap Take Payment, choose Cash, UPI, Card or another mode, and confirm.',
          'Use split payment to divide the amount across several modes.',
          'A bill with part payment stays open until the full amount is paid.',
        ],
      },
      {
        title: 'Give a discount',
        steps: [
          'Pick a discount in the cart before Take Payment, or use Discount on the bill.',
          'Discounts above the outlet limit need manager approval.',
        ],
      },
    ],
  },
  {
    heading: 'Tables and kitchen',
    topics: [
      {
        title: 'Move an order to another table',
        steps: ['In Floor View, tap the occupied table, choose Move to Another Table and pick a free table.'],
      },
      {
        title: 'Kitchen screen',
        steps: [
          'New orders arrive as tickets. Move each item through Preparing, Ready and Served.',
          'Status changes show on the order straight away.',
        ],
      },
    ],
  },
  {
    heading: 'Dashboard and reports',
    topics: [
      {
        title: 'Read the Dashboard',
        steps: [
          'Open Orders lists unpaid orders, oldest first. Tap one to reopen it.',
          'Week-over-Week compares the last 7 days with the 7 days before.',
        ],
      },
    ],
  },
];

function Topic({ topic }: { topic: HelpTopic }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-t border-slate-100 first:border-t-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 py-3 text-left"
      >
        <span className="text-sm font-medium text-slate-800">{topic.title}</span>
        <ChevronDown className={clsx('w-4 h-4 text-slate-400 transition-transform shrink-0', open && 'rotate-180')} />
      </button>
      {open && (
        <ol className="pb-3 pl-5 space-y-1.5 list-decimal text-sm text-slate-600">
          {topic.steps.map((step) => <li key={step}>{step}</li>)}
        </ol>
      )}
    </div>
  );
}

function SupportButton({ href, label, icon, className }: { href: string; label: string; icon: ReactNode; className: string }) {
  return (
    <a
      href={href}
      className={clsx(
        'flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm',
        'transition-colors active:scale-[0.98]',
        className,
      )}
    >
      {icon}
      {label}
    </a>
  );
}

export function Help() {
  const navigate = useNavigate();
  return (
    <div className="h-full overflow-y-auto">
      <div className="min-h-full p-3 md:p-6 max-w-3xl mx-auto flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/')}
            aria-label="Back to dashboard"
            title="Back to dashboard"
            className="p-2 -ml-2 rounded-xl hover:bg-slate-100 shrink-0"
          >
            <ArrowLeft className="w-5 h-5 text-slate-500" />
          </button>
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-800">Help</h1>
            <p className="text-slate-500 mt-0.5">Quick guides for everyday tasks.</p>
          </div>
        </div>

        {GROUPS.map((group) => (
          <Card key={group.heading} className="p-4 md:p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-1">{group.heading}</h2>
            {group.topics.map((topic) => <Topic key={topic.title} topic={topic} />)}
          </Card>
        ))}

        {/* Support tiles fill the space at the bottom of the page */}
        <div className="mt-auto pt-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Customer Support</h2>
          <p className="text-sm text-slate-500 mt-0.5 mb-3">24x7 support · Email reply within 1 hr</p>
          <div className="flex flex-col sm:flex-row gap-3">
            <SupportButton
              href={SUPPORT_PHONE_HREF}
              label="Call Support"
              icon={<Phone className="w-4 h-4" />}
              className="bg-emerald-600 hover:bg-emerald-700"
            />
            <SupportButton
              href={`mailto:${SUPPORT_EMAIL}`}
              label="Email Support"
              icon={<Mail className="w-4 h-4" />}
              className="bg-brand-600 hover:bg-brand-700"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
