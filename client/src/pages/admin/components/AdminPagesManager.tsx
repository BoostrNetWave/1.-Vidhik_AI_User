import React, { useState, useEffect, useMemo } from 'react';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  FileText,
  Lock,
  ShieldCheck,
  HelpCircle,
  BookOpen,
  Activity,
  Plus,
  Trash2,
  Save,
  ExternalLink,
  RotateCcw,
  CheckCircle2,
  Globe,
  Clock,
  Layers,
  Search,
  Eye,
  Edit3
} from 'lucide-react';
import { toast } from 'sonner';

export interface CmsSectionItem {
  id?: string;
  title: string;
  content: string;
}

export interface CmsPageConfig {
  title: string;
  slug: string;
  category: 'Legal' | 'Support' | 'Company';
  subtitle: string;
  lastUpdated: string;
  isPublished: boolean;
  showInFooter?: boolean;
  isDeleted?: boolean;
  contentHtml?: string;
  sections: CmsSectionItem[];
}

export const INITIAL_DEFAULT_PAGES: Record<string, CmsPageConfig> = {
  'privacy-policy': {
    title: "Privacy Policy",
    slug: "privacy-policy",
    category: "Legal",
    subtitle: "How Vidhik AI collects, encrypts, and protects your personal and confidential legal documents.",
    lastUpdated: "October 2026",
    isPublished: true,
    sections: [
      {
        id: "collection",
        title: "1. Information We Collect",
        content: `At Vidhik AI, we collect minimal information necessary to deliver high-performance legal drafting and consultation services. This includes:
• Account Credentials: Your full name, verified email address, phone number, and authentication tokens.
• Legal Document Inputs: Contracts, draft clauses, party details, and uploaded files submitted for automated review or generation.
• Payment Identifiers: Billing contact information and transactional tokens managed strictly by our PCI-DSS compliant partner, Razorpay. We do not store raw credit/debit card numbers.
• Telemetry & System Logs: Browser details, IP addresses for session security, and access timestamps.`
      },
      {
        id: "ai-retention",
        title: "2. Zero AI Model Training on Private Data",
        content: `Your legal documents belong entirely to you. Vidhik AI enforces a strict non-training policy:
• We NEVER use your confidential legal contracts, personal prompts, or audit feedback to train or fine-tune public foundation AI models.
• Documents processed through our neural clause engines are isolated in encrypted sandboxes during runtime and immediately purged from memory once generation completes.
• Only you and the parties you explicitly authorize have access to the contents of your workspace.`
      },
      {
        id: "usage",
        title: "3. How We Use Your Information",
        content: `We process your data exclusively to:
• Generate and format custom legal agreements, petitions, and corporate resolutions.
• Run automated compliance audits, risk flagging, and statutory references.
• Facilitate secure video consultations with verified legal advocates on our marketplace.
• Comply with legal obligations under applicable Indian statutes, including the Information Technology Act, 2000 and Digital Personal Data Protection Act, 2023.`
      },
      {
        id: "security",
        title: "4. Security & AES-256 Encryption",
        content: `We protect your documents with enterprise-grade safeguards:
• In-Transit: All network communications are secured via TLS 1.3 with SHA-256 cryptographic signatures.
• At-Rest: All documents and backups stored in our database clusters are encrypted using AES-256.
• Digital Signatures: Generated signatures are timestamped and tied with cryptographic hashes to prevent tampering.`
      },
      {
        id: "user-rights",
        title: "5. Your Data Control & Deletion Rights",
        content: `You maintain complete sovereignty over your information:
• Instant Export: Export your document repository anytime in PDF, DOCX, or JSON formats.
• Permanent Purge: Request full deletion of your user account, consultation logs, and documents with immediate database removal.
• Contact: For privacy questions, reach our Data Protection Officer at privacy@vidhikai.com.`
      }
    ]
  },

  'terms-of-service': {
    title: "Terms of Service",
    slug: "terms-of-service",
    category: "Legal",
    subtitle: "Terms and conditions governing your use of Vidhik AI tools, AI generation, and marketplace services.",
    lastUpdated: "October 2026",
    isPublished: true,
    sections: [
      {
        id: "acceptance",
        title: "1. Acceptance of Terms",
        content: `By creating an account, accessing our portal, or generating documents on Vidhik AI, you agree to comply with and be bound by these Terms of Service. If you are entering into this agreement on behalf of a business entity, you warrant that you possess the authority to bind that entity.`
      },
      {
        id: "service-scope",
        title: "2. Nature of Platform & Legal Information Notice",
        content: `Vidhik AI is an advanced legal technology software platform offering automated document drafting, clause review, and a directory of verified independent advocates.
• Informational & Assistance Tool: Vidhik AI does not operate as a law firm and does not directly provide legal advice.
• Independent Advocates: Advocates listed on our marketplace are independent practitioners governed by the Bar Council of India rules. Engagements made during video consultations establish a direct advocate-client relationship.
• Discretion: While our AI models are trained on Indian statutory standards, users are encouraged to obtain independent legal counsel for high-stakes litigation.`
      },
      {
        id: "ownership",
        title: "3. Document Ownership & Intellectual Property",
        content: `• User Ownership: You retain 100% exclusive copyright and ownership over all customized documents, contracts, and briefs created using Vidhik AI.
• Platform Rights: Vidhik AI retains all proprietary rights, trademarks, algorithms, UI components, and software code powering the platform.`
      },
      {
        id: "subscriptions",
        title: "4. Subscriptions, Credits & Billing",
        content: `• Quotas: Monthly plans provide monthly credit allocations that reset each billing cycle. Extra purchased credit top-ups never expire and roll over.
• Payments: Subscriptions are billed through Razorpay. You may cancel automated renewals at any time from your Billing Dashboard.
• Refund Policy: We offer a 7-day satisfaction guarantee on initial subscription signups upon contacting support.`
      },
      {
        id: "governing-law",
        title: "5. Dispute Resolution & Jurisdiction",
        content: `These terms are governed by the laws of India. Any disputes arising out of or related to Vidhik AI shall be subject to the exclusive jurisdiction of the competent courts located in New Delhi, India.`
      }
    ]
  },

  'security': {
    title: "Security & Trust",
    slug: "security",
    category: "Legal",
    subtitle: "Enterprise-grade protection, encrypted sandboxing, and compliance architecture guarding your legal assets.",
    lastUpdated: "October 2026",
    isPublished: true,
    sections: [
      {
        id: "encryption-standards",
        title: "1. Bank-Grade Cryptography",
        content: `Every byte of legal data stored or transmitted through Vidhik AI is shielded:
• AES-256 Storage: All active document stores, revision histories, and database backups are encrypted with AES-256 keys managed in secure Hardware Security Modules (HSMs).
• TLS 1.3 in Transit: Strict HTTPS with forward secrecy guarantees that eavesdropping or man-in-the-middle attacks are impossible.`
      },
      {
        id: "tenant-isolation",
        title: "2. Logical Tenant Sandboxing",
        content: `• Data Partitioning: Multi-tenant database schemas enforce strict tenant isolation keys. A customer can never access another organization's drafts or clause analysis.
• Ephemeral AI Processing: Text sent to our AI microservices is held in transient memory solely for the processing duration, never cached to persistent shared disks.`
      },
      {
        id: "compliance",
        title: "3. Compliance & Statutory Alignment",
        content: `• Digital Personal Data Protection (DPDP) Act, 2023 compliant architecture.
• ISO/IEC 27001 aligned security frameworks with continuous vulnerability monitoring.
• PCI-DSS Level 1 certified payment processing handled exclusively via Razorpay.`
      },
      {
        id: "audits",
        title: "4. Vulnerability Management & Uptime",
        content: `• Automated daily vulnerability scans and third-party penetration testing.
• 99.98% historic uptime SLA with multi-zone automated failovers across Tier-4 data centers.
• Comprehensive audit logs recording every login, signature stamping, and document modification.`
      }
    ]
  },

  'help-center': {
    title: "Help Center",
    slug: "help-center",
    category: "Support",
    subtitle: "Guides, troubleshooting, and answers to help you get the most out of Vidhik AI.",
    lastUpdated: "October 2026",
    isPublished: true,
    sections: [
      {
        id: "getting-started",
        title: "Getting Started with Vidhik AI",
        content: `New to Vidhik AI? Here are the core workflows:
1. Select a Document Template: Navigate to Services or AI Document Generator and pick from 100+ standard Indian legal agreements.
2. Answer the Guided Questionnaire: Provide party names, jurisdiction, consideration amount, and custom terms.
3. Review & Edit in Real-Time: Use our rich text editor to tweak clauses, customize headers, and format typography.
4. Add Digital Signatures: Choose from Draw, Type, or Upload signature options, complete with organization and designation alignment.`
      },
      {
        id: "clause-audit",
        title: "Document Review & Clause Audit",
        content: `How our AI Clause Audit works:
• Upload any existing contract (.pdf, .docx, or .txt).
• Our neural audit models scan for ambiguous wording, non-compete liabilities, missing indemnity protections, and statutory conflicts.
• Click or hover on highlighted clauses to inspect the issue and apply the one-click recommended revision.`
      },
      {
        id: "advocate-consultations",
        title: "Advocate Consultations & Video Booking",
        content: `How to consult verified lawyers:
• Browse verified advocates by practice area (Corporate, Criminal, Property, Family, Intellectual Property).
• Choose an available slot and book directly.
• Join the end-to-end encrypted video consultation room directly from your browser with built-in document sharing.`
      },
      {
        id: "billing-support",
        title: "Billing, Invoices & Upgrades",
        content: `Manage your plan directly from the Dashboard:
• View real-time credit balances and monthly renewal dates.
• Download GST-compliant tax invoices for corporate reimbursements.
• Top up extra credits anytime without changing your monthly tier.`
      }
    ]
  },

  'documentation': {
    title: "Documentation",
    slug: "documentation",
    category: "Support",
    subtitle: "Complete platform reference, feature guides, and API integration documentation.",
    lastUpdated: "October 2026",
    isPublished: true,
    sections: [
      {
        id: "platform-overview",
        title: "Platform Architecture Overview",
        content: `Vidhik AI combines state-of-the-art Large Language Models with specialized Indian legal ontologies. The system is split into three decoupled engines:
• Drafting Engine: Generates legally structured contracts with valid recital, clause, representation, and execution blocks.
• Audit Engine: Computes a statutory compliance score (0-100%) and extracts high, medium, and low risk clauses.
• Identity & Signature Engine: Attaches cryptographically stamped digital signatures with signer designation and date.`
      },
      {
        id: "prompting-best-practices",
        title: "Best Practices for Custom Clauses",
        content: `To achieve maximum accuracy when generating custom clauses:
• Specify the governing jurisdiction clearly (e.g., 'Governed by the laws of Karnataka, India').
• Define dispute resolution mechanisms (e.g., 'Sole arbitrator appointed under the Arbitration and Conciliation Act, 1996, seated in Bangalore').
• Explicitly state monetary liability caps and tenure periods.`
      },
      {
        id: "export-formats",
        title: "Export & PDF Generation Specifications",
        content: `• Standard A4 pagination with 1-inch printable margins.
• Automatic header, footer, and signature block containment to prevent page overflows.
• Vector typography rendering matching Indian court formatting standards.`
      }
    ]
  },

  'status': {
    title: "System Status",
    slug: "status",
    category: "Support",
    subtitle: "Real-time service uptime, performance metrics, and infrastructure health.",
    lastUpdated: "October 2026",
    isPublished: true,
    sections: [
      {
        id: "uptime-summary",
        title: "Service Reliability & Operational Health",
        content: `All Vidhik AI core production systems are fully operational with normal response latencies. Below is the live breakdown of our microservices and external gateways.`
      }
    ]
  }
};

const PAGE_ICONS: Record<string, React.FC<{ className?: string }>> = {
  'privacy-policy': Lock,
  'terms-of-service': FileText,
  'security': ShieldCheck,
  'help-center': HelpCircle,
  'documentation': BookOpen,
  'status': Activity,
};

const CORE_SLUGS = new Set(Object.keys(INITIAL_DEFAULT_PAGES));

const QUILL_MODULES = {
  toolbar: [
    [{ header: [1, 2, 3, false] }],
    ['bold', 'italic', 'underline', 'strike'],
    [{ list: 'ordered' }, { list: 'bullet' }],
    ['blockquote', 'link'],
    ['clean'],
  ],
};

function sectionsToHtml(sections?: CmsSectionItem[]): string {
  if (!sections || sections.length === 0) return '';
  return sections
    .map((s) => {
      const lines = (s.content || '')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const bodyHtml = lines
        .map((l) => `<p>${l.replace(/^•\s*/, '&bull; ')}</p>`)
        .join('');
      return `<h2>${s.title}</h2>${bodyHtml}`;
    })
    .join('');
}

interface AdminPagesManagerProps {
  configs: any[];
  onUpdate: (key: string, value: any) => Promise<void>;
}

export const AdminPagesManager: React.FC<AdminPagesManagerProps> = ({ configs, onUpdate }) => {
  const [selectedSlug, setSelectedSlug] = useState<string>('privacy-policy');
  const [pageData, setPageData] = useState<CmsPageConfig>(() => ({
    ...INITIAL_DEFAULT_PAGES['privacy-policy'],
    showInFooter: true,
    contentHtml: sectionsToHtml(INITIAL_DEFAULT_PAGES['privacy-policy'].sections),
  }));
  const [isSaving, setIsSaving] = useState(false);
  const [activeViewMode, setActiveViewMode] = useState<'editor' | 'preview'>('editor');
  const [searchFilter, setSearchFilter] = useState('');

  // New Page Modal State
  const [isNewPageOpen, setIsNewPageOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newCategory, setNewCategory] = useState<'Legal' | 'Support' | 'Company'>('Legal');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newShowInFooter, setNewShowInFooter] = useState(true);

  const getConfigKeyForSlug = (slug: string) => `PAGE_CONTENT_${slug.toUpperCase().replace(/-/g, '_')}`;

  // Build merged directory of default pages + custom pages created via Admin Panel
  const allPagesMap = useMemo(() => {
    const map: Record<string, CmsPageConfig> = { ...INITIAL_DEFAULT_PAGES };
    configs.forEach((c: any) => {
      if (c?.key?.startsWith('PAGE_CONTENT_') && c.value) {
        try {
          const parsed = typeof c.value === 'string' ? JSON.parse(c.value) : c.value;
          const slug = parsed.slug || c.key.replace('PAGE_CONTENT_', '').toLowerCase().replace(/_/g, '-');
          if (parsed.isDeleted) {
            delete map[slug];
          } else {
            map[slug] = {
              ...(map[slug] || {}),
              ...parsed,
              slug,
            };
          }
        } catch {
          // ignore malformed entry
        }
      }
    });
    return map;
  }, [configs]);

  // Load selected page into editor
  useEffect(() => {
    const source = allPagesMap[selectedSlug];
    if (source) {
      const html =
        source.contentHtml && source.contentHtml.trim()
          ? source.contentHtml
          : sectionsToHtml(source.sections);
      setPageData({
        ...source,
        slug: selectedSlug,
        showInFooter: source.showInFooter !== false,
        contentHtml: html,
      });
    }
  }, [selectedSlug, allPagesMap]);

  // Save changes to SystemConfig
  const handleSavePage = async () => {
    if (!pageData.title.trim()) {
      toast.error('Please enter a page title');
      return;
    }
    try {
      setIsSaving(true);
      const configKey = getConfigKeyForSlug(pageData.slug);
      const payload: CmsPageConfig = {
        ...pageData,
        title: pageData.title.trim(),
        lastUpdated: pageData.lastUpdated || new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        showInFooter: pageData.showInFooter !== false,
        contentHtml: pageData.contentHtml || '',
        sections: [], // Rich HTML is now the primary source of truth
      };
      await onUpdate(configKey, payload);
      toast.success(`Published "${payload.title}" successfully!`, {
        description: `Live immediately at ${CORE_SLUGS.has(payload.slug) ? `/${payload.slug}` : `/pages/${payload.slug}`}`,
      });
    } catch (err: any) {
      console.error('Save page failed:', err);
      toast.error(`Failed to save ${pageData.title}`);
    } finally {
      setIsSaving(false);
    }
  };

  // Create new custom footer/legal page
  const handleCreateNewPage = async () => {
    const cleanTitle = newTitle.trim();
    const cleanSlug = (newSlug.trim() || cleanTitle)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    if (!cleanTitle || !cleanSlug) {
      toast.error('Please enter a valid page title and URL slug');
      return;
    }
    if (allPagesMap[cleanSlug]) {
      toast.error(`A page with slug "/${cleanSlug}" already exists`);
      return;
    }

    try {
      setIsSaving(true);
      const newPage: CmsPageConfig = {
        title: cleanTitle,
        slug: cleanSlug,
        category: newCategory,
        subtitle: newSubtitle.trim() || `Official ${cleanTitle} for Vidhik AI users and partners.`,
        lastUpdated: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        isPublished: true,
        showInFooter: newShowInFooter,
        contentHtml: `<h2>1. Overview</h2><p>Write your ${cleanTitle} content here...</p>`,
        sections: [],
      };
      await onUpdate(getConfigKeyForSlug(cleanSlug), newPage);
      setIsNewPageOpen(false);
      setNewTitle('');
      setNewSlug('');
      setNewSubtitle('');
      setSelectedSlug(cleanSlug);
      setActiveViewMode('editor');
      toast.success(`Created "${cleanTitle}"! Edit its content and click Save & Publish.`);
    } catch {
      toast.error('Failed to create new page');
    } finally {
      setIsSaving(false);
    }
  };

  // Delete custom page
  const handleDeleteCustomPage = async (slug: string) => {
    if (CORE_SLUGS.has(slug)) {
      toast.error('Core system pages cannot be deleted. You can unpublish or reset them.');
      return;
    }
    if (!window.confirm(`Delete "/pages/${slug}" from the website and footer?`)) return;
    try {
      setIsSaving(true);
      await onUpdate(getConfigKeyForSlug(slug), { slug, isDeleted: true, isPublished: false });
      setSelectedSlug('privacy-policy');
      toast.success('Custom page removed');
    } catch {
      toast.error('Failed to delete page');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefault = () => {
    if (INITIAL_DEFAULT_PAGES[selectedSlug]) {
      const def = INITIAL_DEFAULT_PAGES[selectedSlug];
      setPageData({
        ...def,
        showInFooter: true,
        contentHtml: sectionsToHtml(def.sections),
      });
      toast.info(`Reset "${def.title}" to default template. Click Save & Publish to apply.`);
    }
  };

  const pageSlugs = Object.keys(allPagesMap);
  const filteredSlugs = pageSlugs.filter((slug) =>
    slug.toLowerCase().includes(searchFilter.toLowerCase()) ||
    allPagesMap[slug].title.toLowerCase().includes(searchFilter.toLowerCase())
  );

  const liveUrlPath = CORE_SLUGS.has(pageData.slug) ? `/${pageData.slug}` : `/pages/${pageData.slug}`;

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <Card className="border-border bg-card shadow-sm">
        <CardHeader className="pb-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[11px] font-bold uppercase tracking-widest text-zinc-900 bg-zinc-100 px-2.5 py-0.5 rounded-full">
                  Website CMS
                </span>
                <Badge variant="outline" className="text-xs font-semibold gap-1">
                  <Globe className="h-3 w-3 text-emerald-600" />
                  Live Footer &amp; Legal Pages
                </Badge>
              </div>
              <CardTitle className="text-2xl font-bold tracking-tight">
                Footer &amp; Legal Pages Manager
              </CardTitle>
              <CardDescription className="text-xs md:text-sm text-muted-foreground mt-1">
                Create new footer pages or edit Privacy Policy, Terms of Service, and Support pages with a simple rich-text editor.
              </CardDescription>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsNewPageOpen(true)}
                className="gap-1.5 font-semibold text-xs border-zinc-300"
              >
                <Plus className="h-3.5 w-3.5" />
                New Page
              </Button>
              <Button
                variant={activeViewMode === 'editor' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setActiveViewMode('editor')}
                className="gap-1.5 font-semibold text-xs"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Editor
              </Button>
              <Button
                variant={activeViewMode === 'preview' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setActiveViewMode('preview')}
                className="gap-1.5 font-semibold text-xs"
              >
                <Eye className="h-3.5 w-3.5" />
                Live Preview
              </Button>
              <Button
                size="sm"
                onClick={handleSavePage}
                disabled={isSaving}
                className="gap-1.5 font-semibold text-xs bg-zinc-900 hover:bg-zinc-800 text-white shadow-sm"
              >
                <Save className="h-3.5 w-3.5" />
                {isSaving ? 'Publishing...' : 'Save & Publish'}
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Main 2-Column Interface */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Pages List */}
        <div className="lg:col-span-4 space-y-4">
          <Card className="border-border bg-card shadow-sm">
            <CardHeader className="p-4 pb-2 border-b border-border">
              <div className="flex items-center justify-between mb-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Layers className="h-4 w-4 text-zinc-900" />
                  Website Pages ({pageSlugs.length})
                </CardTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setIsNewPageOpen(true)}
                  className="h-7 px-2 text-xs font-semibold gap-1"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </Button>
              </div>
              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Filter pages..."
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  className="h-8 pl-8 text-xs rounded-lg"
                />
              </div>
            </CardHeader>
            <CardContent className="p-2 space-y-1">
              {filteredSlugs.map((slug) => {
                const item = allPagesMap[slug];
                const Icon = PAGE_ICONS[slug] || FileText;
                const isSelected = selectedSlug === slug;
                const isCore = CORE_SLUGS.has(slug);

                return (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => setSelectedSlug(slug)}
                    className={`w-full text-left p-3 rounded-xl transition-all flex items-start gap-3 cursor-pointer ${
                      isSelected
                        ? 'bg-zinc-900 text-white shadow-sm'
                        : 'hover:bg-muted text-foreground'
                    }`}
                  >
                    <div className={`p-2 rounded-lg shrink-0 ${
                      isSelected ? 'bg-white/15 text-white' : 'bg-muted text-muted-foreground'
                    }`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-xs font-bold truncate">{item.title}</p>
                        {!isCore && (
                          <Badge className={`text-[9px] px-1.5 py-0 h-4 ${
                            isSelected ? 'bg-white/20 text-white' : 'bg-zinc-100 text-zinc-700'
                          }`}>
                            Custom
                          </Badge>
                        )}
                      </div>
                      <p className={`text-[11px] truncate mt-0.5 ${
                        isSelected ? 'text-white/75' : 'text-muted-foreground'
                      }`}>
                        {item.category} • {isCore ? `/${slug}` : `/pages/${slug}`}
                      </p>
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          <Card className="border-border bg-muted/40 p-4 rounded-xl space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-foreground">
              <CheckCircle2 className="h-3.5 w-3.5 text-zinc-900" />
              <span>Instant Live Sync</span>
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Published pages and updates appear immediately in the landing page footer and legal reader without redeploying.
            </p>
          </Card>
        </div>

        {/* Right Column: Rich Text Editor or Live Preview */}
        <div className="lg:col-span-8 space-y-6">
          {activeViewMode === 'preview' ? (
            <Card className="border-border bg-card shadow-sm">
              <CardHeader className="border-b border-border p-5 flex flex-row items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase text-muted-foreground tracking-wider">Live Preview</span>
                  <CardTitle className="text-xl font-bold">{pageData.title}</CardTitle>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-xs">
                    {pageData.isPublished ? 'Published' : 'Draft'}
                  </Badge>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 text-xs font-semibold"
                    onClick={() => window.open(`https://vidhikai.com${liveUrlPath}`, '_blank')}
                  >
                    Open Live <ExternalLink className="h-3 w-3" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <Badge variant="secondary" className="text-[10px] uppercase font-bold tracking-wider">
                    {pageData.category}
                  </Badge>
                  <h1 className="text-2xl font-bold text-zinc-900">{pageData.title}</h1>
                  {pageData.subtitle && (
                    <p className="text-sm text-slate-600 leading-relaxed">{pageData.subtitle}</p>
                  )}
                  <p className="text-xs text-slate-500 font-mono flex items-center gap-1.5 pt-1">
                    <Clock className="h-3 w-3" /> Last Updated: {pageData.lastUpdated}
                  </p>
                </div>

                <div
                  className="prose prose-slate max-w-none prose-headings:font-bold prose-headings:text-zinc-900 prose-p:text-slate-600 prose-a:text-zinc-900"
                  dangerouslySetInnerHTML={{ __html: pageData.contentHtml || '<p>No content yet.</p>' }}
                />
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-6">
              {/* Page Details */}
              <Card className="border-border bg-card shadow-sm">
                <CardHeader className="p-5 pb-3 border-b border-border flex flex-row items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base font-bold">Page Details</CardTitle>
                    <CardDescription className="text-xs">Title, footer category, and visibility settings.</CardDescription>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {INITIAL_DEFAULT_PAGES[selectedSlug] && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleResetDefault}
                        className="h-8 text-xs font-semibold text-muted-foreground hover:text-foreground gap-1"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reset Default
                      </Button>
                    )}
                    {!CORE_SLUGS.has(pageData.slug) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteCustomPage(pageData.slug)}
                        className="h-8 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 gap-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete Page
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="p-5 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-foreground">Page Title</label>
                      <Input
                        value={pageData.title}
                        onChange={(e) => setPageData({ ...pageData, title: e.target.value })}
                        placeholder="e.g. Privacy Policy"
                        className="h-10 text-xs font-medium"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-foreground">Website URL</label>
                      <Input
                        value={liveUrlPath}
                        disabled
                        className="h-10 text-xs font-mono bg-muted text-muted-foreground cursor-not-allowed"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-foreground">Subtitle / Summary</label>
                    <Input
                      value={pageData.subtitle}
                      onChange={(e) => setPageData({ ...pageData, subtitle: e.target.value })}
                      placeholder="Brief overview displayed at the top of the page..."
                      className="h-10 text-xs font-medium"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-foreground">Footer Section</label>
                      <select
                        value={pageData.category}
                        onChange={(e) => setPageData({ ...pageData, category: e.target.value as any })}
                        className="w-full h-10 px-3 rounded-lg border border-input bg-background text-xs font-medium focus:outline-none"
                      >
                        <option value="Legal">Legal</option>
                        <option value="Support">Support</option>
                        <option value="Company">Company</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-foreground">Last Updated</label>
                      <Input
                        value={pageData.lastUpdated}
                        onChange={(e) => setPageData({ ...pageData, lastUpdated: e.target.value })}
                        placeholder="e.g. December 2026"
                        className="h-10 text-xs font-medium"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="flex items-center justify-between p-3 rounded-xl bg-muted/40 border border-border">
                      <div>
                        <p className="text-xs font-bold text-foreground">Published</p>
                        <p className="text-[11px] text-muted-foreground">Make page accessible live</p>
                      </div>
                      <Switch
                        checked={pageData.isPublished}
                        onCheckedChange={(checked) => setPageData({ ...pageData, isPublished: checked })}
                      />
                    </div>

                    <div className="flex items-center justify-between p-3 rounded-xl bg-muted/40 border border-border">
                      <div>
                        <p className="text-xs font-bold text-foreground">Show in Footer</p>
                        <p className="text-[11px] text-muted-foreground">Display link in website footer</p>
                      </div>
                      <Switch
                        checked={pageData.showInFooter !== false}
                        onCheckedChange={(checked) => setPageData({ ...pageData, showInFooter: checked })}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Blog-Style Rich Text Editor */}
              <Card className="border-border bg-card shadow-sm">
                <CardHeader className="p-5 pb-3 border-b border-border">
                  <CardTitle className="text-base font-bold">Page Content</CardTitle>
                  <CardDescription className="text-xs">
                    Write and format headings, clauses, bullet lists, and links just like a blog post.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-5 space-y-4">
                  <div className="rounded-xl overflow-hidden border border-border bg-white">
                    <ReactQuill
                      theme="snow"
                      value={pageData.contentHtml || ''}
                      onChange={(html) => setPageData({ ...pageData, contentHtml: html })}
                      modules={QUILL_MODULES}
                      className="min-h-[380px] text-slate-900"
                    />
                  </div>

                  <div className="pt-2 flex justify-end">
                    <Button
                      onClick={handleSavePage}
                      disabled={isSaving}
                      className="gap-2 font-semibold text-xs bg-zinc-900 hover:bg-zinc-800 text-white shadow-sm h-10 px-6"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {isSaving ? 'Publishing...' : `Save & Publish ${liveUrlPath}`}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>

      {/* Create New Page Dialog */}
      <Dialog open={isNewPageOpen} onOpenChange={setIsNewPageOpen}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Create New Footer / Legal Page</DialogTitle>
            <DialogDescription className="text-xs">
              Add a new page (e.g., Cookie Policy, Refund Policy, Compliance) and publish it directly to the website footer.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-xs font-bold">Page Title *</label>
              <Input
                value={newTitle}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewTitle(val);
                  setNewSlug(val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''));
                }}
                placeholder="e.g. Cookie Policy"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold">URL Slug *</label>
              <Input
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-'))}
                placeholder="e.g. cookie-policy"
                className="h-9 text-xs font-mono"
              />
              <p className="text-[11px] text-muted-foreground">Live URL: /pages/{newSlug || 'your-slug'}</p>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold">Footer Category</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as any)}
                className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs font-medium"
              >
                <option value="Legal">Legal</option>
                <option value="Support">Support</option>
                <option value="Company">Company</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold">Short Subtitle (Optional)</label>
              <Input
                value={newSubtitle}
                onChange={(e) => setNewSubtitle(e.target.value)}
                placeholder="Brief summary shown under the page title"
                className="h-9 text-xs"
              />
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/40 border border-border">
              <span className="text-xs font-semibold">Show link in website footer</span>
              <Switch checked={newShowInFooter} onCheckedChange={setNewShowInFooter} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsNewPageOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleCreateNewPage}
              disabled={isSaving}
              className="bg-zinc-900 hover:bg-zinc-800 text-white"
            >
              {isSaving ? 'Creating...' : 'Create Page'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminPagesManager;
